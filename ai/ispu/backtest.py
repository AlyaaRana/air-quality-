"""Daily rolling-origin evaluation of simulated regional ISPU forecasts."""

import numpy as np
import pandas as pd
from threadpoolctl import threadpool_limits

from ispu.data import REGIONS
from ispu.models import fit_model

_WINDOWS = {
    "validation": ("2024-12-31", "2025-12-28"),
    "test": ("2025-12-31", "2026-12-07"),
}
_COLUMNS = [
    "split",
    "key",
    "daerah",
    "tanggal_asal",
    "tanggal_target",
    "horizon",
    "aktual",
    "prediksi_mentah",
    "status",
    "alasan",
    "simulasi",
]


def origins(split: str) -> pd.DatetimeIndex:
    """Calendar-day origins for which all three target days belong to split."""
    start, end = _WINDOWS[split]
    return pd.date_range(start, end)


def backtest(data: pd.DataFrame, keys: list[str], split: str) -> pd.DataFrame:
    """Fit each configuration independently per region and forecast three days.

    On weekly refits, consume full observations through the origin. On other
    days, update the existing model only with the origin's observation. A
    failed model remains inactive until its next scheduled refit.
    """
    days = origins(split)
    rows = []
    with threadpool_limits(limits=1, user_api="blas"):
        for key in keys:
            for region in REGIONS:
                series = data[region]
                model = None
                reason = ""
                for i, t in enumerate(days):
                    forecast = np.full(3, np.nan)
                    try:
                        if i % 7 == 0:
                            model = fit_model(key, series.loc[:t])
                            reason = ""
                        elif model is not None:
                            model.update(series.loc[t])
                        if model is not None:
                            prediction = np.asarray(model.predict(), dtype=float)
                            if prediction.shape != (3,) or not np.isfinite(prediction).all():
                                raise ValueError("prediksi harus terdiri dari tiga angka hingga")
                            forecast = prediction
                    except Exception as exc:
                        model = None
                        reason = f"{t.date()}: {type(exc).__name__}: {exc}"

                    status = "ok" if model is not None else "failed"
                    # Read future actuals only to log the three completed forecasts.
                    for horizon, raw in enumerate(forecast, 1):
                        target = t + pd.Timedelta(days=horizon)
                        rows.append(
                            (
                                split,
                                key,
                                region,
                                t,
                                target,
                                horizon,
                                series.loc[target],
                                raw,
                                status,
                                reason,
                                True,
                            )
                        )
    return pd.DataFrame(rows, columns=_COLUMNS)
