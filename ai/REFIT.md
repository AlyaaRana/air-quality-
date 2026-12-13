# Refit Model ISPU — Runbook

Dokumen ini menjelaskan cara memperbarui snapshot model yang disajikan backend
(`backend/app/data/model_snapshot/snapshot.json`) dari paket `ai/ispu`.

Semua angka bersifat **simulasi** (`simulated: true`) karena data latih adalah
dummy sintetis. Jangan menghapus flag tersebut.

## Artefak yang dibutuhkan

| Artefak | Format | Wajib | Sumber |
|---|---|---|---|
| Riwayat harian | Excel, sheet `Data ISPU`, kolom `Tanggal, Daerah, ISPU, Kategori` | ya | `ISPU_Dummy_Semarang_2023-2026.xlsx` (atau ekspor riwayat terbaru) |
| Kunci keputusan | `selection.json` | ya | Notebook `ai/AQI.ipynb` bagian 4 (validasi 2025) |
| Baris uji mentah | `uji_mentah_simulasi.csv` | tidak | Notebook bagian 5; jika tidak ada, refit menjalankan ulang backtest uji |
| Ekspor CSV | `prediksi_ispu_simulasi.csv`, `evaluasi_simulasi.csv` | hanya untuk jalur importer | Notebook bagian 5 |
| Koefisien OLS | `koefisien_simulasi.json` | tidak | Dihasilkan `ispu.refit` saat pemenang `regression`; diteruskan ke importer via `--features` |

Aturan data yang harus dipenuhi `read_daily`:

- grid harian lengkap 2023-01-01 hingga sedikitnya 2026-12-10, lima daerah;
- `ISPU` bilangan bulat positif; `Kategori` sama dengan `display_value(ISPU)`;
- tanggal tanpa jam dan tanpa zona waktu.

`selection.json` mengikat SHA-256 data 2023-01-01…2025-12-31
(`data_identity`). **Jangan mengubah data sebelum 2026**: `load_selection` akan
menolak dan refit berhenti. Untuk memperpanjang riwayat, tambahkan baris baru
setelah tanggal terakhir; data lama harus identik.

`selection.json` tidak dapat dibuat ulang dari keluaran notebook. Jalankan
bagian 4 notebook sekali (atau minta tim AI mengekspornya) sebelum refit pertama.
Berkas ini juga mencatat `package_versions`, yang dipakai sebagai peringatan
drift versi.

## Lingkungan

ML tidak pernah masuk ke runtime API. Pakai venv terpisah:

```bash
cd ai
python3.12 -m venv .venv          # 3.12 adalah target reproducible
.venv/bin/pip install -e ".[dev]"
```

Python 3.14 juga dapat dipakai (semua dependensi punya wheel `cp314`), tetapi
pandas akan ter-resolve ke 3.x. Bandingkan dengan `package_versions` di kunci
sebelum mempercayai angka.

## Refit manual

```bash
cd ai
.venv/bin/python -m ispu.refit \
  --history data/ISPU.xlsx \
  --selection outputs/selection.json \
  --test-raw outputs/uji_mentah_simulasi.csv \
  --out ../backend/app/data/model_snapshot/snapshot.json
```

Alur:

1. `read_daily` memvalidasi workbook.
2. `load_selection` memeriksa `data_identity` terhadap data 2023–2025.
3. `can_publish` memastikan uji akhir pemenang lengkap; jika gagal, keluar dengan
   kode `2` dan tidak menulis apa pun.
4. `forecast_latest` melatih ulang pemenang per daerah melalui data terakhir.
5. `prediksi_ispu_simulasi.csv` dan `evaluasi_simulasi.csv` ditulis atomik ke
   `ai/outputs/`. Bila pemenang adalah `regression`, refit juga menulis
   `koefisien_simulasi.json` secara atomik.
6. `backend/scripts/import_model_snapshot.py` membangun dan memvalidasi snapshot,
   lalu menggantinya secara atomik. Blok `periods` disalin dari `selection.json`;
   blok `features` disematkan dari `koefisien_simulasi.json`.

Bentuk `koefisien_simulasi.json`:

