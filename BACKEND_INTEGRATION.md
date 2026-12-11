# Dokumentasi Integrasi Frontend dan Backend - NafasKota

Dokumen ini menjadi acuan teknis untuk menghubungkan aplikasi frontend NafasKota
React/Vite dengan backend prediksi kualitas udara. Dokumen mencakup arsitektur,
kontrak API, tipe data, lokasi kode, konfigurasi, alur integrasi, testing, dan
ketentuan produksi.

## 1. Ringkasan Status

### Frontend

- Framework: React 19 + TypeScript + Vite
- Styling: Tailwind CSS
- Entry aplikasi: `src/main.tsx`
- Fitur utama: `src/features/air-quality-forecast`
- Sumber data saat ini: dummy dan simulasi matematis lokal
- Client API: tersedia di `src/features/air-quality-forecast/services/forecastApi.ts`
- Build produksi: lulus dengan `npm run build`

### Backend

Backend belum dipanggil oleh dashboard. Implementasi backend yang direkomendasikan
adalah FastAPI, PostgreSQL/TimescaleDB, Redis cache, scheduler, serta model ML
seperti XGBoost atau LightGBM.

Semua angka dummy saat ini hanya untuk demonstrasi UI. Angka tersebut tidak boleh
dianggap sebagai hasil pengukuran atau prediksi model nyata.

---

## 2. Arsitektur Target

```text
Sensor/OpenAQ/BMKG/Open-Meteo
            |
            v
      Data Ingestion
            |
            v
    PostgreSQL/TimescaleDB
            |
            v
  Feature Engineering + Model
            |
            v
 FastAPI + Redis Cache
            |
            v
  GET /api/forecast
            |
            v
 React Dashboard NafasKota
```

---

## 3. Struktur File Penting

| File | Fungsi |
|---|---|
| `src/main.tsx` | Entry React dan mounting aplikasi |
| `src/features/air-quality-forecast/pages/AirQualityForecastPage.tsx` | Komposisi halaman utama |
| `src/features/air-quality-forecast/hooks/useForecastDashboard.ts` | State utama dashboard dan tempat integrasi API |
| `src/features/air-quality-forecast/services/forecastApi.ts` | Client HTTP, URL, dan validasi response |
| `src/features/air-quality-forecast/data/forecastTypes.ts` | Tipe TypeScript request dan response |
| `src/features/air-quality-forecast/data/mockForecastData.ts` | Data kota/stasiun dan engine simulasi dummy |
| `src/features/air-quality-forecast/data/mockModelData.ts` | Pipeline, SHAP, akurasi, dan KPI model dummy |
| `src/features/air-quality-forecast/components/IsometricCityMap.tsx` | Peta isometrik dan marker stasiun |
| `src/features/air-quality-forecast/components/TrendChart72H.tsx` | Grafik trend historis dan forecast |
| `src/features/air-quality-forecast/components/tabs/MapTab.tsx` | Tab peta |
| `src/features/air-quality-forecast/components/tabs/ComparisonTab.tsx` | Perbandingan kota/stasiun |
| `src/features/air-quality-forecast/components/tabs/DailyForecastTab.tsx` | Prakiraan harian dan heatmap |
| `src/features/air-quality-forecast/components/tabs/ModelTab.tsx` | Informasi arsitektur dan performa model |

---

## 4. Lokasi Dummy yang Harus Diganti

### 4.1. Kota dan Stasiun

Lokasi:

- `src/features/air-quality-forecast/data/mockForecastData.ts`
- Konstanta `CITIES`

Dummy berisi nama kota, koordinat UI, offset stasiun, dan AQI dasar.

Backend sebaiknya menyediakan daftar master kota dan stasiun. Nilai posisi visual
`u`, `v`, dan `sub` dapat tetap frontend, tetapi `stationId`, nama, koordinat, dan
metadata operasional sebaiknya berasal dari backend.

