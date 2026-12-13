"""Convert AI notebook exports into the normalized backend model snapshot.

This module is deliberately stdlib-only: it runs inside the backend environment,
which never installs pandas/scikit-learn. The AI refit CLI imports ``build_snapshot``
and ``write_snapshot`` so both refresh paths share one conversion implementation.

Inputs (notebook format, produced by ``ai/AQI.ipynb``):

- ``prediksi_ispu_simulasi.csv`` — 15 rows, 5 regions x 3 horizons.
- ``evaluasi_simulasi.csv`` — per split/key/region/horizon metrics.
- ``selection.json`` — the locked validation decision.

The previous snapshot is never modified on failure: the new payload is written to
a temporary file, fully validated by ``app.data.model_store``, then atomically
replaced.
"""

from __future__ import annotations

import argparse
import csv
import hashlib
import json
import math
import os
import sys
import tempfile
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from typing import Any

from app.data.model_store import (
    REGION_STATION_IDS,
    ModelSnapshotError,
    display_value,
    load_snapshot,
)

PREDICTION_COLUMNS = (
    "simulasi",
    "daerah",
    "tanggal_asal",
    "tanggal_target",
    "horizon",
    "metode",
    "konfigurasi",
    "prediksi_mentah",
    "ispu",
    "kategori",
)
EVALUATION_COLUMNS = ("split", "key", "valid", "daerah", "horizon", "mae", "rmse")
HORIZONS = (1, 2, 3)
SPLITS = ("validation", "test")
SUPPORTED_WINNERS = ("regression",)
MODEL_IDS = {"regression": "ols-regression-v1"}
REGRESSION_FEATURE_NAMES = (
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
)
PERIOD_KEYS = ("train", "validation", "test")
JAKARTA = timezone(timedelta(hours=7))
TRUTHY = {"true", "1", "yes", "y", "t"}
METRIC_PRECISION = 6
# Allowed disagreement between the evaluation CSV and the lock's summary means.
LOCK_TOLERANCE = 1e-5


class SnapshotImportError(ValueError):
    """Raised when an export is missing, malformed, or inconsistent."""


def _read_csv(path: Path, required: tuple[str, ...]) -> tuple[tuple[str, ...], list[dict[str, str]]]:
    try:
        with path.open("r", encoding="utf-8-sig", newline="") as file:
            reader = csv.DictReader(file)
            header = tuple(reader.fieldnames or ())
            missing = set(required) - set(header)
            if missing:
                raise SnapshotImportError(f"{path.name}: kolom wajib hilang: {sorted(missing)}")
            rows = list(reader)
    except FileNotFoundError as exc:
        raise SnapshotImportError(f"Berkas tidak ditemukan: {path}") from exc
    return header, rows


def _sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as file:
        for chunk in iter(lambda: file.read(65536), b""):
            digest.update(chunk)
    return digest.hexdigest()


def _parse_date(value: Any, field: str) -> date:
    text = str(value or "").strip()
    try:
        parsed = date.fromisoformat(text)
    except ValueError as exc:
        raise SnapshotImportError(f"{field} bukan tanggal YYYY-MM-DD: {text!r}") from exc
    if parsed.isoformat() != text:
        raise SnapshotImportError(f"{field} harus format YYYY-MM-DD: {text!r}")
    return parsed


def _parse_float(value: Any, field: str, *, minimum: float | None = None) -> float:
    text = str(value or "").strip()
    if not text:
        raise SnapshotImportError(f"{field} kosong")
    try:
        number = float(text)
    except ValueError as exc:
        raise SnapshotImportError(f"{field} bukan angka: {text!r}") from exc
    if not math.isfinite(number):
        raise SnapshotImportError(f"{field} harus angka hingga: {text!r}")
    if minimum is not None and number < minimum:
        raise SnapshotImportError(f"{field} tidak boleh kurang dari {minimum}: {text!r}")
    return number


