# NafasKota Backend

FastAPI service for the NafasKota air-quality forecast dashboard.

The four non-Semarang cities serve deterministic synthetic data. Semarang's
five stations are served from a frozen snapshot of the AI team's OLS regression
model (`ai/AQI.ipynb`). Both sources follow the contract the frontend validates
in `src/features/air-quality-forecast/services/forecastApi.ts`.

**All values are simulated.** The snapshot is trained on synthetic data and is
not a real air-quality measurement or forecast.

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
| GET | `/api/forecast?city=&station=&horizonHours=` | Hourly points (24/48/72); Semarang model stations come from the AI snapshot |
| GET | `/api/cities` | City master |
| GET | `/api/stations?city=` | Station master (all stations if `city` omitted) |

`city` and `station` accept either display names (`Semarang`, `Simpang Lima`)
or slugs (`semarang`, `simpang-lima`).

```bash
curl "http://localhost:8000/api/forecast?city=Semarang&station=Simpang%20Lima&horizonHours=72"
```

## AI model snapshot

Semarang's five stations (`simpang-lima`, `tembalang`, `bsb`, `ngaliyan`,
`banyumanik`) are served from a frozen model snapshot:

```text
ai/AQI.ipynb (cell 26)
  → ai/outputs/prediksi_ispu_simulasi.csv       (provenance, notebook format)
  → app/data/model_snapshot/snapshot.json       (normalized, validated at load)
```

The model is `regression` / OLS (the notebook's 2025 validation winner), trained
on **synthetic** data. It predicts daily ISPU for H+1…H+3. The seed snapshot has
origin `2026-12-10` and targets `2026-12-11`…`2026-12-13`.

### Response rules

- `source` is `model-snapshot` for Semarang model stations and `synthetic` for
  everything else. `simulated` is always `true` for now.
- `daily` is the authoritative model output (capped at `horizonHours / 24`
  entries); `points` is hourly interpolation and every point has
  `derived: true`.
- Hourly anchors sit at 12:00 Asia/Jakarta. Values are flat before the first and
  after the last anchor; there is no invented diurnal cycle.
- `confidence = clamp(round(100 − per-region MAE), 60, 90)` — a heuristic, not a
  calibrated probability.
- Bounds are `raw ± per-horizon RMSE`, clamped so `lowerBound ≤ aqi ≤ upperBound`.
  They approximate ±1σ, not a calibrated interval.
- `stale` becomes `true` after the last target date plus
  `MODEL_STALE_GRACE_DAYS`. Stale data is still served, never silently replaced.

The seed is **stale from 2026-12-14**. Phase B replaces it with a reproducible
offline refit; until then, treat the responses as a labelled demo.

### Configuration

| Variable | Default | Meaning |
|---|---|---|
| `MODEL_SNAPSHOT_PATH` | packaged snapshot | Snapshot file; relative paths resolve against `backend/` |
| `MODEL_STRICT` | `false` | Return `503 MODEL_UNAVAILABLE` instead of falling back to synthetic |
| `MODEL_STALE_GRACE_DAYS` | `0` | Days after the last target before `stale: true` |

### Refreshing the snapshot

Generate a new normalized snapshot (Phase B `ai.refit`), validate it, and replace
`app/data/model_snapshot/snapshot.json` atomically. The loader caches by path,
mtime, and size; API cache keys include the snapshot fingerprint, so a replaced
file is served on the next request.

## Errors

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
| 503 | `MODEL_UNAVAILABLE` | Snapshot invalid or missing with `MODEL_STRICT=true` |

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
  data/synthetic.py       Deterministic AQI generator (non-Semarang cities)
  data/model_store.py     Snapshot loader, validation, fingerprint
  data/model_snapshot/    Normalized AI snapshot + provenance notes
  services/cache.py       In-memory TTL cache (Redis-shaped protocol)
  services/forecast_service.py   Model-vs-synthetic routing, staleness
  services/model_forecast.py     Daily snapshot → hourly derived points
  api/                    Routers
tests/                    Contract and snapshot tests
```

## Next milestones

1. Phase B: extract `ai/ispu`, add `ai/refit.py`, replace the seed snapshot with
   a reproducible daily refit and real exports from the AI team.
2. Phase C: `/api/model/summary|accuracy|features` (OLS coefficients, not SHAP),
   then wire the dashboard to the API.
3. TimescaleDB schema + Alembic migrations, ingestion behind a scheduler.
4. Redis cache, rate limiting, model versioning.
