import React from 'react';
import { Icon } from '../Icon';
import { IsometricCityMap } from '../IsometricCityMap';
import * as mockForecastData from '../../data/mockForecastData';
import type { ForecastDashboard } from '../../hooks/useForecastDashboard';
import { wibDateKey, wibHour } from '../../utils/time';

const { TIPS, PERIOD_HOURS, clamp, periodName } = mockForecastData;

type Props = { dashboard: ForecastDashboard };

export function MapControlPanel({ dashboard }: Props) {
  const {
    stations, stationIdx, setStationIdx, stationAqis, showZones, setShowZones, zoom, setZoom,
    currentCalc, activeAqi, tipIdx, isPlaying, setIsPlaying, setSim, triggerToast, simActive,
    selectedLead, setSelectedLead, points, selectedTimestamp, sim, toggleSimParam, originalAqiAtSelected,
  } = dashboard;

  const lastLead = Math.max(0, points.length - 1);
  const selectedHour = selectedTimestamp ? wibHour(selectedTimestamp) : 0;
  const selectedDateKey = selectedTimestamp ? wibDateKey(selectedTimestamp) : null;

  const jumpLeads: Array<{ label: string; lead: number }> = [
    { label: 'Sekarang', lead: 0 },
    { label: '+24 j', lead: 24 },
    { label: '+48 j', lead: 48 },
    { label: '+72 j', lead: lastLead },
  ];

  const nearestLeadForPeriod = (targetHour: number) => {
    const sameDay = points
      .map((point, index) => ({ point, index }))
      .filter(({ point }) => !selectedDateKey || wibDateKey(point.timestamp) === selectedDateKey);
    const exact = sameDay.find(({ point }) => wibHour(point.timestamp) === targetHour);
    if (exact) return exact.index;
    const anyDay = points.findIndex((point) => wibHour(point.timestamp) === targetHour);
    return anyDay >= 0 ? anyDay : selectedLead;
  };

  return (
    <div className="contents">
      {/* Peta Sebaran Udara */}
      <section className="glass-panel order-1 lg:col-start-1 lg:row-start-1 rounded-2xl p-4 sm:p-5">
        <div className="flex items-center gap-2.5 mb-3">
          <span className="w-8 h-8 rounded-[12px] border border-[#EDE8DC]/35 bg-[#EDE8DC]/10 text-[#EDE8DC] grid place-items-center shrink-0">
            <Icon name="pin" size={16} />
          </span>
          <div>
            <h3 className="font-display text-base font-bold leading-tight">Peta sebaran udara</h3>
            <p className="text-xs text-[#9AA7AE]">Pilih stasiun untuk melihat rincian prakiraan</p>
          </div>
        </div>

        {/* Station Quick-Select Pills */}
        <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-2.5">
          {stations.map((st, idx) => {
            const selected = idx === stationIdx;
            return (
              <button
                key={st.name}
                type="button"
                aria-pressed={selected}
                onClick={() => setStationIdx(idx)}
                className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-bold cursor-pointer transition-all ${
                  selected
                    ? 'active-cream-pill'
                    : 'bg-[#202A31] border border-[#2C3841] text-[#9AA7AE] hover:text-[#EEEBE3] hover:border-[#EDE8DC]'
                }`}
              >
                {st.name}
              </button>
            );
          })}
        </div>

        {/* 3D Isometric Canvas */}
        <IsometricCityMap
          stations={stations}
          stationAqis={stationAqis}
          selectedStationIdx={stationIdx}
          onSelectStation={setStationIdx}
          showZones={showZones}
          onToggleZones={() => setShowZones((z) => !z)}
          zoom={zoom}
          onZoomChange={setZoom}
          trafficLevel={currentCalc.w.traf}
          rainLevel={currentCalc.w.rain}
          activeAqi={activeAqi}
        />

        <p
          className="mt-3 text-xs text-[#9AA7AE] rounded-xl px-3.5 py-2.5 border border-[#2C3841]"
          style={{
            backgroundColor: '#f3f7f5',
          }}
        >
          <span className="font-semibold text-[#EEEBE3]">Catatan</span> · {TIPS[tipIdx]}
        </p>
      </section>

      <section className="glass-panel order-4 lg:col-start-1 lg:row-start-2 rounded-2xl p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-[12px] border border-[#EDE8DC]/35 bg-[#EDE8DC]/10 text-[#EDE8DC] grid place-items-center shrink-0">
              <Icon name="sl" size={16} />
            </span>
            <div>
              <h3 className="font-display text-[15px] font-extrabold leading-tight">
                Simulasi kondisi
              </h3>
              <p className="text-xs text-[#9AA7AE]">
                Penyesuaian kondisi cuaca dan lalu lintas secara lokal.
              </p>
            </div>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setIsPlaying((p) => !p)}
              className="bg-[#202A31] border border-[#2C3841] hover:border-[#EDE8DC] rounded-full px-3.5 py-1.5 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Icon name={isPlaying ? 'stop' : 'play'} size={13} />
              {isPlaying ? 'Stop dulu' : 'Putar sehari'}
            </button>
            <button
              type="button"
              onClick={() => {
                setSim({});
                triggerToast('Oke, balik ke prediksi asli');
              }}
              className={`bg-[#202A31] border border-[#2C3841] hover:border-[#EDE8DC] rounded-full px-3.5 py-1.5 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer ${
                simActive ? 'ring-2 ring-[#EDE8DC]/40' : ''
              }`}
            >
              <Icon name="reset" size={13} />
              Ulangi
            </button>
          </div>
        </div>

        {/* Segmented Controls Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {/* Lompat waktu prakiraan (lead) */}
          <div>
            <div className="font-display text-xs font-bold text-[#9AA7AE] mb-1">Pilih waktu prakiraan</div>
            <div className="flex gap-0.5 bg-[#12181C] border border-[#2C3841] rounded-full p-0.5">
              {jumpLeads.map((opt) => {
                const target = clamp(opt.lead, 0, lastLead);
                const active = selectedLead === target;
                return (
                  <button
                    key={opt.label}
                    type="button"
                    onClick={() => setSelectedLead(target)}
                    className={`flex-1 rounded-full py-1.5 px-1.5 text-xs font-bold cursor-pointer transition-all ${
                      active ? 'active-cream-pill' : 'text-[#9AA7AE] hover:text-[#EEEBE3]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Waktu aktivitas */}
          <div>
            <div className="font-display text-xs font-bold text-[#9AA7AE] mb-1">Waktu aktivitas</div>
            <div className="flex gap-0.5 bg-[#12181C] border border-[#2C3841] rounded-full p-0.5">
              {Object.keys(PERIOD_HOURS).map((pName) => {
                const active = periodName(selectedHour) === pName;
                return (
                  <button
                    key={pName}
                    type="button"
                    onClick={() => setSelectedLead(nearestLeadForPeriod(PERIOD_HOURS[pName]))}
                    className={`flex-1 rounded-full py-1.5 px-1.5 text-xs font-bold cursor-pointer transition-all ${
                      active ? 'active-cream-pill' : 'text-[#9AA7AE] hover:text-[#EEEBE3]'
                    }`}
                  >
                    {pName}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Kondisi hujan */}
          <div>
            <div className="font-display text-xs font-bold text-[#9AA7AE] mb-1">Kondisi hujan</div>
            <div className="flex gap-0.5 bg-[#12181C] border border-[#2C3841] rounded-full p-0.5">
              {[
                { label: 'Auto', val: null },
                { label: 'Cerah', val: 0 },
                { label: 'Berawan', val: 0.2 },
                { label: 'Hujan', val: 0.6 },
                { label: 'Deras', val: 1 },
              ].map((opt) => {
                const active = (sim.rain ?? null) === opt.val;
                return (
                  <button
                    key={opt.label}
                    type="button"
                    onClick={() => toggleSimParam('rain', opt.val)}
                    className={`flex-1 rounded-full py-1.5 px-1 text-xs font-bold cursor-pointer transition-all ${
                      active ? 'active-cream-pill' : 'text-[#9AA7AE] hover:text-[#EEEBE3]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Kepadatan jalan */}
          <div>
            <div className="font-display text-xs font-bold text-[#9AA7AE] mb-1">Kepadatan jalan</div>
            <div className="flex gap-0.5 bg-[#12181C] border border-[#2C3841] rounded-full p-0.5">
              {[
                { label: 'Lengang', val: 0.6 },
                { label: 'Normal', val: null },
                { label: 'Padat', val: 1.25 },
                { label: 'Macet', val: 1.5 },
              ].map((opt) => {
                const active = (sim.traf ?? null) === opt.val;
                return (
                  <button
                    key={opt.label}
                    type="button"
                    onClick={() => toggleSimParam('traf', opt.val)}
                    className={`flex-1 rounded-full py-1.5 px-1 text-xs font-bold cursor-pointer transition-all ${
                      active ? 'active-cream-pill' : 'text-[#9AA7AE] hover:text-[#EEEBE3]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Kecepatan angin */}
          <div>
            <div className="font-display text-xs font-bold text-[#9AA7AE] mb-1">Kecepatan angin</div>
            <div className="flex gap-0.5 bg-[#12181C] border border-[#2C3841] rounded-full p-0.5">
              {[
                { label: 'Lemah', val: 3 },
                { label: 'Auto', val: null },
                { label: 'Kencang', val: 15 },
              ].map((opt) => {
                const active = (sim.wind ?? null) === opt.val;
                return (
                  <button
                    key={opt.label}
                    type="button"
                    onClick={() => toggleSimParam('wind', opt.val)}
                    className={`flex-1 rounded-full py-1.5 px-1 text-xs font-bold cursor-pointer transition-all ${
                      active ? 'active-cream-pill' : 'text-[#9AA7AE] hover:text-[#EEEBE3]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Live Simulation Callout Box */}
        <p className="mt-3 bg-[#12181C] border border-dashed border-[#2C3841] rounded-[16px] px-3.5 py-2.5 text-[13px]">
          {simActive ? (
            <>
              Simulasi lokal: AQI menjadi <b>{activeAqi}</b> (prakiraan awal <b>{originalAqiAtSelected}</b>):{' '}
              {activeAqi === originalAqiAtSelected
                ? 'tidak berubah'
                : `${Math.abs(activeAqi - originalAqiAtSelected)} poin ${
                    activeAqi < originalAqiAtSelected ? 'lebih rendah' : 'lebih tinggi'
                  }`}
              .
            </>
          ) : (
            'Pilih kondisi di atas untuk melihat pengaruh cuaca dan lalu lintas terhadap nilai AQI.'
          )}
        </p>
      </section>
    </div>
  );
}