def _number(value: Any, field: str) -> float:
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        raise SnapshotImportError(f"{field} harus angka")
    number = float(value)
    if not math.isfinite(number):
        raise SnapshotImportError(f"{field} harus angka hingga")
    return number


def _parse_int(value: Any, field: str) -> int:
    text = str(value or "").strip()
    try:
        number = int(text)
    except ValueError as exc:
        raise SnapshotImportError(f"{field} bukan bilangan bulat: {text!r}") from exc
    if str(number) != text:
        raise SnapshotImportError(f"{field} bukan bilangan bulat kanonik: {text!r}")
    return number


def _parse_bool(value: Any, field: str) -> bool:
    text = str(value or "").strip().lower()
    if text in TRUTHY:
        return True
    if text in {"false", "0", "no", "n", "f"}:
        return False
    raise SnapshotImportError(f"{field} bukan boolean: {value!r}")


def _mean(values: list[float]) -> float:
    return round(math.fsum(values) / len(values), METRIC_PRECISION)


def _metric(value: Any, field: str) -> float:
    return round(_parse_float(value, field, minimum=0.0), METRIC_PRECISION)


def _selection(path: Path) -> tuple[str, str, dict[str, Any], dict[str, Any]]:
    try:
        payload = json.loads(path.read_text(encoding="utf-8"))
    except FileNotFoundError as exc:
        raise SnapshotImportError(f"selection.json tidak ditemukan: {path}") from exc
    except json.JSONDecodeError as exc:
        raise SnapshotImportError(f"selection.json bukan JSON valid: {exc}") from exc
    if not isinstance(payload, dict):
        raise SnapshotImportError("selection.json harus berupa objek JSON")

    winner = payload.get("winner")
    if not isinstance(winner, str) or not winner.strip():
        raise SnapshotImportError("selection.json tidak memiliki pemenang (winner)")
    if winner not in SUPPORTED_WINNERS:
        raise SnapshotImportError(
            f"pemenang {winner!r} belum didukung; snapshot hanya menerima {list(SUPPORTED_WINNERS)}"
        )

    configurations = payload.get("configurations")
    if not isinstance(configurations, dict) or not isinstance(configurations.get(winner), dict):
        raise SnapshotImportError(f"selection.json.configurations.{winner} tidak ditemukan")
    block = configurations[winner]
    family = block.get("family")
    if not isinstance(family, str) or not family.strip():
        raise SnapshotImportError(f"selection.json.configurations.{winner}.family kosong")
    return winner, family, block, payload


def _periods(payload: Any) -> dict[str, dict[str, str]] | None:
    if payload is None:
        return None
    if not isinstance(payload, dict):
        raise SnapshotImportError("selection.json.periods harus objek")
    unknown = set(payload) - set(PERIOD_KEYS)
    if unknown:
        raise SnapshotImportError(f"selection.json.periods memiliki kunci tidak dikenal: {sorted(unknown)}")
    periods: dict[str, dict[str, str]] = {}
    for name, value in payload.items():
        field = f"selection.json.periods.{name}"
        if not isinstance(value, dict):
            raise SnapshotImportError(f"{field} harus objek")
        start = _parse_date(value.get("start"), f"{field}.start")
        end = _parse_date(value.get("end"), f"{field}.end")
        if start > end:
            raise SnapshotImportError(f"{field}.start tidak boleh setelah {field}.end")
        periods[name] = {"start": start.isoformat(), "end": end.isoformat()}
    return periods


