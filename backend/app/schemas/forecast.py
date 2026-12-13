import datetime as dt
from typing import Literal

from pydantic import Field

from .base import ApiModel


class DailyForecastPoint(ApiModel):
    date: dt.date
    horizon: int
    aqi: int
    raw: float
    category: str
    confidence: int
    lower_bound: int
    upper_bound: int


class ForecastPoint(ApiModel):
    timestamp: dt.datetime
    aqi: int = Field(ge=0, le=500)
    confidence: int = Field(ge=0, le=100)
    lower_bound: int = Field(ge=0)
    upper_bound: int = Field(ge=0)
    derived: bool = False


class ForecastResponse(ApiModel):
    city: str
    city_id: str
    station: str
    station_id: str
    horizon_hours: int
    generated_at: dt.datetime
    model: str
    source: Literal["model-snapshot", "synthetic"] = "synthetic"
    simulated: bool = True
    origin_date: dt.date | None = None
    model_generated_at: dt.datetime | None = None
    stale: bool = False
    daily: list[DailyForecastPoint] = Field(default_factory=list)
    points: list[ForecastPoint]


class CityForecastResponse(ApiModel):
    city: str
    city_id: str
    horizon_hours: int
    generated_at: dt.datetime
    simulated: bool = True
    stations: list[ForecastResponse]
