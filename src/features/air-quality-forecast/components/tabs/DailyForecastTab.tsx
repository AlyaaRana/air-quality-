import React, { useMemo } from 'react';
import { Icon } from '../Icon';
import * as mockForecastData from '../../data/mockForecastData';
import type { ForecastDashboard } from '../../hooks/useForecastDashboard';
import type { ForecastPoint } from '../../data/forecastTypes';
import {
  formatWibDate,
  formatWibDateTime,
  formatWibDay,
  formatWibTime,
  relativeWibDay,
  wibDateKey,
  wibHour,
} from '../../utils/time';

const { clamp, computeWeather, levelColor, levelLabel, pad2, explainFactor } = mockForecastData;

type Props = { dashboard: ForecastDashboard };

type DailyCard = {
  key: string;
  title: string;
  dateKey: string | null;
  aqi: number;
  category: string;
  confidence: number | null;
  lowerBound: number | null;
  upperBound: number | null;
  leadIndices: number[];
  firstLead: number | null;
};

const PERIOD_RANGES: Array<[number, number, string]> = [
  [5, 10, 'Pagi'],
  [11, 14, 'Siang'],
  [15, 18, 'Sore'],
  [19, 23, 'Malam'],
];

function mean(values: number[]): number | null {
  if (values.length === 0) return null;
  return Math.round(values.reduce((a, b) => a + b, 0) / values.length);
}