### 4.2. AQI dan Perhitungan Prakiraan

Lokasi:

- `src/features/air-quality-forecast/hooks/useForecastDashboard.ts`
- `src/features/air-quality-forecast/data/mockForecastData.ts`
- Fungsi `computeFactors`, `computeStationAqi`, `computeWeather`

Dummy saat ini menghitung AQI menggunakan waktu, cuaca sintetis, basis kota,
offset stasiun, dan override simulasi. Hasil ini harus diganti dengan
`ForecastResponse.points` dari backend.

### 4.3. Polutan dan Cuaca

Lokasi:

- `src/features/air-quality-forecast/data/mockForecastData.ts`
- Fungsi `computePollutants` dan `computeWeather`

Data berikut seharusnya berasal dari sensor atau backend:

- PM2.5
- PM10
- O3
- NO2
- SO2
- CO
- suhu
- kelembapan
- kecepatan angin
- curah hujan
- tingkat lalu lintas, bila dipakai

### 4.4. Confidence dan Ambang Ketidakpastian

Lokasi:

- `computeConfidence`
- `computeUncertainty`
- `TrendChart72H`

Nilai confidence dan interval prediksi sebaiknya dihitung oleh backend/model.
Frontend hanya melakukan visualisasi, bukan rekalkulasi statistik.

### 4.5. Grafik, Peta, dan Perbandingan

- Grafik trend: `src/features/air-quality-forecast/components/TrendChart72H.tsx`
- Peta: `src/features/air-quality-forecast/components/IsometricCityMap.tsx`
- Tabel stasiun: `components/tabs/ComparisonTab.tsx`
- Heatmap harian: `components/tabs/DailyForecastTab.tsx`

Semua komponen tersebut saat ini memakai hasil fungsi mock. Ganti input mereka
menjadi forecast point dan observasi aktual dari backend.

### 4.6. Tab Model

Lokasi:

- `src/features/air-quality-forecast/data/mockModelData.ts`
- `src/features/air-quality-forecast/components/tabs/ModelTab.tsx`

Data dummy berikut perlu diganti:

- `PIPELINE_STEPS`
- `SHAP_FEATURES`
- `MODEL_SUMMARY`
- `getMockModelAccuracy`

Data SHAP, akurasi, MAE, dan R2 harus berasal dari hasil evaluasi model, bukan
perhitungan sintetik frontend.

---

## 5. Konfigurasi Frontend

Salin `.env.example` menjadi `.env.local`.

```env
VITE_FORECAST_API_URL=http://localhost:8000
```

Penggunaan API:

```ts
import { createForecastApi } from './services/forecastApi';

const api = createForecastApi(import.meta.env.VITE_FORECAST_API_URL);

const forecast = await api.getForecast({
  city: 'Semarang',
  station: 'Simpang Lima',
  horizonHours: 72,
});
```

Untuk deployment:

```env
VITE_FORECAST_API_URL=https://api.domain-anda.go.id
```

Jangan commit `.env.local` atau credential backend ke repository.

---

## 6. Kontrak Forecast Utama

### Request

```http
GET /api/forecast?city=Semarang&station=Simpang%20Lima&horizonHours=72
Accept: application/json
```

Parameter:

| Parameter | Tipe | Wajib | Keterangan |
|---|---|---|---|
| `city` | string | Ya | Nama kota atau `cityId` |
| `station` | string | Ya | Nama stasiun atau `stationId` |
| `horizonHours` | integer | Ya | Horizon 24, 48, atau 72 |

Nilai parameter sebaiknya menggunakan ID stabil agar nama kota/stasiun tidak
bergantung pada penulisan atau UI.

### Response

Lokasi tipe:
`src/features/air-quality-forecast/data/forecastTypes.ts`

