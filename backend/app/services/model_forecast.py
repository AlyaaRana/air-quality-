"""Build API responses from the frozen AI model snapshot.

The model predicts daily ISPU for H+1..H+3. The dashboard contract is hourly,
so this module interpolates between daily anchors at 12:00 Asia/Jakarta and
flags every resulting point as ``derived``. It never invents a diurnal cycle.
"""

from __future__ import annotations

import itertools
from datetime import date, datetime, time, timedelta
from decimal import ROUND_HALF_UP, Decimal
from zoneinfo import ZoneInfo

from ..data.catalog import City, Station
from ..data.model_store import ModelSnapshot, StationModel
from ..schemas.forecast import DailyForecastPoint, ForecastPoint, ForecastResponse

JAKARTA = ZoneInfo("Asia/Jakarta")
ANCHOR_HOUR = 12
CONFIDENCE_FLOOR = 60
CONFIDENCE_CEILING = 90


def _round_half_up(value: float) -> int:
    return int(Decimal(str(value)).to_integral_value(rounding=ROUND_HALF_UP))


def _anchor_datetime(day: date) -> datetime:
    return datetime.combine(day, time(hour=ANCHOR_HOUR), tzinfo=JAKARTA)


def _confidence(snapshot: ModelSnapshot, station_model: StationModel, horizon: int) -> int:
    mae = snapshot.metrics.per_region_mae[station_model.region][horizon - 1]
    return max(CONFIDENCE_FLOOR, min(CONFIDENCE_CEILING, _round_half_up(100 - mae)))


def _daily_points(
    snapshot: ModelSnapshot,
    station_model: StationModel,
    days: int,
) -> list[DailyForecastPoint]:
    daily: list[DailyForecastPoint] = []
    for prediction in station_model.for_days(days):
        rmse = snapshot.metrics.per_horizon_rmse[prediction.horizon]
        lower = max(0, _round_half_up(prediction.raw - rmse))
        upper = _round_half_up(prediction.raw + rmse)
        daily.append(
            DailyForecastPoint(
                date=prediction.target_date,
                horizon=prediction.horizon,
                aqi=prediction.ispu,
                raw=prediction.raw,
                category=prediction.category,
                confidence=_confidence(snapshot, station_model, prediction.horizon),
                lower_bound=min(lower, prediction.ispu),
                upper_bound=max(upper, prediction.ispu),
            )
        )
    return daily


def _interpolated_raw(moment: datetime, anchors: list[tuple[datetime, float]]) -> float:
    if moment <= anchors[0][0]:
        return anchors[0][1]
    if moment >= anchors[-1][0]:
        return anchors[-1][1]
    for (start, start_value), (end, end_value) in itertools.pairwise(anchors):
        if start <= moment <= end:
            span = (end - start).total_seconds()
            ratio = (moment - start).total_seconds() / span
            return start_value + (end_value - start_value) * ratio
    return anchors[-1][1]


def _band_for(moment_date: date, daily: list[DailyForecastPoint]) -> DailyForecastPoint:
    for entry in daily:
        if entry.date == moment_date:
            return entry
    return daily[0] if moment_date < daily[0].date else daily[-1]


def build_model_forecast(
    snapshot: ModelSnapshot,
    station_model: StationModel,
    city: City,
    station: Station,
    horizon_hours: int,
    *,
    now: datetime,
    stale: bool,
) -> ForecastResponse:
    daily = _daily_points(snapshot, station_model, horizon_hours // 24)
    anchors = [(_anchor_datetime(entry.date), entry.raw) for entry in daily]

    start = now.replace(minute=0, second=0, microsecond=0) + timedelta(hours=1)
    points: list[ForecastPoint] = []
    for lead in range(horizon_hours):
        moment = start + timedelta(hours=lead)
        aqi = max(1, _round_half_up(_interpolated_raw(moment, anchors)))
        band = _band_for(moment.date(), daily)
        points.append(
            ForecastPoint(
                timestamp=moment,
                aqi=aqi,
                confidence=band.confidence,
                lower_bound=min(band.lower_bound, aqi),
                upper_bound=max(band.upper_bound, aqi),
                derived=True,
            )
        )

    return ForecastResponse(
        city=city.name,
        city_id=city.id,
        station=station.name,
        station_id=station.id,
        horizon_hours=horizon_hours,
        generated_at=now,
        model=snapshot.model,
        source="model-snapshot",
        simulated=snapshot.simulated,
        origin_date=snapshot.origin_date,
        model_generated_at=snapshot.generated_at,
        stale=stale,
        daily=daily,
        points=points,
    )
