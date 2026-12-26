import React from 'react';
import { MapControlPanel } from './MapControlPanel';
import { StationForecastPanel } from './StationForecastPanel';
import type { ForecastDashboard } from '../../hooks/useForecastDashboard';

export function MapTab({ dashboard }: { dashboard: ForecastDashboard }) {
  return (
    <main className="grid grid-cols-1 lg:grid-cols-[1.15fr_0.95fr] gap-4 items-start">
      <MapControlPanel dashboard={dashboard} />
      <StationForecastPanel dashboard={dashboard} />
    </main>
  );
}
