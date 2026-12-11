/*
 * BACKEND REPLACEMENT NOTE
 * Semua konstanta dan fungsi dummy di file ini dipakai oleh ModelTab.
 * Saat backend/model tersedia, ganti data berikut dengan endpoint nyata:
 * - PIPELINE_STEPS: metadata pipeline dari backend atau docs DevOps
 * - SHAP_FEATURES: nilai SHAP dari hasil prediksi/model
 * - MODEL_SUMMARY: rSquared, jumlah model, dan horizon prediksi
 * - getMockModelAccuracy: aktual, prediksi, MAE, dan akurasi dari hasil evaluasi model
 *
 * Contoh endpoint yang disarankan:
 * GET /api/model/summary
 * GET /api/model/accuracy?city=Semarang&horizonHours=48
 * GET /api/model/features?city=Semarang&horizonHours=48
 */

export const PIPELINE_STEPS = [
  { title: 'Sumber Data', desc: 'BMKG / Open-Meteo · OpenAQ · Sensor IoT' },
  { title: 'Ingest', desc: 'Python + APScheduler, tiap jam' },
  { title: 'Database', desc: 'PostgreSQL + TimescaleDB' },
  { title: 'Fitur', desc: 'lag, rolling, jam, cuaca, libur' },
  { title: 'Model', desc: 'XGBoost / LightGBM + SHAP' },
  { title: 'API', desc: 'FastAPI + Redis cache' },
  { title: 'Antarmuka', desc: 'React + MapLibre + PWA' },
];

export const SHAP_FEATURES = [
  { name: 'PM2.5 lag 24 jam', pct: 100, val: '0.42' },
  { name: 'Kecepatan angin', pct: 82, val: '0.34' },
  { name: 'Curah hujan', pct: 74, val: '0.31' },
  { name: 'Jam sibuk (sin/cos)', pct: 61, val: '0.26' },
  { name: 'PM2.5 lag 1 jam', pct: 55, val: '0.23' },
  { name: 'Kelembapan', pct: 43, val: '0.18' },
  { name: 'Suhu', pct: 31, val: '0.13' },
  { name: 'Hari libur', pct: 18, val: '0.08' },
];

export const MODEL_SUMMARY = {
  rSquared: '0.86',
  modelCount: '3 model',
  horizons: '+24j \u00b7 +48j \u00b7 +72j',
};

export function getMockModelAccuracy(cityBase) {
  const actuals = Array.from({ length: 7 }, (_, i) =>
    cityBase + 8 + 16 * Math.sin(i * 1.1 + 1) + 9 * Math.sin(i * 0.37)
  );
  const predictions = actuals.map(
    (actual, i) => actual + 7 * Math.sin(i * 2.3 + 0.5) * (1 + (i % 3) * 0.2)
  );
  const mae = actuals.reduce((sum, actual, i) => sum + Math.abs(predictions[i] - actual), 0) / actuals.length;
  const accuracy = Math.round(
    100 -
      (actuals.reduce((sum, actual, i) => sum + Math.abs(predictions[i] - actual) / actual, 0) / actuals.length) *
        100
  );

  return { actuals, predictions, mae, accuracy };
}
