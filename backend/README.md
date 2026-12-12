# NafasKota Backend

FastAPI service for the NafasKota air-quality forecast dashboard.

**Milestone 1** serves deterministic synthetic data that follows the exact
response contract the frontend validates in
`src/features/air-quality-forecast/services/forecastApi.ts`. The city/station
catalogue mirrors `src/features/air-quality-forecast/data/mockForecastData.ts`.

## Requirements

- Python 3.11+

## Setup

```bash
cd backend
python -m venv .venv
source .venv/bin/activate
pip install -e ".[dev]"
cp .env.example .env
```

## Run

```bash
uvicorn app.main:app --reload --port 8000
```

Interactive docs: <http://localhost:8000/docs>

## Endpoints

| Method | Path | Description |
|---|---|---|
| GET | `/` | Service metadata (name, version, docs links) |
| GET | `/health` | Liveness check (alias: `/healthz`) |
| GET | `/api/forecast?city=&station=&horizonHours=` | Hourly forecast points (24/48/72) |
| GET | `/api/cities` | City master |
| GET | `/api/stations?city=` | Station master (all stations if `city` omitted) |

`city` and `station` accept either display names (`Semarang`, `Simpang Lima`)
or slugs (`semarang`, `simpang-lima`).

```bash
curl "http://localhost:8000/api/forecast?city=Semarang&station=Simpang%20Lima&horizonHours=72"
```

### Errors

All errors use the envelope from `BACKEND_INTEGRATION.md` §13:

```json
{
  "error": {
    "code": "STATION_NOT_FOUND",
    "message": "Stasiun 'X' tidak ditemukan di Semarang."
  }
}
```

| Status | Code | When |
|---|---|---|
| 400 | `INVALID_HORIZON` | `horizonHours` not in 24/48/72 |
| 400 | `INVALID_REQUEST` | Missing/mistyped parameters |
| 404 | `CITY_NOT_FOUND` | Unknown city |
| 404 | `STATION_NOT_FOUND` | Unknown station for the city |

## Test

```bash
pytest
```

## Layout

```text
app/
  main.py                 FastAPI app, CORS, error handlers
  core/                   Settings and error envelope
  schemas/                Pydantic models (camelCase output)
  data/catalog.py         City/station master data
  data/synthetic.py       Deterministic AQI generator
  services/cache.py       In-memory TTL cache (Redis-shaped protocol)
  services/forecast_service.py
  api/                    Routers
tests/                    Contract tests
```

## Next milestones

1. TimescaleDB schema + Alembic migrations, seeded from this catalogue.
2. Ingestion (Open-Meteo/OpenAQ) behind the scheduler.
3. LightGBM inference, persisted forecasts, model/SHAP/accuracy endpoints.
4. Redis cache, rate limiting, model versioning.
