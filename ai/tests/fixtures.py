"""Deterministic synthetic fixtures shaped like the notebook's data contract."""

from __future__ import annotations

from pathlib import Path

import numpy as np
import pandas as pd

from ispu.backtest import origins
from ispu.data import REGIONS, START_DATE, display_value
from ispu.evaluation import _identity

END_DATE = pd.Timestamp("2026-12-10")
SHEET = "Data ISPU"


def make_grid(end: pd.Timestamp = END_DATE) -> pd.DataFrame:
    """Complete daily grid 2023-01-01..end with five positive-integer series."""
    dates = pd.date_range(START_DATE, end)
    steps = np.arange(len(dates))
    base = 70 + 20 * np.sin(2 * np.pi * steps / 365.25)
    rng = np.random.default_rng(20261213)
    values = {}
    for index, region in enumerate(REGIONS):
        series = base + 4 * index + rng.normal(0, 6, len(dates))
        values[region] = np.clip(np.rint(series), 10, 180).astype(int)
    return pd.DataFrame(values, index=dates).rename_axis(index="Tanggal", columns=None)


def workbook_rows(data: pd.DataFrame) -> pd.DataFrame:
    rows = [
        (day, region, int(data.at[day, region]), display_value(int(data.at[day, region]))[1])
        for day in data.index
        for region in REGIONS
    ]
    return pd.DataFrame(rows, columns=["Tanggal", "Daerah", "ISPU", "Kategori"])


def write_frame(path: Path, frame: pd.DataFrame) -> Path:
    path.parent.mkdir(parents=True, exist_ok=True)
    with pd.ExcelWriter(path, engine="openpyxl") as writer:
        frame.to_excel(writer, sheet_name=SHEET, index=False)
    return path


def write_workbook(path: Path, data: pd.DataFrame | None = None) -> Path:
    return write_frame(path, workbook_rows(make_grid() if data is None else data))


def minimal_selection(data: pd.DataFrame, validation=(12.0, 15.0)) -> dict:
    return {
        "winner": "regression",
        "representatives": {"Regresi linear": "regression"},
        "configurations": {
            "regression": {
                "family": "Regresi linear",
                "valid": True,
                "alasan": "",
                "mae": validation[0],
                "rmse": validation[1],
            }
        },
        "missing_families": {},
        "periods": {
            "train": {"start": "2023-01-01", "end": "2024-12-31"},
            "validation": {"start": "2025-01-01", "end": "2025-12-31"},
            "test": {"start": "2026-01-01", "end": "2026-12-10"},
        },
        "package_versions": {},
        "data_identity": _identity(data),
        "simulasi": True,
    }


def final_test_rows(data: pd.DataFrame, keys: tuple[str, ...] = ("naive", "regression")) -> pd.DataFrame:
    """Complete final-test raw rows for the naive baseline and the OLS winner."""
    frames = []
    for key in keys:
        offset = 1.5 if key == "regression" else 3.0
        rows = []
        for region in REGIONS:
            series = data[region]
            for origin in origins("test"):
                for horizon in (1, 2, 3):
                    target = origin + pd.Timedelta(days=horizon)
                    actual = int(series.loc[target])
                    rows.append(
                        {
                            "split": "test",
                            "key": key,
                            "daerah": region,
                            "tanggal_asal": origin,
                            "tanggal_target": target,
                            "horizon": horizon,
                            "aktual": actual,
                            "prediksi_mentah": actual + offset + horizon,
                            "status": "ok",
                            "alasan": "",
                            "simulasi": True,
                        }
                    )
        frames.append(pd.DataFrame(rows))
    return pd.concat(frames, ignore_index=True)