def _features(payload: Any, winner: str) -> dict[str, Any] | None:
    if payload is None:
        return None
    if not isinstance(payload, dict):
        raise SnapshotImportError("koefisien harus objek JSON")
    configuration = payload.get("configuration")
    if configuration is not None and configuration != winner:
        raise SnapshotImportError(
            f"koefisien.configuration {configuration!r} tidak cocok dengan pemenang {winner!r}"
        )
    names = payload.get("featureNames")
    if (
        not isinstance(names, list)
        or not names
        or any(not isinstance(name, str) or not name.strip() for name in names)
        or len(set(names)) != len(names)
    ):
        raise SnapshotImportError("koefisien.featureNames harus daftar nama unik tidak kosong")
    if winner in MODEL_IDS and tuple(names) != REGRESSION_FEATURE_NAMES:
        raise SnapshotImportError(f"koefisien.featureNames harus tepat {list(REGRESSION_FEATURE_NAMES)}")
    regions = payload.get("byRegion")
    if not isinstance(regions, dict):
        raise SnapshotImportError("koefisien.byRegion harus objek")
    if set(regions) != set(REGION_STATION_IDS):
        raise SnapshotImportError(f"koefisien.byRegion harus berisi tepat {sorted(REGION_STATION_IDS)}")
    normalized: dict[str, dict[str, dict[str, Any]]] = {}
    for region in REGION_STATION_IDS:
        entries = regions[region]
        if not isinstance(entries, dict):
            raise SnapshotImportError(f"koefisien.byRegion.{region} harus objek")
        if set(entries) != {str(horizon) for horizon in HORIZONS}:
            raise SnapshotImportError(
                f"koefisien.byRegion.{region} harus berisi horizon {[str(h) for h in HORIZONS]}"
            )
        normalized[region] = {}
        for horizon in HORIZONS:
            field = f"koefisien.byRegion.{region}.{horizon}"
            entry = entries[str(horizon)]
            if not isinstance(entry, dict):
                raise SnapshotImportError(f"{field} harus objek")
            intercept = _number(entry.get("intercept"), f"{field}.intercept")
            values = entry.get("coefficients")
            if not isinstance(values, list) or len(values) != len(names):
                raise SnapshotImportError(f"{field}.coefficients harus berisi {len(names)} angka")
            coefficients = [
                _number(value, f"{field}.coefficients[{index}]") for index, value in enumerate(values)
            ]
            normalized[region][str(horizon)] = {
                "intercept": intercept,
                "coefficients": coefficients,
            }
    return {"featureNames": list(names), "byRegion": normalized}