export function DailyForecastTab({ dashboard }: Props) {
  const {
    activeStation, sim, selectedLead, setSelectedLead, points, daily,
    activeAqi, currentCalc, openFactor, setOpenFactor, clockIndexForLead,
    selectedTimestamp,
  } = dashboard;

  const isAuthoritative = daily.length > 0;

  const cards = useMemo<DailyCard[]>(() => {
    if (isAuthoritative) {
      return daily.map((entry) => {
        const leadIndices = points
          .map((point, index) => ({ point, index }))
          .filter(({ point }) => wibDateKey(point.timestamp) === entry.date)
          .map(({ index }) => index);
        return {
          key: `daily-${entry.date}-${entry.horizon}`,
          title: entry.date,
          dateKey: entry.date,
          aqi: entry.aqi,
          category: entry.category,
          confidence: entry.confidence,
          lowerBound: entry.lowerBound,
          upperBound: entry.upperBound,
          leadIndices,
          firstLead: leadIndices[0] ?? null,
        };
      });
    }

    const windows: Array<{ label: string; start: number; end: number }> = [
      { label: '24 jam ke depan', start: 0, end: 24 },
      { label: '24–48 jam', start: 24, end: 48 },
      { label: '48–72 jam', start: 48, end: 72 },
    ];
    return windows
      .map((window) => {
        const leadIndices = points
          .map((_point, index) => index)
          .filter((index) => index >= window.start && index < window.end && index < points.length);
        if (leadIndices.length === 0) return null;
        const windowPoints = leadIndices.map((index) => points[index]);
        return {
          key: `window-${window.start}`,
          title: window.label,
          dateKey: wibDateKey(windowPoints[0].timestamp),
          aqi: mean(windowPoints.map((p) => p.aqi)) ?? 0,
          category: levelLabel(mean(windowPoints.map((p) => p.aqi)) ?? 0),
          confidence: mean(windowPoints.map((p) => p.confidence)),
          lowerBound: mean(windowPoints.map((p) => p.lowerBound)),
          upperBound: mean(windowPoints.map((p) => p.upperBound)),
          leadIndices,
          firstLead: leadIndices[0] ?? null,
        } satisfies DailyCard;
      })
      .filter((card): card is DailyCard => card !== null);
  }, [daily, points, isAuthoritative]);

  const heatmapRows = useMemo(() => {
    const rows = new Map<string, Array<{ lead: number; point: ForecastPoint }>>();
    points.forEach((point, lead) => {
      const key = wibDateKey(point.timestamp);
      const row = rows.get(key) ?? [];
      row.push({ lead, point });
      rows.set(key, row);
    });
    return [...rows.entries()];
  }, [points]);

  const weatherForLeads = (leadIndices: number[]) => {
    if (leadIndices.length === 0) return null;
    const weathers = leadIndices.map((lead) => computeWeather(clockIndexForLead(lead), sim));
    return {
      maxRain: Math.round(Math.max(...weathers.map((w) => w.rain)) * 100),
      minTemp: Math.round(Math.min(...weathers.map((w) => w.temp))),
      maxTemp: Math.round(Math.max(...weathers.map((w) => w.temp))),
    };
  };

  const bestForLeads = (leadIndices: number[]) => {
    let best: { hour: number; aqi: number } | null = null;
    for (const lead of leadIndices) {
      const point = points[lead];
      const hour = wibHour(point.timestamp);
      if (hour < 5 || hour > 20) continue;
      if (!best || point.aqi < best.aqi) best = { hour, aqi: point.aqi };
    }
    return best;
  };

  const selectedDateKey = selectedTimestamp ? wibDateKey(selectedTimestamp) : null;

  return (
    <main className="flex flex-col gap-3">
      <p className="text-xs text-[#9AA7AE]">
        {isAuthoritative
          ? 'Kartu harian dari model backend (H+1…H+3). Batang periode dan rentang dihitung dari titik per jam pada tanggal yang sama bila tersedia.'
          : 'Diringkas dari titik per jam backend (kota ini belum punya prakiraan harian model).'}
      </p>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        {cards.map((card, d) => {
          const cardPoints = card.leadIndices.map((lead) => points[lead]);
          const range =
            cardPoints.length > 0
              ? `${Math.min(...cardPoints.map((p) => p.aqi))}–${Math.max(...cardPoints.map((p) => p.aqi))}`
              : '—';
          const prevAvg = d > 0 ? cards[d - 1].aqi : null;
          const diff = prevAvg == null ? null : card.aqi - prevAvg;
          const trend =
            diff == null
              ? null
              : diff > 5
                ? { text: 'Memburuk', arrow: '▲', color: '#EE9A5C' }
                : diff < -5
                  ? { text: 'Membaik', arrow: '▼', color: '#62C48F' }
                  : { text: 'Stabil', arrow: '▬', color: '#9AA7AE' };

          const periodBlocks = PERIOD_RANGES.map(([start, end]) =>
            mean(
              cardPoints
                .filter((p) => wibHour(p.timestamp) >= start && wibHour(p.timestamp) <= end)
                .map((p) => p.aqi)
            )
          );

          const weather = weatherForLeads(card.leadIndices);
          const best = bestForLeads(card.leadIndices);
          const cardDateIso = card.dateKey ? `${card.dateKey}T12:00:00+07:00` : null;
          const relative = card.dateKey ? relativeWibDay(card.dateKey) : null;
          const headingParts = [
            relative,
            cardDateIso ? formatWibDay(cardDateIso) : null,
            cardDateIso ? formatWibDate(cardDateIso) : card.title,
          ].filter(Boolean);
          const isSelected =
            card.firstLead != null &&
            (card.leadIndices.includes(selectedLead) ||
              (selectedDateKey != null && card.dateKey === selectedDateKey));
          const cardColor = levelColor(card.aqi);
          const selectCard = () => {
            if (card.firstLead != null) setSelectedLead(card.firstLead);
          };

          return (
            <div
              key={card.key}
              role="button"
              tabIndex={0}
              aria-disabled={card.firstLead == null}
              onClick={selectCard}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  selectCard();
                }
              }}
              className={`glass-panel rounded-[24px] p-4 sm:p-5 cursor-pointer transition-all hover:-translate-y-0.5 ${
                isSelected ? 'border-[#8DBEE8] shadow-[0_0_0_1px_var(--a2),0_12px_34px_-14px_var(--a1)]' : ''
              }`}
            >
              <div className="flex items-center justify-between mb-1.5 gap-2">
                <span className="font-display text-xs font-bold text-[#9AA7AE]">
                  {headingParts.join(' · ')}
                  {isAuthoritative && card.dateKey ? ` · H+${d + 1}` : ''}
                  {!isAuthoritative ? ` · ${card.title}` : ''}
                </span>
                {trend ? (
                  <span className="font-display text-xs font-bold shrink-0" style={{ color: trend.color }}>
                    {trend.arrow} {trend.text}
                  </span>
                ) : null}
              </div>

              <div className="flex items-end justify-between">
                <span className="font-display text-[34px] font-bold leading-none" style={{ color: cardColor }}>
                  {card.aqi}
                </span>
                <span
                  className="inline-flex items-center gap-1.5 border rounded-full px-2.5 py-0.5 font-display font-extrabold text-xs"
                  style={{ color: cardColor, borderColor: cardColor }}
                >
                  <i className="w-1.5 h-1.5 rounded-full bg-current" />
                  {card.category}
                </span>
              </div>

              <div className="grid grid-cols-4 gap-1.5 items-end h-[84px] my-3">
                {periodBlocks.map((val, j) => (
                  <div key={j} className="grid gap-1 content-end text-center h-full">
                    <b className="font-display text-[10px] font-bold" style={{ color: val == null ? '#9AA7AE' : levelColor(val) }}>
                      {val ?? '—'}
                    </b>
                    <i
                      className="block rounded-[5px] transition-all duration-500"
                      style={{
                        height: `${val == null ? 6 : clamp(val / 1.8, 6, 58)}px`,
                        backgroundColor: val == null ? '#2C3841' : levelColor(val),
                      }}
                    />
                    <span className="text-[9.5px] text-[#9AA7AE]">{PERIOD_RANGES[j][2]}</span>
                  </div>
                ))}
              </div>

              <div className="flex justify-between text-[11.5px] text-[#9AA7AE] border-t border-dashed border-[#2C3841] pt-1.5 mt-1">
                <span>Rentang AQI (titik per jam)</span>
                <b className="text-[#EEEBE3]">{range}</b>
              </div>
              <div className="flex justify-between text-[11.5px] text-[#9AA7AE] border-t border-dashed border-[#2C3841] pt-1.5 mt-1">
                <span>Batas prakiraan</span>
                <b className="text-[#EEEBE3]">
                  {card.lowerBound != null && card.upperBound != null
                    ? `${card.lowerBound}–${card.upperBound}`
                    : '—'}
                </b>
              </div>
              <div className="flex justify-between text-[11.5px] text-[#9AA7AE] border-t border-dashed border-[#2C3841] pt-1.5 mt-1">
                <span>Hujan maks · Suhu (simulasi lokal)</span>
                <b className="text-[#EEEBE3]">
                  {weather ? `${weather.maxRain}% · ${weather.minTemp}–${weather.maxTemp}°C` : '—'}
                </b>
              </div>
              <div className="flex justify-between text-[11.5px] text-[#9AA7AE] border-t border-dashed border-[#2C3841] pt-1.5 mt-1">
                <span>Waktu terbaik di luar</span>
                <b className="text-[#EEEBE3]">{best ? `${pad2(best.hour)}:00` : '—'}</b>
              </div>
              <div className="flex justify-between text-[11.5px] text-[#9AA7AE] border-t border-dashed border-[#2C3841] pt-1.5 mt-1">
                <span>Seberapa yakin</span>
                <b className="text-[#EEEBE3]">{card.confidence != null ? `${card.confidence}%` : '—'}</b>
              </div>
            </div>
          );
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[1.2fr_1fr] gap-3">
        <section className="glass-panel rounded-[24px] p-4 sm:p-5">
          <div className="flex items-center gap-2.5 mb-3">
            <span className="w-8 h-8 rounded-[12px] border border-[#EDE8DC]/35 bg-[#EDE8DC]/10 text-[#EDE8DC] grid place-items-center shrink-0">
              <Icon name="cal" size={16} />
            </span>
            <div>
              <h3 className="font-display text-[15px] font-extrabold leading-tight">Peta Panas Per Jam</h3>
              <p className="text-xs text-[#9AA7AE]">Dari titik per jam backend. Ketuk kotaknya buat pilih jam.</p>
            </div>
          </div>

          <div className="overflow-x-auto pb-1">
            <div className="min-w-[460px] grid grid-cols-[72px_repeat(24,minmax(0,1fr))] gap-[3px] items-center">
              <span />
              {Array.from({ length: 24 }, (_, k) => (
                <span key={k} className="text-center font-display text-[9px] text-[#9AA7AE]">
                  {k % 6 === 0 ? pad2(k) : ''}
                </span>
              ))}

              {heatmapRows.map(([dateKey, entries]) => {
                const byHour = new Map(entries.map(({ lead, point }) => [wibHour(point.timestamp), { lead, point }]));
                const labelIso = `${dateKey}T12:00:00+07:00`;
                return (
                  <React.Fragment key={dateKey}>
                    <span className="text-[10.5px] text-[#9AA7AE] font-semibold">
                      {`${formatWibDay(labelIso).slice(0, 3)} ${formatWibDate(labelIso)}`}
                    </span>
                    {Array.from({ length: 24 }, (_, k) => {
                      const cell = byHour.get(k);
                      if (!cell) return <span key={k} className="h-[26px] rounded-[4px] bg-[#202A31]/50" />;
                      const { lead, point } = cell;
                      const isCurrent = lead === selectedLead;
                      return (
                        <button
                          key={k}
                          type="button"
                          onClick={() => setSelectedLead(lead)}
                          title={`${formatWibDay(point.timestamp)} ${formatWibTime(point.timestamp)} · AQI ${point.aqi}`}
                          aria-label={`${formatWibDay(point.timestamp)} ${formatWibDate(point.timestamp)} ${formatWibTime(point.timestamp)} AQI ${point.aqi}`}
                          className={`h-[26px] rounded-[4px] border-0 cursor-pointer transition-transform hover:scale-125 hover:z-10 ${
                            isCurrent ? 'ring-2 ring-white z-10' : ''
                          }`}
                          style={{ backgroundColor: levelColor(point.aqi) }}
                        />
                      );
                    })}
                  </React.Fragment>
                );
              })}
            </div>
          </div>
        </section>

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
                Simulasi lokal · bukan penjelasan model backend
              </p>
              <p className="text-xs text-[#9AA7AE]">
                {activeStation.name}
                {selectedTimestamp ? ` · ${formatWibDateTime(selectedTimestamp)}` : ''} · AQI{' '}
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
