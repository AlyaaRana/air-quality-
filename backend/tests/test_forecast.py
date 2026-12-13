from datetime import datetime, timedelta

FORECAST_URL = "/api/forecast"

# Jakarta is not covered by the AI model snapshot, so it exercises the
# synthetic path. Model-backed responses are covered in test_model_forecast.py.
DEFAULT_PARAMS = {
    "city": "Jakarta",
    "station": "Ancol",
    "horizonHours": 72,
}


def get_forecast(client, **overrides):
    params = {**DEFAULT_PARAMS, **overrides}
    return client.get(FORECAST_URL, params=params)


def test_synthetic_forecast_matches_frontend_contract(client):
    response = get_forecast(client)

    assert response.status_code == 200
    body = response.json()

    assert body["city"] == "Jakarta"
    assert body["station"] == "Ancol"
    assert body["horizonHours"] == 72
    assert body["model"] == "synthetic-aqi-v1"
    assert body["source"] == "synthetic"
    assert body["simulated"] is True
    assert body["originDate"] is None
    assert body["modelGeneratedAt"] is None
    assert body["stale"] is False
    assert body["daily"] == []
    assert isinstance(body["points"], list)
    assert len(body["points"]) == 72

    generated_at = datetime.fromisoformat(body["generatedAt"])
    assert generated_at.utcoffset() == timedelta(hours=7)

    previous_timestamp = None
    for point in body["points"]:
        assert set(point) == {
            "timestamp",
            "aqi",
            "confidence",
            "lowerBound",
            "upperBound",
            "derived",
        }
        assert point["derived"] is False

        timestamp = datetime.fromisoformat(point["timestamp"])
        assert timestamp.utcoffset() == timedelta(hours=7)
        if previous_timestamp is not None:
            assert timestamp - previous_timestamp == timedelta(hours=1)
        previous_timestamp = timestamp

        assert isinstance(point["aqi"], int)
        assert point["lowerBound"] <= point["aqi"] <= point["upperBound"]
        assert 0 <= point["confidence"] <= 100


def test_all_supported_horizons(client):
    for horizon in (24, 48, 72):
        response = get_forecast(client, horizonHours=horizon)
        assert response.status_code == 200
        assert len(response.json()["points"]) == horizon


def test_accepts_ids_as_well_as_names(client):
    response = get_forecast(client, city="semarang", station="simpang-lima")

    assert response.status_code == 200
    body = response.json()
    assert body["city"] == "Semarang"
    assert body["station"] == "Simpang Lima"
    assert body["source"] == "model-snapshot"


def test_series_is_deterministic(client):
    first = get_forecast(client).json()["points"]
    second = get_forecast(client).json()["points"]
    assert first == second


def test_rejects_unsupported_horizon(client):
    response = get_forecast(client, horizonHours=12)

    assert response.status_code == 400
    assert response.json()["error"]["code"] == "INVALID_HORIZON"


def test_rejects_non_numeric_horizon(client):
    response = get_forecast(client, horizonHours="abc")

    assert response.status_code == 400
    assert response.json()["error"]["code"] == "INVALID_REQUEST"


def test_rejects_missing_parameters(client):
    response = client.get(FORECAST_URL, params={"city": "Jakarta", "station": "Ancol"})

    assert response.status_code == 400
    assert response.json()["error"]["code"] == "INVALID_REQUEST"


def test_unknown_city_returns_404(client):
    response = get_forecast(client, city="Atlantis")

    assert response.status_code == 404
    assert response.json()["error"]["code"] == "CITY_NOT_FOUND"


def test_unknown_station_returns_404(client):
    response = get_forecast(client, station="Stasiun Fiktif")

    assert response.status_code == 404
    assert response.json()["error"]["code"] == "STATION_NOT_FOUND"


def test_cors_allows_frontend_origin(client):
    response = client.options(
        FORECAST_URL,
        headers={
            "Origin": "http://localhost:5173",
            "Access-Control-Request-Method": "GET",
        },
    )

    assert response.status_code == 200
    assert response.headers["access-control-allow-origin"] == "http://localhost:5173"
