import React from 'react';
import { Icon } from '../Icon';
import * as mockForecastData from '../../data/mockForecastData';
import type { ForecastDashboard } from '../../hooks/useForecastDashboard';

const { clamp, computeStationAqi, computeWeather, computeConfidence, levelColor, levelLabel, pad2, hod, explainFactor } = mockForecastData;

type Props = { dashboard: ForecastDashboard };

export function DailyForecastTab({ dashboard }: Props) {
  const {
    activeStation, sim, cityBase, selectedT, dateForT, setSelectedT, TMIN, TMAX, H0,
    dayName, activeAqi, currentCalc, openFactor, setOpenFactor,
  } = dashboard;

  return (
    <main className="flex flex-col gap-3">
      {/* 3 Daily Forecast Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        {['Hari Ini', 'Besok', 'Lusa'].map((label, d) => {
          const dayHours = Array.from({ length: 24 }, (_, k) => d * 24 + k);
          const aqis = dayHours.map((t) => computeStationAqi(activeStation, t, sim, cityBase));
          const avgAqi = Math.round(aqis.reduce((a, b) => a + b, 0) / 24);
          const minAqi = Math.min(...aqis);
          const maxAqi = Math.max(...aqis);

          const prevAvg =
            d === 0
              ? cityBase + 12
              : Math.round(
                  Array.from({ length: 24 }, (_, k) =>
                    computeStationAqi(activeStation, (d - 1) * 24 + k, sim, cityBase)
                  ).reduce((a, b) => a + b, 0) / 24
                );
          const diff = avgAqi - prevAvg;
          const trend =
            diff > 5
              ? { text: 'Memburuk', arrow: '▲', color: '#EE9A5C' }
              : diff < -5
              ? { text: 'Membaik', arrow: '▼', color: '#62C48F' }
              : { text: 'Stabil', arrow: '▬', color: '#9AA7AE' };

          const periodBlocks = [
            [5, 10],
            [11, 14],
            [15, 18],
            [19, 23],
          ].map(([start, end]) => {
            const slice = aqis.slice(start, end + 1);
            return Math.round(slice.reduce((a, b) => a + b, 0) / slice.length);
          });

          const weathers = dayHours.map((t) => computeWeather(t, sim));
          const maxRain = Math.round(Math.max(...weathers.map((w) => w.rain)) * 100);
          const minTemp = Math.round(Math.min(...weathers.map((w) => w.temp)));
          const maxTemp = Math.round(Math.max(...weathers.map((w) => w.temp)));

          let bestHour = 5;
          for (let k = 5; k <= 20; k++) {
            if (aqis[k] < aqis[bestHour]) bestHour = k;
          }

          const isSelectedDay = Math.floor(selectedT / 24) === d;
          const cardColor = levelColor(avgAqi);
          const dateFormatted = dateForT(d * 24).toLocaleDateString('id-ID', {
            day: 'numeric',
            month: 'short',
          });

          return (
            <div
              key={label}
              role="button"
              tabIndex={0}
              onClick={() => setSelectedT(clamp(d * 24 + 12, TMIN, TMAX))}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setSelectedT(clamp(d * 24 + 12, TMIN, TMAX));
                }
              }}
              className={`glass-panel rounded-[24px] p-4 sm:p-5 cursor-pointer transition-all hover:-translate-y-0.5 ${
                isSelectedDay
                  ? 'border-[#8DBEE8] shadow-[0_0_0_1px_var(--a2),0_12px_34px_-14px_var(--a1)]'
                  : ''
              }`}
            >
              <div className="flex items-center justify-between mb-1.5">
                <span className="font-display text-xs font-bold text-[#9AA7AE]">
                  {label} · {dateFormatted}
                </span>
                <span className="font-display text-xs font-bold" style={{ color: trend.color }}>
                  {trend.arrow} {trend.text}
                </span>
              </div>

              <div className="flex items-end justify-between">
                <span className="font-display text-[34px] font-bold leading-none" style={{ color: cardColor }}>
                  {avgAqi}
                </span>
                <span
                  className="inline-flex items-center gap-1.5 border rounded-full px-2.5 py-0.5 font-display font-extrabold text-xs"
                  style={{ color: cardColor, borderColor: cardColor }}
                >
                  <i className="w-1.5 h-1.5 rounded-full bg-current" />
                  {levelLabel(avgAqi)}
                </span>
              </div>

              {/* 4 Period Vertical Bars */}
              <div className="grid grid-cols-4 gap-1.5 items-end h-[84px] my-3">
                {periodBlocks.map((val, j) => (
                  <div key={j} className="grid gap-1 content-end text-center h-full">
                    <b className="font-display text-[10px] font-bold" style={{ color: levelColor(val) }}>
                      {val}
                    </b>
                    <i
                      className="block rounded-[5px] transition-all duration-500"
                      style={{
                        height: `${clamp(val / 1.8, 6, 58)}px`,
                        backgroundColor: levelColor(val),
                      }}
                    />
                    <span className="text-[9.5px] text-[#9AA7AE]">{['Pagi', 'Siang', 'Sore', 'Malam'][j]}</span>
                  </div>
                ))}
              </div>

              {/* Metadata Rows */}
              <div className="flex justify-between text-[11.5px] text-[#9AA7AE] border-t border-dashed border-[#2C3841] pt-1.5 mt-1">
                <span>Rentang AQI</span>
                <b className="text-[#EEEBE3]">
                  {minAqi}–{maxAqi}
                </b>
              </div>
              <div className="flex justify-between text-[11.5px] text-[#9AA7AE] border-t border-dashed border-[#2C3841] pt-1.5 mt-1">
                <span>Hujan maks · Suhu</span>
                <b className="text-[#EEEBE3]">
                  {maxRain}% · {minTemp}–{maxTemp}°C
                </b>
              </div>
              <div className="flex justify-between text-[11.5px] text-[#9AA7AE] border-t border-dashed border-[#2C3841] pt-1.5 mt-1">
                <span>Waktu terbaik di luar</span>
                <b className="text-[#EEEBE3]">{pad2(bestHour)}:00</b>
              </div>
              <div className="flex justify-between text-[11.5px] text-[#9AA7AE] border-t border-dashed border-[#2C3841] pt-1.5 mt-1">
                <span>Seberapa yakin</span>
                <b className="text-[#EEEBE3]">{computeConfidence(d * 24 + 12, H0, weathers[12])}%</b>
              </div>
            </div>
          );
        })}
      </div>

      {/* Bottom Row: Hourly Heatmap & Explainable AI */}
      <div className="grid grid-cols-1 lg:grid-cols-[1.2fr_1fr] gap-3">
        {/* Peta Panas Per Jam (3x24) */}
        <section className="glass-panel rounded-[24px] p-4 sm:p-5">
          <div className="flex items-center gap-2.5 mb-3">
            <span className="w-8 h-8 rounded-[12px] border border-[#EDE8DC]/35 bg-[#EDE8DC]/10 text-[#EDE8DC] grid place-items-center shrink-0">
              <Icon name="cal" size={16} />
            </span>
            <div>
              <h3 className="font-display text-[15px] font-extrabold leading-tight">Peta Panas Per Jam</h3>
              <p className="text-xs text-[#9AA7AE]">Ketuk kotaknya buat pilih jam. Yang pudar sudah lewat.</p>
            </div>
          </div>

          <div className="overflow-x-auto pb-1">
            <div className="min-w-[460px] grid grid-cols-[56px_repeat(24,minmax(0,1fr))] gap-[3px] items-center">
              <span />
              {Array.from({ length: 24 }, (_, k) => (
                <span key={k} className="text-center font-display text-[9px] text-[#9AA7AE]">
                  {k % 6 === 0 ? pad2(k) : ''}
                </span>
              ))}

              {['Hari Ini', 'Besok', 'Lusa'].map((dName, d) => (
                <React.Fragment key={dName}>
                  <span className="text-[10.5px] text-[#9AA7AE] font-semibold">{dName}</span>
                  {Array.from({ length: 24 }, (_, k) => {
                    const t = d * 24 + k;
                    const val = computeStationAqi(activeStation, t, sim, cityBase);
                    const isCurrent = t === selectedT;
                    return (
                      <button
                        key={t}
                        type="button"
                        onClick={() => setSelectedT(clamp(t, TMIN, TMAX))}
                        title={`${pad2(k)}:00 · AQI ${val}`}
                        aria-label={`${dName} ${pad2(k)}.00 AQI ${val}`}
                        className={`h-[26px] rounded-[4px] border-0 cursor-pointer transition-transform hover:scale-125 hover:z-10 ${
                          isCurrent ? 'ring-2 ring-white z-10' : ''
                        }`}
                        style={{
                          backgroundColor: levelColor(val),
                          opacity: t < H0 ? 0.3 : 1,
                        }}
                      />
                    );
                  })}
                </React.Fragment>
              ))}
            </div>
          </div>
        </section>

        {/* Kenapa Prediksinya Begini? (Explainable AI Diverging Bars) */}
        <section className="glass-panel rounded-[24px] p-4 sm:p-5">
          <div className="flex items-center gap-2.5 mb-3">
            <span className="w-8 h-8 rounded-[12px] border border-[#EDE8DC]/35 bg-[#EDE8DC]/10 text-[#EDE8DC] grid place-items-center shrink-0">
              <Icon name="wind" size={16} />
            </span>
            <div>
              <h3 className="font-display text-[15px] font-extrabold leading-tight">
                Kenapa Prediksinya Begini?
              </h3>
              <p className="text-xs text-[#9AA7AE]">
                {activeStation.name} · {dayName(selectedT)} {pad2(hod(selectedT))}.00 · titik awal {cityBase} → AQI{' '}
                {activeAqi}
              </p>
            </div>
          </div>

          {(() => {
            const factorsList = [
              { key: 'rain', label: 'Hujan', icon: 'drop' },
              { key: 'wind', label: 'Angin', icon: 'wind' },
              { key: 'hum', label: 'Kelembapan', icon: 'drop' },
              { key: 'temp', label: 'Suhu & waktu', icon: 'temp' },
              { key: 'traf', label: 'Jam sibuk', icon: 'run' },
              { key: 'yest', label: 'Data kemarin', icon: 'cal' },
            ] as const;
            const dominantKey = [...factorsList].sort(
              (a, b) => Math.abs(currentCalc.f[b.key]) - Math.abs(currentCalc.f[a.key])
            )[0].key;
            const activeKey = openFactor || dominantKey;

            return (
              <>
                <div className="flex flex-col gap-0.5">
                  {factorsList.map((item) => {
                    const v = currentCalc.f[item.key];
                    const barWidth = Math.min(50, (Math.abs(v) / 40) * 50);
                    const expanded = activeKey === item.key;
                    return (
                      <button
                        key={item.key}
                        type="button"
                        aria-expanded={expanded}
                        onClick={() => setOpenFactor(item.key)}
                        className={`grid grid-cols-[20px_1fr_1fr_38px] gap-2 items-center w-full py-1.5 px-1.5 rounded-lg text-left text-[12.5px] font-semibold cursor-pointer transition-colors ${
                          expanded ? 'bg-[#12181C]' : 'hover:bg-[#12181C]/60'
                        }`}
                      >
                        <span className="text-[#EDE8DC]">
                          <Icon name={item.icon} size={15} />
                        </span>
                        <span>{item.label}</span>
                        <span className="relative h-[9px] bg-[#12181C] rounded-full overflow-hidden">
                          <span className="absolute left-1/2 top-0 bottom-0 w-0.5 bg-[#9AA7AE]/60" />
                          <i
                            className="absolute top-0 bottom-0 rounded-full transition-all duration-500"
                            style={{
                              width: `${barWidth}%`,
                              left: v >= 0 ? '50%' : `${50 - barWidth}%`,
                              backgroundColor: v >= 0 ? '#EE9A5C' : '#62C48F',
                            }}
                          />
                        </span>
                        <b className="font-display text-[11px] text-right">
                          {v >= 0 ? '+' : '−'}
                          {Math.round(Math.abs(v))}
                        </b>
                      </button>
                    );
                  })}
                </div>

                <p className="mt-2.5 bg-[#12181C] border border-[#2C3841] rounded-[12px] px-3 py-2 text-[12.5px]">
                  {explainFactor(activeKey, currentCalc)}
                </p>

                <p className="text-xs text-[#9AA7AE] mt-2">
                  <span className="text-[#EE9A5C]">●</span> Oranye = bikin udara lebih berat ·{' '}
                  <span className="text-[#62C48F]">●</span> Hijau = bikin lebih lega
                </p>
              </>
            );
          })()}
        </section>
      </div>
    </main>
  );
}