def _predictions(path: Path, winner: str) -> tuple[date, dict[str, Any]]:
    header, rows = _read_csv(path, PREDICTION_COLUMNS)
    if header != PREDICTION_COLUMNS:
        raise SnapshotImportError(
            f"{path.name}: header harus tepat {list(PREDICTION_COLUMNS)}, bukan {list(header)}"
        )
    if len(rows) != len(REGION_STATION_IDS) * len(HORIZONS):
        raise SnapshotImportError(f"{path.name}: harus berisi 15 baris, bukan {len(rows)}")

    origins: set[date] = set()
    configurations: set[str] = set()
    methods: set[str] = set()
    entries: dict[str, list[dict[str, Any]]] = {region: [] for region in REGION_STATION_IDS}
    seen: set[tuple[str, int]] = set()

    for index, row in enumerate(rows, start=2):
        field = f"{path.name}:{index}"
        if not _parse_bool(row.get("simulasi"), f"{field}.simulasi"):
            raise SnapshotImportError(f"{field}.simulasi harus true")

        region = str(row.get("daerah") or "").strip()
        if region not in REGION_STATION_IDS:
            raise SnapshotImportError(f"{field}.daerah tidak dikenal: {region!r}")

        origin = _parse_date(row.get("tanggal_asal"), f"{field}.tanggal_asal")
        target = _parse_date(row.get("tanggal_target"), f"{field}.tanggal_target")
        horizon = _parse_int(row.get("horizon"), f"{field}.horizon")
        if horizon not in HORIZONS:
            raise SnapshotImportError(f"{field}.horizon harus salah satu dari {HORIZONS}")
        expected_target = origin + timedelta(days=horizon)
        if target != expected_target:
            raise SnapshotImportError(f"{field}.tanggal_target harus {expected_target}, bukan {target}")

        configuration = str(row.get("konfigurasi") or "").strip()
        method = str(row.get("metode") or "").strip()
        if not configuration or not method:
            raise SnapshotImportError(f"{field}.konfigurasi/metode kosong")
        if configuration != winner:
            raise SnapshotImportError(
                f"{field}.konfigurasi {configuration!r} tidak cocok dengan pemenang {winner!r}"
            )

        raw = _parse_float(row.get("prediksi_mentah"), f"{field}.prediksi_mentah")
        ispu = _parse_int(row.get("ispu"), f"{field}.ispu")
        category = str(row.get("kategori") or "").strip()
        expected_ispu, expected_category = display_value(raw)
        if ispu != expected_ispu:
            raise SnapshotImportError(f"{field}.ispu harus {expected_ispu}, bukan {ispu}")
        if category != expected_category:
            raise SnapshotImportError(f"{field}.kategori harus {expected_category!r}, bukan {category!r}")

        key = (region, horizon)
        if key in seen:
            raise SnapshotImportError(f"{path.name}: duplikat {region} horizon {horizon}")
        seen.add(key)

        origins.add(origin)
        configurations.add(configuration)
        methods.add(method)
        entries[region].append(
            {
                "horizon": horizon,
                "targetDate": target.isoformat(),
                "raw": raw,
                "ispu": ispu,
                "category": category,
            }
        )

    if len(origins) != 1:
        raise SnapshotImportError(f"{path.name}: tanggal_asal harus tunggal, bukan {len(origins)}")
    if len(configurations) != 1 or len(methods) != 1:
        raise SnapshotImportError(f"{path.name}: konfigurasi dan metode harus tunggal")
    expected_keys = {(region, h) for region in REGION_STATION_IDS for h in HORIZONS}
    if seen != expected_keys:
        missing = sorted(expected_keys - seen)
        raise SnapshotImportError(f"{path.name}: pasangan daerah/horizon hilang: {missing}")

    stations = {
        REGION_STATION_IDS[region]: {
            "region": region,
            "predictions": sorted(entries[region], key=lambda item: item["horizon"]),
        }
        for region in REGION_STATION_IDS
    }
    return origins.pop(), stations


def _evaluation(path: Path, winner: str) -> dict[tuple[str, str, str, int], tuple[float, float]]:
    header, rows = _read_csv(path, EVALUATION_COLUMNS)
    if "simulasi" not in header:
        raise SnapshotImportError(f"{path.name}: kolom 'simulasi' hilang")

    cells: dict[tuple[str, str, str, int], tuple[float, float]] = {}
    for index, row in enumerate(rows, start=2):
        field = f"{path.name}:{index}"
        key = str(row.get("key") or "").strip()
        if key not in (winner, "naive"):
            continue
        if not _parse_bool(row.get("valid"), f"{field}.valid"):
            continue

        split = str(row.get("split") or "").strip()
        if split not in SPLITS:
            raise SnapshotImportError(f"{field}.split tidak dikenal: {split!r}")
        if key == "naive" and split != "test":
            continue

        region = str(row.get("daerah") or "").strip()
        if region not in REGION_STATION_IDS:
            raise SnapshotImportError(f"{field}.daerah tidak dikenal: {region!r}")
        horizon = _parse_int(row.get("horizon"), f"{field}.horizon")
        if horizon not in HORIZONS:
            raise SnapshotImportError(f"{field}.horizon harus salah satu dari {HORIZONS}")

        cell_key = (split, key, region, horizon)
        if cell_key in cells:
            raise SnapshotImportError(f"{path.name}: duplikat {split}/{key}/{region}/h{horizon}")
        cells[cell_key] = (
            _metric(row.get("mae"), f"{field}.mae"),
            _metric(row.get("rmse"), f"{field}.rmse"),
        )
    return cells


