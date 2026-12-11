import type { AirQualityMetric, CityName } from './forecastTypes';

/* ============================================================================
   BACKEND REPLACEMENT NOTE
   File ini adalah sumber data DUMMY/SIMULASI untuk seluruh tampilan prakiraan.

   Ganti atau sambungkan di urutan berikut:
   1. CITIES / kota & stasiun: ambil dari endpoint master kota/stasiun backend.
   2. computeWeather / computeFactors / computeStationAqi: ganti hasil perhitungan
      frontend dengan ForecastResponse.points dari GET /api/forecast.
   3. computePollutants: ganti dengan pm25, pm10, o3, no2, so2, dan co dari backend.
   4. PROFILES dan rekomendasi: tetap boleh lokal, tetapi offset sensitifitas idealnya
      berasal dari aturan backend sesuai kebutuhan produk.
   5. TIPS dapat dipindah ke backend/CMS atau tetap sebagai konten edukasi statis.

   Kontrak API: lihat src/features/air-quality-forecast/services/forecastApi.ts
   dan src/features/air-quality-forecast/data/forecastTypes.ts
   ============================================================================

   1. CONSTANTS, ISPU STANDARD & CITY DATA MODEL
   ============================================================================ */

export const CITIES = {
  Semarang: {
    base: 66,
    stations: [
      { name: 'Pantai Marina', u: 0.30, v: 0.24, o: -24, sub: 'Kawasan pesisir & wisata Marina' },
      { name: 'Kota Lama', u: 0.52, v: 0.22, o: 4, sub: 'Kawasan cagar budaya Kota Lama' },
      { name: 'Tugu Muda', u: 0.27, v: 0.55, o: 16, sub: 'Simpul lalu lintas pusat kota' },
      { name: 'Simpang Lima', u: 0.55, v: 0.52, o: 12, sub: 'Pusat Kota & Alun-Alun Semarang' },
      { name: 'Tembalang', u: 0.70, v: 0.80, o: -30, sub: 'Kawasan kampus & permukiman' },
    ],
  },
  Jakarta: {
    base: 96,
    stations: [
      { name: 'Ancol', u: 0.30, v: 0.24, o: -24, sub: 'Titik pantau pesisir utara Jakarta' },
      { name: 'Kota Tua', u: 0.52, v: 0.22, o: 4, sub: 'Titik pantau kawasan heritage Jakarta' },
      { name: 'Bundaran HI', u: 0.27, v: 0.55, o: 16, sub: 'Titik pantau koridor pusat bisnis' },
      { name: 'Senayan', u: 0.55, v: 0.52, o: 12, sub: 'Titik pantau kawasan olahraga & komersial' },
      { name: 'Pulo Gadung', u: 0.70, v: 0.80, o: -30, sub: 'Titik pantau timur Jakarta' },
    ],
  },
  Bandung: {
    base: 78,
    stations: [
      { name: 'Dago', u: 0.30, v: 0.24, o: -24, sub: 'Titik pantau dataran tinggi Bandung utara' },
      { name: 'Alun-Alun', u: 0.52, v: 0.22, o: 4, sub: 'Titik pantau pusat kota Bandung' },
      { name: 'Gedung Sate', u: 0.27, v: 0.55, o: 16, sub: 'Titik pantau kawasan pemerintahan' },
      { name: 'Pasteur', u: 0.55, v: 0.52, o: 12, sub: 'Titik pantau gerbang lalu lintas utama' },
      { name: 'Buah Batu', u: 0.70, v: 0.80, o: -30, sub: 'Titik pantau permukiman Bandung selatan' },
    ],
  },
  Surabaya: {
    base: 84,
    stations: [
      { name: 'Kenjeran', u: 0.30, v: 0.24, o: -24, sub: 'Titik pantau pesisir timur Surabaya' },
      { name: 'Tunjungan', u: 0.52, v: 0.22, o: 4, sub: 'Titik pantau koridor komersial pusat' },
      { name: 'Darmo', u: 0.27, v: 0.55, o: 16, sub: 'Titik pantau jalur arteri utama' },
      { name: 'Rungkut', u: 0.55, v: 0.52, o: 12, sub: 'Titik pantau kawasan industri & edukasi' },
      { name: 'Wonokromo', u: 0.70, v: 0.80, o: -30, sub: 'Titik pantau simpul selatan Surabaya' },
    ],
  },
  Yogyakarta: {
    base: 60,
    stations: [
      { name: 'Malioboro', u: 0.30, v: 0.24, o: -24, sub: 'Titik pantau koridor wisata pusat' },
      { name: 'Tugu', u: 0.52, v: 0.22, o: 4, sub: 'Titik pantau jantung kota Yogyakarta' },
      { name: 'Kotagede', u: 0.27, v: 0.55, o: 16, sub: 'Titik pantau kawasan cagar budaya' },
      { name: 'Condongcatur', u: 0.55, v: 0.52, o: 12, sub: 'Titik pantau ring road utara & kampus' },
      { name: 'Jombor', u: 0.70, v: 0.80, o: -30, sub: 'Titik pantau simpul transportasi utara' },
    ],
  },
};

