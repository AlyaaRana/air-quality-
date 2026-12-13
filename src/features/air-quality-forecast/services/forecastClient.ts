import { createForecastApi } from './forecastApi';

/** Shared API client. Unset env var uses same-origin `/api` (Vite dev proxy). */
export const forecastApi = createForecastApi(import.meta.env.VITE_FORECAST_API_URL ?? '');
