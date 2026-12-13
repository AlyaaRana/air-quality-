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
    shareSummary, clockStr, greetingText, triggerToast,
  } = dashboard;
  const selectCity = (value: string) => {
    if (isCityName(value)) handleCityChange(value);
  };

  return (
    <header className="glass-panel rounded-[24px] px-4 py-2.5 grid grid-cols-1 md:grid-cols-[auto_1fr_auto] items-center gap-3">
      {/* Left: Brand & Time-of-Day Greeting */}
      <div className="flex items-center justify-between md:justify-start gap-2.5">
        <div className="flex items-center gap-2.5">
          <span className="w-8 h-8 rounded-[12px] border border-[#EDE8DC]/35 bg-[#EDE8DC]/10 grid place-items-center shrink-0">
            <svg width="22" height="22" viewBox="-12 -12 24 24" aria-hidden="true">
              <defs>
                <linearGradient id="logoFaceGrad" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0" stopColor="#8DBEE8" />
                  <stop offset="1" stopColor="#F4B58A" />
                </linearGradient>
              </defs>
              <circle r="10" fill="url(#logoFaceGrad)" />
              <circle cx="-3.5" cy="-1.5" r="1.4" fill="#192127" />
              <circle cx="3.5" cy="-1.5" r="1.4" fill="#192127" />
              <path d="M-4 3q4 3.5 8 0" fill="none" stroke="#192127" strokeWidth="1.5" strokeLinecap="round" />
            </svg>
          </span>
          <div>
            <b className="block font-display text-[15px] font-extrabold tracking-tight leading-tight">
              NafasKota · <span>{city}</span>
            </b>
            <small className="block text-[#9AA7AE] text-[11px] font-semibold">{greetingText}</small>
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
        className="flex gap-1 justify-self-stretch md:justify-self-center bg-[#12181C] border border-[#2C3841] rounded-full p-1 overflow-x-auto no-scrollbar"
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
              className={`flex-1 md:flex-initial rounded-full px-3.5 py-1.5 text-xs font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer transition-all ${
                selected ? 'active-cream-pill shadow-sm' : 'text-[#9AA7AE] hover:text-[#EEEBE3]'
              }`}
            >
              <Icon name={tab.icon} size={14} />
              {tab.label}
            </button>
          );
        })}
      </nav>

      {/* Right: City Select, Alert Bell Popover, Live WIB Clock */}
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
                Kasih tau aku kalau AQI di {activeStation.name} lewat {alertThreshold} dalam 3 hari ke depan.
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
                  ? `Heads up! ${formatWibDay(alertStatus.hit.timestamp)} jam ${formatWibTime(alertStatus.hit.timestamp)} AQI diprediksi ${alertStatus.hit.aqi}.`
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

        <span className="flex items-center gap-1.5 font-display font-bold text-[11px] text-[#EDE8DC] bg-[#202A31] border border-[#2C3841] rounded-[10px] px-2.5 py-1.5">
          <i className="w-1.5 h-1.5 rounded-full bg-[#EDE8DC] animate-pulse" />
          <b>{clockStr}</b> WIB
        </span>
      </div>
    </header>
  );
}
