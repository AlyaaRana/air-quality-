from datetime import datetime
from zoneinfo import ZoneInfo

from app.services.cache import InMemoryTTLCache
from app.services.forecast_service import ForecastService

JAKARTA = ZoneInfo("Asia/Jakarta")
NOW = datetime(2026, 12, 13, 9, 0, tzinfo=JAKARTA)
STATIONS = ["Simpang Lima", "Tembalang", "BSB", "Ngaliyan", "Banyumanik"]


def make_service() -> ForecastService:
    return ForecastService(InMemoryTTLCache(300))


def test_semarang_city_forecast_has_five_model_stations(client):
    response = client.get("/api/forecast/city", params={"city": "Semarang", "horizonHours": 72})

    assert response.status_code == 200
    body = response.json()
    assert body["city"] == "Semarang"
    assert body["cityId"] == "semarang"
    assert body["horizonHours"] == 72
    assert body["simulated"] is True
    assert len(body["stations"]) == 5
    assert [station["station"] for station in body["stations"]] == STATIONS
    assert [station["stationId"] for station in body["stations"]] == [
        "simpang-lima",
        "tembalang",
        "bsb",
        "ngaliyan",
        "banyumanik",
    ]
    assert all(station["cityId"] == "semarang" for station in body["stations"])
    assert all(station["source"] == "model-snapshot" for station in body["stations"])
    assert {station["generatedAt"] for station in body["stations"]} == {body["generatedAt"]}
    assert all(len(station["points"]) == 72 for station in body["stations"])
    assert all(len(station["daily"]) == 3 for station in body["stations"])


def test_jakarta_city_forecast_is_synthetic(client):
    response = client.get("/api/forecast/city", params={"city": "Jakarta", "horizonHours": 24})

    assert response.status_code == 200
    body = response.json()
    assert body["cityId"] == "jakarta"
    assert len(body["stations"]) == 5
    assert all(station["source"] == "synthetic" for station in body["stations"])
    assert all(station["daily"] == [] for station in body["stations"])
    assert {station["generatedAt"] for station in body["stations"]} == {body["generatedAt"]}


def test_city_forecast_unknown_city_returns_404(client):
    response = client.get("/api/forecast/city", params={"city": "Atlantis", "horizonHours": 24})

    assert response.status_code == 404
    assert response.json()["error"]["code"] == "CITY_NOT_FOUND"


def test_city_forecast_invalid_horizon_returns_400(client):
    response = client.get("/api/forecast/city", params={"city": "Semarang", "horizonHours": 50})

    assert response.status_code == 400
    assert response.json()["error"]["code"] == "INVALID_HORIZON"


def test_city_forecast_pins_one_timestamp():
    response = make_service().get_city_forecast("Semarang", 24, now=NOW)

    assert response.generated_at == NOW
    assert all(station.generated_at == NOW for station in response.stations)
    assert [station.station_id for station in response.stations] == [
        "simpang-lima",
        "tembalang",
        "bsb",
        "ngaliyan",
        "banyumanik",
    ]


def test_single_forecast_includes_ids(client):
    response = client.get(
        "/api/forecast",
        params={"city": "semarang", "station": "simpang-lima", "horizonHours": 24},
    )

    body = response.json()
    assert body["cityId"] == "semarang"
    assert body["stationId"] == "simpang-lima"
