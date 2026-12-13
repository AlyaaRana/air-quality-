"""Load and validate the AI model snapshot served by the forecast API.

The snapshot is produced offline (see ``ai/AQI.ipynb`` and Phase B of the
integration plan) and is deliberately JSON-only so the API runtime never needs
numpy/pandas/statsmodels/scikit-learn.
"""

from __future__ import annotations

import hashlib
import json
import math
from dataclasses import dataclass
from datetime import date, datetime, timedelta
from decimal import ROUND_HALF_UP, Decimal
from functools import lru_cache
from pathlib import Path
from typing import Any

SNAPSHOT_PATH = Path(__file__).with_name("model_snapshot") / "snapshot.json"

REGION_STATION_IDS: dict[str, str] = {
    "Simpang Lima": "simpang-lima",
    "Tembalang": "tembalang",
    "BSB": "bsb",
    "Ngaliyan": "ngaliyan",
    "Banyumanik": "banyumanik",
}

HORIZONS = (1, 2, 3)
EXPECTED_CONFIGURATION = "regression"


class ModelSnapshotError(ValueError):
    """Raised when the model snapshot is missing, unreadable, or inconsistent."""


@dataclass(frozen=True)
class Prediction:
    horizon: int
    target_date: date
    raw: float
    ispu: int
    category: str


@dataclass(frozen=True)
class StationModel:
    station_id: str
    region: str
    predictions: tuple[Prediction, ...]

    def for_days(self, days: int) -> tuple[Prediction, ...]:
        return tuple(prediction for prediction in self.predictions if prediction.horizon <= days)


@dataclass(frozen=True)
class SnapshotMetrics:
    validation_mae: float
    validation_rmse: float
    test_mae: float
    test_rmse: float
    naive_test_mae: float
    per_horizon_rmse: dict[int, float]
    per_region_mae: dict[str, tuple[float, ...]]


@dataclass(frozen=True)
class ModelSnapshot:
    model: str
    configuration: str
    family: str
    simulated: bool
    origin_date: date
    generated_at: datetime
    source: str
    metrics: SnapshotMetrics
    stations: dict[str, StationModel]
    path: Path
    fingerprint: str

    def has_station(self, station_id: str) -> bool:
        return station_id in self.stations

    def station(self, station_id: str) -> StationModel | None:
        return self.stations.get(station_id)

    def daily_for(self, station_id: str, days: int) -> tuple[Prediction, ...]:
        if days not in HORIZONS:
            raise ValueError(f"days harus salah satu dari {HORIZONS}")
        station = self.stations.get(station_id)
        if station is None:
            return ()
        return station.for_days(days)


def category_for(ispu: int) -> str:
    if ispu <= 50:
        return "Baik"
    if ispu <= 100:
        return "Sedang"
    if ispu <= 200:
        return "Tidak Sehat"
    if ispu <= 300:
        return "Sangat Tidak Sehat"
    return "Berbahaya"


def display_value(raw: float) -> tuple[int, str]:
    """Round half up, clamp to at least 1, and derive the ISPU category."""
    rounded = max(1, int(Decimal(str(raw)).to_integral_value(rounding=ROUND_HALF_UP)))
    return rounded, category_for(rounded)


def _require(condition: bool, message: str) -> None:
    if not condition:
        raise ModelSnapshotError(message)


def _string(value: Any, field: str) -> str:
    _require(isinstance(value, str) and bool(value.strip()), f"{field} harus string tidak kosong")
    return value


def _integer(value: Any, field: str) -> int:
    _require(isinstance(value, int) and not isinstance(value, bool), f"{field} harus bilangan bulat")
    return value


def _number(value: Any, field: str) -> float:
    _require(
        isinstance(value, (int, float)) and not isinstance(value, bool),
        f"{field} harus angka",
    )
    number = float(value)
    _require(math.isfinite(number), f"{field} harus angka hingga")
    return number


