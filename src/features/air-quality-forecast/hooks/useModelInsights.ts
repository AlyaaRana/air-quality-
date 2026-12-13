import { useCallback, useEffect, useState } from 'react';
import type { ModelAccuracy, ModelFeatures, ModelSummary } from '../data/forecastTypes';
import { forecastApi } from '../services/forecastClient';

export type ModelInsightsStatus = 'loading' | 'ready' | 'error';

export function useModelInsights(city: string, horizonHours: number) {
  const [summary, setSummary] = useState<ModelSummary | null>(null);
  const [accuracy, setAccuracy] = useState<ModelAccuracy | null>(null);
  const [features, setFeatures] = useState<ModelFeatures | null>(null);
  const [status, setStatus] = useState<ModelInsightsStatus>('loading');
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  const retry = useCallback(() => setAttempt((value) => value + 1), []);

  useEffect(() => {
    const controller = new AbortController();
    setStatus('loading');
    setError(null);
    setSummary(null);
    setAccuracy(null);
    setFeatures(null);

    Promise.all([
      forecastApi.getModelSummary({ city }, controller.signal),
      forecastApi.getModelAccuracy({ city, horizonHours }, controller.signal),
      forecastApi.getModelFeatures({ city, horizonHours }, controller.signal),
    ])
      .then(([nextSummary, nextAccuracy, nextFeatures]) => {
        if (controller.signal.aborted) return;
        setSummary(nextSummary);
        setAccuracy(nextAccuracy);
        setFeatures(nextFeatures);
        setStatus('ready');
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setStatus('error');
        setError(
          err instanceof Error
            ? `Gagal memuat insight model: ${err.message}`
            : 'Gagal memuat insight model.'
        );
      });

    return () => controller.abort();
  }, [city, horizonHours, attempt]);

  return { summary, accuracy, features, status, error, retry };
}
