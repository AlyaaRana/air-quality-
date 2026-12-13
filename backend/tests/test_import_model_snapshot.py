from __future__ import annotations

import csv
import json
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

import pytest

from app.data.model_store import REGION_STATION_IDS, ModelSnapshotError
from scripts import check_snapshot
from scripts import import_model_snapshot as importer

ROOT = Path(__file__).resolve().parents[2]
BACKEND = Path(__file__).resolve().parents[1]
SEED_PREDICTIONS = ROOT / "ai" / "outputs" / "prediksi_ispu_simulasi.csv"
SEED_SNAPSHOT = BACKEND / "app" / "data" / "model_snapshot" / "snapshot.json"
SEED = json.loads(SEED_SNAPSHOT.read_text(encoding="utf-8"))

# Expected values are read from the committed snapshot so a real refit only needs
# to replace both artifacts, not edit these tests.
REGION_MAE = SEED["metrics"]["perRegionMae"]
HORIZON_RMSE = {int(horizon): value for horizon, value in SEED["metrics"]["perHorizonRmse"].items()}
VALIDATION_MAE = SEED["metrics"]["validation"]["mae"]
VALIDATION_RMSE = SEED["metrics"]["validation"]["rmse"]
NAIVE_MAE = SEED["metrics"]["naiveTestMae"]
GENERATED = datetime(2026, 12, 13, 0, 0, tzinfo=timezone(timedelta(hours=7)))
LAST_TARGET = max(
    prediction["targetDate"] for station in SEED["stations"].values() for prediction in station["predictions"]
)

EVALUATION_FIELDS = [
    "split",
    "key",
    "family",
    "daerah",
    "horizon",
    "period_start",
    "period_end",
    "n_expected",
    "n",
    "valid",
    "alasan",
    "mae",
    "rmse",
    "category_error_rate",
    "actual_events",
    "missed_events",
    "detection_rate",
    "simulasi",
]


def prediction_rows() -> list[dict[str, str]]:
    with SEED_PREDICTIONS.open("r", encoding="utf-8", newline="") as file:
        return list(csv.DictReader(file))


def write_predictions(path: Path, rows: list[dict[str, str]], fields: list[str] | None = None) -> Path:
    with path.open("w", encoding="utf-8", newline="") as file:
        writer = csv.DictWriter(file, fieldnames=fields or list(importer.PREDICTION_COLUMNS))
        writer.writeheader()
        writer.writerows(rows)
    return path


def evaluation_rows(*, include_validation: bool = True) -> list[dict[str, str]]:
    rows: list[dict[str, str]] = []
    for region in REGION_STATION_IDS:
        for horizon in (1, 2, 3):
            rows.append(
                _evaluation_row(
                    "test",
                    "regression",
                    region,
                    horizon,
                    REGION_MAE[region][horizon - 1],
                    HORIZON_RMSE[horizon],
                )
            )
            rows.append(_evaluation_row("test", "naive", region, horizon, NAIVE_MAE, 21.0))
            if include_validation:
                rows.append(
                    _evaluation_row(
                        "validation",
                        "regression",
                        region,
                        horizon,
                        VALIDATION_MAE,
                        VALIDATION_RMSE,
                    )
                )
    return rows


def _evaluation_row(
    split: str, key: str, region: str, horizon: int, mae: float, rmse: float
) -> dict[str, str]:
    return {
        "split": split,
        "key": key,
        "family": "Regresi linear" if key == "regression" else "Naïve",
        "daerah": region,
        "horizon": str(horizon),
        "period_start": "2025-01-01",
        "period_end": "2025-12-31",
        "n_expected": "52",
        "n": "52",
        "valid": "True",
        "alasan": "",
        "mae": str(mae),
        "rmse": str(rmse),
        "category_error_rate": "0.1",
        "actual_events": "0",
        "missed_events": "0",
        "detection_rate": "",
        "simulasi": "True",
    }


def write_evaluation(path: Path, rows: list[dict[str, str]]) -> Path:
    with path.open("w", encoding="utf-8", newline="") as file:
        writer = csv.DictWriter(file, fieldnames=EVALUATION_FIELDS)
        writer.writeheader()
        writer.writerows(rows)
    return path


