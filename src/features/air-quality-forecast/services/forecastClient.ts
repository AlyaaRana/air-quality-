import { createForecastApi } from './forecastApi';

const defaultApiBaseUrl = import.meta.env.PROD ? 'https://air-quality-theta.vercel.app' : '';

/** Shared API client. Unset env var uses the deployed API in production or the Vite dev proxy locally. */
export const forecastApi = createForecastApi(import.meta.env.VITE_FORECAST_API_URL ?? defaultApiBaseUrl);
