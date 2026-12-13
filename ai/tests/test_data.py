from __future__ import annotations

from pathlib import Path

import numpy as np
import pandas as pd
import pytest
from fixtures import make_grid, workbook_rows, write_frame, write_workbook

from ispu.data import REGIONS, read_daily


def string_rows(data: pd.DataFrame | None = None) -> pd.DataFrame:
    rows = workbook_rows(make_grid() if data is None else data)
    rows["Tanggal"] = rows["Tanggal"].dt.strftime("%Y-%m-%d")
    return rows


def read_rows(tmp_path: Path, rows: pd.DataFrame) -> pd.DataFrame:
    return read_daily(write_frame(tmp_path / "ISPU.xlsx", rows))


def test_reads_complete_grid(tmp_path: Path) -> None:
    grid = make_grid()
    result = read_daily(write_workbook(tmp_path / "ISPU.xlsx", grid))

    assert result.index.equals(grid.index)
    assert list(result.columns) == list(REGIONS)
    np.testing.assert_array_equal(result.to_numpy(), grid.to_numpy())


def test_accepts_dates_after_min_origin(tmp_path: Path) -> None:
    grid = make_grid(end=pd.Timestamp("2027-01-05"))
    result = read_daily(write_workbook(tmp_path / "ISPU.xlsx", grid))
    assert result.index.max() == pd.Timestamp("2027-01-05")


def test_regions_match_backend_station_map() -> None:
    from app.data.model_store import REGION_STATION_IDS

    assert set(REGIONS) == set(REGION_STATION_IDS)


@pytest.mark.parametrize(
    ("mutate", "message"),
    [
        (lambda rows: rows.drop(columns=["Kategori"]), "Kolom wajib hilang"),
        (lambda rows: rows.drop(index=0), "hilang"),
        (lambda rows: pd.concat([rows, rows.iloc[[0]]], ignore_index=True), "ganda"),
        (
            lambda rows: rows.assign(Daerah=rows.Daerah.mask(rows.index == 0, "Kota Lama")),
            "Daerah tidak dikenal",
        ),
        (
            lambda rows: rows.assign(Kategori=rows.Kategori.mask(rows.ISPU == rows.ISPU.max(), "Baik")),
            "Kategori tidak sesuai",
        ),
        (
            lambda rows: rows.astype({"ISPU": float}).assign(
                ISPU=lambda frame: frame.ISPU.mask(frame.index == 0, 75.5)
            ),
            "ISPU harus",
        ),
        (
            lambda rows: rows.assign(Tanggal=rows.Tanggal.mask(rows.index == 0, "2023-01-01 12:00:00")),
            "bukan tanggal harian",
        ),
        (
            lambda rows: rows.assign(Tanggal=rows.Tanggal.mask(rows.index == 0, "2023-01-01T00:00:00+07:00")),
            "bukan tanggal harian",
        ),
        (lambda rows: rows.assign(Tanggal=rows.Tanggal.mask(rows.index == 0, 44927)), "bukan tanggal harian"),
        (
            lambda rows: rows.assign(Tanggal=rows.Tanggal.mask(rows.index == 0, "2022-12-31")),
            "sebelum awal simulasi",
        ),
    ],
)
def test_rejects_invalid_workbooks(tmp_path: Path, mutate, message: str) -> None:
    rows = string_rows()
    with pytest.raises(ValueError, match=message):
        read_rows(tmp_path, mutate(rows))
