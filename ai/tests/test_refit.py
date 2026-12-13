from __future__ import annotations

import json
from pathlib import Path

import pandas as pd
import pytest
from app.data.model_store import display_value, load_snapshot
from fixtures import final_test_rows, make_grid, minimal_selection, write_workbook

from ispu import refit
from ispu.evaluation import can_publish
from ispu.report import export_forecast, forecast_latest

GENERATED = "2026-12-13T00:00:00+07:00"


def inputs(tmp_path: Path) -> tuple[pd.DataFrame, Path, Path, Path]:
    data = make_grid()
    history = write_workbook(tmp_path / "ISPU.xlsx", data)
    selection = tmp_path / "selection.json"
    selection.write_text(
        json.dumps(minimal_selection(data), ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    raw = tmp_path / "uji_mentah_simulasi.csv"
    final_test_rows(data).to_csv(raw, index=False)
    return data, history, selection, raw


def run(tmp_path: Path, *extra: str) -> tuple[int, Path, Path]:
    _data, history, selection, raw = inputs(tmp_path)
    out = tmp_path / "snapshot.json"
    outputs = tmp_path / "outputs"
    code = refit.main(
        [
            "--history",
            str(history),
            "--selection",
            str(selection),
            "--test-raw",
            str(raw),
            "--out",
            str(out),
            "--outputs",
            str(outputs),
            "--generated-at",
            GENERATED,
            *extra,
        ]
    )
    return code, out, outputs


def test_forecast_latest_returns_fifteen_consistent_rows() -> None:
    data = make_grid()
    selection = minimal_selection(data)
    latest = forecast_latest(data, selection, final_test_rows(data))

    assert len(latest) == 15
    assert latest.simulasi.eq(True).all()
    assert latest.tanggal_asal.nunique() == 1
    assert pd.Timestamp(latest.tanggal_asal.iloc[0]) == data.index.max()

    for row in latest.itertuples():
        expected = pd.Timestamp(row.tanggal_asal) + pd.Timedelta(days=row.horizon)
        assert pd.Timestamp(row.tanggal_target) == expected
        assert display_value(row.prediksi_mentah) == (row.ispu, row.kategori)


def test_can_publish_rejects_incomplete_test() -> None:
    data = make_grid()
    assert can_publish(final_test_rows(data), "regression") is True
    assert can_publish(final_test_rows(data).iloc[:-10], "regression") is False


def test_export_forecast_is_atomic(tmp_path: Path) -> None:
    data = make_grid()
    latest = forecast_latest(data, minimal_selection(data), final_test_rows(data))
    path = tmp_path / "prediksi_ispu_simulasi.csv"
    export_forecast(latest, path)
    before = path.read_bytes()

    with pytest.raises(ValueError):
        export_forecast(latest.iloc[:-1], path)

    assert path.read_bytes() == before
    assert list(tmp_path.glob("*.tmp")) == []


def test_refit_writes_csvs_and_valid_snapshot(tmp_path: Path) -> None:
    data, _, _, _ = inputs(tmp_path)
    code, out, outputs = run(tmp_path)

    assert code == 0
    assert out.exists()
    assert (outputs / "prediksi_ispu_simulasi.csv").exists()
    assert (outputs / "evaluasi_simulasi.csv").exists()

    snapshot = load_snapshot(out)
    assert snapshot.configuration == "regression"
    assert snapshot.origin_date == data.index.max().date()
    assert snapshot.metrics.validation_mae == 12.0
    assert snapshot.metrics.validation_rmse == 15.0
    assert len(snapshot.stations) == 5

    predictions = pd.read_csv(outputs / "prediksi_ispu_simulasi.csv")
    assert len(predictions) == 15
    assert set(predictions.horizon) == {1, 2, 3}


def test_refit_dry_run_writes_nothing(tmp_path: Path) -> None:
    code, out, outputs = run(tmp_path, "--dry-run")

    assert code == 0
    assert not out.exists()
    assert not outputs.exists()


def test_refit_publish_failure_exits_two(tmp_path: Path) -> None:
    data, history, selection, _ = inputs(tmp_path)
    truncated = tmp_path / "truncated.csv"
    final_test_rows(data).iloc[:-10].to_csv(truncated, index=False)
    out = tmp_path / "snapshot.json"

    code = refit.main(
        [
            "--history",
            str(history),
            "--selection",
            str(selection),
            "--test-raw",
            str(truncated),
            "--out",
            str(out),
            "--outputs",
            str(tmp_path / "outputs"),
        ]
    )

    assert code == 2
    assert not out.exists()
    assert not (tmp_path / "outputs").exists()


def test_refit_runs_test_backtest_when_raw_missing(tmp_path: Path) -> None:
    _, history, selection, _ = inputs(tmp_path)
    out = tmp_path / "snapshot.json"

    code = refit.main(
        [
            "--history",
            str(history),
            "--selection",
            str(selection),
            "--out",
            str(out),
            "--outputs",
            str(tmp_path / "outputs"),
            "--generated-at",
            GENERATED,
        ]
    )

    assert code == 0
    assert load_snapshot(out).stations


def test_strict_versions_rejects_mismatch(tmp_path: Path) -> None:
    _data, history, selection, raw = inputs(tmp_path)
    payload = json.loads(selection.read_text(encoding="utf-8"))
    payload["package_versions"] = {"numpy": "0.0.1"}
    selection.write_text(json.dumps(payload), encoding="utf-8")

    code = refit.main(
        [
            "--history",
            str(history),
            "--selection",
            str(selection),
            "--test-raw",
            str(raw),
            "--out",
            str(tmp_path / "snapshot.json"),
            "--outputs",
            str(tmp_path / "outputs"),
            "--strict-versions",
        ]
    )

    assert code == 1
