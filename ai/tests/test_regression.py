from __future__ import annotations

import numpy as np
import pytest
from fixtures import make_grid

from ispu import regression


def test_features_shape_and_values() -> None:
    data = make_grid()
    series = data["Simpang Lima"]
    for horizon in (1, 2, 3):
        vector = regression.features(series, horizon)
        assert vector.shape == (11,)
        assert np.isfinite(vector).all()


def test_feature_names_match_design_width() -> None:
    vector = regression.features(make_grid()["Simpang Lima"], 1)

    assert len(regression.FEATURE_NAMES) == vector.shape[0]
    assert len(set(regression.FEATURE_NAMES)) == len(regression.FEATURE_NAMES)


def test_coefficients_shape_matches_features() -> None:
    model = regression.fit_direct(make_grid()["Simpang Lima"])

    assert len(model.coefficients) == 3
    for row in model.coefficients:
        assert row.shape == (len(regression.FEATURE_NAMES) + 1,)


def test_fit_direct_is_deterministic() -> None:
    series = make_grid()["Tembalang"]
    first = regression.fit_direct(series)
    second = regression.fit_direct(series)

    np.testing.assert_array_equal(first.predict(), second.predict())
    for left, right in zip(first.coefficients, second.coefficients):
        np.testing.assert_array_equal(left, right)


def test_fit_direct_predictions_are_finite_and_positive() -> None:
    series = make_grid()["BSB"]
    prediction = regression.fit_direct(series).predict()

    assert prediction.shape == (3,)
    assert np.isfinite(prediction).all()
    assert (prediction > 0).all()
    assert (prediction < 500).all()


def test_features_use_only_past_values() -> None:
    values = np.linspace(40, 120, 40)
    weekdays = np.zeros(40, dtype=int)
    origins = np.array([20])

    before = regression._design(values, weekdays, origins, 1)
    changed = values.copy()
    changed[25:] = -999
    after = regression._design(changed, weekdays, origins, 1)

    np.testing.assert_array_equal(before, after)


def test_fit_direct_rejects_short_history() -> None:
    series = make_grid()["Ngaliyan"].iloc[:8]
    with pytest.raises(ValueError, match="sepuluh observasi"):
        regression.fit_direct(series)


def test_features_reject_broken_calendar() -> None:
    series = make_grid()["Banyumanik"]
    with pytest.raises(ValueError, match="tanggal harian"):
        regression.features(series.drop(series.index[10]), 1)
