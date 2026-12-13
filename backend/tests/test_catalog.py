from app.data import catalog
from app.data.model_store import REGION_STATION_IDS


def test_lists_cities(client):
    response = client.get("/api/cities")

    assert response.status_code == 200
    cities = response.json()
    assert len(cities) == 5
    assert {"id": "semarang", "name": "Semarang"} in cities
    assert {"id": "jakarta", "name": "Jakarta"} in cities


def test_lists_stations_by_city_slug(client):
    response = client.get("/api/stations", params={"city": "semarang"})

    assert response.status_code == 200
    stations = response.json()
    assert len(stations) == 5

    simpang_lima = next(station for station in stations if station["id"] == "simpang-lima")
    assert simpang_lima == {
        "id": "simpang-lima",
        "name": "Simpang Lima",
        "city": "Semarang",
        "latitude": -6.9932,
        "longitude": 110.4203,
        "status": "active",
    }


def test_semarang_stations_match_model_regions(client):
    response = client.get("/api/stations", params={"city": "semarang"})

    assert response.status_code == 200
    station_ids = {station["id"] for station in response.json()}
    assert station_ids == {"simpang-lima", "tembalang", "bsb", "ngaliyan", "banyumanik"}
    assert "pantai-marina" not in station_ids
    assert "kota-lama" not in station_ids
    assert "tugu-muda" not in station_ids


def test_catalog_semarang_matches_snapshot_stations():
    station_ids = {station.id for station in catalog.list_stations("semarang")}

    assert station_ids == set(REGION_STATION_IDS.values())


def test_lists_stations_by_city_name(client):
    response = client.get("/api/stations", params={"city": "Semarang"})

    assert response.status_code == 200
    assert len(response.json()) == 5


def test_stations_without_city_returns_all(client):
    response = client.get("/api/stations")

    assert response.status_code == 200
    assert len(response.json()) == 25


def test_unknown_city_returns_404(client):
    response = client.get("/api/stations", params={"city": "Atlantis"})

    assert response.status_code == 404
    assert response.json()["error"]["code"] == "CITY_NOT_FOUND"


def test_health_check(client):
    response = client.get("/healthz")

    assert response.status_code == 200
    assert response.json() == {"status": "ok"}
