import json
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

import pytest
from fastapi.testclient import TestClient

from app.api.deps import get_model_service
from app.data.model_store import REGION_STATION_IDS, SNAPSHOT_PATH
from app.main import create_app
from app.services.model_service import ModelService

JAKARTA = ZoneInfo("Asia/Jakarta")
NOW = datetime(2026, 12, 13, 9, 0, tzinfo=JAKARTA)
LATE = datetime(2026, 12, 14, 9, 0, tzinfo=JAKARTA)

FEATURE_NAMES = [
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
]


def make_service(**overrides) -> ModelService:
    return ModelService(**overrides)


def _feature_block() -> dict:
    return {
        "configuration": "regression",
        "featureNames": list(FEATURE_NAMES),
        "byRegion": {
            region: {
                str(horizon): {
                    "intercept": 1.5,
                    "coefficients": [float(index) for index in range(len(FEATURE_NAMES))],
                }
                for horizon in (1, 2, 3)
            }
            for region in REGION_STATION_IDS
        },
    }


def _fixture_snapshot(tmp_path: Path) -> Path:
    payload = json.loads(SNAPSHOT_PATH.read_text(encoding="utf-8"))
    payload["periods"] = {
        "train": {"start": "2023-01-01", "end": "2024-12-31"},
        "validation": {"start": "2025-01-01", "end": "2025-12-31"},
        "test": {"start": "2026-01-01", "end": "2026-12-10"},
    }
    payload["features"] = _feature_block()
    path = tmp_path / "snapshot.json"
    path.write_text(json.dumps(payload), encoding="utf-8")
    return path


def test_summary_matches_seed(client):
    response = client.get("/api/model/summary", params={"city": "Semarang"})

    assert response.status_code == 200
    body = response.json()
    assert body["city"] == "Semarang"
    assert body["available"] is True
    assert body["source"] == "model-snapshot"
    assert body["simulated"] is True
    assert body["stale"] is False
    assert body["model"] == "ols-regression-v1"
    assert body["configuration"] == "regression"
    assert body["family"] == "Regresi linear"
    assert body["originDate"] == "2026-12-10"
    assert body["generatedAt"] == "2026-12-13T00:00:00+07:00"
    assert body["periods"] is None
    assert body["horizons"] == [1, 2, 3]
    assert body["stationCount"] == 5
    assert body["metrics"]["validation"] == {"mae": 15.161244, "rmse": 18.947989}
    assert body["metrics"]["test"] == {"mae": 14.945982, "rmse": 18.782605}
    assert body["metrics"]["naiveTestMae"] == 17.587524
    assert body["metrics"]["improvementMae"] == pytest.approx(2.641542)
    assert body["metrics"]["improvementPercent"] == pytest.approx(15.02)


def test_accuracy_matches_seed_metrics(client):
    response = client.get("/api/model/accuracy", params={"city": "Semarang", "horizonHours": 48})

    assert response.status_code == 200
    body = response.json()
    assert body["available"] is True
    assert body["horizonHours"] == 48
    assert body["seriesAvailable"] is False
    assert body["overall"] == {
        "testMae": 14.945982,
        "testRmse": 18.782605,
        "naiveTestMae": 17.587524,
        "improvementPercent": 15.02,
    }

    by_horizon = {entry["horizon"]: entry for entry in body["byHorizon"]}
    assert set(by_horizon) == {1, 2, 3}
    assert by_horizon[1]["mae"] == pytest.approx(13.247373)
    assert by_horizon[2]["mae"] == pytest.approx(15.369942)
    assert by_horizon[3]["mae"] == pytest.approx(16.22063)
    assert by_horizon[1]["rmse"] == pytest.approx(16.694312)
    assert by_horizon[2]["rmse"] == pytest.approx(19.286612)
    assert by_horizon[3]["rmse"] == pytest.approx(20.36689)

    by_region = {entry["region"]: entry for entry in body["byRegion"]}
    assert set(by_region) == set(REGION_STATION_IDS)
    assert by_region["Simpang Lima"]["stationId"] == "simpang-lima"
    assert by_region["Simpang Lima"]["mae"] == pytest.approx([13.035262, 14.59406, 15.393011])


