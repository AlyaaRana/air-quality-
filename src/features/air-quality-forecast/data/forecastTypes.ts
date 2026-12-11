export type CityName = 'Semarang' | 'Jakarta' | 'Bandung' | 'Surabaya' | 'Yogyakarta';
export type DashboardTab = 'peta' | 'banding' | 'hari' | 'model';
export type IconName =
  | 'pin'
  | 'cmp'
  | 'cal'
  | 'cpu'
  | 'bell'
  | 'sl'
  | 'play'
  | 'stop'
  | 'reset'
  | 'run'
  | 'tree'
  | 'mask'
  | 'win'
  | 'copy'
  | 'drop'
  | 'temp'
  | 'wind'
  | 'pm'
  | 'chart';

export interface AdviceCard {
  icon: IconName;
  label: string;
  val: string;
  color: string;
}

export interface AirQualityMetric {
  name: string;
  val: string;
  unit: string;
  icon: IconName;
}

export interface ForecastRequest {
  /** Nama kota; harus cocok dengan daftar kota backend atau CityName. */
  city: string;
  /** Nama stasiun dari tabel master stasiun backend. */
  station: string;
  /** Horizon prediksi yang diminta: 24, 48, atau 72 jam. */
  horizonHours: number;
}

export interface SimulationOverrides {
  rain?: number;
  wind?: number;
  traf?: number;
}

export interface ForecastPoint {
  timestamp: string;
  aqi: number;
  confidence: number;
  lowerBound: number;
  upperBound: number;
}

export interface ForecastResponse {
  city: string;
  station: string;
  horizonHours: number;
  /** Waktu kapan prediksi dibuat. Gunakan format ISO 8601. */
  generatedAt: string;
  /** Nama/versi model, bila backend menyimpannya. */
  model?: string;
  /** Urutan titik prediksi wajib berurutan dari waktu terdekat ke terjauh. */
  points: ForecastPoint[];
}