def selection_payload(**configuration: object) -> dict[str, object]:
    block = {
        "family": "Regresi linear",
        "valid": True,
        "alasan": "",
        "mae": VALIDATION_MAE,
        "rmse": VALIDATION_RMSE,
    }
    block.update(configuration)
    return {
        "winner": "regression",
        "representatives": {"Regresi linear": "regression"},
        "configurations": {"regression": block},
        "missing_families": {},
        "periods": {
            "train": {"start": "2023-01-01", "end": "2024-12-31"},
            "validation": {"start": "2025-01-01", "end": "2025-12-31"},
            "test": {"start": "2026-01-01", "end": "2026-12-10"},
        },
        "data_identity": {"algorithm": "sha256", "sha256": "0" * 64},
        "simulasi": True,
    }


def write_selection(path: Path, payload: dict[str, object]) -> Path:
    path.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return path


FEATURE_NAMES = list(importer.REGRESSION_FEATURE_NAMES)


def feature_payload() -> dict[str, object]:
    return {
        "configuration": "regression",
        "featureNames": list(FEATURE_NAMES),
        "byRegion": {
            region: {
                str(horizon): {
                    "intercept": 1.0,
                    "coefficients": [float(index) for index in range(len(FEATURE_NAMES))],
                }
                for horizon in (1, 2, 3)
            }
            for region in REGION_STATION_IDS
        },
    }


def build(
    tmp_path: Path,
    *,
    predictions: list[dict[str, str]] | None = None,
    prediction_fields: list[str] | None = None,
    evaluation: list[dict[str, str]] | None = None,
    selection: dict[str, object] | None = None,
    generated_at: datetime | None = GENERATED,
    features: dict[str, object] | None = None,
) -> dict[str, object]:
    pred_path = write_predictions(
        tmp_path / "prediksi_ispu_simulasi.csv",
        predictions if predictions is not None else prediction_rows(),
        prediction_fields,
    )
    eval_path = write_evaluation(
        tmp_path / "evaluasi_simulasi.csv",
        evaluation if evaluation is not None else evaluation_rows(),
    )
    sel_path = write_selection(tmp_path / "selection.json", selection or selection_payload())
    return importer.build_snapshot(
        pred_path,
        eval_path,
        sel_path,
        generated_at=generated_at,
        features_json=features,
    )


def test_builds_snapshot_matching_seed_artifact(tmp_path: Path) -> None:
    payload = build(tmp_path)
    seed = json.loads(SEED_SNAPSHOT.read_text(encoding="utf-8"))

    assert payload["stations"] == seed["stations"]
    assert payload["metrics"] == seed["metrics"]
    assert payload["model"] == seed["model"]
    assert payload["configuration"] == "regression"
    assert payload["family"] == seed["family"]
    assert payload["simulated"] is True
    assert payload["originDate"] == seed["originDate"]
    assert payload["generatedAt"] == "2026-12-13T00:00:00+07:00"
    assert payload["source"].startswith("import:prediksi_ispu_simulasi.csv#")
    assert "winner=regression" in payload["source"]
    assert len(payload["stations"]) == 5


def test_build_includes_periods_and_features(tmp_path: Path) -> None:
    payload = build(tmp_path, features=feature_payload())

    assert payload["periods"] == selection_payload()["periods"]
    assert payload["features"] == {
        "featureNames": FEATURE_NAMES,
        "byRegion": feature_payload()["byRegion"],
    }


def test_build_without_features_still_includes_periods(tmp_path: Path) -> None:
    payload = build(tmp_path)

    assert payload["periods"] == selection_payload()["periods"]
    assert "features" not in payload


@pytest.mark.parametrize(
    ("mutate", "message"),
    [
        (lambda block: block.update(configuration="ses"), "tidak cocok"),
        (lambda block: block["featureNames"].pop(), "harus tepat"),
        (lambda block: block["featureNames"].__setitem__(1, "lag_0"), "unik"),
        (lambda block: block["byRegion"].pop("BSB"), "tepat"),
        (lambda block: block["byRegion"]["BSB"].pop("3"), "horizon"),
        (
            lambda block: block["byRegion"]["BSB"]["3"].update(coefficients=[1.0]),
            "harus berisi 11 angka",
        ),
        (
            lambda block: block["byRegion"]["BSB"]["3"].update(intercept=float("nan")),
            "hingga",
        ),
        (
            lambda block: block["byRegion"]["BSB"]["3"]["coefficients"].__setitem__(0, "x"),
            "harus angka",
        ),
    ],
)
def test_rejects_malformed_features(tmp_path: Path, mutate, message: str) -> None:
    block = feature_payload()
    mutate(block)

    with pytest.raises(importer.SnapshotImportError, match=message):
        build(tmp_path, features=block)


