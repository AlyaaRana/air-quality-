from __future__ import annotations

import datetime as dt
from typing import Literal

from pydantic import Field

from .base import ApiModel

ModelSource = Literal["model-snapshot"]


class MetricPair(ApiModel):
    mae: float
    rmse: float


class ModelMetrics(ApiModel):
    validation: MetricPair
    test: MetricPair
    naive_test_mae: float
    improvement_mae: float
    improvement_percent: float


class PeriodOut(ApiModel):
    start: dt.date
    end: dt.date


class ModelSummary(ApiModel):
    city: str
    available: bool
    reason: str | None = None
    source: ModelSource | None = None
    simulated: bool | None = None
    stale: bool = False
    model: str | None = None
    configuration: str | None = None
    family: str | None = None
    origin_date: dt.date | None = None
    generated_at: dt.datetime | None = None
    periods: dict[str, PeriodOut] | None = None
    horizons: list[int] = Field(default_factory=list)
    station_count: int = 0
    metrics: ModelMetrics | None = None


class OverallAccuracy(ApiModel):
    test_mae: float
    test_rmse: float
    naive_test_mae: float
    improvement_percent: float


class HorizonAccuracy(ApiModel):
    horizon: int
    mae: float
    rmse: float


class RegionAccuracy(ApiModel):
    station_id: str
    region: str
    mae: list[float]


class ModelAccuracy(ApiModel):
    city: str
    available: bool
    reason: str | None = None
    source: ModelSource | None = None
    simulated: bool | None = None
    stale: bool = False
    horizon_hours: int
    overall: OverallAccuracy | None = None
    by_horizon: list[HorizonAccuracy] = Field(default_factory=list)
    by_region: list[RegionAccuracy] = Field(default_factory=list)
    series_available: bool = False


class CoefficientValue(ApiModel):
    name: str
    value: float


class RegionFeatures(ApiModel):
    station_id: str
    region: str
    intercept: float
    coefficients: list[CoefficientValue]


class ModelFeatures(ApiModel):
    city: str
    available: bool
    reason: str | None = None
    source: ModelSource | None = None
    simulated: bool | None = None
    stale: bool = False
    horizon_hours: int
    feature_names: list[str] = Field(default_factory=list)
    by_region: list[RegionFeatures] = Field(default_factory=list)
