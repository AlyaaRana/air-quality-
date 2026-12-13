"""Deterministic synthetic AQI series.

The generator exists so the dashboard can be exercised end-to-end before the
database, ingestion, and ML layers exist. Values are stable for a given
city/station/hour, so repeated requests return the same series within the same
hour and the chart does not jump around.

This module is intentionally the only place that invents data. When the real
model lands, ``build_forecast`` will be replaced by a repository-backed service.
"""

from __future__ import annotations

import math
import zlib
from datetime import datetime, timedelta

from ..schemas.forecast import ForecastPoint, ForecastResponse
from .catalog import City, Station

MODEL_NAME = "synthetic-aqi-v1"


def _hash_unit(*parts: object) -> float:
    text = ":".join(str(part) for part in parts)
    return (zlib.crc32(text.encode("utf-8")) % 10_000) / 10_000.0


def _hour_index(moment: datetime) -> int:
    return int(moment.timestamp() // 3600)


def _clamp(value: float, low: float, high: float) -> float:
    return max(low, min(high, value))


def _noise(seed: str, hour_index: int) -> float:
    return (_hash_unit(seed, hour_index) * 2.0 - 1.0) * 4.0


def _rain(seed: str, hour_index: int) -> float:
    return _hash_unit("rain", seed, hour_index) * 0.6


def station_aqi(city: City, station: Station, moment: datetime) -> int:
    hour_index = _hour_index(moment)
    hour = moment.hour
    daily = 12.0 * math.sin(((hour - 12) / 24.0) * 2.0 * math.pi)
    slow = 5.0 * math.sin(hour_index / 41.0 + station.phase)
    noise = _noise(f"{city.id}:{station.id}", hour_index)
    value = city.base_aqi + station.offset + daily + slow + noise
    return round(_clamp(value, 15.0, 300.0))


def build_forecast(
    city: City,
    station: Station,
    horizon_hours: int,
    now: datetime,
) -> ForecastResponse:
    start = now.replace(minute=0, second=0, microsecond=0) + timedelta(hours=1)
    seed = f"{city.id}:{station.id}"
    points: list[ForecastPoint] = []

    for lead in range(1, horizon_hours + 1):
        moment = start + timedelta(hours=lead - 1)
        aqi = station_aqi(city, station, moment)
        rain = _rain(seed, _hour_index(moment))
        confidence = round(_clamp(95.0 - lead * 0.18 - rain * 6.0, 70.0, 96.0))
        uncertainty = round(4.0 + lead * 0.22 + rain * 6.0)

        points.append(
            ForecastPoint(
                timestamp=moment,
                aqi=aqi,
                confidence=confidence,
                lower_bound=max(0, aqi - uncertainty),
                upper_bound=aqi + uncertainty,
            )
        )

    return ForecastResponse(
        city=city.name,
        city_id=city.id,
        station=station.name,
        station_id=station.id,
        horizon_hours=horizon_hours,
        generated_at=now,
        model=MODEL_NAME,
        source="synthetic",
        simulated=True,
        points=points,
    )
