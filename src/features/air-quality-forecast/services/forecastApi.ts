import type {
  CityForecastRequest,
  CityForecastResponse,
  DailyForecastPoint,
  ForecastPoint,
  ForecastRequest,
  ForecastResponse,
  ModelAccuracy,
  ModelFeatures,
  ModelHorizonRequest,
  ModelSummary,
  ModelSummaryRequest,
} from '../data/forecastTypes';

/**
 * Backend endpoints:
 * GET /api/forecast?city={city}&station={station}&horizonHours={horizonHours}
 * GET /api/forecast/city?city={city}&horizonHours={horizonHours}
 * GET /api/model/summary?city={city}
 * GET /api/model/accuracy?city={city}&horizonHours={horizonHours}
 * GET /api/model/features?city={city}&horizonHours={horizonHours}
 *
 * Untuk pengembangan lokal:
 * const api = createForecastApi(import.meta.env.VITE_FORECAST_API_URL);
 */

export interface ForecastApi {
  getForecast(request: ForecastRequest, signal?: AbortSignal): Promise<ForecastResponse>;
  getCityForecast(request: CityForecastRequest, signal?: AbortSignal): Promise<CityForecastResponse>;
  getModelSummary(request: ModelSummaryRequest, signal?: AbortSignal): Promise<ModelSummary>;
  getModelAccuracy(request: ModelHorizonRequest, signal?: AbortSignal): Promise<ModelAccuracy>;
  getModelFeatures(request: ModelHorizonRequest, signal?: AbortSignal): Promise<ModelFeatures>;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isString(value: unknown): value is string {
  return typeof value === 'string';
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isOptionalString(value: unknown): boolean {
  return value === undefined || value === null || typeof value === 'string';
}

function isOptionalSource(value: unknown): boolean {
  return value === undefined || value === null || value === 'model-snapshot' || value === 'synthetic';
}

function isOptionalBoolean(value: unknown): boolean {
  return value === undefined || value === null || typeof value === 'boolean';
}

function isForecastPoint(value: unknown): value is ForecastPoint {
  return (
    isRecord(value) &&
    isString(value.timestamp) &&
    isFiniteNumber(value.aqi) &&
    isFiniteNumber(value.confidence) &&
    isFiniteNumber(value.lowerBound) &&
    isFiniteNumber(value.upperBound) &&
    typeof value.derived === 'boolean'
  );
}

function isDailyForecastPoint(value: unknown): value is DailyForecastPoint {
  return (
    isRecord(value) &&
    isString(value.date) &&
    isFiniteNumber(value.horizon) &&
    isFiniteNumber(value.aqi) &&
    isFiniteNumber(value.raw) &&
    isString(value.category) &&
    isFiniteNumber(value.confidence) &&
    isFiniteNumber(value.lowerBound) &&
    isFiniteNumber(value.upperBound)
  );
}

function isForecastResponse(value: unknown): value is ForecastResponse {
  return (
    isRecord(value) &&
    isString(value.city) &&
    isString(value.cityId) &&
    isString(value.station) &&
    isString(value.stationId) &&
    isFiniteNumber(value.horizonHours) &&
    isString(value.generatedAt) &&
    (value.model === undefined || isString(value.model)) &&
    (value.source === 'model-snapshot' || value.source === 'synthetic') &&
    typeof value.simulated === 'boolean' &&
    isOptionalString(value.originDate) &&
    isOptionalString(value.modelGeneratedAt) &&
    typeof value.stale === 'boolean' &&
    Array.isArray(value.daily) &&
    value.daily.every(isDailyForecastPoint) &&
    Array.isArray(value.points) &&
    value.points.every(isForecastPoint)
  );
}

function isCityForecastResponse(value: unknown): value is CityForecastResponse {
  return (
    isRecord(value) &&
    isString(value.city) &&
    isString(value.cityId) &&
    isFiniteNumber(value.horizonHours) &&
    isString(value.generatedAt) &&
    typeof value.simulated === 'boolean' &&
    Array.isArray(value.stations) &&
    value.stations.every(isForecastResponse)
  );
}

function isMetricPair(value: unknown): boolean {
  return isRecord(value) && isFiniteNumber(value.mae) && isFiniteNumber(value.rmse);
}

function isModelMetrics(value: unknown): boolean {
  return (
    isRecord(value) &&
    isMetricPair(value.validation) &&
    isMetricPair(value.test) &&
    isFiniteNumber(value.naiveTestMae) &&
    isFiniteNumber(value.improvementMae) &&
    isFiniteNumber(value.improvementPercent)
  );
}

function isModelSummary(value: unknown): value is ModelSummary {
  return (
    isRecord(value) &&
    isString(value.city) &&
    typeof value.available === 'boolean' &&
    isOptionalString(value.reason) &&
    isOptionalSource(value.source) &&
    isOptionalBoolean(value.simulated) &&
    typeof value.stale === 'boolean' &&
    isOptionalString(value.model) &&
    isOptionalString(value.configuration) &&
    isOptionalString(value.family) &&
    isOptionalString(value.originDate) &&
    isOptionalString(value.generatedAt) &&
    (value.periods === null || value.periods === undefined || isRecord(value.periods)) &&
    Array.isArray(value.horizons) &&
    value.horizons.every(isFiniteNumber) &&
    isFiniteNumber(value.stationCount) &&
    (value.metrics === null || value.metrics === undefined || isModelMetrics(value.metrics))
  );
}

function isOverallAccuracy(value: unknown): boolean {
  return (
    isRecord(value) &&
    isFiniteNumber(value.testMae) &&
    isFiniteNumber(value.testRmse) &&
    isFiniteNumber(value.naiveTestMae) &&
    isFiniteNumber(value.improvementPercent)
  );
}

function isHorizonAccuracy(value: unknown): boolean {
  return (
    isRecord(value) &&
    isFiniteNumber(value.horizon) &&
    isFiniteNumber(value.mae) &&
    isFiniteNumber(value.rmse)
  );
}

function isRegionAccuracy(value: unknown): boolean {
  return (
    isRecord(value) &&
    isString(value.stationId) &&
    isString(value.region) &&
    Array.isArray(value.mae) &&
    value.mae.every(isFiniteNumber)
  );
}

function isModelAccuracy(value: unknown): value is ModelAccuracy {
  return (
    isRecord(value) &&
    isString(value.city) &&
    typeof value.available === 'boolean' &&
    isOptionalString(value.reason) &&
    isOptionalSource(value.source) &&
    isOptionalBoolean(value.simulated) &&
    typeof value.stale === 'boolean' &&
    isFiniteNumber(value.horizonHours) &&
    (value.overall === null || value.overall === undefined || isOverallAccuracy(value.overall)) &&
    Array.isArray(value.byHorizon) &&
    value.byHorizon.every(isHorizonAccuracy) &&
    Array.isArray(value.byRegion) &&
    value.byRegion.every(isRegionAccuracy) &&
    typeof value.seriesAvailable === 'boolean'
  );
}

function isCoefficientValue(value: unknown): boolean {
  return isRecord(value) && isString(value.name) && isFiniteNumber(value.value);
}

function isRegionFeatures(value: unknown): boolean {
  return (
    isRecord(value) &&
    isString(value.stationId) &&
    isString(value.region) &&
    isFiniteNumber(value.intercept) &&
    Array.isArray(value.coefficients) &&
    value.coefficients.every(isCoefficientValue)
  );
}

function isModelFeatures(value: unknown): value is ModelFeatures {
  return (
    isRecord(value) &&
    isString(value.city) &&
    typeof value.available === 'boolean' &&
    isOptionalString(value.reason) &&
    isOptionalSource(value.source) &&
    isOptionalBoolean(value.simulated) &&
    typeof value.stale === 'boolean' &&
    isFiniteNumber(value.horizonHours) &&
    Array.isArray(value.featureNames) &&
    value.featureNames.every(isString) &&
    Array.isArray(value.byRegion) &&
    value.byRegion.every(isRegionFeatures)
  );
}

async function requestJson<T>(
  baseUrl: string,
  path: string,
  params: Record<string, string>,
  validate: (value: unknown) => value is T,
  signal?: AbortSignal
): Promise<T> {
  const query = new URLSearchParams(params);
  const response = await fetch(`${baseUrl}${path}?${query}`, {
    headers: { Accept: 'application/json' },
    signal,
  });

  if (!response.ok) {
    throw new Error(`Forecast API request failed (${response.status} ${response.statusText})`);
  }

  const payload: unknown = await response.json();
  if (!validate(payload)) {
    throw new Error('Forecast API returned an invalid response shape');
  }

  return payload;
}

export function createForecastApi(baseUrl = ''): ForecastApi {
  const normalizedBaseUrl = baseUrl.replace(/\/+$/, '');

  return {
    getForecast(request, signal) {
      return requestJson(
        normalizedBaseUrl,
        '/api/forecast',
        {
          city: request.city,
          station: request.station,
          horizonHours: String(request.horizonHours),
        },
        isForecastResponse,
        signal
      );
    },
    getCityForecast(request, signal) {
      return requestJson(
        normalizedBaseUrl,
        '/api/forecast/city',
        {
          city: request.city,
          horizonHours: String(request.horizonHours),
        },
        isCityForecastResponse,
        signal
      );
    },
    getModelSummary(request, signal) {
      return requestJson(
        normalizedBaseUrl,
        '/api/model/summary',
        { city: request.city },
        isModelSummary,
        signal
      );
    },
    getModelAccuracy(request, signal) {
      return requestJson(
        normalizedBaseUrl,
        '/api/model/accuracy',
        {
          city: request.city,
          horizonHours: String(request.horizonHours),
        },
        isModelAccuracy,
        signal
      );
    },
    getModelFeatures(request, signal) {
      return requestJson(
        normalizedBaseUrl,
        '/api/model/features',
        {
          city: request.city,
          horizonHours: String(request.horizonHours),
        },
        isModelFeatures,
        signal
      );
    },
  };
}