export function isCityName(value: string): value is CityName {
  return Object.prototype.hasOwnProperty.call(CITIES, value);
}

export const CITY_NAMES = Object.keys(CITIES).filter(isCityName);

export const PALETTES = [
  ['#4FD1A0', '#6AA8F0', '#F4B58A'], // Baik (0-50)
  ['#E6C65A', '#F0956A', '#6AA8F0'], // Sedang (51-100)
  ['#EE9A5C', '#E26A86', '#8A5FC0'], // Tidak Sehat (101-200)
  ['#E2686B', '#A67BD0', '#EE9A5C'], // Sangat Tidak Sehat (201-300)
  ['#A67BD0', '#E2686B', '#6AA8F0'], // Berbahaya (301+)
];

export const LEVEL_RGB = [
  [98, 196, 143],
  [230, 198, 90],
  [238, 154, 92],
  [226, 104, 107],
  [166, 123, 208],
];

export const PROFILES = [
  { name: 'Umum', offset: 0 },
  { name: 'Anak-anak', offset: 15 },
  { name: 'Lansia', offset: 20 },
  { name: 'Asma', offset: 30 },
  { name: 'Pelari', offset: 12 },
];

export const PERIOD_HOURS = { Pagi: 7, Siang: 12, Sore: 17, Malam: 21 };

export const TIPS = [
  'Hujan itu kayak "nyuci" udara: partikel debunya ikut turun.',
  'Jam berangkat dan pulang kerja biasanya bikin udara paling berat.',
  'Malam hari angin melemah, jadi polusi gampang menumpuk.',
  'Masker kain nggak sebagus N95 buat nahan PM2.5.',
  'Buka jendela pas AQI lagi paling rendah, bukan pas macet.',
];

export const ROADS = [
  [[0, 0.55], [0.3, 0.5], [0.6, 0.52], [1, 0.45]],
  [[0.5, 0], [0.5, 0.3], [0.52, 0.6], [0.48, 1]],
  [[0, 0.2], [0.3, 0.3], [0.6, 0.35], [1, 0.3]],
  [[0.2, 0], [0.25, 0.4], [0.2, 0.7], [0.3, 1]],
  [[0.8, 0], [0.75, 0.4], [0.82, 0.7], [0.76, 1]],
  [[0, 0.82], [0.4, 0.7], [0.7, 0.78], [1, 0.85]],
  [[0.3, 0.3], [0.5, 0.5], [0.7, 0.62]],
];

/* ============================================================================
   2. MATHEMATICAL & METEOROLOGICAL SIMULATION ENGINE
   ============================================================================ */

export const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const gauss = (x, m, s) => Math.exp(-((x - m) ** 2) / s);
export const pad2 = (n) => String(n).padStart(2, '0');

export const levelIndex = (aqi) => (aqi <= 50 ? 0 : aqi <= 100 ? 1 : aqi <= 200 ? 2 : aqi <= 300 ? 3 : 4);
export const levelRgb = (aqi) => LEVEL_RGB[levelIndex(aqi)];
export const levelColor = (aqi) => `rgb(${levelRgb(aqi).join(',')})`;
export const levelLabel = (aqi) =>
  aqi <= 50
    ? 'Baik'
    : aqi <= 100
    ? 'Sedang'
    : aqi <= 200
    ? 'Tidak Sehat'
    : aqi <= 300
    ? 'Sangat Tidak Sehat'
    : 'Berbahaya';

export const hod = (t) => ((t % 24) + 24) % 24;
export const dayIndex = (t) => Math.floor(t / 24) + 1;
export const periodName = (k) => (k >= 5 && k < 11 ? 'Pagi' : k >= 11 && k < 15 ? 'Siang' : k >= 15 && k < 19 ? 'Sore' : 'Malam');
export const dayRelativeLabel = (t) => ['Kemarin', 'Hari ini', 'Besok', 'Lusa', '3 hari lagi'][dayIndex(t)] || '';

export const sinCycle = (k) => Math.sin(((k - 9) / 24) * 2 * Math.PI);

