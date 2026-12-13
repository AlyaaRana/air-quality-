"""Complete-calendar scoring, validation-only selection, and decision locking."""

import hashlib
import json
from importlib.metadata import PackageNotFoundError, version
from pathlib import Path

import numpy as np
import pandas as pd

from ispu.backtest import origins
from ispu.data import REGIONS, START_DATE, display_value
from ispu.models import candidates, family

_KEY = ["daerah", "tanggal_asal", "horizon", "tanggal_target"]
_REQUIRED = ["split", "key", *_KEY, "status", "alasan", "aktual", "prediksi_mentah", "simulasi"]
_SCORE_COLUMNS = [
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
_PACKAGES = ("numpy", "pandas", "openpyxl", "statsmodels", "scikit-learn", "matplotlib", "threadpoolctl")


def _period(split):
    days = origins(split)
    return (days[0] + pd.Timedelta(days=1), days[-1] + pd.Timedelta(days=3))


def _calendar(split):
    return pd.MultiIndex.from_tuples(
        [
            (region, date, h, date + pd.Timedelta(days=h))
            for region in REGIONS
            for date in origins(split)
            for h in (1, 2, 3)
        ],
        names=_KEY,
    )


def _inspect(group, expected):
    """Return failures from exact key equality, status, and numeric checks."""
    reasons = []
    actual = pd.MultiIndex.from_frame(group[_KEY])
    missing = expected.difference(actual)
    extra = actual.difference(expected)
    duplicates = actual[actual.duplicated()].unique()
    if len(missing):
        reasons.append(f"kunci hilang ({len(missing)}): {list(missing[:3])}")
    if len(extra):
        reasons.append(f"kunci di luar kalender ({len(extra)}): {list(extra[:3])}")
    if len(duplicates):
        reasons.append(f"kunci ganda ({len(duplicates)}): {list(duplicates[:3])}")
    failed = group.loc[~group.status.eq("ok").fillna(False)]
    if len(failed):
        detail = failed.alasan.dropna().astype(str).unique()
        reasons.append(f"status gagal ({len(failed)}): " + "; ".join(detail))
    for col in ("aktual", "prediksi_mentah"):
        if not np.isfinite(
            pd.to_numeric(group[col], errors="coerce").to_numpy(dtype=float, na_value=np.nan)
        ).all():
            reasons.append(f"{col} tidak hingga")
    if not group.simulasi.eq(True).fillna(False).all():
        reasons.append("penanda simulasi tidak benar")
    return reasons


def _dates(value):
    # Dates from CSVs may be ISO strings; reject time-of-day and timezone.
    if isinstance(value, (int, float, np.number)):
        return pd.NaT
    try:
        day = pd.Timestamp(value)
        if not pd.isna(day) and day.tzinfo is None and day == day.normalize():
            return day
    except (TypeError, ValueError, OverflowError):
        pass
    return pd.NaT


def _metrics(group):
    actual = pd.to_numeric(group.aktual).to_numpy(dtype=float)
    raw = pd.to_numeric(group.prediksi_mentah).to_numpy(dtype=float)
    error = raw - actual
    displayed = [display_value(v) for v in raw]
    actual_categories = [display_value(v)[1] for v in actual]
    events = actual > 100
    missed = events & np.array([v <= 100 for v, _ in displayed])
    event_count = int(events.sum())
    return {
        "mae": float(np.abs(error).mean()),
        "rmse": float(np.sqrt(np.square(error).mean())),
        "category_error_rate": float(np.mean([p[1] != a for p, a in zip(displayed, actual_categories)])),
        "actual_events": event_count,
        "missed_events": int(missed.sum()),
        "detection_rate": 1 - missed.sum() / event_count if event_count else np.nan,
    }


def score(rows: pd.DataFrame) -> pd.DataFrame:
    """Score region/horizon cells; valid identifies a complete configuration.

    Good cells of rejected configurations remain visible for diagnosis but never
    contribute to selection. Invalid cells have unavailable metrics.
    """
    if rows.empty:
        return pd.DataFrame(columns=_SCORE_COLUMNS)
    missing = set(_REQUIRED) - set(rows.columns)
    if missing:
        raise ValueError(f"Kolom evaluasi hilang: {sorted(missing)}")
    if not rows.split.isin(["validation", "test"]).all():
        raise ValueError("Partisi evaluasi tidak dikenal")
    if not rows.key.isin(candidates()).all():
        raise ValueError("Konfigurasi evaluasi tidak dikenal")
    rows = rows.copy()
    for col in ("tanggal_asal", "tanggal_target"):
        rows[col] = rows[col].map(_dates)
    rows["horizon"] = pd.to_numeric(rows.horizon, errors="coerce")
    scores = []
    for (split, key), group in rows.groupby(["split", "key"], sort=False):
        expected = _calendar(split)
        reasons = _inspect(group, expected)
        start, end = _period(split)
        for region in REGIONS:
            for h in (1, 2, 3):
                cell = group[(group.daerah == region) & (group.horizon == h)]
                expected_cell = expected[
                    (expected.get_level_values("daerah") == region)
                    & (expected.get_level_values("horizon") == h)
                ]
                bad_cell = _inspect(cell, expected_cell) if reasons else []
                metrics = {} if bad_cell else _metrics(cell)
                scores.append(
                    {
                        "split": split,
                        "key": key,
                        "family": family(key),
                        "daerah": region,
                        "horizon": h,
                        "period_start": start,
                        "period_end": end,
                        "n_expected": len(expected_cell),
                        "n": len(cell),
                        "valid": not reasons,
                        "alasan": "; ".join(reasons),
                        **metrics,
                        "simulasi": True,
                    }
                )
    return pd.DataFrame(scores, columns=_SCORE_COLUMNS)


def select(validation: pd.DataFrame) -> dict:
    """Rank complete configurations from validation only, using design order."""
    if not validation.empty and not validation.split.eq("validation").all():
        raise ValueError("Pemilihan hanya boleh menggunakan partisi validation")
    scored = score(validation)
    configurations = {}
    representatives = dict.fromkeys(map(family, candidates()))
    order = {key: i for i, key in enumerate(candidates())}
    ranking = []
    for key in candidates():
        group = scored[scored.key == key]
        valid = len(group) == 15 and group.valid.all()
        mae = float(group.mae.mean()) if valid else None
        rmse = float(group.rmse.mean()) if valid else None
        reason = "tidak ada baris validasi" if group.empty else group.alasan.iloc[0]
        configurations[key] = {
            "family": family(key),
            "valid": bool(valid),
            "alasan": reason,
            "mae": mae,
            "rmse": rmse,
        }
        if valid:
            ranking.append((mae, rmse, order[key], key))
    ranking.sort()
    for _, _, _, key in ranking:
        if representatives[family(key)] is None:
            representatives[family(key)] = key
    return {
        "winner": ranking[0][-1] if ranking else None,
        "representatives": representatives,
        "configurations": configurations,
        "missing_families": {
            name: {key: item["alasan"] for key, item in configurations.items() if item["family"] == name}
            for name, representative in representatives.items()
            if representative is None
        },
        "simulasi": True,
    }


def _identity(data):
    """Hash ordered dates and integer ISPU values through end of validation."""
    end = pd.Timestamp("2025-12-31")
    dates = pd.date_range(START_DATE, end)
    subset = data.loc[data.index <= end, list(REGIONS)].sort_index()
    if not subset.index.equals(dates):
        raise ValueError("Data sampai akhir validasi tidak lengkap atau ganda")
    values = subset.to_numpy(dtype=float)
    if not np.isfinite(values).all() or (values <= 0).any() or (values % 1 != 0).any():
        raise ValueError("ISPU validasi bukan bilangan bulat positif")
    canonical = {
        "regions": list(REGIONS),
        "rows": [[day.strftime("%Y-%m-%d"), *map(int, row)] for day, row in zip(dates, values)],
    }
    payload = json.dumps(canonical, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    return {
        "algorithm": "sha256",
        "sha256": hashlib.sha256(payload).hexdigest(),
        "start": str(START_DATE.date()),
        "end": str(end.date()),
        "days": len(dates),
    }


def _package_version(name: str) -> str | None:
    """Record an installed version; optional packages (e.g. matplotlib) may be absent."""
    try:
        return version(name)
    except PackageNotFoundError:
        return None


def lock_selection(validation: pd.DataFrame, data: pd.DataFrame, path="outputs/selection.json") -> dict:
    """Persist the validation decision before any test backtest is run."""
    decision = select(validation)
    decision["periods"] = {
        "train": {"start": "2023-01-01", "end": "2024-12-31"},
        "validation": {"start": "2025-01-01", "end": "2025-12-31"},
        "test": {"start": "2026-01-01", "end": "2026-12-10"},
    }
    decision["package_versions"] = {name: _package_version(name) for name in _PACKAGES}
    decision["data_identity"] = _identity(data)
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    # Do not silently replace a locked decision.
    with path.open("x", encoding="utf-8") as file:
        json.dump(decision, file, ensure_ascii=False, indent=2, allow_nan=False)
        file.write("\\n")
    return decision


def load_selection(path, data: pd.DataFrame) -> dict:
    """Restore without reselecting; reject changes in pre-test observations."""
    decision = json.loads(Path(path).read_text(encoding="utf-8"))
    if decision["data_identity"] != _identity(data):
        raise ValueError("Identitas data sampai akhir validasi berubah")
    return decision


def restore_validation(path, data: pd.DataFrame, decision: dict) -> pd.DataFrame:
    """Read an optional audit, checking its observations and locked score summary.

    Recompute scores for consistency only; never rank or select configurations.
    Older locks have no audit hash, so compare the original decision's metrics
    and validity for every configuration.
    """
    rows = pd.read_csv(path, low_memory=False, float_precision="round_trip")
    if rows.empty or set(_REQUIRED) - set(rows.columns):
        raise ValueError("Audit validasi kosong atau kolom tidak lengkap")
    if not rows.split.eq("validation").fillna(False).all():
        raise ValueError("Audit bukan partisi validasi")
    for col in ("tanggal_asal", "tanggal_target"):
        rows[col] = rows[col].map(_dates)
    rows["horizon"] = pd.to_numeric(rows.horizon, errors="raise")
    rows["aktual"] = pd.to_numeric(rows.aktual, errors="raise")
    rows["prediksi_mentah"] = pd.to_numeric(rows.prediksi_mentah, errors="raise")
    calendar = _calendar("validation")
    if not pd.MultiIndex.from_frame(rows[_KEY]).isin(calendar).all():
        raise ValueError("Audit di luar kalender validasi")
    if rows.duplicated(["key", *_KEY]).any():
        raise ValueError("Kunci ganda pada audit validasi")
    observations = data.loc[:, list(REGIONS)].stack()
    dates_regions = pd.MultiIndex.from_arrays([rows.tanggal_target, rows.daerah])
    expected = observations.reindex(dates_regions).to_numpy(dtype=float)
    if not np.array_equal(rows.aktual.to_numpy(dtype=float), expected):
        raise ValueError("Nilai aktual audit berbeda dari data validasi 2025")
    if not rows.simulasi.eq(True).fillna(False).all():
        raise ValueError("Penanda simulasi audit tidak benar")
    scored = score(rows)
    for key, locked in decision["configurations"].items():
        group = scored[scored.key == key]
        valid = len(group) == 15 and group.valid.all()
        reason = "tidak ada baris validasi" if group.empty else group.alasan.iloc[0]
        if bool(valid) != locked["valid"] or reason != locked["alasan"]:
            raise ValueError(f"Status audit berbeda dari kunci untuk {key}")
        if valid and any(
            not np.isclose(group[metric].mean(), locked[metric], rtol=1e-10, atol=1e-10)
            for metric in ("mae", "rmse")
        ):
            raise ValueError(f"Skor audit berbeda dari kunci untuk {key}")
    return rows


def can_publish(test: pd.DataFrame, winner: str) -> bool:
    """Only the locked winner must have a complete final test."""
    if test.empty or winner not in candidates():
        return False
    if not test.split.eq("test").all():
        return False
    scored = score(test[test.key == winner])
    return bool(len(scored) == 15 and scored.valid.all())


def naive_delta(test: pd.DataFrame, winner: str) -> pd.DataFrame:
    """Positive delta is an improvement over Naive; incomplete models yield NaN."""
    if not test.empty and not test.split.eq("test").all():
        raise ValueError("Selisih harus memakai partisi test")
    scored = score(test)
    cells = pd.DataFrame(
        [(region, h) for region in REGIONS for h in (1, 2, 3)], columns=["daerah", "horizon"]
    )
    for key, column in [("naive", "mae_naive"), (winner, "mae_winner")]:
        item = scored[scored.key == key]
        if len(item) == 15 and item.valid.all():
            cells = cells.merge(
                item[["daerah", "horizon", "mae"]].rename(columns={"mae": column}),
                on=["daerah", "horizon"],
                how="left",
            )
        else:
            cells[column] = np.nan
    cells["delta_mae"] = cells.mae_naive - cells.mae_winner
    cells["simulasi"] = True
    return cells
