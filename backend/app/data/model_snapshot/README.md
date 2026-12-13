# Model Snapshot (Phase A seed)

`snapshot.json` is the backend-facing, normalized copy of the AI model's latest
daily predictions. It is loaded and validated by `app/data/model_store.py`.

## Provenance

- Seeded from `ai/AQI.ipynb` cell 26 output (origin `2026-12-10`), raw export in
  `ai/outputs/prediksi_ispu_simulasi.csv`.
- Model: `ols-regression-v1` (`regression` / Regresi linear), winner of the
  notebook's 2025 validation.
- All data is **synthetic** (`simulated: true`).

## Schema

- `originDate` — last observed day used by the model.
- `stations.<stationId>.predictions[]` — exactly three rows, `horizon` 1–3,
  `targetDate = originDate + horizon`.
- `raw` — model output before display rounding.
- `ispu` / `category` — half-up rounded, minimum 1; category from ISPU bands.
- `metrics` — validation/test MAE and RMSE, overall and per region/horizon.

## Freshness

The seed covers targets through `2026-12-13` and is stale from `2026-12-14`.
Phase A serves it with a `stale` flag; never silently substitute synthetic data
for stale model data. Replace it with a real export before production use.

## Replacing the snapshot

Generate a new normalized snapshot from a fresh notebook export (Phase B), validate
it, and overwrite this file atomically. The loader caches by path, mtime, and size,
so a replaced file is picked up on the next request.
