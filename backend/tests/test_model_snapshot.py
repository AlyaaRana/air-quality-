import csv
import json
import os
from pathlib import Path

import pytest

from app.data import model_store
from app.data.model_store import (
    REGION_STATION_IDS,
    SNAPSHOT_PATH,
    ModelSnapshotError,
    display_value,
    load_snapshot,
)

FEATURE_NAMES = [
    "lag_0",
    "lag_1",
    "lag_2",
    "same_weekday",
    "rolling_7",
    "weekday_1",
    "weekday_2",
    "weekday_3",
    "weekday_4",
    "weekday_5",
    "weekday_6",
]


def _feature_block() -> dict:
    return {
        "configuration": "regression",
        "featureNames": list(FEATURE_NAMES),
        "byRegion": {
            region: {
                str(horizon): {
                    "intercept": 1.5,
                    "coefficients": [float(index) for index in range(len(FEATURE_NAMES))],
                }
                for horizon in (1, 2, 3)
            }
            for region in REGION_STATION_IDS
        },
    }


@pytest.fixture()
def payload() -> dict:
    return json.loads(SNAPSHOT_PATH.read_text(encoding="utf-8"))


def _write(tmp_path: Path, data: dict) -> Path:
    path = tmp_path / "snapshot.json"
    path.write_text(json.dumps(data), encoding="utf-8")
    return path


def _first_prediction(data: dict) -> dict:
    station = next(iter(data["stations"].values()))
    return station["predictions"][0]


def test_loads_committed_snapshot():
    snapshot = load_snapshot()

    assert snapshot.model == "ols-regression-v1"
    assert snapshot.configuration == "regression"
    assert snapshot.family == "Regresi linear"
    assert snapshot.simulated is True
    assert snapshot.origin_date.isoformat() == "2026-12-10"
    assert len(snapshot.stations) == 5
    assert all(len(station.predictions) == 3 for station in snapshot.stations.values())
    assert snapshot.metrics.per_horizon_rmse == {
        1: 16.694312,
        2: 19.286612,
        3: 20.36689,
    }
    assert snapshot.metrics.per_region_mae["Simpang Lima"] == (
        13.035262,
        14.59406,
        15.393011,
    )


def test_seed_snapshot_has_no_optional_blocks():
    snapshot = load_snapshot()

    assert snapshot.periods is None
    assert snapshot.features is None


def test_loads_optional_periods_and_features(tmp_path, payload):
    payload["periods"] = {
        "train": {"start": "2023-01-01", "end": "2024-12-31"},
        "validation": {"start": "2025-01-01", "end": "2025-12-31"},
        "test": {"start": "2026-01-01", "end": "2026-12-10"},
    }
    payload["features"] = _feature_block()

    snapshot = load_snapshot(_write(tmp_path, payload))

    assert snapshot.periods is not None
    assert snapshot.periods["train"].start.isoformat() == "2023-01-01"
    assert snapshot.periods["test"].end.isoformat() == "2026-12-10"
    assert snapshot.features is not None
    assert snapshot.features.feature_names == tuple(FEATURE_NAMES)
    row = snapshot.features.by_region["Simpang Lima"][2]
    assert row.intercept == 1.5
    assert row.coefficients == tuple(float(index) for index in range(len(FEATURE_NAMES)))


@pytest.mark.parametrize(
    ("mutate", "message"),
    [
        (lambda block: block["featureNames"].append("lag_0"), "duplikat"),
        (lambda block: block["byRegion"].pop("BSB"), "tepat"),
        (lambda block: block["byRegion"]["BSB"].pop("3"), "horizon"),
        (lambda block: block["byRegion"]["BSB"]["3"].update(coefficients=[1.0]), "harus berisi 11"),
        (lambda block: block["byRegion"]["BSB"]["3"].update(intercept=float("nan")), "hingga"),
        (lambda block: block["byRegion"]["BSB"]["3"].update(coefficients=["x"] * 11), "harus angka"),
        (lambda block: block.update(configuration="arima_101"), "configuration"),
    ],
)
def test_rejects_malformed_features(tmp_path, payload, mutate, message):
    block = _feature_block()
    mutate(block)
    payload["features"] = block

    with pytest.raises(ModelSnapshotError, match=message):
        load_snapshot(_write(tmp_path, payload))


@pytest.mark.parametrize(
    ("mutate", "message"),
    [
        (
            lambda periods: periods.update({"extra": {"start": "2026-01-01", "end": "2026-01-02"}}),
            "tidak dikenal",
        ),
        (lambda periods: periods["train"].update(start="2025-01-01"), "tidak boleh setelah"),
        (lambda periods: periods["train"].update(start="01-01-2023"), "YYYY-MM-DD"),
        (lambda periods: periods["train"].update(end=None), "YYYY-MM-DD"),
    ],
)
def test_rejects_malformed_periods(tmp_path, payload, mutate, message):
    periods = {
        "train": {"start": "2023-01-01", "end": "2024-12-31"},
        "validation": {"start": "2025-01-01", "end": "2025-12-31"},
        "test": {"start": "2026-01-01", "end": "2026-12-10"},
    }
    mutate(periods)
    payload["periods"] = periods

    with pytest.raises(ModelSnapshotError, match=message):
        load_snapshot(_write(tmp_path, payload))


def test_daily_for_filters_horizons():
    snapshot = load_snapshot()

    assert [prediction.horizon for prediction in snapshot.daily_for("simpang-lima", 2)] == [1, 2]
    assert snapshot.daily_for("unknown", 2) == ()
    with pytest.raises(ValueError):
        snapshot.daily_for("simpang-lima", 4)


