import React from 'react';
import { Icon } from '../Icon';
import { TrendChart72H } from '../TrendChart72H';
import * as mockForecastData from '../../data/mockForecastData';
import type { ForecastDashboard } from '../../hooks/useForecastDashboard';
import { formatWibDateTime } from '../../utils/time';

const { PROFILES, clamp } = mockForecastData;

type Props = { dashboard: ForecastDashboard };

export function StationForecastPanel({ dashboard }: Props) {
  const {
    activeColor, activeLevel, selectedTimestamp, activeStation, activeAqi, activePalette,
    advisoryText, copySummary, profileIdx, setProfileIdx, adviceCards, metricsGrid,
    nowStationAqi, points, selectedLead, setSelectedLead, simDeltas, generatedAt, horizonHours,
    simActive, sourceLabel, staleLabel,
  } = dashboard;

  return (
    <div className="contents">
      {/* Station Detail Panel (with gradient border) */}
      <section className="detail-gradient-card order-2 lg:col-start-2 lg:row-start-1 rounded-2xl p-4 sm:p-5">
        {/* Top Badge & Day/Hour */}
        <div className="flex flex-wrap items-center gap-2 mb-2">
          <span
            className="inline-flex items-center gap-1.5 border rounded-full px-2.5 py-0.5 font-display font-extrabold text-xs"
            style={{ color: activeColor, borderColor: activeColor }}
          >
            <i className="w-1.5 h-1.5 rounded-full bg-current" />
            {activeLevel}
          </span>
          <span className="font-display font-bold text-xs text-[#9AA7AE]">
            {selectedTimestamp ? formatWibDateTime(selectedTimestamp) : 'Memuat prakiraan…'}
          </span>
          {sourceLabel ? (
            <span className="inline-flex items-center border border-[#2C3841] rounded-full px-2.5 py-0.5 font-display font-extrabold text-[11px] text-[#9AA7AE]">
              {sourceLabel}
            </span>
          ) : null}
          {staleLabel ? (
            <span className="inline-flex items-center border border-[#EE9A5C] text-[#EE9A5C] rounded-full px-2.5 py-0.5 font-display font-extrabold text-[11px]">
              {staleLabel}
            </span>
          ) : null}
          {simActive ? (
            <span className="inline-flex items-center border border-dashed border-[#EDE8DC]/60 text-[#EDE8DC] rounded-full px-2.5 py-0.5 font-display font-extrabold text-[11px]">
              Simulasi lokal
            </span>
          ) : null}
        </div>

        {/* Station Title & Circular SVG Ring Gauge */}
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2
              className="font-display text-2xl sm:text-[26px] font-bold tracking-tight leading-tight"
            >
              {activeStation.name}
            </h2>
            <p className="text-xs text-[#9AA7AE] mt-0.5">{activeStation.sub}</p>
          </div>

          <div className="relative w-[76px] h-[76px] shrink-0" role="img" aria-label={`AQI ${activeAqi}`}>
            <svg viewBox="0 0 80 80" className="w-full h-full -rotate-90">
              <defs>
                <linearGradient id="aqiRingGrad" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0" stopColor={activeColor} />
                  <stop offset="1" stopColor={activePalette[1]} />
                </linearGradient>
              </defs>
              <circle cx="40" cy="40" r="34" fill="none" stroke="#dce6e1" strokeWidth="6" />
              <circle
                cx="40"
                cy="40"
                r="34"
                fill="none"
                stroke="url(#aqiRingGrad)"
                strokeWidth="6"
                strokeLinecap="round"
                strokeDasharray="213.6"
                strokeDashoffset={213.6 * (1 - clamp(activeAqi / 200, 0.02, 1))}
                className="transition-all duration-700 ease-out"
              />
            </svg>
            <div className="absolute inset-0 grid place-content-center text-center">
              <b className="font-display text-[22px] font-bold leading-none">{activeAqi}</b>
              <small className="font-display text-[9px] text-[#9AA7AE] tracking-widest mt-0.5">AQI</small>
            </div>
          </div>
        </div>

        <div
          className="flex items-center gap-3 rounded-xl p-3 my-3 border"
          style={{
            backgroundColor: '#f2f7f4',
            borderColor: '#dce9e2',
          }}
        >
          <span
            className="w-10 h-10 rounded-lg grid place-items-center shrink-0 border"
            style={{ color: activeColor, borderColor: `${activeColor}55`, backgroundColor: '#ffffff' }}
            aria-hidden="true"
          >
            <Icon name="wind" size={20} />
          </span>
          <p className="text-[13px] leading-snug flex-1">{advisoryText}</p>
          <button
            type="button"
            onClick={() => copySummary(advisoryText)}
            aria-label="Salin ringkasan"
            className="text-[#9AA7AE] hover:text-[#EDE8DC] p-1 cursor-pointer shrink-0"
          >
            <Icon name="copy" size={16} />
          </button>
        </div>

        {/* 5 Health Sensitivity Profile Pills */}
        <div className="flex flex-wrap gap-1.5 mb-2.5">
          {PROFILES.map((prof, idx) => {
            const selected = idx === profileIdx;
            return (
              <button
                key={prof.name}
                type="button"
                aria-pressed={selected}
                onClick={() => setProfileIdx(idx)}
                className={`rounded-full px-3 py-1 text-[11px] font-bold cursor-pointer border transition-colors ${
                  selected
                    ? 'bg-[#202A31] border-[#EDE8DC] text-[#EDE8DC]'
                    : 'bg-[#202A31] border-[#2C3841] text-[#9AA7AE] hover:text-[#EEEBE3]'
                }`}
              >
                {prof.name}
              </button>
            );
          })}
        </div>

        {/* 4 Quick Advice Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {adviceCards.map((card) => (
            <div
              key={card.label}
              className="bg-[#12181C] border border-[#2C3841] rounded-[18px] py-2.5 px-1.5 text-center grid gap-1 justify-items-center transition-transform hover:-translate-y-0.5"
            >
              <Icon name={card.icon} size={20} className="text-[#EDE8DC]" />
              <span className="text-[11px] font-bold text-[#EEEBE3]">{card.label}</span>
              <b className="font-display text-xs font-extrabold" style={{ color: card.color }}>
                {card.val}
              </b>
            </div>
          ))}
        </div>

        {/* 3x3 Pollutants & Weather Grid (local simulation) */}
        <p className="font-display text-[11px] font-bold text-[#9AA7AE] mt-2.5 mb-1.5">
          Cuaca &amp; polutan · Simulasi lokal
        </p>
        <div className="grid grid-cols-3 gap-2">
          {metricsGrid.map((m) => (
            <div
              key={m.name}
              className="bg-[#12181C] border border-[#2C3841] rounded-[16px] px-2.5 py-2 transition-colors hover:border-[#8DBEE8]/50"
            >
              <div className="flex items-center justify-between font-display text-xs font-bold text-[#9AA7AE]">
                <span>{m.name}</span>
                <Icon name={m.icon} size={13} />
              </div>
              <div className="mt-0.5">
                <b className="font-display text-[19px] font-bold">{m.val}</b>
                <small className="text-[#9AA7AE] text-[10.5px] ml-1">{m.unit}</small>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Tren Udara 72 Jam Card */}
      <section className="glass-panel order-3 lg:col-start-2 lg:row-start-2 rounded-2xl p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
          <div>
            <h3 className="font-display text-[15px] font-extrabold leading-tight">Tren Udara 72 Jam</h3>
            <p className="text-xs text-[#9AA7AE]">Telusuri grafik untuk melihat prakiraan per jam</p>
          </div>
          <span className="inline-flex items-center gap-1.5 border border-[#EDE8DC] text-[#EDE8DC] rounded-full px-2.5 py-0.5 font-display font-extrabold text-xs">
            Sekitar sekarang · AQI {nowStationAqi}
          </span>
        </div>

        <TrendChart72H
          points={points}
          selectedLead={selectedLead}
          onSelectLead={setSelectedLead}
          simDeltas={simDeltas}
          generatedAt={generatedAt}
          horizonHours={horizonHours}
          activeAqi={activeAqi}
        />

        {/* Chart Legend */}
        <div className="flex flex-wrap items-center gap-3.5 text-[11px] text-[#9AA7AE] mt-1.5">
          <span className="inline-flex items-center gap-1.5">
            <i className="w-3.5 h-0.5 bg-[#8DBEE8] rounded" />
            {simActive ? 'Simulasi lokal' : 'Prakiraan'}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <i className="w-3.5 h-2 bg-[#8DBEE8]/30 rounded" />
            Kira-kira segini
          </span>
          {simActive && (
            <span className="inline-flex items-center gap-1.5">
              <i className="w-3.5 h-0.5 bg-[#B9C4C9] rounded" />
              Prediksi asli (API)
            </span>
          )}
        </div>
      </section>
    </div>
  );
}