```json
{
  "city": "Semarang",
  "station": "Simpang Lima",
  "horizonHours": 72,
  "generatedAt": "2026-12-11T15:57:47+07:00",
  "model": "lightgbm-aqi-v1",
  "points": [
    {
      "timestamp": "2026-12-11T16:00:00+07:00",
      "aqi": 68,
      "confidence": 91,
      "lowerBound": 61,
      "upperBound": 75
    }
  ]
}
```

Aturan response:

- `city`, `station`, `generatedAt`, dan `model` bertipe string yang valid.
- `horizonHours` bertipe number.
- `points` berupa array dan tidak boleh kosong untuk prakiraan tersedia.
- `timestamp` memakai format ISO 8601.
- `aqi`, `confidence`, `lowerBound`, dan `upperBound` bertipe number.
- Titik harus berurutan dari waktu terdekat ke terjauh.
- Selang waktu antar titik idealnya satu jam.
- Nilai AQI tidak boleh dikirim sebagai string.

Catatan: response saat ini belum memiliki PM2.5, PM10, cuaca, atau faktor SHAP.
Penambahan field harus didaftarkan dan divalidasi di `forecastTypes.ts`.

---

## 7. Endpoint Tambahan yang Direkomendasikan

### Master Kota

```http
GET /api/cities
```

```json
[
  { "id": "semarang", "name": "Semarang" }
]
```

### Master Stasiun

```http
GET /api/stations?city=Semarang
```

```json
[
  {
    "id": "simpang-lima",
    "name": "Simpang Lima",
    "city": "Semarang",
    "latitude": -6.9932,
    "longitude": 110.4203,
    "status": "active"
  }
]
```

### Ringkasan Model

```http
GET /api/model/summary?city=Semarang&horizonHours=48
```

Contoh field:

- `rSquared`
- `modelCount`
- `horizons`
- `modelName`
- `lastEvaluatedAt`

### SHAP Feature

```http
GET /api/model/features?city=Semarang&horizonHours=48
```

Respons harus berisi nama fitur, nilai kepentingan, dan urutan peringkat.

### Evaluasi Model

```http
GET /api/model/accuracy?city=Semarang&horizonHours=48
```

Respons harus berisi aktual, prediksi, MAE, MAPE/akurasi kategori, dan rentang
tanggal evaluasi.

---

## 8. Integrasi ke Dashboard

Tambahkan integrasi API di `useForecastDashboard.ts`.

Contoh alur state yang disarankan:

```ts
const [forecast, setForecast] = useState<ForecastResponse | null>(null);
const [loadingForecast, setLoadingForecast] = useState(false);
const [forecastError, setForecastError] = useState<string | null>(null);

useEffect(() => {
  const controller = new AbortController();

  setLoadingForecast(true);
  setForecastError(null);

  createForecastApi(import.meta.env.VITE_FORECAST_API_URL)
    .getForecast(
      {
        city,
        station: activeStation.name,
        horizonHours: 72,
      },
      controller.signal
    )
    .then(setForecast)
    .catch((error) => {
      if (error instanceof DOMException && error.name === 'AbortError') return;
      setForecastError(error instanceof Error ? error.message : 'Gagal memuat prakiraan');
    })
    .finally(() => setLoadingForecast(false));

  return () => controller.abort();
}, [city, stationIdx]);
```

Nilai yang perlu dipindahkan:

- AQI aktif dari point pada waktu terpilih
- AQI seluruh stasiun pada waktu terpilih
- Grafik 72 jam dari `points`
- Confidence dan interval
- Prakiraan harian
- Heatmap
- Peringkat stasiun
- Waktu terbaik di luar ruangan
- Status peringatan

Simulasi dummy boleh dipertahankan sebagai fallback demo atau mode offline, tetapi
harus jelas ditandai di UI agar tidak dikira data real-time.

---

## 9. Handling UI

Frontend wajib menangani empat kondisi:

