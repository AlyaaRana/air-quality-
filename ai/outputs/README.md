# Seed Prediksi ISPU — Provenance

File `prediksi_ispu_simulasi.csv` adalah **snapshot demo** yang disalin dari output
notebook `ai/AQI.ipynb` (cell 26, tabel `latest` yang dicetak saat run selesai)
pada 2026-12-13.

## Isi snapshot

- **Model:** `regression` (Regresi linear), pemenang validasi 2025 dari 21 kandidat.
- **Tanggal asal (origin):** 2026-12-10.
- **Tanggal target:** 2026-12-11 (H+1), 2026-12-12 (H+2), 2026-12-13 (H+3).
- **Daerah:** Simpang Lima, Tembalang, BSB, Ngaliyan, Banyumanik.
- **Baris:** 15 (5 daerah x 3 horizon), semua `simulasi=True`.

## Peringatan

1. Nilai ini berasal dari **data sintetis** (`ISPU_Dummy_Semarang_2023-2026.xlsx`),
   bukan pengukuran kualitas udara nyata.
2. Snapshot ini **kedaluwarsa setelah 2026-12-13**. Jangan sajikan sebagai
   prakiraan terkini tanpa memperbarui snapshot.
3. Nilai `prediksi_mentah` dibatasi 6 desimal sesuai yang tercetak di notebook;
   presisi penuh hanya tersedia dengan menjalankan ulang notebook.
4. File ini adalah artefak provenance. Backend memakai snapshot ternormalisasi di
   `backend/app/data/model_snapshot/snapshot.json`.
5. `koefisien_simulasi.json` (dihasilkan refit, belum ada untuk seed ini) berisi
   koefisien OLS mentah per daerah/horizon. File ini dilacak git sebagai artefak
   provenance seperti CSV; importer menyematkannya sebagai blok `features`
   snapshot lewat `--features`.

## Mengganti dengan ekspor nyata

Ekspor ulang dari notebook (atau pipeline refit Phase B) dengan Excel terbaru,
lalu ganti file ini dan snapshot backend. Runbook ada di `ai/REFIT.md`; rencana
lengkap ada di `.agents/plan2-2026-12-13.md`.
