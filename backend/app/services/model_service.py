"""Model insight endpoints backed by the frozen snapshot.

These services never fall back to synthetic data: a non-model city or a broken
snapshot is reported explicitly with ``available: false`` (or ``503`` when
``MODEL_STRICT`` is enabled).
"""

from __future__ import annotations

import logging
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

from ..core.errors import InvalidRequestError, ModelUnavailableError
from ..data import catalog
from ..data.model_store import (
    HORIZONS,
    REGION_STATION_IDS,
    ModelSnapshot,
    ModelSnapshotError,
    get_snapshot,
    resolve_snapshot_path,
    snapshot_is_stale,
)
from ..schemas.model import (
    CoefficientValue,
    HorizonAccuracy,
    MetricPair,
    ModelAccuracy,
    ModelFeatures,
    ModelMetrics,
    ModelSummary,
    OverallAccuracy,
    PeriodOut,
    RegionAccuracy,
    RegionFeatures,
)
from .forecast_service import MODEL_CITY_ID, SUPPORTED_HORIZONS

logger = logging.getLogger(__name__)

JAKARTA = ZoneInfo("Asia/Jakarta")

REASON_CITY = "city_not_model_backed"
REASON_SNAPSHOT = "snapshot_unavailable"
REASON_COEFFICIENTS = "coefficients_not_exported"


def _now(value: datetime | None) -> datetime:
    return (value or datetime.now(JAKARTA)).astimezone(JAKARTA).replace(microsecond=0)


def _round6(value: float) -> float:
    return round(value, 6)


def _improvement_percent(naive: float, test: float) -> float:
    if naive == 0:
        return 0.0
    return round(100 * (naive - test) / naive, 2)