```json
{
  "configuration": "regression",
  "featureNames": ["lag_0", "lag_1", "lag_2", "same_weekday", "rolling_7",
                   "weekday_1", "weekday_2", "weekday_3", "weekday_4", "weekday_5", "weekday_6"],
  "byRegion": {
    "Simpang Lima": {
      "1": {"intercept": 0.0, "coefficients": [0.0, "…"]},
      "2": {"intercept": 0.0, "coefficients": [0.0, "…"]},
      "3": {"intercept": 0.0, "coefficients": [0.0, "…"]}
    }
  }
}
```

Ini koefisien OLS mentah per daerah/horizon, bukan SHAP. `--dry-run` tidak
menulis berkas koefisien maupun CSV.

Opsi:

- `--dry-run` — cetak origin dan MAE/RMSE per horizon; tidak menulis berkas.
- `--strict-versions` — gagal jika versi paket berbeda dari `package_versions`.
- `--outputs DIR` — lokasi CSV antara (default `ai/outputs`).
- `--generated-at ISO8601` — stempel waktu dengan zona waktu, misalnya
  `2026-12-13T00:00:00+07:00`.

Kegagalan apa pun sebelum `os.replace` meninggalkan snapshot lama utuh.

## Jalur importer saja (tanpa Excel)

Jika tim hanya dapat membagikan CSV, gunakan backend langsung:

```bash
cd backend
.venv/bin/python -m scripts.import_model_snapshot \
  --predictions ../ai/outputs/prediksi_ispu_simulasi.csv \
  --evaluation ../ai/outputs/evaluasi_simulasi.csv \
  --selection ../ai/outputs/selection.json \
  --features ../ai/outputs/koefisien_simulasi.json \
  --out app/data/model_snapshot/snapshot.json
```

`--features` opsional; tanpa berkas itu snapshot tetap valid tetapi
`/api/model/features` mengembalikan `coefficients_not_exported`.

Catatan: importer memakai metrik validasi dari `evaluasi_simulasi.csv` bila ada.
Jika tidak ada (misalnya refit dari kunci tanpa audit validasi), nilai diambil
dari `selection.json.configurations[winner]`. Bila keduanya ada dan berbeda,
importer menolak.

## Workflow manual

`.github/workflows/refit-model.yml` berjalan hanya lewat `workflow_dispatch`.
Workflow gagal cepat dengan `::error::` jika workbook, kunci, atau baris uji
mentah belum tersedia. Tidak ada commit otomatis: snapshot diunggah sebagai
artefak untuk ditinjau dan di-commit manual.

## Kebijakan kesegaran

- Snapshot segar sampai tanggal target terakhir + `MODEL_STALE_GRACE_DAYS`.
- Setelah itu, API tetap menyajikan snapshot dengan `stale: true`; data tidak
  pernah diganti diam-diam dengan sintetis.
- `MODEL_STRICT=true` mengubah kegagalan snapshot menjadi `503 MODEL_UNAVAILABLE`.
- Pemeriksaan operasional:

  ```bash
  cd backend
  .venv/bin/python -m scripts.check_snapshot --snapshot app/data/model_snapshot/snapshot.json
  ```

  Kode keluar: `0` segar, `1` kedaluwarsa, `2` tidak valid/hilang.

## Kepemilikan dan irama

- Pemilik: tim backend, dengan artefak masukan dari tim AI.
- Irama yang disarankan: mingguan setelah riwayat diperbarui, atau setiap kali
  notebook menghasilkan `selection.json` baru.
- Commit snapshot hanya jika `originDate` atau nilai prediksi berubah;
  `generatedAt` selalu berubah dan tidak perlu memicu commit sendiri.
- Jangan pernah menyajikan snapshot tanpa `simulated: true`.

## Batasan yang diketahui

- Confidence masih heuristik `clamp(round(100 − MAE), 60, 90)`; kalibrasi dari
  `category_error_rate` ditunda ke fase berikutnya.
- Bounds memakai `raw ± RMSE` per horizon, bukan interval terkalibrasi.
- Model hanya mencakup lima daerah Semarang; kota lain tetap sintetis.
- Reproduksi 15 prediksi seed belum diuji karena Excel dan `selection.json`
  asli belum tersedia.