export function computeWeather(t, sim) {
  const k = hod(t);
  const a = clamp(dayIndex(t), 0, 4);
  let rain = [0.2, 0.3, 0.8, 0.15, 0.1][a] * (0.3 + 0.7 * gauss(k, 16, 16));
  let wind = clamp(6 + 5 * sinCycle(k) + [0, 0, 2, -1, 1][a], 2, 18);
  let traf = clamp(0.3 + 0.65 * gauss(k, 7.5, 3.5) + 0.7 * gauss(k, 17.5, 4) + 0.25 * gauss(k, 12, 6), 0.1, 1);

  if (sim) {
    if (sim.rain != null) rain = sim.rain;
    if (sim.wind != null) wind = sim.wind;
    if (sim.traf != null) traf = clamp(traf * sim.traf, 0.05, 1.5);
  }

  const temp = 27 + 5 * sinCycle(k) - rain * 2.5;
  const hum = clamp(78 - (temp - 24) * 3 + rain * 12, 45, 98);
  return { rain, wind, traf, temp, hum, k };
}

export function computeFactors(t, sim, cityBase) {
  const w = computeWeather(t, sim);
  const k = w.k;
  const a = clamp(dayIndex(t), 0, 4);
  const f = {
    rain: -45 * w.rain,
    wind: -(w.wind - 8) * 2.6,
    hum: (w.hum - 72) * 0.55,
    temp: (28 - w.temp) * 1.6 + (k < 6 || k >= 21 ? 7 : 0),
    traf: (w.traf - 0.5) * 62,
    yest: [8, 10, 5, 2, 0][a],
  };
  const sum = Object.values(f).reduce((acc, v) => acc + v, 0);
  const aqi = Math.round(clamp(cityBase + sum, 15, 280));
  return { w, f, aqi };
}

export function computeStationAqi(station, t, sim, cityBase) {
  const d = computeFactors(t, sim, cityBase);
  return clamp(
    Math.round(d.aqi + station.o * (1 + d.w.traf * 0.3) - (d.w.wind - 8) * (station.u - station.v)),
    12,
    280
  );
}

export const computeUncertainty = (t, H0, w) => Math.round(4 + Math.max(0, t - H0) * 0.22 + w.rain * 6);
export const computeConfidence = (t, H0, w) => clamp(Math.round(95 - Math.max(0, t - H0) * 0.18 - w.rain * 6), 70, 96);

export function computePollutants(aqi, w): AirQualityMetric[] {
  const k = w.k;
  const tr = 0.6 + 0.8 * w.traf;
  const o3 = (25 + aqi * 0.3) * (0.6 + 0.8 * gauss(k, 14, 12));
  return [
    { name: 'PM2.5', val: (aqi * 0.45).toFixed(0), unit: 'µg/m³', icon: 'pm' },
    { name: 'PM10', val: (aqi * 0.72 * 0.8).toFixed(0), unit: 'µg/m³', icon: 'pm' },
    { name: 'O₃', val: (o3 * 1.1).toFixed(0), unit: 'µg/m³', icon: 'pm' },
    { name: 'NO₂', val: (aqi * 0.4 * tr * 0.6).toFixed(0), unit: 'ppb', icon: 'pm' },
    { name: 'SO₂', val: (aqi * 0.25 * 0.3).toFixed(1), unit: 'ppb', icon: 'pm' },
    { name: 'CO', val: (aqi * 0.02 * tr).toFixed(1), unit: 'mg/m³', icon: 'pm' },
  ];
}

export function explainFactor(key, d) {
  const { w, f } = d;
  const v = Math.round(Math.abs(f[key]));
  const sg = f[key] >= 0 ? '+' : '−';
  switch (key) {
    case 'rain':
      return w.rain > 0.2
        ? `Peluang hujan ${Math.round(w.rain * 100)}%. Air hujan menyapu partikel dari udara, AQI turun sekitar ${v} poin.`
        : 'Hampir tidak ada hujan, jadi tidak ada efek pembersihan udara.';
    case 'wind':
      return f.wind < 0
        ? `Angin ${w.wind.toFixed(0)} km/jam menyebarkan polutan. AQI turun sekitar ${v} poin.`
        : `Angin hanya ${w.wind.toFixed(0)} km/jam, polutan menumpuk. AQI naik sekitar ${v} poin.`;
    case 'hum':
      return `Kelembapan ${Math.round(w.hum)}%. ${
        f.hum > 0
          ? 'Udara lembap membuat partikel halus bertahan lebih lama.'
          : 'Udara cukup kering, partikel tidak menggumpal.'
      } Efek ${sg}${v} poin.`;
    case 'temp':
      return `Suhu ${w.temp.toFixed(0)}°C. ${
        f.temp > 0
          ? 'Udara dingin dan malam hari menahan polutan dekat permukaan.'
          : 'Udara hangat naik dan ikut mengangkat polutan.'
      } Efek ${sg}${v} poin.`;
    case 'traf':
      return w.traf > 0.7
        ? `Jam sibuk. Emisi kendaraan menambah NO₂ dan PM2.5, AQI naik sekitar ${v} poin.`
        : 'Lalu lintas relatif lengang, kontribusi emisi kecil.';
    case 'yest':
    default:
      return `Sisa polusi hari sebelumnya masih tertinggal (+${v} poin) dan mengecil tiap hari.`;
  }
}