def test_features_are_unavailable_for_seed(client):
    response = client.get("/api/model/features", params={"city": "Semarang", "horizonHours": 48})

    assert response.status_code == 200
    body = response.json()
    assert body["available"] is False
    assert body["reason"] == "coefficients_not_exported"
    assert body["featureNames"] == []
    assert body["byRegion"] == []


def test_features_are_available_with_fixture_snapshot(tmp_path):
    service = make_service(snapshot_path=_fixture_snapshot(tmp_path))

    response = service.features("Semarang", 48)

    assert response.available is True
    assert response.source == "model-snapshot"
    assert response.horizon_hours == 48
    assert response.feature_names == FEATURE_NAMES
    assert len(response.by_region) == 5
    simpang = next(entry for entry in response.by_region if entry.region == "Simpang Lima")
    assert simpang.station_id == "simpang-lima"
    assert simpang.intercept == 1.5
    assert [item.name for item in simpang.coefficients] == FEATURE_NAMES
    assert [item.value for item in simpang.coefficients] == [
        float(index) for index in range(len(FEATURE_NAMES))
    ]


def test_summary_reports_periods_with_fixture_snapshot(tmp_path):
    service = make_service(snapshot_path=_fixture_snapshot(tmp_path))

    summary = service.summary("Semarang")

    assert summary.periods is not None
    assert summary.periods["train"].start.isoformat() == "2023-01-01"
    assert summary.periods["test"].end.isoformat() == "2026-12-10"


@pytest.mark.parametrize(
    "path",
    ["/api/model/summary", "/api/model/accuracy", "/api/model/features"],
)
def test_non_model_city_is_explicitly_unavailable(client, path):
    params = {"city": "Jakarta"}
    if path != "/api/model/summary":
        params["horizonHours"] = 48

    response = client.get(path, params=params)

    assert response.status_code == 200
    body = response.json()
    assert body["available"] is False
    assert body["reason"] == "city_not_model_backed"
    assert body["source"] is None


def test_unknown_city_returns_404(client):
    response = client.get("/api/model/summary", params={"city": "Atlantis"})

    assert response.status_code == 404
    assert response.json()["error"]["code"] == "CITY_NOT_FOUND"


@pytest.mark.parametrize("path", ["/api/model/accuracy", "/api/model/features"])
def test_invalid_horizon_returns_400(client, path):
    response = client.get(path, params={"city": "Semarang", "horizonHours": 50})

    assert response.status_code == 400
    assert response.json()["error"]["code"] == "INVALID_HORIZON"


def test_summary_staleness_uses_injected_clock():
    service = make_service()

    assert service.summary("Semarang", now=NOW).stale is False
    assert service.summary("Semarang", now=LATE).stale is True


def test_missing_snapshot_is_unavailable_when_not_strict(tmp_path):
    service = make_service(snapshot_path=tmp_path / "missing.json")

    summary = service.summary("Semarang")
    accuracy = service.accuracy("Semarang", 24)
    features = service.features("Semarang", 24)

    assert summary.available is False
    assert summary.reason == "snapshot_unavailable"
    assert accuracy.available is False
    assert accuracy.reason == "snapshot_unavailable"
    assert features.available is False
    assert features.reason == "snapshot_unavailable"


def test_missing_snapshot_returns_503_when_strict(tmp_path):
    app = create_app()
    service = make_service(snapshot_path=tmp_path / "missing.json", strict=True)
    app.dependency_overrides[get_model_service] = lambda: service

    with TestClient(app) as client:
        response = client.get("/api/model/summary", params={"city": "Semarang"})

    assert response.status_code == 503
    assert response.json()["error"]["code"] == "MODEL_UNAVAILABLE"


def test_strict_mode_does_not_affect_non_model_cities(tmp_path):
    service = make_service(snapshot_path=tmp_path / "missing.json", strict=True)

    summary = service.summary("Jakarta")

    assert summary.available is False
    assert summary.reason == "city_not_model_backed"