def test_validation_metrics_fall_back_to_lock(tmp_path: Path) -> None:
    payload = build(tmp_path, evaluation=evaluation_rows(include_validation=False))

    assert payload["metrics"]["validation"] == {
        "mae": VALIDATION_MAE,
        "rmse": VALIDATION_RMSE,
    }


def test_validation_metrics_must_match_lock(tmp_path: Path) -> None:
    with pytest.raises(importer.SnapshotImportError, match="tidak cocok"):
        build(tmp_path, selection=selection_payload(mae=VALIDATION_MAE + 1.0))


def test_missing_validation_metrics_everywhere_rejected(tmp_path: Path) -> None:
    selection = selection_payload()
    selection["configurations"]["regression"]["mae"] = None  # type: ignore[index]
    with pytest.raises(importer.SnapshotImportError, match="tidak menyimpannya"):
        build(tmp_path, evaluation=evaluation_rows(include_validation=False), selection=selection)


@pytest.mark.parametrize(
    ("mutate", "message"),
    [
        (lambda rows: rows.pop(), "15 baris"),
        (lambda rows: rows[0].update(tanggal_target="2026-12-12"), "tanggal_target"),
        (lambda rows: rows[0].update(ispu="999"), "ispu"),
        (lambda rows: rows[0].update(kategori="Baik"), "kategori"),
        (lambda rows: rows[0].update(prediksi_mentah="nan"), "hingga"),
        (lambda rows: rows[0].update(daerah="Kota Lama"), "daerah"),
        (lambda rows: rows[0].update(konfigurasi="ses"), "tidak cocok"),
        (lambda rows: rows[0].update(simulasi="False"), "simulasi"),
        (lambda rows: rows[3].update(daerah="Simpang Lima"), "duplikat"),
    ],
)
def test_rejects_invalid_predictions(tmp_path: Path, mutate, message: str) -> None:
    rows = prediction_rows()
    mutate(rows)
    with pytest.raises(importer.SnapshotImportError, match=message):
        build(tmp_path, predictions=rows)


def test_rejects_wrong_prediction_header(tmp_path: Path) -> None:
    fields = [*importer.PREDICTION_COLUMNS, "extra"]
    with pytest.raises(importer.SnapshotImportError, match="header"):
        build(tmp_path, prediction_fields=fields)


def test_rejects_unsupported_winner(tmp_path: Path) -> None:
    selection = selection_payload()
    selection["winner"] = "ses"
    with pytest.raises(importer.SnapshotImportError, match="belum didukung"):
        build(tmp_path, selection=selection)


def test_rejects_missing_winner(tmp_path: Path) -> None:
    selection = selection_payload()
    selection["winner"] = None
    with pytest.raises(importer.SnapshotImportError, match="pemenang"):
        build(tmp_path, selection=selection)


@pytest.mark.parametrize(
    ("mutate", "message"),
    [
        (lambda rows: rows.pop(0), "15 sel"),
        (lambda rows: rows[0].update(mae="inf"), "hingga"),
        (lambda rows: rows[0].update(mae="-1"), "kurang dari"),
        (lambda rows: rows[0].update(valid="False"), "15 sel"),
        (lambda rows: rows.append(dict(rows[0])), "duplikat"),
    ],
)
def test_rejects_invalid_evaluation(tmp_path: Path, mutate, message: str) -> None:
    rows = evaluation_rows()
    mutate(rows)
    with pytest.raises(importer.SnapshotImportError, match=message):
        build(tmp_path, evaluation=rows)


def test_rejects_missing_naive_cells(tmp_path: Path) -> None:
    rows = [row for row in evaluation_rows() if row["key"] != "naive"]
    with pytest.raises(importer.SnapshotImportError, match="naive"):
        build(tmp_path, evaluation=rows)


