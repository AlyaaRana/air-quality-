"""Candidate models with fixed-parameter daily state updates."""

from collections import deque
from typing import Protocol

import numpy as np
from pandas import Series
from statsmodels.tsa.exponential_smoothing.ets import ETSModel
from statsmodels.tsa.statespace.sarimax import SARIMAX

REGRESSION = "regression"
_ORDERS = ("100", "200", "101", "011", "110")
_SEASONS = ("1007", "0017")
_FAMILIES = {
    "naive": "Naïve",
    "seasonal_naive": "Seasonal Naïve",
    "ses": "Exponential Smoothing",
    "damped_holt": "Exponential Smoothing",
    "seasonal_ets": "Exponential Smoothing",
    REGRESSION: "Regresi linear",
    **{f"arima_{order}": "ARIMA" for order in _ORDERS},
    **{f"sarima_{order}_{season}": "SARIMA" for order in _ORDERS for season in _SEASONS},
}


class ModelFailure(RuntimeError):
    """Estimation, forecasting, or updating failed for a configuration."""


class Forecaster(Protocol):
    def predict(self) -> np.ndarray: ...
    def update(self, value: float) -> None: ...


def candidates() -> list[str]:
    return list(_FAMILIES)


def family(key: str) -> str:
    return _FAMILIES[key]


class _Baseline:
    def __init__(self, y, seasonal):
        self.values = deque(y[-7:], maxlen=7)
        self.seasonal = seasonal

    def predict(self):
        if self.seasonal:
            return np.array(list(self.values)[:3])
        return np.repeat(self.values[-1], 3)

    def update(self, value):
        self.values.append(value)


class _ETS:
    """Additive ETS recurrences, matching statsmodels' fitted states."""

    def __init__(self, result):
        params = dict(zip(result.model.param_names, result.params))
        self.alpha = params["smoothing_level"]
        self.beta = params.get("smoothing_trend", 0.0)
        self.gamma = params.get("smoothing_seasonal", 0.0)
        self.phi = params.get("damping_trend", 1.0)
        self.level = float(result.level[-1])
        self.trend = float(result.slope[-1]) if result.model.has_trend else 0.0
        self.seasons = deque(result.season[-7:] if result.model.has_seasonal else np.zeros(7), maxlen=7)

    def predict(self):
        damped = np.cumsum(self.phi ** np.arange(1, 4))
        return self.level + damped * self.trend + np.array(list(self.seasons)[:3])

    def update(self, value):
        season = self.seasons[0]
        base = self.level + self.phi * self.trend
        error = value - base - season
        self.level = base + self.alpha * error
        self.trend = self.phi * self.trend + self.beta * error
        self.seasons.append(season + self.gamma * error)


class _ARIMA:
    def __init__(self, result):
        self.result = result

    def predict(self):
        return self.result.forecast(3)

    def update(self, value):
        # Kalman filter only the new observation; avoids repeating the filter
        # for the whole history, and keeps the previously estimated coefficients.
        self.result = self.result.extend([value])


class _Checked:
    """Provide consistent error reporting across model implementations."""

    def __init__(self, key, model):
        self.key = key
        self.model = model

    @property
    def coefficients(self):
        """Expose raw OLS terms when the wrapped model provides them."""
        return getattr(self.model, "coefficients", None)

    def predict(self):
        try:
            forecast = np.asarray(self.model.predict(), dtype=float)
            if forecast.shape != (3,) or not np.isfinite(forecast).all():
                raise ValueError("prediksi harus terdiri dari tiga angka hingga")
            return forecast
        except Exception as exc:
            raise ModelFailure(f"{self.key}: prediksi gagal: {exc}") from exc

    def update(self, value):
        try:
            value = float(value)
            if not np.isfinite(value):
                raise ValueError("aktual tidak hingga")
            self.model.update(value)
        except Exception as exc:
            raise ModelFailure(f"{self.key}: pembaruan gagal: {exc}") from exc


def _check_fit(result):
    if not result.mle_retvals.get("converged", False):
        raise ValueError("estimasi tidak konvergen")
    if not np.isfinite(result.params).all():
        raise ValueError("parameter estimasi tidak hingga")


def fit_model(key: str, y: Series) -> Forecaster:
    """Fit a model on all observations up to the forecast origin."""
    try:
        values = np.asarray(y, dtype=float)
        if values.ndim != 1 or not len(values) or not np.isfinite(values).all():
            raise ValueError("riwayat harus berupa seri angka hingga")
        if key in ("naive", "seasonal_naive"):
            if key == "seasonal_naive" and len(values) < 7:
                raise ValueError("dibutuhkan sedikitnya tujuh observasi")
            model = _Baseline(values, key == "seasonal_naive")
        elif key == REGRESSION:
            from ispu.regression import fit_direct

            model = fit_direct(y)
        elif key in ("ses", "damped_holt", "seasonal_ets"):
            result = ETSModel(
                values,
                error="add",
                trend="add" if key == "damped_holt" else None,
                damped_trend=key == "damped_holt",
                seasonal="add" if key == "seasonal_ets" else None,
                seasonal_periods=7 if key == "seasonal_ets" else None,
            ).fit(disp=False)
            _check_fit(result)
            model = _ETS(result)
        elif key in _FAMILIES and key.startswith(("arima_", "sarima_")):
            parts = key.split("_")
            order = tuple(map(int, parts[1]))
            season = tuple(map(int, parts[2])) if len(parts) == 3 else (0, 0, 0, 0)
            result = SARIMAX(
                values,
                order=order,
                seasonal_order=season,
                trend="c" if order[1] == 0 else "n",
            ).fit(disp=False, maxiter=200)
            _check_fit(result)
            model = _ARIMA(result)
        else:
            raise ValueError("konfigurasi tidak dikenal")
        checked = _Checked(key, model)
        checked.predict()
        return checked
    except ModelFailure:
        raise
    except Exception as exc:
        raise ModelFailure(f"{key}: estimasi gagal: {exc}") from exc
