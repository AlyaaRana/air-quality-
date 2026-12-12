from __future__ import annotations

from datetime import datetime
from zoneinfo import ZoneInfo

from ..core.errors import InvalidRequestError
from ..data import catalog, synthetic
from ..schemas.forecast import ForecastResponse
from .cache import Cache

JAKARTA = ZoneInfo("Asia/Jakarta")
SUPPORTED_HORIZONS = (24, 48, 72)


class ForecastService:
    def __init__(self, cache: Cache) -> None:
        self._cache = cache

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
        cache_key = f"forecast:{city.id}:{station.id}:{horizon_hours}:{anchor.isoformat()}"

        cached = self._cache.get(cache_key)
        if cached is not None:
            return cached

        response = synthetic.build_forecast(city, station, horizon_hours, moment)
        self._cache.set(cache_key, response)
        return response
