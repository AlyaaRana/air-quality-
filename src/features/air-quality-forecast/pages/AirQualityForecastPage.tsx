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
      className="forecast-page min-h-screen bg-[#12181C] text-[#EEEBE3] font-body antialiased selection:bg-[#75c6b7] selection:text-[#10201f] relative overflow-x-hidden pb-8 pt-5 px-4 sm:px-6"
    >
      <ForecastTheme />
      <ForecastAmbientBackground />
      <div className="relative z-10 max-w-[1440px] mx-auto flex flex-col gap-4">
        <ForecastHeader dashboard={dashboard} />
        {dashboard.status === 'loading' ? (
          <main className="glass-panel rounded-2xl p-8 sm:p-10 text-center">
            <p className="font-display text-lg font-extrabold">Memuat prakiraan…</p>
            <p className="text-sm text-[#9AA7AE] mt-1">
              Mengambil prakiraan semua kota dari backend. Sebentar ya.
            </p>
          </main>
        ) : dashboard.status === 'error' ? (
          <main className="glass-panel rounded-2xl p-8 sm:p-10 text-center">
            <p className="font-display text-lg font-extrabold">Prakiraan belum bisa dimuat</p>
            <p className="text-sm text-[#9AA7AE] mt-1 max-w-[520px] mx-auto">
              {dashboard.error ?? 'Terjadi kesalahan saat memuat prakiraan.'}
            </p>
            <button
              type="button"
              onClick={dashboard.retry}
              className="active-cream-pill mt-4 rounded-full px-5 py-2 text-sm font-extrabold cursor-pointer"
            >
              Coba lagi
            </button>
          </main>
        ) : (
          <ForecastTabContent dashboard={dashboard} />
        )}
        <ForecastFooter />
      </div>
      <ToastNotification message={dashboard.toastMsg} />
    </div>
  );
}
