"""All-or-nothing latest forecast for simulated Semarang ISPU."""

from pathlib import Path
from tempfile import NamedTemporaryFile

import numpy as np
import pandas as pd
from threadpoolctl import threadpool_limits

from ispu.data import MIN_ORIGIN_DATE, REGIONS, START_DATE, display_value
from ispu.evaluation import can_publish
from ispu.models import REGRESSION, family, fit_model
from ispu.regression import FEATURE_NAMES

_COLUMNS = [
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
]


def _latest_origin(data: pd.DataFrame) -> pd.Timestamp:
    """Validate the history used for the latest forecast and return its origin."""
    t = data.index.max()
    if (
        pd.isna(t)
        or t < MIN_ORIGIN_DATE
        or not data.index.equals(pd.date_range(START_DATE, t))
        or t != t.normalize()
        or set(data.columns) != set(REGIONS)
    ):
        raise ValueError("Kalender data historis tidak lengkap")
    values = data.to_numpy(dtype=float)
    if not np.isfinite(values).all() or (values <= 0).any() or (values % 1 != 0).any():
        raise ValueError("Data terbaru harus berupa ISPU bulat positif")
    return t


def forecast_latest(data: pd.DataFrame, selection: dict, test: pd.DataFrame) -> pd.DataFrame:
    """Refit the locked winner independently for every region through latest T."""
    winner = selection.get("winner")
    if not can_publish(test, winner):
        raise ValueError("Uji akhir pemenang tidak lengkap; prediksi tidak diterbitkan")
    t = _latest_origin(data)
    rows = []
    with threadpool_limits(limits=1, user_api="blas"):
        for region in REGIONS:
            try:
                prediction = np.asarray(fit_model(winner, data[region]).predict(), dtype=float)
                if prediction.shape != (3,) or not np.isfinite(prediction).all():
                    raise ValueError("prediksi harus terdiri dari tiga angka hingga")
                for h, raw in enumerate(prediction, 1):
                    ispu, category = display_value(raw)
                    rows.append(
                        (
                            True,
                            region,
                            t,
                            t + pd.Timedelta(days=h),
                            h,
                            family(winner),
                            winner,
                            raw,
                            ispu,
                            category,
                        )
                    )
            except Exception as exc:
                raise RuntimeError(f"Estimasi terakhir gagal ({region}, {winner}): {exc}") from exc
    result = pd.DataFrame(rows, columns=_COLUMNS)
    _validate(result)
    return result


def latest_coefficients(data: pd.DataFrame, selection: dict) -> dict | None:
    """Return raw OLS terms for the locked winner, or ``None`` without coefficients.

    Only the direct regression exposes coefficients. The refit is independent per
    region and uses the same data checks as :func:`forecast_latest`.
    """
    winner = selection.get("winner")
    if winner != REGRESSION:
        return None
    _latest_origin(data)
    by_region: dict[str, dict[str, dict[str, object]]] = {}
    with threadpool_limits(limits=1, user_api="blas"):
        for region in REGIONS:
            try:
                coefficients = getattr(fit_model(winner, data[region]), "coefficients", None)
                if coefficients is None or len(coefficients) != 3:
                    return None
                by_region[region] = {
                    str(horizon): {
                        "intercept": float(row[0]),
                        "coefficients": [float(value) for value in row[1:]],
                    }
                    for horizon, row in enumerate(coefficients, 1)
                }
            except Exception as exc:
                raise RuntimeError(f"Estimasi koefisien gagal ({region}, {winner}): {exc}") from exc
    return {
        "configuration": winner,
        "featureNames": list(FEATURE_NAMES),
        "byRegion": by_region,
    }


def _validate(rows):
    expected = {(region, h) for region in REGIONS for h in (1, 2, 3)}
    if (
        not set(_COLUMNS).issubset(rows.columns)
        or len(rows) != 15
        or rows[_COLUMNS].isna().any().any()
        or set(zip(rows.daerah, rows.horizon)) != expected
        or not rows.simulasi.eq(True).fillna(False).all()
        or rows.konfigurasi.nunique() != 1
        or rows.tanggal_asal.nunique() != 1
    ):
        raise ValueError("Prediksi tidak lengkap atau tidak konsisten")
    origin = pd.Timestamp(rows.tanggal_asal.iloc[0])
    if (
        pd.isna(origin)
        or origin != origin.normalize()
        or origin.tzinfo is not None
        or not np.isfinite(rows.prediksi_mentah.to_numpy(dtype=float)).all()
        or not rows.metode.eq(family(rows.konfigurasi.iloc[0])).fillna(False).all()
    ):
        raise ValueError("Prediksi tidak valid")
    for row in rows.itertuples():
        if pd.Timestamp(row.tanggal_target) != origin + pd.Timedelta(days=row.horizon) or display_value(
            row.prediksi_mentah
        ) != (row.ispu, row.kategori):
            raise ValueError("Tanggal, angka tampilan, atau kategori tidak konsisten")


def export_forecast(rows: pd.DataFrame, path: Path) -> None:
    """Validate before an atomic CSV replacement; never publish partial rows."""
    _validate(rows)
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    with NamedTemporaryFile(mode="w", encoding="utf-8", dir=path.parent, newline="", delete=False) as file:
        temp = Path(file.name)
        try:
            rows[_COLUMNS].to_csv(file, index=False, date_format="%Y-%m-%d")
            file.close()
            temp.replace(path)
        finally:
            temp.unlink(missing_ok=True)
