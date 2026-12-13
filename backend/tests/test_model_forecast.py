from datetime import datetime
from zoneinfo import ZoneInfo

import pytest
from fastapi.testclient import TestClient

from app.api.deps import get_forecast_service
from app.core.errors import ModelUnavailableError
from app.main import create_app
from app.services.cache import InMemoryTTLCache
from app.services.forecast_service import ForecastService

JAKARTA = ZoneInfo("Asia/Jakarta")
# The seed snapshot covers 2026-12-11..2026-12-13, so tests inject a clock
# instead of depending on the wall clock (which would flip `stale` on 12-14).
NOW = datetime(2026, 12, 13, 9, 0, tzinfo=JAKARTA)


def make_service(**overrides) -> ForecastService:
    return ForecastService(InMemoryTTLCache(300), **overrides)


def test_semarang_returns_model_snapshot():
    response = make_service().get_forecast(
        "Semarang",
        "Simpang Lima",
        72,
        now=NOW,
    )

    assert response.source == "model-snapshot"
    assert response.model == "ols-regression-v1"
    assert response.simulated is True
    assert response.origin_date.isoformat() == "2026-12-10"
    assert response.model_generated_at is not None
    assert response.stale is False
    assert response.horizon_hours == 72

    assert [point.date.isoformat() for point in response.daily] == [
        "2026-12-11",
        "2026-12-12",
        "2026-12-13",
    ]
    assert [point.horizon for point in response.daily] == [1, 2, 3]
    assert [point.aqi for point in response.daily] == [101, 97, 87]
    assert [point.category for point in response.daily] == ["Tidak Sehat", "Sedang", "Sedang"]
    assert [point.confidence for point in response.daily] == [87, 85, 85]
    assert [point.lower_bound for point in response.daily] == [84, 78, 67]
    assert [point.upper_bound for point in response.daily] == [117, 117, 108]
    assert response.daily[0].raw == pytest.approx(100.631435)


def test_hourly_points_are_derived_from_daily_anchors():
    response = make_service().get_forecast("Semarang", "Simpang Lima", 72, now=NOW)

    points = response.points
    assert len(points) == 72
    assert all(point.derived is True for point in points)

    # First point is 2026-12-13 10:00 WIB, interpolated between the H+2 and H+3
    # anchors at 12:00, then flat after the last anchor.
    assert points[0].timestamp.isoformat() == "2026-12-13T10:00:00+07:00"
    assert [point.aqi for point in points[:4]] == [88, 88, 87, 87]
    assert points[-1].aqi == 87
    for point in points:
        assert point.lower_bound <= point.aqi <= point.upper_bound


def test_horizon_controls_daily_and_hourly_lengths():
    service = make_service()

    for horizon, daily_count in ((24, 1), (48, 2), (72, 3)):
        response = service.get_forecast("Semarang", "Simpang Lima", horizon, now=NOW)
        assert len(response.daily) == daily_count
        assert len(response.points) == horizon


def test_accepts_station_ids_and_names():
    service = make_service()

    by_name = service.get_forecast("Semarang", "Simpang Lima", 24, now=NOW)
    by_id = service.get_forecast("semarang", "simpang-lima", 24, now=NOW)

    assert by_name.city == by_id.city == "Semarang"
    assert by_name.station == by_id.station == "Simpang Lima"
    assert by_name.daily == by_id.daily


def test_snapshot_is_flagged_stale_after_last_target_date():
    late = datetime(2026, 12, 14, 8, 0, tzinfo=JAKARTA)

    fresh_response = make_service().get_forecast("Semarang", "Simpang Lima", 24, now=NOW)
    stale_response = make_service().get_forecast("Semarang", "Simpang Lima", 24, now=late)
    graced_response = make_service(stale_grace_days=1).get_forecast(
        "Semarang",
        "Simpang Lima",
        24,
        now=late,
    )

    assert fresh_response.stale is False
    assert stale_response.stale is True
    assert stale_response.source == "model-snapshot"
    assert graced_response.stale is False


def test_other_cities_use_synthetic_data():
    response = make_service().get_forecast("Jakarta", "Ancol", 24, now=NOW)

    assert response.source == "synthetic"
    assert response.model == "synthetic-aqi-v1"
    assert response.simulated is True
    assert response.origin_date is None
    assert response.model_generated_at is None
    assert response.stale is False
    assert response.daily == []
    assert len(response.points) == 24
    assert all(point.derived is False for point in response.points)


def test_missing_snapshot_falls_back_to_synthetic(tmp_path):
    response = make_service(snapshot_path=tmp_path / "missing.json").get_forecast(
        "Semarang",
        "Simpang Lima",
        24,
        now=NOW,
    )

    assert response.source == "synthetic"


def test_missing_snapshot_raises_when_strict(tmp_path):
    service = make_service(snapshot_path=tmp_path / "missing.json", strict=True)

    with pytest.raises(ModelUnavailableError):
        service.get_forecast("Semarang", "Simpang Lima", 24, now=NOW)


def test_strict_mode_returns_503_over_http(tmp_path):
    app = create_app()
    service = make_service(snapshot_path=tmp_path / "missing.json", strict=True)
    app.dependency_overrides[get_forecast_service] = lambda: service

    with TestClient(app) as client:
        response = client.get(
            "/api/forecast",
            params={"city": "Semarang", "station": "Simpang Lima", "horizonHours": 24},
        )

    assert response.status_code == 503
    assert response.json()["error"]["code"] == "MODEL_UNAVAILABLE"


def test_strict_mode_does_not_affect_non_model_cities(tmp_path):
    response = make_service(snapshot_path=tmp_path / "missing.json", strict=True).get_forecast(
        "Jakarta",
        "Ancol",
        24,
        now=NOW,
    )

    assert response.source == "synthetic"


def test_relative_snapshot_path_resolves_against_backend_root():
    response = make_service(snapshot_path="app/data/model_snapshot/snapshot.json").get_forecast(
        "Semarang",
        "Simpang Lima",
        24,
        now=NOW,
    )

    assert response.source == "model-snapshot"


def test_http_forecast_serves_model_snapshot(client):
    response = client.get(
        "/api/forecast",
        params={"city": "Semarang", "station": "Simpang Lima", "horizonHours": 72},
    )

    assert response.status_code == 200
    body = response.json()
    assert body["source"] == "model-snapshot"
    assert body["model"] == "ols-regression-v1"
    assert body["originDate"] == "2026-12-10"
    assert body["modelGeneratedAt"] is not None
    assert len(body["daily"]) == 3
    assert len(body["points"]) == 72
    assert all(point["derived"] is True for point in body["points"])
