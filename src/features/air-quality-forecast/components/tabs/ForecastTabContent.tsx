import React from 'react';
import { MapTab } from './MapTab';
import { ComparisonTab } from './ComparisonTab';
import { DailyForecastTab } from './DailyForecastTab';
import { ModelTab } from './ModelTab';
import type { ForecastDashboard } from '../../hooks/useForecastDashboard';

export function ForecastTabContent({ dashboard }: { dashboard: ForecastDashboard }) {
  switch (dashboard.activeTab) {
    case 'peta':
      return <MapTab dashboard={dashboard} />;
    case 'banding':
      return <ComparisonTab dashboard={dashboard} />;
    case 'hari':
      return <DailyForecastTab dashboard={dashboard} />;
    case 'model':
      return <ModelTab dashboard={dashboard} />;
    default:
      return null;
  }
}
