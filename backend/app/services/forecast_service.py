from __future__ import annotations

import logging
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

from ..core.errors import InvalidRequestError, ModelUnavailableError
from ..data import catalog, synthetic
from ..data.model_store import (
    ModelSnapshot,
    ModelSnapshotError,
    get_snapshot,
    resolve_snapshot_path,
    snapshot_is_stale,
)
from ..schemas.forecast import CityForecastResponse, ForecastResponse
from .cache import Cache
from .model_forecast import build_model_forecast

logger = logging.getLogger(__name__)

JAKARTA = ZoneInfo("Asia/Jakarta")
SUPPORTED_HORIZONS = (24, 48, 72)
MODEL_CITY_ID = "semarang"


def _validate_horizon(horizon_hours: int) -> None:
    if horizon_hours not in SUPPORTED_HORIZONS:
        supported = ", ".join(str(horizon) for horizon in SUPPORTED_HORIZONS)
        raise InvalidRequestError(
            f"horizonHours harus salah satu dari {supported}.",
            code="INVALID_HORIZON",
        )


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
        self._snapshot_path = resolve_snapshot_path(snapshot_path)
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
        _validate_horizon(horizon_hours)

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
                stale=snapshot_is_stale(snapshot, moment, self._stale_grace_days),
            )
        else:
            cache_key = f"forecast:synthetic:{city.id}:{station.id}:{horizon_hours}:{anchor.isoformat()}"
            cached = self._cache.get(cache_key)
            if cached is not None:
                return cached

            response = synthetic.build_forecast(city, station, horizon_hours, moment)

        self._cache.set(cache_key, response)
        return response

    def get_city_forecast(
        self,
        city_query: str,
        horizon_hours: int,
        *,
        now: datetime | None = None,
    ) -> CityForecastResponse:
        _validate_horizon(horizon_hours)
        city = catalog.get_city(city_query)
        moment = (now or datetime.now(JAKARTA)).astimezone(JAKARTA).replace(microsecond=0)
        stations = [
            self.get_forecast(city.id, station.id, horizon_hours, now=moment) for station in city.stations
        ]
        return CityForecastResponse(
            city=city.name,
            city_id=city.id,
            horizon_hours=horizon_hours,
            generated_at=moment,
            simulated=all(station.simulated for station in stations),
            stations=stations,
        )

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
