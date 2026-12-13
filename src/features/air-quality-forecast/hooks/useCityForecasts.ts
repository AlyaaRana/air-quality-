import { useCallback, useEffect, useState } from 'react';
import { CITY_NAMES } from '../data/mockForecastData';
import type { CityForecastResponse, CityName } from '../data/forecastTypes';
import { forecastApi } from '../services/forecastClient';

export type CityForecastStatus = 'loading' | 'ready' | 'error';

export function useCityForecasts(activeCity: CityName, horizonHours: number) {
  const [byCity, setByCity] = useState<Partial<Record<CityName, CityForecastResponse>>>({});
  const [failures, setFailures] = useState<CityName[]>([]);
  const [status, setStatus] = useState<CityForecastStatus>('loading');
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  const retry = useCallback(() => setAttempt((value) => value + 1), []);

  useEffect(() => {
    const controller = new AbortController();
    setStatus('loading');
    setError(null);

    Promise.allSettled(
      CITY_NAMES.map((city) =>
        forecastApi.getCityForecast({ city, horizonHours }, controller.signal)
      )
    ).then((results) => {
      if (controller.signal.aborted) return;
      const nextByCity: Partial<Record<CityName, CityForecastResponse>> = {};
      const nextFailures: CityName[] = [];
      results.forEach((result, index) => {
        const city = CITY_NAMES[index];
        if (result.status === 'fulfilled') nextByCity[city] = result.value;
        else nextFailures.push(city);
      });
      setByCity(nextByCity);
      setFailures(nextFailures);
      if (nextByCity[activeCity]) {
        setStatus('ready');
      } else {
        setStatus('error');
        setError(
          `Gagal memuat prakiraan untuk ${activeCity}. Periksa koneksi ke backend lalu coba lagi.`
        );
      }
    });

    return () => controller.abort();
    // activeCity intentionally re-evaluated via status derivation below on switch;
    // refetch only when horizon or retry changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [horizonHours, attempt]);

  useEffect(() => {
    if (status === 'loading') return;
    if (byCity[activeCity]) {
      if (status !== 'ready') setStatus('ready');
      if (error) setError(null);
    } else {
      setStatus('error');
      setError(
        `Gagal memuat prakiraan untuk ${activeCity}. Periksa koneksi ke backend lalu coba lagi.`
      );
    }
  }, [activeCity, byCity, status, error]);

  const active = byCity[activeCity] ?? null;

  return { byCity, active, failures, status, error, retry };
}