def _require_cells(
    cells: dict[tuple[str, str, str, int], tuple[float, float]],
    split: str,
    key: str,
) -> dict[tuple[str, int], tuple[float, float]]:
    selected = {
        (region, horizon): value
        for (cell_split, cell_key, region, horizon), value in cells.items()
        if cell_split == split and cell_key == key
    }
    if len(selected) != len(REGION_STATION_IDS) * len(HORIZONS):
        raise SnapshotImportError(f"evaluasi {split}/{key} harus berisi 15 sel, bukan {len(selected)}")
    return selected


def _metrics(
    cells: dict[tuple[str, str, str, int], tuple[float, float]],
    winner: str,
    configuration: dict[str, Any],
) -> dict[str, Any]:
    test = _require_cells(cells, "test", winner)
    naive = _require_cells(cells, "test", "naive")

    validation = {
        (region, horizon): value
        for (split, key, region, horizon), value in cells.items()
        if split == "validation" and key == winner
    }
    lock_mae = configuration.get("mae")
    lock_rmse = configuration.get("rmse")
    if validation:
        if len(validation) != len(REGION_STATION_IDS) * len(HORIZONS):
            raise SnapshotImportError(
                f"evaluasi validation/{winner} harus berisi 15 sel, bukan {len(validation)}"
            )
        validation_mae = _mean([value[0] for value in validation.values()])
        validation_rmse = _mean([value[1] for value in validation.values()])
        if lock_mae is not None and lock_rmse is not None:
            expected_mae = _metric(lock_mae, "selection.configurations.mae")
            expected_rmse = _metric(lock_rmse, "selection.configurations.rmse")
            if (
                abs(validation_mae - expected_mae) > LOCK_TOLERANCE
                or abs(validation_rmse - expected_rmse) > LOCK_TOLERANCE
            ):
                raise SnapshotImportError(
                    "metrik validasi tidak cocok dengan selection.json: "
                    f"csv {validation_mae}/{validation_rmse} vs lock {expected_mae}/{expected_rmse}"
                )
    else:
        if lock_mae is None or lock_rmse is None:
            raise SnapshotImportError(
                "evaluasi tidak memuat metrik validasi dan selection.json tidak menyimpannya"
            )
        validation_mae = _metric(lock_mae, "selection.configurations.mae")
        validation_rmse = _metric(lock_rmse, "selection.configurations.rmse")

    per_horizon = {
        str(horizon): _mean([test[(region, horizon)][1] for region in REGION_STATION_IDS])
        for horizon in HORIZONS
    }
    per_region = {
        region: [test[(region, horizon)][0] for horizon in HORIZONS] for region in REGION_STATION_IDS
    }

    return {
        "validation": {"mae": validation_mae, "rmse": validation_rmse},
        "test": {
            "mae": _mean([value[0] for value in test.values()]),
            "rmse": _mean([value[1] for value in test.values()]),
        },
        "naiveTestMae": _mean([value[0] for value in naive.values()]),
        "perHorizonRmse": per_horizon,
        "perRegionMae": per_region,
    }


def _generated_at(value: datetime | None) -> str:
    moment = value or datetime.now(JAKARTA).replace(microsecond=0)
    if moment.tzinfo is None:
        raise SnapshotImportError("generatedAt harus memiliki zona waktu")
    return moment.isoformat()


def _source(predictions: Path, evaluation: Path, selection: Path, winner: str) -> str:
    parts = [f"{path.name}#{_sha256(path)[:12]}" for path in (predictions, evaluation, selection)]
    return f"import:{';'.join(parts)};winner={winner}"


