import React from 'react';
import { ForecastAmbientBackground } from '../components/layout/ForecastAmbientBackground';
import { ForecastFooter } from '../components/layout/ForecastFooter';
import { ForecastHeader } from '../components/layout/ForecastHeader';
import { ForecastTheme } from '../components/layout/ForecastTheme';
import { ToastNotification } from '../components/layout/ToastNotification';
import { ForecastTabContent } from '../components/tabs/ForecastTabContent';
import { useForecastDashboard } from '../hooks/useForecastDashboard';

export default function AirQualityForecastPage() {
  const dashboard = useForecastDashboard();

  return (
    <div
      style={dashboard.rootCssVars}
      className="min-h-screen bg-[#12181C] text-[#EEEBE3] font-body antialiased selection:bg-[#F4EEE2] selection:text-[#1B2226] relative overflow-x-hidden pb-8 pt-3 px-3"
    >
      <ForecastTheme />
      <ForecastAmbientBackground />
      <div className="relative z-10 max-w-[1320px] mx-auto flex flex-col gap-3">
        <ForecastHeader dashboard={dashboard} />
        <ForecastTabContent dashboard={dashboard} />
        <ForecastFooter />
      </div>
      <ToastNotification message={dashboard.toastMsg} />
    </div>
  );
}
