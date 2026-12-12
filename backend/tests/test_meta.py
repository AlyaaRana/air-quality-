from app import __version__


def test_root_returns_service_info(client):
    response = client.get("/")

    assert response.status_code == 200
    body = response.json()
    assert body == {
        "service": "NafasKota Forecast API",
        "version": __version__,
        "status": "ok",
        "docs": "/docs",
        "openapi": "/openapi.json",
    }


def test_health_check(client):
    response = client.get("/health")

    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


def test_healthz_alias_still_works(client):
    response = client.get("/healthz")

    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


def test_swagger_docs_available(client):
    response = client.get("/docs")

    assert response.status_code == 200
