/*
 * Static labels for the Model tab. Metrics and coefficients come from
 * GET /api/model/summary|accuracy|features via useModelInsights.
 */

export const PIPELINE_STEPS: Array<{ title: string; desc: string; planned?: boolean }> = [
  { title: 'Riwayat', desc: 'Excel riwayat ISPU / data sintetis' },
  { title: 'Refit CLI', desc: 'ai/ispu.refit (OLS, kunci selection.json)' },
  { title: 'Snapshot', desc: 'snapshot.json ternormalisasi + koefisien' },
  { title: 'Database', desc: 'PostgreSQL + TimescaleDB', planned: true },
  { title: 'API', desc: 'FastAPI — forecast, city, model insights' },
  { title: 'Derivasi Jam', desc: 'Interpolasi harian → titik per jam (derived)' },
  { title: 'Antarmuka', desc: 'React dashboard NafasKota' },
];

export const FEATURE_LABELS: Record<string, string> = {
  lag_0: 'ISPU hari ini (lag 0)',
  lag_1: 'ISPU kemarin (lag 1)',
  lag_2: 'ISPU 2 hari lalu (lag 2)',
  same_weekday: 'Hari yang sama minggu lalu',
  rolling_7: 'Rata-rata 7 hari',
  weekday_1: 'Senin',
  weekday_2: 'Selasa',
  weekday_3: 'Rabu',
  weekday_4: 'Kamis',
  weekday_5: 'Jumat',
  weekday_6: 'Sabtu',
};