1. Loading: tampilkan skeleton atau indikator pemuatan.
2. Success: gunakan data backend.
3. API error: tampilkan pesan error yang jelas.
4. Data kosong: tampilkan pesan bahwa prakiraan belum tersedia.

Jangan diam-diam mengganti error dengan angka dummy. Jika fallback digunakan,
tambahkan label:

- `Data demonstrasi`
- `Data tidak tersedia`
- `Menggunakan simulasi lokal`

---

## 10. Kebutuhan Backend

### Data

- PostgreSQL atau TimescaleDB
- Tabel kota
- Tabel stasiun
- Tabel observasi sensor
- Tabel cuaca
- Tabel hasil prediksi
- Tabel evaluasi model
- Timestamp zona waktu Asia/Jakarta

### Runtime

- FastAPI
- Model ML yang tersimpan dan punya versi
- APScheduler atau scheduler terpisah
- Redis cache untuk endpoint berfrekuensi tinggi
- CORS untuk origin frontend
- Environment variable untuk database, API eksternal, dan secret

### Sumber Data

Backend dapat mengintegrasikan salah satu atau gabungan:

- Sensor IoT
- OpenAQ
- BMKG
- Open-Meteo
- API pemerintah daerah

Nilai sumber, timestamp, kualitas data, dan status observasi sebaiknya disimpan
agar dapat diaudit.

---

## 11. Gambaran AI untuk Prakiraan

Backend dapat menggunakan model machine learning atau time-series untuk
memproses data kualitas udara dan cuaca menjadi perkiraan AQI 24, 48, dan 72 jam.

Secara ringkas:

```text
Data historis AQI + data cuaca
    -> proses backend dan model AI
    -> prediksi AQI per stasiun
    -> dikirim melalui GET /api/forecast
```

Contoh model awal yang dapat dipilih tim AI:

- LightGBM atau XGB untuk data tabular
- Model time-series untuk pola per jam
- LSTM hanya bila dibutuhkan dan data mencukupi

Frontend tidak perlu mengetahui atau mengimplementasikan perhitungan model.
Frontend hanya menerima hasil akhir dari backend:

- AQI prediksi
- confidence
- batas bawah dan atas prediksi
- timestamp
- nama atau versi model

Detail pemilihan model, training, SHAP, fitur, serta evaluasi dapat diputuskan
langsung oleh tim AI. Dokumentasi teknis detail disarankan disimpan terpisah
dalam dokumentasi tim AI/model.

---

## 12. CORS dan Security

Untuk development:

```python
allow_origins=["http://localhost:5173"]
```

Untuk production:

- Hanya izinkan domain frontend resmi.
- Jangan memakai `allow_origins=["*"]` jika ada cookie/auth.
- Gunakan HTTPS.
- Batasi rate limit.
- Batasi parameter agar tidak menyebabkan query berlebihan.
- Jangan memaparkan database credential atau API key.
- Gunakan secret manager untuk credential produksi.
- Validasi city dan station di backend.

---

## 13. Error Contract

Contoh error:

```json
{
  "error": {
    "code": "FORECAST_NOT_FOUND",
    "message": "Prakiraan untuk stasiun tersebut belum tersedia"
  }
}
```

HTTP status disarankan:

| Kondisi | Status |
|---|---|
| Parameter tidak valid | 400 |
| Kota/stasiun tidak ditemukan | 404 |
| Limit rate terlampaui | 429 |
| Data/model internal gagal | 500 |
| Model/sumber sedang tidak tersedia | 503 |

Client saat ini memiliki pesan error berdasarkan `response.status`,
`response.statusText`, dan validasi shape JSON.

---

## 14. Urutan Integrasi

