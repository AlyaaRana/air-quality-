export type CityName = 'Semarang' | 'Jakarta' | 'Bandung' | 'Surabaya' | 'Yogyakarta';
export type DashboardTab = 'peta' | 'banding' | 'hari' | 'model';
export type ForecastSource = 'model-snapshot' | 'synthetic';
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
  /** Titik turunan dari prakiraan harian; selalu false untuk data sintetis. */
  derived: boolean;
}

export interface DailyForecastPoint {
  date: string;
  horizon: number;
  aqi: number;
  raw: number;
  category: string;
  confidence: number;
  lowerBound: number;
  upperBound: number;
}

export interface ForecastResponse {
  city: string;
  cityId: string;
  station: string;
  stationId: string;
  horizonHours: number;
  /** Waktu kapan prediksi dibuat. Gunakan format ISO 8601. */
  generatedAt: string;
  /** Nama/versi model, bila backend menyimpannya. */
  model?: string;
  source: ForecastSource;
  simulated: boolean;
  originDate?: string | null;
  modelGeneratedAt?: string | null;
  stale: boolean;
  daily: DailyForecastPoint[];
  /** Urutan titik prediksi wajib berurutan dari waktu terdekat ke terjauh. */
  points: ForecastPoint[];
}

export interface CityForecastRequest {
  city: string;
  horizonHours: number;
}

export interface CityForecastResponse {
  city: string;
  cityId: string;
  horizonHours: number;
  generatedAt: string;
  simulated: boolean;
  stations: ForecastResponse[];
}

export interface ModelSummaryRequest {
  city: string;
}

export interface ModelHorizonRequest {
  city: string;
  horizonHours: number;
}

export interface ModelMetricPair {
  mae: number;
  rmse: number;
}

export interface ModelPeriod {
  start: string;
  end: string;
}

export interface ModelMetrics {
  validation: ModelMetricPair;
  test: ModelMetricPair;
  naiveTestMae: number;
  improvementMae: number;
  improvementPercent: number;
}

export interface ModelSummary {
  city: string;
  available: boolean;
  reason: string | null;
  source: ForecastSource | null;
  simulated: boolean | null;
  stale: boolean;
  model: string | null;
  configuration: string | null;
  family: string | null;
  originDate: string | null;
  generatedAt: string | null;
  periods: Record<string, ModelPeriod> | null;
  horizons: number[];
  stationCount: number;
  metrics: ModelMetrics | null;
}

export interface OverallAccuracy {
  testMae: number;
  testRmse: number;
  naiveTestMae: number;
  improvementPercent: number;
}

export interface HorizonAccuracy {
  horizon: number;
  mae: number;
  rmse: number;
}

export interface RegionAccuracy {
  stationId: string;
  region: string;
  mae: number[];
}

export interface ModelAccuracy {
  city: string;
  available: boolean;
  reason: string | null;
  source: ForecastSource | null;
  simulated: boolean | null;
  stale: boolean;
  horizonHours: number;
  overall: OverallAccuracy | null;
  byHorizon: HorizonAccuracy[];
  byRegion: RegionAccuracy[];
  seriesAvailable: boolean;
}

export interface CoefficientValue {
  name: string;
  value: number;
}

export interface RegionFeatures {
  stationId: string;
  region: string;
  intercept: number;
  coefficients: CoefficientValue[];
}

export interface ModelFeatures {
  city: string;
  available: boolean;
  reason: string | null;
  source: ForecastSource | null;
  simulated: boolean | null;
  stale: boolean;
  horizonHours: number;
  featureNames: string[];
  byRegion: RegionFeatures[];
}