@pytest.mark.parametrize(
    ("raw", "expected_ispu", "expected_category"),
    [
        (0.4, 1, "Baik"),
        (50.4, 50, "Baik"),
        (50.5, 51, "Sedang"),
        (100.4, 100, "Sedang"),
        (100.5, 101, "Tidak Sehat"),
        (200.5, 201, "Sangat Tidak Sehat"),
        (300.5, 301, "Berbahaya"),
    ],
)
def test_display_value_rounds_half_up(raw, expected_ispu, expected_category):
    assert display_value(raw) == (expected_ispu, expected_category)


def test_rejects_missing_horizon(tmp_path, payload):
    first = payload["stations"]["simpang-lima"]
    first["predictions"].pop()

    with pytest.raises(ModelSnapshotError, match="predictions harus berisi 3 baris"):
        load_snapshot(_write(tmp_path, payload))


def test_rejects_duplicate_horizon(tmp_path, payload):
    predictions = payload["stations"]["simpang-lima"]["predictions"]
    predictions[1]["horizon"] = 1

    with pytest.raises(ModelSnapshotError, match="horizon duplikat"):
        load_snapshot(_write(tmp_path, payload))


def test_rejects_wrong_target_date(tmp_path, payload):
    _first_prediction(payload)["targetDate"] = "2026-12-12"

    with pytest.raises(ModelSnapshotError, match="targetDate harus 2026-12-11"):
        load_snapshot(_write(tmp_path, payload))


def test_rejects_mismatched_ispu(tmp_path, payload):
    _first_prediction(payload)["ispu"] = 100

    with pytest.raises(ModelSnapshotError, match="ispu harus 101"):
        load_snapshot(_write(tmp_path, payload))


def test_rejects_mismatched_category(tmp_path, payload):
    _first_prediction(payload)["category"] = "Sedang"

    with pytest.raises(ModelSnapshotError, match="category harus 'Tidak Sehat'"):
        load_snapshot(_write(tmp_path, payload))


def test_rejects_non_finite_raw(tmp_path, payload):
    _first_prediction(payload)["raw"] = float("nan")

    with pytest.raises(ModelSnapshotError, match="raw harus angka hingga"):
        load_snapshot(_write(tmp_path, payload))


def test_rejects_nonsimulated_snapshot(tmp_path, payload):
    payload["simulated"] = False

    with pytest.raises(ModelSnapshotError, match="simulated harus true"):
        load_snapshot(_write(tmp_path, payload))


def test_rejects_unknown_configuration(tmp_path, payload):
    payload["configuration"] = "arima_101"

    with pytest.raises(ModelSnapshotError, match="configuration harus 'regression'"):
        load_snapshot(_write(tmp_path, payload))


def test_rejects_unknown_station(tmp_path, payload):
    payload["stations"]["pantai-marina"] = payload["stations"].pop("simpang-lima")

    with pytest.raises(ModelSnapshotError, match="stations harus berisi tepat"):
        load_snapshot(_write(tmp_path, payload))


def test_rejects_region_station_mismatch(tmp_path, payload):
    payload["stations"]["simpang-lima"]["region"] = "Tembalang"

    with pytest.raises(ModelSnapshotError, match="region tidak cocok"):
        load_snapshot(_write(tmp_path, payload))


def test_rejects_incomplete_metrics(tmp_path, payload):
    del payload["metrics"]["perRegionMae"]["BSB"]

    with pytest.raises(ModelSnapshotError, match="perRegionMae.BSB"):
        load_snapshot(_write(tmp_path, payload))


def test_missing_file_raises(tmp_path):
    with pytest.raises(ModelSnapshotError, match="tidak ditemukan"):
        load_snapshot(tmp_path / "missing.json")


def test_get_snapshot_reloads_when_file_changes(tmp_path, payload):
    path = _write(tmp_path, payload)
    first = model_store.get_snapshot(path)
    assert first.family == "Regresi linear"

    payload["family"] = "Regresi linear (diperbarui)"
    _write(tmp_path, payload)
    os.utime(path, None)
    second = model_store.get_snapshot(path)
    assert second.family == "Regresi linear (diperbarui)"


def test_fingerprint_is_stable_and_content_sensitive(tmp_path, payload):
    path = _write(tmp_path, payload)
    first = load_snapshot(path).fingerprint
    second = load_snapshot(path).fingerprint

    assert first == second
    assert len(first) == 12

    payload["family"] = "Regresi linear (berubah)"
    changed = load_snapshot(_write(tmp_path, payload)).fingerprint
    assert changed != first


SEED_CSV = Path(__file__).resolve().parents[2] / "ai" / "outputs" / "prediksi_ispu_simulasi.csv"


@pytest.mark.skipif(not SEED_CSV.exists(), reason="seed CSV tidak tersedia")
def test_seed_csv_matches_snapshot():
    snapshot = load_snapshot()
    by_region = {station.region: station for station in snapshot.stations.values()}

    with SEED_CSV.open(encoding="utf-8", newline="") as handle:
        rows = list(csv.DictReader(handle))

    assert len(rows) == 15
    for row in rows:
        station = by_region[row["daerah"]]
        prediction = next(
            prediction for prediction in station.predictions if prediction.horizon == int(row["horizon"])
        )
        assert prediction.target_date.isoformat() == row["tanggal_target"]
        assert prediction.raw == pytest.approx(float(row["prediksi_mentah"]))
        assert prediction.ispu == int(row["ispu"])
        assert prediction.category == row["kategori"]