1. Jalankan backend FastAPI pada `http://localhost:8000`.
2. Sediakan endpoint `GET /api/forecast`.
3. Uji endpoint melalui browser, curl, atau Postman.
4. Tambahkan CORS untuk `http://localhost:5173`.
5. Isi `VITE_FORECAST_API_URL` pada `.env.local`.
6. Tambahkan state loading/error di `useForecastDashboard.ts`.
7. Panggil `createForecastApi()` saat kota/stasiun berubah.
8. Petakan `ForecastResponse.points` ke AQI aktif.
9. Ganti grafik 72 jam.
10. Ganti ranking dan tabel stasiun.
11. Ganti heatmap dan perkiraan harian.
12. Ganti peta dengan nilai stasiun aktual.
13. Ganti tab Model dengan endpoint model/evaluasi.
14. Hapus atau tandai fallback simulasi.
15. Jalankan test dan build produksi.

---

## 15. Pengujian API

Contoh PowerShell/curl:

```powershell
curl "http://localhost:8000/api/forecast?city=Semarang&station=Simpang%20Lima&horizonHours=72"
```

Test frontend yang perlu ditambahkan:

- Response berhasil dengan 72 titik.
- Response dengan `points` kosong.
- JSON shape tidak valid.
- HTTP status 404.
- HTTP status 500.
- Request dibatalkan saat kota berubah.
- Loading state.
- Error state.
- Peta dan grafik menerima AQI dari backend.
- Perubahan stasiun tidak memakai nilai stasiun lama.
- Batas waktu prediksi terdekat dan terjauh.

---

## 16. Pengujian Frontend

```powershell
npm run dev
npm run build
npm run preview
```

Checklist manual:

- Aplikasi terbuka di `http://localhost:5173`.
- Tidak ada error CORS.
- Ganti kota memperbarui daftar stasiun.
- Ganti stasiun memperbarui AQI.
- Tab Peta, Banding, Hari, dan Model tampil tanpa error.
- Grafik menampilkan 72 jam dari response backend.
- Loading dan error dapat terlihat.
- Tidak ada NaN atau undefined di UI.
- Waktu memakai zona Jakarta.
- Build produksi tidak memiliki TypeScript error.

---

## 17. Checklist Implementasi Lengkap

### Frontend

- [ ] Tambahkan loading/error state
- [ ] Panggil `createForecastApi()` dari dashboard
- [ ] Batalkan request lama dengan `AbortController`
- [ ] Petakan AQI point ke semua komponen
- [ ] Ganti grafik dummy
- [ ] Ganti heatmap dummy
- [ ] Ganti ranking dan tabel stasiun
- [ ] Ganti data tab Model
- [ ] Tambahkan fallback demo yang jelas
- [ ] Sembunyikan fallback jika production
- [ ] Tambahkan test integrasi

### Backend

- [ ] Buat endpoint `/api/forecast`
- [ ] Buat endpoint kota/stasiun
- [ ] Buat endpoint model/evaluasi
- [ ] Siapkan schema database
- [ ] Siapkan ingest sensor/cuaca
- [ ] Siapkan scheduler retraining/inference
- [ ] Siapkan Redis cache
- [ ] Siapkan validasi dan error response
- [ ] Siapkan CORS
- [ ] Siapkan dokumentasi OpenAPI/Swagger
- [ ] Siapkan monitoring/logging

### Production

- [ ] HTTPS aktif
- [ ] Environment variable aman
- [ ] Secret tidak tersimpan di frontend
- [ ] Domain CORS dibatasi
- [ ] Rate limit aktif
- [ ] Health check tersedia
- [ ] Data quality monitoring tersedia
- [ ] Retraining dan model versioning tersedia
- [ ] Uji overload dan recovery

---

## 18. Kesimpulan

Frontend sudah siap secara struktur, build, dan kontrak API awal. Komponen
utama serta lokasi pengganti data dummy sudah terdokumentasi. Langkah berikutnya
adalah membuat backend FastAPI sesuai kontrak, mengisi endpoint forecast,
menghubungkan hook dashboard, lalu mengganti grafik, peta, tabel, heatmap,
dan tab model dari dummy ke hasil backend nyata.