class ModelService:
    def __init__(
        self,
        *,
        snapshot_path: str | Path | None = None,
        strict: bool = False,
        stale_grace_days: int = 0,
    ) -> None:
        self._snapshot_path = resolve_snapshot_path(snapshot_path)
        self._strict = strict
        self._stale_grace_days = max(0, int(stale_grace_days))

    def summary(self, city_query: str, *, now: datetime | None = None) -> ModelSummary:
        city = catalog.get_city(city_query)
        moment = _now(now)
        if city.id != MODEL_CITY_ID:
            return ModelSummary(city=city.name, available=False, reason=REASON_CITY)

        snapshot = self._snapshot()
        if snapshot is None:
            return ModelSummary(city=city.name, available=False, reason=REASON_SNAPSHOT)

        metrics = snapshot.metrics
        periods = None
        if snapshot.periods is not None:
            periods = {
                name: PeriodOut(start=value.start, end=value.end) for name, value in snapshot.periods.items()
            }
        return ModelSummary(
            city=city.name,
            available=True,
            source="model-snapshot",
            simulated=snapshot.simulated,
            stale=self._is_stale(snapshot, moment),
            model=snapshot.model,
            configuration=snapshot.configuration,
            family=snapshot.family,
            origin_date=snapshot.origin_date,
            generated_at=snapshot.generated_at,
            periods=periods,
            horizons=list(HORIZONS),
            station_count=len(snapshot.stations),
            metrics=ModelMetrics(
                validation=MetricPair(mae=metrics.validation_mae, rmse=metrics.validation_rmse),
                test=MetricPair(mae=metrics.test_mae, rmse=metrics.test_rmse),
                naive_test_mae=metrics.naive_test_mae,
                improvement_mae=_round6(metrics.naive_test_mae - metrics.test_mae),
                improvement_percent=_improvement_percent(
                    metrics.naive_test_mae,
                    metrics.test_mae,
                ),
            ),
        )

    def accuracy(
        self,
        city_query: str,
        horizon_hours: int,
        *,
        now: datetime | None = None,
    ) -> ModelAccuracy:
        horizon = self._horizon(horizon_hours)
        city = catalog.get_city(city_query)
        moment = _now(now)
        if city.id != MODEL_CITY_ID:
            return ModelAccuracy(
                city=city.name,
                available=False,
                reason=REASON_CITY,
                horizon_hours=horizon,
            )

        snapshot = self._snapshot()
        if snapshot is None:
            return ModelAccuracy(
                city=city.name,
                available=False,
                reason=REASON_SNAPSHOT,
                horizon_hours=horizon,
            )

        metrics = snapshot.metrics
        by_horizon = [
            HorizonAccuracy(
                horizon=h,
                mae=_round6(
                    sum(metrics.per_region_mae[region][h - 1] for region in REGION_STATION_IDS)
                    / len(REGION_STATION_IDS)
                ),
                rmse=_round6(metrics.per_horizon_rmse[h]),
            )
            for h in HORIZONS
        ]
        by_region = [
            RegionAccuracy(
                station_id=station_id,
                region=region,
                mae=[_round6(value) for value in metrics.per_region_mae[region]],
            )
            for region, station_id in REGION_STATION_IDS.items()
        ]
        return ModelAccuracy(
            city=city.name,
            available=True,
            source="model-snapshot",
            simulated=snapshot.simulated,
            stale=self._is_stale(snapshot, moment),
            horizon_hours=horizon,
            overall=OverallAccuracy(
                test_mae=metrics.test_mae,
                test_rmse=metrics.test_rmse,
                naive_test_mae=metrics.naive_test_mae,
                improvement_percent=_improvement_percent(
                    metrics.naive_test_mae,
                    metrics.test_mae,
                ),
            ),
            by_horizon=by_horizon,
            by_region=by_region,
            series_available=False,
        )

    def features(
        self,
        city_query: str,
        horizon_hours: int,
        *,
        now: datetime | None = None,
    ) -> ModelFeatures:
        horizon = self._horizon(horizon_hours)
        city = catalog.get_city(city_query)
        moment = _now(now)
        if city.id != MODEL_CITY_ID:
            return ModelFeatures(
                city=city.name,
                available=False,
                reason=REASON_CITY,
                horizon_hours=horizon,
            )

        snapshot = self._snapshot()
        if snapshot is None:
            return ModelFeatures(
                city=city.name,
                available=False,
                reason=REASON_SNAPSHOT,
                horizon_hours=horizon,
            )
        if snapshot.features is None:
            return ModelFeatures(
                city=city.name,
                available=False,
                reason=REASON_COEFFICIENTS,
                horizon_hours=horizon,
            )

        table = snapshot.features
        snapshot_horizon = horizon // 24
        by_region = []
        for region, station_id in REGION_STATION_IDS.items():
            row = table.by_region[region][snapshot_horizon]
            by_region.append(
                RegionFeatures(
                    station_id=station_id,
                    region=region,
                    intercept=row.intercept,
                    coefficients=[
                        CoefficientValue(name=name, value=value)
                        for name, value in zip(table.feature_names, row.coefficients)
                    ],
                )
            )
        return ModelFeatures(
            city=city.name,
            available=True,
            source="model-snapshot",
            simulated=snapshot.simulated,
            stale=self._is_stale(snapshot, moment),
            horizon_hours=horizon,
            feature_names=list(table.feature_names),
            by_region=by_region,
        )

    def _horizon(self, horizon_hours: int) -> int:
        if horizon_hours not in SUPPORTED_HORIZONS:
            supported = ", ".join(str(horizon) for horizon in SUPPORTED_HORIZONS)
            raise InvalidRequestError(
                f"horizonHours harus salah satu dari {supported}.",
                code="INVALID_HORIZON",
            )
        return horizon_hours

    def _snapshot(self) -> ModelSnapshot | None:
        try:
            return get_snapshot(self._snapshot_path)
        except ModelSnapshotError:
            logger.warning("Snapshot model tidak dapat dimuat untuk insight.", exc_info=True)
            if self._strict:
                raise ModelUnavailableError() from None
            return None

    def _is_stale(self, snapshot: ModelSnapshot, moment: datetime) -> bool:
        return snapshot_is_stale(snapshot, moment, self._stale_grace_days)
