"""Offline refit: history workbook + locked selection -> predictions, metrics, snapshot.

Run from ``ai/``::

    python -m ispu.refit \
        --history data/ISPU.xlsx \
        --selection outputs/selection.json \
        --test-raw outputs/uji_mentah_simulasi.csv \
        --out ../backend/app/data/model_snapshot/snapshot.json

The command never reselects a winner: ``selection.json`` is authoritative and is
rejected when data through the validation end changes (``load_selection``). The
normalized snapshot is produced by ``backend/scripts/import_model_snapshot.py``
so the CSV-import path and this refit path share one conversion.
"""

from __future__ import annotations

import argparse
import json
import os
import sys
import tempfile
from datetime import datetime
from importlib.metadata import PackageNotFoundError, version
from pathlib import Path
from zoneinfo import ZoneInfo

import pandas as pd

from ispu.backtest import backtest
from ispu.data import read_daily
from ispu.evaluation import can_publish, load_selection, score
from ispu.report import export_forecast, forecast_latest, latest_coefficients

JAKARTA = ZoneInfo("Asia/Jakarta")
AI_ROOT = Path(__file__).resolve().parents[1]
REPO_ROOT = AI_ROOT.parent
BACKEND_ROOT = REPO_ROOT / "backend"
CHECKED_PACKAGES = ("numpy", "pandas", "scikit-learn", "statsmodels")


class PublishError(RuntimeError):
    """The locked winner cannot be published from the supplied test raw."""


def _installed(name: str) -> str | None:
    try:
        return version(name)
    except PackageNotFoundError:
        return None


def version_mismatches(selection: dict) -> list[str]:
    """Compare the prediction-relevant packages with the versions in the lock."""
    recorded = selection.get("package_versions") or {}
    mismatches = []
    for name in CHECKED_PACKAGES:
        expected = recorded.get(name)
        actual = _installed(name)
        if expected and actual and expected != actual:
            mismatches.append(f"{name}: kunci {expected} != terpasang {actual}")
    return mismatches


def _backend_importer():
    if str(BACKEND_ROOT) not in sys.path:
        sys.path.insert(0, str(BACKEND_ROOT))
    from scripts.import_model_snapshot import build_snapshot, write_snapshot

    return build_snapshot, write_snapshot


def _test_rows(path: Path | None, data: pd.DataFrame, winner: str) -> pd.DataFrame:
    if path is None:
        test = backtest(data, ["naive", winner], "test")
    else:
        test = pd.read_csv(path, low_memory=False)
        if test.empty or not test.split.eq("test").all():
            raise ValueError("uji_mentah_simulasi.csv harus berisi partisi test")
    if not can_publish(test, winner):
        raise PublishError("Uji akhir pemenang tidak lengkap; prediksi tidak diterbitkan")
    return test


def _generated_at(value: str | None) -> datetime:
    if value is None:
        return datetime.now(JAKARTA).replace(microsecond=0)
    moment = datetime.fromisoformat(value)
    if moment.tzinfo is None:
        raise ValueError("--generated-at harus memiliki zona waktu")
    return moment


def _write_csv(frame: pd.DataFrame, path: Path) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    descriptor, name = tempfile.mkstemp(prefix=f"{path.name}.", suffix=".tmp", dir=path.parent)
    os.close(descriptor)
    temp = Path(name)
    try:
        frame.to_csv(temp, index=False, date_format="%Y-%m-%d")
        os.replace(temp, path)
    except Exception:
        temp.unlink(missing_ok=True)
        raise


def _write_json(payload: dict, path: Path) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    descriptor, name = tempfile.mkstemp(prefix=f"{path.name}.", suffix=".tmp", dir=path.parent)
    os.close(descriptor)
    temp = Path(name)
    try:
        with temp.open("w", encoding="utf-8") as file:
            json.dump(payload, file, ensure_ascii=False, indent=2, allow_nan=False)
            file.write("\n")
            file.flush()
            os.fsync(file.fileno())
        os.replace(temp, path)
    except Exception:
        temp.unlink(missing_ok=True)
        raise


def _print_summary(latest: pd.DataFrame, metrics: pd.DataFrame, winner: str) -> None:
    origin = pd.Timestamp(latest.tanggal_asal.iloc[0]).date()
    print(f"origin: {origin}")
    print(f"winner: {winner}")
    for horizon in (1, 2, 3):
        cells = metrics[metrics.key.eq(winner) & metrics.horizon.eq(horizon) & metrics.valid.fillna(False)]
        print(f"h{horizon}: mae={cells.mae.mean():.6f} rmse={cells.rmse.mean():.6f} cells={len(cells)}")


def run(args: argparse.Namespace) -> None:
    data = read_daily(args.history)
    selection = load_selection(args.selection, data)
    winner = selection.get("winner")
    if not isinstance(winner, str) or not winner:
        raise ValueError("selection.json tidak memiliki pemenang (winner)")

    mismatches = version_mismatches(selection)
    if mismatches:
        message = "versi paket berbeda dari selection.json: " + "; ".join(mismatches)
        if args.strict_versions:
            raise ValueError(message)
        print(f"warning: {message}", file=sys.stderr)

    test = _test_rows(args.test_raw, data, winner)
    latest = forecast_latest(data, selection, test)
    metrics = score(test)

    if args.dry_run:
        _print_summary(latest, metrics, winner)
        print("dry run: tidak ada berkas yang ditulis")
        return

    outputs = Path(args.outputs)
    predictions_path = outputs / "prediksi_ispu_simulasi.csv"
    evaluation_path = outputs / "evaluasi_simulasi.csv"
    export_forecast(latest, predictions_path)
    _write_csv(metrics, evaluation_path)

    coefficients = latest_coefficients(data, selection)
    coefficients_path = outputs / "koefisien_simulasi.json"
    if coefficients is not None:
        _write_json(coefficients, coefficients_path)

    build_snapshot, write_snapshot = _backend_importer()
    payload = build_snapshot(
        predictions_path,
        evaluation_path,
        Path(args.selection),
        generated_at=_generated_at(args.generated_at),
        features_json=coefficients,
    )
    write_snapshot(payload, Path(args.out))

    _print_summary(latest, metrics, winner)
    print(f"predictions: {predictions_path}")
    print(f"evaluation:  {evaluation_path}")
    if coefficients is not None:
        print(f"coefficients: {coefficients_path}")
    print(f"snapshot:    {args.out}")


def _parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description="Refit model ISPU terkunci dan tulis snapshot backend secara atomik."
    )
    parser.add_argument("--history", required=True, type=Path, help="Workbook Excel sheet 'Data ISPU'")
    parser.add_argument("--selection", required=True, type=Path, help="selection.json terkunci")
    parser.add_argument("--test-raw", type=Path, default=None, help="uji_mentah_simulasi.csv")
    parser.add_argument("--out", required=True, type=Path, help="Snapshot backend tujuan")
    parser.add_argument("--outputs", type=Path, default=AI_ROOT / "outputs")
    parser.add_argument("--generated-at", default=None, help="ISO 8601 dengan zona waktu")
    parser.add_argument("--dry-run", action="store_true")
    parser.add_argument("--strict-versions", action="store_true")
    return parser


def main(argv: list[str] | None = None) -> int:
    args = _parser().parse_args(argv)
    try:
        run(args)
    except PublishError as exc:
        print(f"error: {exc}", file=sys.stderr)
        return 2
    except (ValueError, RuntimeError, OSError) as exc:
        print(f"error: {exc}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
