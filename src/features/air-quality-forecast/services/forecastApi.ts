import type { ForecastRequest, ForecastResponse } from '../data/forecastTypes';

/**
 * Backend endpoint yang diharapkan:
 * GET /api/forecast?city={city}&station={station}&horizonHours={horizonHours}
 *
 * Response: ForecastResponse
 * - Tambah/ubah field hanya melalui data/forecastTypes.ts
 * - Backend wajib mengirim JSON dengan titik waktu ISO 8601
 * - horizonHours disarankan 24, 48, atau 72
 * - aqi/lowerBound/upperBound harus angka (bukan string)
 *
 * Untuk pengembangan lokal:
 * const api = createForecastApi(import.meta.env.VITE_FORECAST_API_URL);
 */

export interface ForecastApi {
  getForecast(request: ForecastRequest, signal?: AbortSignal): Promise<ForecastResponse>;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isForecastResponse(value: unknown): value is ForecastResponse {
  if (
    !isRecord(value) ||
    typeof value.city !== 'string' ||
    typeof value.station !== 'string' ||
    typeof value.horizonHours !== 'number' ||
    !Number.isFinite(value.horizonHours) ||
    typeof value.generatedAt !== 'string' ||
    (value.model !== undefined && typeof value.model !== 'string') ||
    !Array.isArray(value.points)
  ) {
    return false;
  }

  return value.points.every(
    (point) =>
      isRecord(point) &&
      typeof point.timestamp === 'string' &&
      typeof point.aqi === 'number' &&
      Number.isFinite(point.aqi) &&
      typeof point.confidence === 'number' &&
      Number.isFinite(point.confidence) &&
      typeof point.lowerBound === 'number' &&
      Number.isFinite(point.lowerBound) &&
      typeof point.upperBound === 'number' &&
      Number.isFinite(point.upperBound)
  );
}

export function createForecastApi(baseUrl = ''): ForecastApi {
  const normalizedBaseUrl = baseUrl.replace(/\/+$/, '');

  return {
    async getForecast(request, signal) {
      const query = new URLSearchParams({
        city: request.city,
        station: request.station,
        horizonHours: String(request.horizonHours),
      });
      const response = await fetch(`${normalizedBaseUrl}/api/forecast?${query}`, {
        headers: { Accept: 'application/json' },
        signal,
      });

      if (!response.ok) {
        throw new Error(`Forecast API request failed (${response.status} ${response.statusText})`);
      }

      const payload: unknown = await response.json();
      if (!isForecastResponse(payload)) {
        throw new Error('Forecast API returned an invalid response shape');
      }

      return payload;
    },
  };
}