def test_write_snapshot_is_atomic_on_failure(tmp_path: Path) -> None:
    out_path = tmp_path / "snapshot.json"
    payload = build(tmp_path)
    importer.write_snapshot(payload, out_path)
    before = out_path.read_bytes()

    broken = json.loads(json.dumps(payload))
    broken["stations"]["simpang-lima"]["predictions"] = []
    with pytest.raises(ModelSnapshotError):
        importer.write_snapshot(broken, out_path)

    assert out_path.read_bytes() == before
    assert list(tmp_path.glob("*.tmp")) == []


def test_cli_writes_snapshot(tmp_path: Path, capsys: pytest.CaptureFixture[str]) -> None:
    out_path = tmp_path / "snapshot.json"
    payload_paths = tmp_path
    build_paths = {
        "predictions": write_predictions(payload_paths / "prediksi_ispu_simulasi.csv", prediction_rows()),
        "evaluation": write_evaluation(payload_paths / "evaluasi_simulasi.csv", evaluation_rows()),
        "selection": write_selection(payload_paths / "selection.json", selection_payload()),
        "out": out_path,
    }
    code = importer.main(
        [
            "--predictions",
            str(build_paths["predictions"]),
            "--evaluation",
            str(build_paths["evaluation"]),
            "--selection",
            str(build_paths["selection"]),
            "--out",
            str(build_paths["out"]),
            "--generated-at",
            "2026-12-13T00:00:00+07:00",
        ]
    )

    assert code == 0
    assert out_path.exists()
    assert "fingerprint" in capsys.readouterr().out


def test_cli_accepts_features_file(tmp_path: Path) -> None:
    out_path = tmp_path / "snapshot.json"
    features_path = tmp_path / "koefisien_simulasi.json"
    features_path.write_text(json.dumps(feature_payload()), encoding="utf-8")

    code = importer.main(
        [
            "--predictions",
            str(write_predictions(tmp_path / "prediksi_ispu_simulasi.csv", prediction_rows())),
            "--evaluation",
            str(write_evaluation(tmp_path / "evaluasi_simulasi.csv", evaluation_rows())),
            "--selection",
            str(write_selection(tmp_path / "selection.json", selection_payload())),
            "--features",
            str(features_path),
            "--out",
            str(out_path),
            "--generated-at",
            "2026-12-13T00:00:00+07:00",
        ]
    )

    assert code == 0
    snapshot = json.loads(out_path.read_text(encoding="utf-8"))
    assert snapshot["features"]["featureNames"] == FEATURE_NAMES


def test_cli_rejects_missing_features_file(tmp_path: Path) -> None:
    code = importer.main(
        [
            "--predictions",
            str(write_predictions(tmp_path / "prediksi_ispu_simulasi.csv", prediction_rows())),
            "--evaluation",
            str(write_evaluation(tmp_path / "evaluasi_simulasi.csv", evaluation_rows())),
            "--selection",
            str(write_selection(tmp_path / "selection.json", selection_payload())),
            "--features",
            str(tmp_path / "missing.json"),
            "--out",
            str(tmp_path / "snapshot.json"),
        ]
    )

    assert code == 1


def test_check_snapshot_exit_codes(tmp_path: Path) -> None:
    fresh = date.fromisoformat(LAST_TARGET)
    stale = fresh + timedelta(days=1)
    assert check_snapshot.main(["--snapshot", str(SEED_SNAPSHOT), "--today", fresh.isoformat()]) == 0
    assert check_snapshot.main(["--snapshot", str(SEED_SNAPSHOT), "--today", stale.isoformat()]) == 1
    assert (
        check_snapshot.main(
            [
                "--snapshot",
                str(SEED_SNAPSHOT),
                "--today",
                stale.isoformat(),
                "--grace-days",
                "1",
            ]
        )
        == 0
    )

    broken = tmp_path / "broken.json"
    broken.write_text("{not json", encoding="utf-8")
    assert check_snapshot.main(["--snapshot", str(broken), "--today", fresh.isoformat()]) == 2
    assert (
        check_snapshot.main(["--snapshot", str(tmp_path / "missing.json"), "--today", fresh.isoformat()]) == 2
    )
