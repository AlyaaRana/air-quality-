"""Validate the simulated daily ISPU workbook and format predictions."""

from decimal import ROUND_HALF_UP, Decimal
from pathlib import Path

import numpy as np
import pandas as pd

REGIONS = ("Simpang Lima", "Tembalang", "BSB", "Ngaliyan", "Banyumanik")
START_DATE = pd.Timestamp("2023-01-01")
# Floor for the last observed day; later data is accepted and extends the grid.
MIN_ORIGIN_DATE = pd.Timestamp("2026-12-10")
REQUIRED_COLUMNS = ["Tanggal", "Daerah", "ISPU", "Kategori"]


def display_value(raw: float) -> tuple[int, str]:
    """Round half up and clamp to one; derive category from the displayed value."""
    rounded = max(1, int(Decimal(str(raw)).to_integral_value(rounding=ROUND_HALF_UP)))
    if rounded <= 50:
        category = "Baik"
    elif rounded <= 100:
        category = "Sedang"
    elif rounded <= 200:
        category = "Tidak Sehat"
    elif rounded <= 300:
        category = "Sangat Tidak Sehat"
    else:
        category = "Berbahaya"
    return rounded, category


def _reject(rows: pd.DataFrame, mask, message: str) -> None:
    if mask.any():
        examples = rows.loc[mask, REQUIRED_COLUMNS].head(10).to_dict("records")
        raise ValueError(f"{message}: {examples}")


def read_daily(path: Path) -> pd.DataFrame:
    """Return a complete date-by-region numeric grid, with calendar-day dates."""
    rows = pd.read_excel(path, sheet_name="Data ISPU", dtype={"ISPU": object})
    missing = set(REQUIRED_COLUMNS) - set(rows.columns)
    if missing:
        raise ValueError(f"Kolom wajib hilang: {sorted(missing)}")
    if rows.empty:
        raise ValueError("Data ISPU kosong")

    dates = []
    for raw in rows["Tanggal"]:
        # Never interpret Excel numeric cells as nanoseconds since the epoch.
        try:
            if isinstance(raw, (int, float, np.number)):
                raise ValueError
            date = pd.Timestamp(raw)
            if pd.isna(date) or date.tzinfo is not None or date != date.normalize():
                raise ValueError
        except (TypeError, ValueError, OverflowError):
            date = pd.NaT
        dates.append(date)
    dates = pd.Series(dates, index=rows.index)
    _reject(rows, dates.isna(), "Tanggal kosong atau bukan tanggal harian tanpa jam")
    rows["Tanggal"] = dates
    _reject(rows, rows["Tanggal"] < START_DATE, "Tanggal sebelum awal simulasi")
    _reject(rows, ~rows["Daerah"].isin(REGIONS), "Daerah tidak dikenal")

    numeric = pd.to_numeric(rows["ISPU"], errors="coerce")
    invalid = (
        numeric.isna()
        | ~np.isfinite(numeric)
        | (numeric <= 0)
        | (numeric % 1 != 0)
        | rows["ISPU"].map(lambda value: isinstance(value, (bool, np.bool_)))
    )
    _reject(rows, invalid, "ISPU harus bilangan bulat positif")
    expected_category = numeric.map(lambda value: display_value(value)[1])
    _reject(rows, ~rows["Kategori"].eq(expected_category).fillna(False), "Kategori tidak sesuai")

    actual = pd.MultiIndex.from_frame(rows[["Tanggal", "Daerah"]])
    dates = pd.date_range(START_DATE, max(MIN_ORIGIN_DATE, dates.max()))
    expected = pd.MultiIndex.from_product([dates, REGIONS], names=["Tanggal", "Daerah"])
    missing = expected.difference(actual)
    duplicates = actual[actual.duplicated(keep=False)].unique()
    issues = []
    if len(duplicates):
        examples = [(day.strftime("%Y-%m-%d"), region) for day, region in duplicates[:10]]
        issues.append(f"Pasangan tanggal dan daerah ganda ({len(duplicates)}): {examples}")
    if len(missing):
        examples = [(day.strftime("%Y-%m-%d"), region) for day, region in missing[:10]]
        issues.append(f"Pasangan tanggal dan daerah hilang ({len(missing)}): {examples}")
    if issues:
        raise ValueError("; ".join(issues))
    rows["ISPU"] = numeric
    grid = rows.pivot(index="Tanggal", columns="Daerah", values="ISPU")
    return grid.reindex(index=dates, columns=list(REGIONS)).rename_axis(index="Tanggal", columns=None)