def _calendar_date(value: Any, field: str) -> date:
    _require(isinstance(value, str), f"{field} harus string tanggal YYYY-MM-DD")
    try:
        parsed = date.fromisoformat(value)
    except ValueError as exc:
        raise ModelSnapshotError(f"{field} bukan tanggal YYYY-MM-DD: {value!r}") from exc
    _require(parsed.isoformat() == value, f"{field} harus format YYYY-MM-DD: {value!r}")
    return parsed


def _timestamp(value: Any, field: str) -> datetime:
    _require(isinstance(value, str), f"{field} harus string ISO 8601")
    try:
        parsed = datetime.fromisoformat(value)
    except ValueError as exc:
        raise ModelSnapshotError(f"{field} bukan ISO 8601: {value!r}") from exc
    _require(parsed.tzinfo is not None, f"{field} harus memiliki zona waktu")
    return parsed


def _metrics(payload: Any) -> SnapshotMetrics:
    _require(isinstance(payload, dict), "metrics harus objek")

    def aggregate(name: str) -> tuple[float, float]:
        item = payload.get(name)
        _require(isinstance(item, dict), f"metrics.{name} harus objek")
        return (
            _number(item.get("mae"), f"metrics.{name}.mae"),
            _number(item.get("rmse"), f"metrics.{name}.rmse"),
        )

    validation_mae, validation_rmse = aggregate("validation")
    test_mae, test_rmse = aggregate("test")
    naive_test_mae = _number(payload.get("naiveTestMae"), "metrics.naiveTestMae")

    per_horizon = payload.get("perHorizonRmse")
    _require(isinstance(per_horizon, dict), "metrics.perHorizonRmse harus objek")
    per_horizon_rmse = {
        horizon: _number(per_horizon.get(str(horizon)), f"metrics.perHorizonRmse.{horizon}")
        for horizon in HORIZONS
    }

    per_region = payload.get("perRegionMae")
    _require(isinstance(per_region, dict), "metrics.perRegionMae harus objek")
    per_region_mae: dict[str, tuple[float, ...]] = {}
    for region in REGION_STATION_IDS:
        values = per_region.get(region)
        _require(
            isinstance(values, list) and len(values) == len(HORIZONS),
            f"metrics.perRegionMae.{region} harus berisi {len(HORIZONS)} angka",
        )
        per_region_mae[region] = tuple(
            _number(value, f"metrics.perRegionMae.{region}[{index}]") for index, value in enumerate(values)
        )

    return SnapshotMetrics(
        validation_mae=validation_mae,
        validation_rmse=validation_rmse,
        test_mae=test_mae,
        test_rmse=test_rmse,
        naive_test_mae=naive_test_mae,
        per_horizon_rmse=per_horizon_rmse,
        per_region_mae=per_region_mae,
    )