def build_snapshot(
    predictions_csv: Path,
    evaluation_csv: Path,
    selection_json: Path,
    *,
    generated_at: datetime | None = None,
    features_json: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """Validate notebook exports and return a normalized snapshot payload."""
    predictions_csv = Path(predictions_csv)
    evaluation_csv = Path(evaluation_csv)
    selection_json = Path(selection_json)

    winner, family, configuration, selection_payload = _selection(selection_json)
    origin, stations = _predictions(predictions_csv, winner)
    cells = _evaluation(evaluation_csv, winner)
    metrics = _metrics(cells, winner, configuration)
    periods = _periods(selection_payload.get("periods"))
    features = _features(features_json, winner)

    payload: dict[str, Any] = {
        "model": MODEL_IDS.get(winner, f"{winner}-v1"),
        "configuration": winner,
        "family": family,
        "simulated": True,
        "originDate": origin.isoformat(),
        "generatedAt": _generated_at(generated_at),
        "source": _source(predictions_csv, evaluation_csv, selection_json, winner),
        "metrics": metrics,
        "stations": stations,
    }
    if periods is not None:
        payload["periods"] = periods
    if features is not None:
        payload["features"] = features
    return payload


def write_snapshot(payload: dict[str, Any], out_path: Path) -> None:
    """Validate a payload against the loader, then replace the snapshot atomically."""
    out_path = Path(out_path)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    descriptor, temp_name = tempfile.mkstemp(prefix=f"{out_path.name}.", suffix=".tmp", dir=out_path.parent)
    temp_path = Path(temp_name)
    try:
        with os.fdopen(descriptor, "w", encoding="utf-8") as file:
            json.dump(payload, file, ensure_ascii=False, indent=2)
            file.write("\n")
            file.flush()
            os.fsync(file.fileno())
        loaded = load_snapshot(temp_path)
        if (
            loaded.model != payload["model"]
            or loaded.configuration != payload["configuration"]
            or loaded.origin_date.isoformat() != payload["originDate"]
            or len(loaded.stations) != len(payload["stations"])
        ):
            raise SnapshotImportError("snapshot hasil validasi tidak cocok dengan payload")
        os.replace(temp_path, out_path)
    except Exception:
        temp_path.unlink(missing_ok=True)
        raise


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="Bangun snapshot model dari ekspor notebook (prediksi + evaluasi + selection)."
    )
    parser.add_argument("--predictions", required=True, type=Path)
    parser.add_argument("--evaluation", required=True, type=Path)
    parser.add_argument("--selection", required=True, type=Path)
    parser.add_argument("--out", required=True, type=Path)
    parser.add_argument("--generated-at", default=None, help="ISO 8601 dengan zona waktu")
    parser.add_argument("--features", type=Path, default=None, help="koefisien_simulasi.json")
    args = parser.parse_args(argv)

    moment = None
    if args.generated_at:
        try:
            moment = datetime.fromisoformat(args.generated_at)
        except ValueError:
            print(f"error: --generated-at bukan ISO 8601: {args.generated_at!r}", file=sys.stderr)
            return 1

    features = None
    if args.features:
        try:
            features = json.loads(args.features.read_text(encoding="utf-8"))
        except FileNotFoundError:
            print(f"error: berkas koefisien tidak ditemukan: {args.features}", file=sys.stderr)
            return 1
        except json.JSONDecodeError as exc:
            print(f"error: koefisien bukan JSON valid: {exc}", file=sys.stderr)
            return 1

    try:
        payload = build_snapshot(
            args.predictions,
            args.evaluation,
            args.selection,
            generated_at=moment,
            features_json=features,
        )
        write_snapshot(payload, args.out)
    except (SnapshotImportError, ModelSnapshotError, OSError, ValueError) as exc:
        print(f"error: {exc}", file=sys.stderr)
        return 1

    loaded = load_snapshot(args.out)
    print(f"snapshot:   {args.out}")
    print(f"model:      {loaded.model} ({loaded.family})")
    print(f"origin:     {loaded.origin_date}")
    print(f"generated:  {loaded.generated_at.isoformat()}")
    print(f"fingerprint: {loaded.fingerprint}")
    print(f"test MAE:   {loaded.metrics.test_mae}")
    print(f"naive MAE:  {loaded.metrics.naive_test_mae}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
