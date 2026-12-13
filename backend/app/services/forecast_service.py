from __future__ import annotations

import logging
from datetime import datetime, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo

from ..core.errors import InvalidRequestError, ModelUnavailableError
from ..data import catalog, synthetic
from ..data.model_store import SNAPSHOT_PATH, ModelSnapshot, ModelSnapshotError, get_snapshot
from ..schemas.forecast import ForecastResponse
from .cache import Cache
from .model_forecast import build_model_forecast

logger = logging.getLogger(__name__)

JAKARTA = ZoneInfo("Asia/Jakarta")
SUPPORTED_HORIZONS = (24, 48, 72)
MODEL_CITY_ID = "semarang"
BACKEND_ROOT = Path(__file__).resolve().parents[2]


def _resolve_snapshot_path(snapshot_path: str | Path | None) -> Path:
    if not snapshot_path:
        return SNAPSHOT_PATH
    path = Path(snapshot_path)
    return path if path.is_absolute() else BACKEND_ROOT / path


class ForecastService:
    def __init__(
        self,
        cache: Cache,
        *,
        snapshot_path: str | Path | None = None,
        strict: bool = False,
        stale_grace_days: int = 0,
    ) -> None:
        self._cache = cache
        self._snapshot_path = _resolve_snapshot_path(snapshot_path)
        self._strict = strict
        self._stale_grace_days = max(0, int(stale_grace_days))

    def get_forecast(
        self,
        city_query: str,
        station_query: str,
        horizon_hours: int,
        *,
        now: datetime | None = None,
    ) -> ForecastResponse:
        if horizon_hours not in SUPPORTED_HORIZONS:
            supported = ", ".join(str(horizon) for horizon in SUPPORTED_HORIZONS)
            raise InvalidRequestError(
                f"horizonHours harus salah satu dari {supported}.",
                code="INVALID_HORIZON",
            )

        city = catalog.get_city(city_query)
        station = catalog.get_station(city, station_query)

        moment = (now or datetime.now(JAKARTA)).astimezone(JAKARTA).replace(microsecond=0)
        anchor = moment.replace(minute=0, second=0)
        snapshot = self._snapshot_for(city, station)

        if snapshot is not None:
            station_model = snapshot.station(station.id)
            cache_key = (
                f"forecast:model-snapshot:{snapshot.fingerprint}:"
                f"{city.id}:{station.id}:{horizon_hours}:{anchor.isoformat()}"
            )
            cached = self._cache.get(cache_key)
            if cached is not None:
                return cached

            response = build_model_forecast(
                snapshot,
                station_model,
                city,
                station,
                horizon_hours,
                now=moment,
                stale=self._is_stale(snapshot, moment),
            )
        else:
            cache_key = f"forecast:synthetic:{city.id}:{station.id}:{horizon_hours}:{anchor.isoformat()}"
            cached = self._cache.get(cache_key)
            if cached is not None:
                return cached

            response = synthetic.build_forecast(city, station, horizon_hours, moment)

        self._cache.set(cache_key, response)
        return response

    def _snapshot_for(self, city: catalog.City, station: catalog.Station) -> ModelSnapshot | None:
        if city.id != MODEL_CITY_ID:
            return None
        try:
            snapshot = get_snapshot(self._snapshot_path)
        except ModelSnapshotError:
            logger.warning(
                "Snapshot model tidak dapat dimuat; memakai data sintetis.",
                exc_info=True,
            )
            if self._strict:
                raise ModelUnavailableError() from None
            return None
        return snapshot if snapshot.has_station(station.id) else None

    def _is_stale(self, snapshot: ModelSnapshot, now: datetime) -> bool:
        last_target = max(
            prediction.target_date
            for station_model in snapshot.stations.values()
            for prediction in station_model.predictions
        )
        today = now.astimezone(JAKARTA).date()
        return today > last_target + timedelta(days=self._stale_grace_days)
