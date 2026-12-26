import React from 'react';
import { Icon } from '../Icon';
import { CITY_NAMES, isCityName } from '../../data/mockForecastData';
import { formatWibDay, formatWibTime } from '../../utils/time';
import type { ForecastDashboard } from '../../hooks/useForecastDashboard';

type Props = { dashboard: ForecastDashboard };
const TABS = [
  { id: 'peta', icon: 'pin', label: 'Peta' },
  { id: 'banding', icon: 'cmp', label: 'Perbandingan' },
  { id: 'hari', icon: 'cal', label: '3 Hari' },
  { id: 'model', icon: 'cpu', label: 'Model' },
] as const;

export function ForecastHeader({ dashboard }: Props) {
  const {
    activeTab, setActiveTab, city, handleCityChange, alertOpen, setAlertOpen, alertThreshold,
    setAlertThreshold, alertEnabled, setAlertEnabled, bellRef, activeStation, alertStatus,
    shareSummary, clockStr, triggerToast,
  } = dashboard;
  const selectCity = (value: string) => {
    if (isCityName(value)) handleCityChange(value);
  };

  return (
    <header className="glass-panel rounded-2xl px-4 sm:px-5 py-3 grid grid-cols-1 md:grid-cols-[auto_1fr_auto] items-center gap-3">
      <div className="flex items-center justify-between md:justify-start gap-2.5">
        <div className="flex items-center gap-2.5">
          <span className="w-9 h-9 rounded-xl border border-[#EDE8DC]/25 bg-[#EDE8DC]/10 text-[#EDE8DC] grid place-items-center shrink-0">
            <Icon name="wind" size={19} />
          </span>
          <div>
            <b className="block font-display text-base font-bold tracking-tight leading-tight">
              NafasKota <span className="font-medium text-[#9AA7AE]">/ {city}</span>
            </b>
            <small className="block text-[#9AA7AE] text-xs mt-0.5">Pemantauan kualitas udara</small>
          </div>
        </div>

        {/* Mobile-only right controls */}
        <div className="flex md:hidden items-center gap-2">
          <select
            value={city}
            onChange={(e) => selectCity(e.target.value)}
            aria-label="Pilih kota"
            className="bg-[#202A31] border border-[#2C3841] rounded-full px-3 py-1.5 text-xs font-bold cursor-pointer"
          >
            {CITY_NAMES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Center: Pill Tab Bar */}
      <nav
        role="tablist"
        aria-label="Tampilan"
        className="flex gap-1 justify-self-stretch md:justify-self-center bg-[#12181C] border border-[#2C3841] rounded-xl p-1 overflow-x-auto no-scrollbar"
      >
        {TABS.map((tab) => {
          const selected = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => setActiveTab(tab.id)}
              className={`flex-1 md:flex-initial rounded-lg px-3.5 py-2 text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer transition-all ${
                selected ? 'active-cream-pill' : 'text-[#9AA7AE] hover:text-[#EEEBE3]'
              }`}
            >
              <Icon name={tab.icon} size={14} />
              {tab.label}
            </button>
          );
        })}
      </nav>

      <div className="hidden md:flex items-center gap-2">
        <select
          value={city}
          onChange={(e) => selectCity(e.target.value)}
          aria-label="Pilih kota"
          className="bg-[#202A31] border border-[#2C3841] hover:border-[#EDE8DC] rounded-full px-3.5 py-1.5 text-xs font-bold cursor-pointer transition-colors"
        >
          {CITY_NAMES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>

        {/* Alert Bell & Popover */}
        <div ref={bellRef} className="relative">
          <button
            type="button"
            onClick={() => setAlertOpen((o) => !o)}
            aria-label="Peringatan"
            aria-expanded={alertOpen}
            className="w-[34px] h-[34px] rounded-[10px] bg-[#202A31] border border-[#2C3841] hover:border-[#EDE8DC] grid place-items-center cursor-pointer transition-colors"
          >
            <Icon name="bell" size={16} />
          </button>
          {alertEnabled && alertStatus.hit && (
            <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-[#8DBEE8] border-2 border-[#202A31]" />
          )}

          {alertOpen && (
            <div className="absolute right-0 top-11 w-[310px] z-50 bg-[#202A31] border border-[#2C3841] rounded-[16px] p-4 shadow-2xl">
              <h4 className="font-display font-bold text-sm mb-1">Peringatan AQI</h4>
              <p className="text-xs text-[#9AA7AE] mb-2">
                Tampilkan peringatan saat AQI {activeStation.name} melebihi {alertThreshold} dalam 3 hari ke depan.
              </p>
              <input
                type="range"
                min="50"
                max="200"
                step="10"
                value={alertThreshold}
                onChange={(e) => setAlertThreshold(Number(e.target.value))}
                aria-label="Batas AQI"
                className="w-full aqi-slider my-1"
              />
              <p className="text-xs text-[#EEEBE3] my-2">
                {alertStatus.hit
                  ? `Peringatan: ${formatWibDay(alertStatus.hit.timestamp)} pukul ${formatWibTime(alertStatus.hit.timestamp)}, AQI diperkirakan ${alertStatus.hit.aqi}.`
                  : `Aman, belum ada yang lewat batas. Puncaknya AQI ${alertStatus.maxPeak}.`}
              </p>
              <div className="flex gap-2 mt-3">
                <button
                  type="button"
                  onClick={() => {
                    const next = !alertEnabled;
                    setAlertEnabled(next);
                    triggerToast(
                      next ? `Siap! Aku kabari kalau AQI lewat ${alertThreshold}` : 'Oke, peringatan dimatikan'
                    );
                  }}
                  className={`active-cream-pill rounded-full px-3.5 py-1.5 text-xs font-extrabold cursor-pointer ${
                    alertEnabled ? 'ring-2 ring-[#EDE8DC]/40' : ''
                  }`}
                >
                  {alertEnabled ? 'Aktif' : 'Aktifkan'}
                </button>
                <button
                  type="button"
                  onClick={shareSummary}
                  className="bg-[#192127] border border-[#2C3841] hover:border-[#EDE8DC] rounded-full px-3.5 py-1.5 text-xs font-bold cursor-pointer"
                >
                  Bagikan ringkasan
                </button>
              </div>
            </div>
          )}
        </div>

        <span         className="flex items-center gap-1.5 font-display font-semibold text-xs text-[#EDE8DC] bg-[#202A31] border border-[#2C3841] rounded-lg px-2.5 py-2">
          <i className="w-1.5 h-1.5 rounded-full bg-[#EDE8DC] animate-pulse" />
          <b>{clockStr}</b> WIB
        </span>
      </div>
    </header>
  );
}
