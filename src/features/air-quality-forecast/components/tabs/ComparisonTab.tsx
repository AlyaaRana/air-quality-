import React from 'react';
import { Icon } from '../Icon';
import * as mockForecastData from '../../data/mockForecastData';
import type { ForecastDashboard } from '../../hooks/useForecastDashboard';
import { formatWibDateTime } from '../../utils/time';

const { CITY_NAMES, clamp, levelColor, levelLabel } = mockForecastData;

type Props = { dashboard: ForecastDashboard };

export function ComparisonTab({ dashboard }: Props) {
  const {
    selectedTimestamp, selectedLead, stations, stationAqis, stationForecasts, stationIdx, setStationIdx,
    city, handleCityChange, currentCalc, failures, cityRepresentatives, retry,
  } = dashboard;

  return (
    <main className="flex flex-col gap-3">
      <div className="grid grid-cols-1 lg:grid-cols-[1.2fr_1fr] gap-3">
        <section className="glass-panel rounded-[24px] p-4 sm:p-5">
          <div className="flex items-center gap-2.5 mb-3">
            <span className="w-8 h-8 rounded-[12px] border border-[#EDE8DC]/35 bg-[#EDE8DC]/10 text-[#EDE8DC] grid place-items-center shrink-0">
              <Icon name="cmp" size={16} />
            </span>
            <div>
              <h3 className="font-display text-[15px] font-extrabold leading-tight">Peringkat Stasiun</h3>
              <p className="text-xs text-[#9AA7AE]">
                {selectedTimestamp ? formatWibDateTime(selectedTimestamp) : '—'} · urut dari tertinggi
              </p>
            </div>
          </div>

          <div className="flex flex-col gap-1">
            {stations
              .map((st, idx) => ({ idx, name: st.name, aqi: stationAqis[idx] }))
              .sort((a, b) => b.aqi - a.aqi)
              .map((row) => {
                const active = row.idx === stationIdx;
                return (
                  <button
                    key={row.name}
                    type="button"
                    onClick={() => setStationIdx(row.idx)}
                    className={`grid grid-cols-[115px_1fr_40px] gap-2.5 items-center py-2 px-2 rounded-lg text-left text-[12.5px] font-bold cursor-pointer transition-colors ${
                      active ? 'text-[#EDE8DC] bg-[#12181C]/60' : 'text-[#EEEBE3] hover:bg-[#12181C]/40'
                    }`}
                  >
                    <span className="truncate">{row.name}</span>
                    <span className="h-3 bg-[#12181C] rounded-full overflow-hidden">
                      <i
                        className="block h-full rounded-full transition-all duration-700"
                        style={{
                          width: `${clamp((row.aqi / 200) * 100, 4, 100)}%`,
                          backgroundColor: levelColor(row.aqi),
                        }}
                      />
                    </span>
                    <b className="font-display text-right">{row.aqi}</b>
                  </button>
                );
              })}
          </div>
        </section>

        <section className="glass-panel rounded-[24px] p-4 sm:p-5">
          <div className="flex items-center gap-2.5 mb-3">
            <span className="w-8 h-8 rounded-[12px] border border-[#EDE8DC]/35 bg-[#EDE8DC]/10 text-[#EDE8DC] grid place-items-center shrink-0">
              <Icon name="pin" size={16} />
            </span>
            <div>
              <h3 className="font-display text-[15px] font-extrabold leading-tight">Antar Kota</h3>
              <p className="text-xs text-[#9AA7AE]">
                Rata-rata AQI stasiun tiap kota pada waktu terpilih
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {CITY_NAMES.map((cName) => {
              const aqi = cityRepresentatives[cName];
              const failed = failures.includes(cName);
              const active = cName === city;
              return (
                <button
                  key={cName}
                  type="button"
                  onClick={() => handleCityChange(cName)}
                  className={`bg-[#12181C] border rounded-[14px] p-3 text-center grid gap-0.5 cursor-pointer transition-all hover:-translate-y-0.5 ${
                    active
                      ? 'border-[#8DBEE8] shadow-[0_0_0_1px_var(--a2),0_12px_34px_-14px_var(--a1)]'
                      : 'border-[#2C3841] hover:border-[#EDE8DC]'
                  }`}
                >
                  <span className="font-display text-xs font-bold text-[#9AA7AE]">{cName}</span>
                  <b className="font-display text-[22px] font-bold" style={{ color: aqi == null ? '#9AA7AE' : levelColor(aqi) }}>
                    {aqi ?? '—'}
                  </b>
                  <span className="text-xs font-semibold text-[#EEEBE3]">
                    {aqi == null ? (failed ? 'gagal dimuat' : 'belum tersedia') : levelLabel(aqi)}
                  </span>
                </button>
              );
            })}
          </div>
          {failures.length > 0 ? (
            <p className="text-xs text-[#9AA7AE] mt-2">
              {failures.join(', ')} gagal dimuat.{' '}
              <button type="button" onClick={retry} className="underline font-bold text-[#EEEBE3] cursor-pointer">
                Coba lagi
              </button>
            </p>
          ) : null}
        </section>
      </div>

      <section className="glass-panel rounded-[24px] p-4 sm:p-5">
        <div className="flex items-center gap-2.5 mb-3">
          <span className="w-8 h-8 rounded-[12px] border border-[#EDE8DC]/35 bg-[#EDE8DC]/10 text-[#EDE8DC] grid place-items-center shrink-0">
            <Icon name="chart" size={16} />
          </span>
          <div>
            <h3 className="font-display text-[15px] font-extrabold leading-tight">Tabel Stasiun</h3>
            <p className="text-xs text-[#9AA7AE]">
              Kolom polutan · Simulasi lokal. Tren dari titik per jam backend mulai waktu terpilih.
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-[12.5px]">
            <thead>
              <tr className="text-left text-xs font-bold text-[#9AA7AE] border-b border-[#2C3841]">
                <th className="py-2 px-2">Stasiun</th>
                <th className="py-2 px-2">AQI</th>
                <th className="py-2 px-2">Kategori</th>
                <th className="py-2 px-2">PM2.5</th>
                <th className="py-2 px-2">PM10</th>
                <th className="py-2 px-2">NO₂</th>
                <th className="py-2 px-2">24 jam ke depan</th>
              </tr>
            </thead>
            <tbody>
              {stations.map((st, idx) => {
                const aqi = stationAqis[idx];
                const color = levelColor(aqi);
                const w = currentCalc.w;
                const pm25 = (aqi * 0.45).toFixed(1);
                const pm10 = (aqi * 0.72 * 0.8).toFixed(1);
                const no2 = (aqi * 0.4 * (0.6 + 0.8 * w.traf) * 0.6).toFixed(1);
                const sparkValues = (stationForecasts[idx]?.points ?? [])
                  .slice(selectedLead, selectedLead + 24)
                  .map((point) => point.aqi);
                const sparkPoints =
                  sparkValues.length >= 2
                    ? sparkValues
                        .map((v, j) => `${(j * 2.4).toFixed(1)},${(22 - (clamp(v, 0, 200) / 200) * 20).toFixed(1)}`)
                        .join(' ')
                    : null;

                return (
                  <tr
                    key={st.name}
                    onClick={() => setStationIdx(idx)}
                    className={`border-b border-[#2C3841] cursor-pointer transition-colors ${
                      idx === stationIdx ? 'bg-[#12181C]' : 'hover:bg-[#12181C]/60'
                    }`}
                  >
                    <td className="py-2.5 px-2 font-semibold">{st.name}</td>
                    <td className="py-2.5 px-2 font-display font-bold" style={{ color }}>
                      {aqi}
                    </td>
                    <td className="py-2.5 px-2 font-semibold">{levelLabel(aqi)}</td>
                    <td className="py-2.5 px-2 font-display">{pm25}</td>
                    <td className="py-2.5 px-2 font-display">{pm10}</td>
                    <td className="py-2.5 px-2 font-display">{no2}</td>
                    <td className="py-2.5 px-2">
                      {sparkPoints ? (
                        <svg width="62" height="24" viewBox="0 0 62 24" aria-hidden="true">
                          <polyline
                            points={sparkPoints}
                            fill="none"
                            stroke={color}
                            strokeWidth="1.8"
                            strokeLinecap="round"
                          />
                        </svg>
                      ) : (
                        '—'
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}