def _stations(payload: Any, origin_date: date) -> dict[str, StationModel]:
    _require(isinstance(payload, dict), "stations harus objek")
    expected_ids = set(REGION_STATION_IDS.values())
    _require(
        set(payload) == expected_ids,
        f"stations harus berisi tepat {sorted(expected_ids)}",
    )

    stations: dict[str, StationModel] = {}
    for station_id, raw_station in payload.items():
        _require(isinstance(raw_station, dict), f"stations.{station_id} harus objek")
        region = _string(raw_station.get("region"), f"stations.{station_id}.region")
        _require(
            REGION_STATION_IDS.get(region) == station_id,
            f"stations.{station_id}.region tidak cocok: {region!r}",
        )

        entries = raw_station.get("predictions")
        _require(
            isinstance(entries, list) and len(entries) == len(HORIZONS),
            f"stations.{station_id}.predictions harus berisi {len(HORIZONS)} baris",
        )

        predictions: list[Prediction] = []
        seen_horizons: set[int] = set()
        for index, entry in enumerate(entries):
            field = f"stations.{station_id}.predictions[{index}]"
            _require(isinstance(entry, dict), f"{field} harus objek")

            horizon = _integer(entry.get("horizon"), f"{field}.horizon")
            _require(horizon in HORIZONS, f"{field}.horizon harus salah satu dari {HORIZONS}")
            _require(horizon not in seen_horizons, f"{field}.horizon duplikat: {horizon}")
            seen_horizons.add(horizon)

            target_date = _calendar_date(entry.get("targetDate"), f"{field}.targetDate")
            expected_target = origin_date + timedelta(days=horizon)
            _require(
                target_date == expected_target,
                f"{field}.targetDate harus {expected_target}, bukan {target_date}",
            )

            raw = _number(entry.get("raw"), f"{field}.raw")
            ispu = _integer(entry.get("ispu"), f"{field}.ispu")
            category = _string(entry.get("category"), f"{field}.category")
            expected_ispu, expected_category = display_value(raw)
            _require(ispu == expected_ispu, f"{field}.ispu harus {expected_ispu}, bukan {ispu}")
            _require(
                category == expected_category,
                f"{field}.category harus {expected_category!r}, bukan {category!r}",
            )

            predictions.append(
                Prediction(
                    horizon=horizon,
                    target_date=target_date,
                    raw=raw,
                    ispu=ispu,
                    category=category,
                )
            )

        _require(
            seen_horizons == set(HORIZONS),
            f"stations.{station_id}.predictions harus mencakup horizon {HORIZONS}",
        )
        predictions.sort(key=lambda prediction: prediction.horizon)
        stations[station_id] = StationModel(
            station_id=station_id,
            region=region,
            predictions=tuple(predictions),
        )

    return stations


def load_snapshot(path: Path | str = SNAPSHOT_PATH) -> ModelSnapshot:
    """Read and fully validate a snapshot file."""
    snapshot_path = Path(path)
    try:
        raw_text = snapshot_path.read_text(encoding="utf-8")
    except FileNotFoundError as exc:
        raise ModelSnapshotError(f"Snapshot model tidak ditemukan: {snapshot_path}") from exc

    try:
        payload = json.loads(raw_text)
    except json.JSONDecodeError as exc:
        raise ModelSnapshotError(f"Snapshot model bukan JSON valid: {exc}") from exc

    _require(isinstance(payload, dict), "Snapshot harus berupa objek JSON")

    model = _string(payload.get("model"), "model")
    configuration = _string(payload.get("configuration"), "configuration")
    _require(
        configuration == EXPECTED_CONFIGURATION,
        f"configuration harus {EXPECTED_CONFIGURATION!r}, bukan {configuration!r}",
    )
    family = _string(payload.get("family"), "family")
    _require(payload.get("simulated") is True, "simulated harus true")
    origin_date = _calendar_date(payload.get("originDate"), "originDate")
    generated_at = _timestamp(payload.get("generatedAt"), "generatedAt")
    source = _string(payload.get("source"), "source")
    metrics = _metrics(payload.get("metrics"))
    stations = _stations(payload.get("stations"), origin_date)

    return ModelSnapshot(
        model=model,
        configuration=configuration,
        family=family,
        simulated=True,
        origin_date=origin_date,
        generated_at=generated_at,
        source=source,
        metrics=metrics,
        stations=stations,
        path=snapshot_path,
        fingerprint=hashlib.sha256(raw_text.encode("utf-8")).hexdigest()[:12],
    )


@lru_cache(maxsize=4)
def _load_cached(path: str, mtime_ns: int, size: int) -> ModelSnapshot:
    return load_snapshot(path)


def get_snapshot(path: Path | str = SNAPSHOT_PATH) -> ModelSnapshot:
    """Return the cached snapshot, reloading when the file changes."""
    snapshot_path = Path(path)
    try:
        stat = snapshot_path.stat()
    except FileNotFoundError as exc:
        raise ModelSnapshotError(f"Snapshot model tidak ditemukan: {snapshot_path}") from exc
    return _load_cached(str(snapshot_path.resolve()), stat.st_mtime_ns, stat.st_size)
