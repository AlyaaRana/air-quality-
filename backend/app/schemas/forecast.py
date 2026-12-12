from datetime import datetime

from pydantic import Field

from .base import ApiModel


class ForecastPoint(ApiModel):
    timestamp: datetime
    aqi: int = Field(ge=0, le=500)
    confidence: int = Field(ge=0, le=100)
    lower_bound: int = Field(ge=0)
    upper_bound: int = Field(ge=0)


class ForecastResponse(ApiModel):
    city: str
    station: str
    horizon_hours: int
    generated_at: datetime
    model: str
    points: list[ForecastPoint]
