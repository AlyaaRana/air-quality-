"""Read-only API for 15 simulated Semarang predictions; no training dependencies."""

import csv
import hashlib
import io
import json
import math
from datetime import date, timedelta
from decimal import ROUND_HALF_UP, Decimal
from pathlib import Path
from typing import Literal

from fastapi import FastAPI, HTTPException, Response

REGIONS = ("Simpang Lima", "Tembalang", "BSB", "Ngaliyan", "Banyumanik")
FIELDS = (
    "simulasi",
    "daerah",
    "tanggal_asal",
    "tanggal_target",
    "horizon",
    "metode",
    "konfigurasi",
    "prediksi_mentah",
    "ispu",
    "kategori",
)
ORDERS = ("100", "200", "101", "011", "110")
FAMILIES = {
    "naive": "Naïve",
    "seasonal_naive": "Seasonal Naïve",
    "ses": "Exponential Smoothing",
    "damped_holt": "Exponential Smoothing",
    "seasonal_ets": "Exponential Smoothing",
    "regression": "Regresi linear",
    **{f"arima_{o}": "ARIMA" for o in ORDERS},
    **{f"sarima_{o}_{s}": "SARIMA" for o in ORDERS for s in ("1007", "0017")},
}
SNAPSHOT = Path(__file__).with_name("predictions.json")


def _calendar_date(value):
    day = date.fromisoformat(value)
    if day.isoformat() != value:
        raise ValueError("Tanggal harus YYYY-MM-DD")
    return day


def validate_records(records):
    """Reject incomplete, nonsimulated, inconsistent or extra fields."""
    if not isinstance(records, list) or len(records) != 15:
        raise ValueError("Harus terdapat 15 prediksi")
    pairs = set()
    origins, configs = set(), set()
    for row in records:
        if not isinstance(row, dict) or set(row) != set(FIELDS) or row["simulasi"] is not True:
            raise ValueError("Kolom ekspor tidak sesuai")
        region, h = row["daerah"], row["horizon"]
        if region not in REGIONS or type(h) is not int or h not in (1, 2, 3):
            raise ValueError("Daerah atau horizon tidak sesuai")
        pairs.add((region, h))
        origin = _calendar_date(row["tanggal_asal"])
        origins.add(origin)
        if origin < date(2026, 12, 10) or _calendar_date(row["tanggal_target"]) != origin + timedelta(days=h):
            raise ValueError("Tanggal prediksi tidak sesuai")
        key = row["konfigurasi"]
        configs.add(key)
        if key not in FAMILIES or row["metode"] != FAMILIES[key]:
            raise ValueError("Metode dan konfigurasi tidak sesuai")
        raw = row["prediksi_mentah"]
        if type(raw) not in (int, float) or not math.isfinite(raw):
            raise ValueError("Prediksi mentah tidak valid")
        ispu = max(1, int(Decimal(str(raw)).to_integral_value(rounding=ROUND_HALF_UP)))
        category = (
            "Baik"
            if ispu <= 50
            else "Sedang"
            if ispu <= 100
            else "Tidak Sehat"
            if ispu <= 200
            else "Sangat Tidak Sehat"
            if ispu <= 300
            else "Berbahaya"
        )
        if type(row["ispu"]) is not int or row["ispu"] != ispu or row["kategori"] != category:
            raise ValueError("ISPU tampilan tidak sesuai")
    if len(pairs) != 15 or len(origins) != 1 or len(configs) != 1:
        raise ValueError("Prediksi tidak lengkap atau tidak konsisten")
    return sorted(
        (dict(row) for row in records), key=lambda row: (REGIONS.index(row["daerah"]), row["horizon"])
    )


def read_export(path, expected_sha256=None):
    """Read the fixed experiment CSV, with no history or extra columns allowed."""
    records = []
    raw = Path(path).read_bytes()
    if expected_sha256 is not None and hashlib.sha256(raw).hexdigest() != expected_sha256:
        raise ValueError("File prediksi berubah")
    with io.StringIO(raw.decode("utf-8"), newline="") as file:
        reader = csv.DictReader(file, strict=True)
        if tuple(reader.fieldnames or ()) != FIELDS:
            raise ValueError("Kolom ekspor tidak sesuai")
        for row in reader:
            if set(row) != set(FIELDS) or row["simulasi"] not in ("True", "true"):
                raise ValueError("Baris ekspor tidak sesuai")
            row.update(
                simulasi=True,
                horizon=int(row["horizon"]),
                prediksi_mentah=float(row["prediksi_mentah"]),
                ispu=int(row["ispu"]),
            )
            records.append(row)
            if len(records) > 15:
                raise ValueError("Terlalu banyak prediksi")
    return validate_records(records)


def _snapshot():
    return json.loads(SNAPSHOT.read_text(encoding="utf-8"))


def create_app(load_records=_snapshot):
    """Only the server chooses the source; callers choose the horizon."""
    app = FastAPI(
        title="ISPU Semarang — SIMULASI",
        version="1.0",
        description="Data sintetis, bukan pengukuran kualitas udara nyata.",
        docs_url=None,
        redoc_url=None,
        openapi_url=None,
    )

    @app.get("/v1/predictions")
    def predictions(response: Response, days: Literal["1", "2", "3"] = "3"):
        try:
            rows = validate_records(load_records())
        except (OSError, ValueError, TypeError, KeyError, OverflowError, csv.Error):
            raise HTTPException(
                status_code=503,
                detail="Prediksi simulasi belum tersedia atau tidak valid.",
                headers={"Cache-Control": "no-store"},
            ) from None
        response.headers["Cache-Control"] = "no-store"
        return {
            "simulasi": True,
            "days": int(days),
            "predictions": [row for row in rows if row["horizon"] <= int(days)],
        }

    return app


app = create_app()
