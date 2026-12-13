"""Direct linear regressions for the three daily forecast horizons."""

from collections import deque

import numpy as np
import pandas as pd
from pandas import Series
from sklearn.linear_model import LinearRegression

from ispu.models import Forecaster

# Raw OLS terms in :func:`_design` column order, excluding the intercept.
FEATURE_NAMES = (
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


def _history(y: Series) -> np.ndarray:
    values = np.asarray(y, dtype=float)
    if (
        not isinstance(y.index, pd.DatetimeIndex)
        or not len(y)
        or not y.index.equals(pd.date_range(y.index[0], periods=len(y)))
        or not y.index.equals(y.index.normalize())
    ):
        raise ValueError("riwayat harus menggunakan tanggal harian berurutan")
    if not np.isfinite(values).all():
        raise ValueError("riwayat harus berupa angka hingga")
    return values


def _design(values, weekdays, origins, h):
    """Rows are ordered by origin; calendar indicators describe the target."""
    means = np.lib.stride_tricks.sliding_window_view(values, 7).mean(axis=1)
    target_days = (weekdays[origins] + h) % 7
    return np.column_stack(
        [
            values[origins],
            values[origins - 1],
            values[origins - 2],
            values[origins + h - 7],
            means[origins - 6],
            target_days[:, None] == np.arange(1, 7),
        ]
    )


def features(y: Series, h: int) -> np.ndarray:
    """Features at the last observed date for a horizon of 1, 2 or 3 days."""
    values = _history(y)
    if h not in (1, 2, 3) or len(values) < 7:
        raise ValueError("horizon harus 1–3 dengan sedikitnya tujuh observasi")
    return _design(values, y.index.dayofweek.to_numpy(), np.array([len(y) - 1]), h)[0]


class _Direct:
    def __init__(self, values, date, coefficients):
        self.values = deque(values[-7:], maxlen=7)
        self.date = date
        self.coefficients = coefficients

    def predict(self):
        history = Series(list(self.values), index=pd.date_range(end=self.date, periods=7))
        return np.array([np.r_[1.0, features(history, h)] @ self.coefficients[h - 1] for h in (1, 2, 3)])

    def update(self, value):
        self.values.append(value)
        self.date += pd.DateOffset(days=1)


def fit_direct(y: Series) -> Forecaster:
    """Fit independent OLS models with intercept using targets no later than T."""
    values = _history(y)
    if len(y) < 10:
        raise ValueError("dibutuhkan sedikitnya sepuluh observasi")
    weekdays = y.index.dayofweek.to_numpy()
    coefficients = []
    for h in (1, 2, 3):
        origins = np.arange(6, len(y) - h)
        x = _design(values, weekdays, origins, h)
        estimator = LinearRegression().fit(x, values[origins + h])
        coefficients.append(np.r_[estimator.intercept_, estimator.coef_])
    return _Direct(values, y.index[-1], coefficients)
