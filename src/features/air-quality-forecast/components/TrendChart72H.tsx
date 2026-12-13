import React, { useCallback, useEffect, useRef, useState } from 'react';
import * as mockForecastData from '../data/mockForecastData';
import type { ForecastPoint } from '../data/forecastTypes';
import { formatWibTime } from '../utils/time';

const { PALETTES, clamp, levelIndex, levelColor } = mockForecastData;

/* ============================================================================
   FUTURE-ONLY TREND CHART
   X domain 0..horizonHours. API point i sits at +i+1 hours; "Sekarang" at 0.
   Band comes from API lowerBound/upperBound. When a local what-if delta is
   active, the solid line + shifted band are the simulated (local) series and
   the dashed line is the API baseline.
   ============================================================================ */

type Props = {
  points: ForecastPoint[];
  selectedLead: number;
  onSelectLead: (lead: number) => void;
  simDeltas?: number[];
  generatedAt?: string | null;
  horizonHours: number;
  activeAqi: number;
};

export function TrendChart72H({
  points,
  selectedLead,
  onSelectLead,
  simDeltas,
  horizonHours,
  activeAqi,
}: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(540);
  const draggingRef = useRef(false);

  useEffect(() => {
    const updateWidth = () => {
      if (containerRef.current) setWidth(containerRef.current.clientWidth || 540);
    };
    updateWidth();
    const ro = new ResizeObserver(updateWidth);
    if (containerRef.current) ro.observe(containerRef.current);
    return () => ro.disconnect();
  }, []);

  const height = width < 480 ? 190 : 225;
  const pl = 34;
  const pr = 12;
  const pt = 14;
  const pb = 26;
  const iw = width - pl - pr;
  const ih = height - pt - pb;

  const lastLead = Math.max(0, points.length - 1);
  const lead = clamp(selectedLead, 0, lastLead);
  const simActive = Array.isArray(simDeltas) && simDeltas.some((delta) => delta !== 0);
  const displayAqi = (index: number) =>
    points[index] ? points[index].aqi + (simActive ? (simDeltas?.[index] ?? 0) : 0) : 0;

  const yMax = Math.max(
    160,
    ...points.map(
      (point) =>
        Math.max(point.upperBound, point.aqi) +
        (simActive ? Math.abs(simDeltas?.[points.indexOf(point)] ?? 0) : 0) +
        25
    )
  );

  const X = useCallback((leadAhead: number) => pl + (leadAhead / horizonHours) * iw, [pl, horizonHours, iw]);
  const Y = useCallback((v: number) => pt + ih - (v / yMax) * ih, [pt, ih, yMax]);

  const activePalette = PALETTES[levelIndex(activeAqi)];
  const selectedPoint = points[lead];
  const selAqi = selectedPoint ? Math.round(displayAqi(lead)) : activeAqi;
  const selX = X(lead + 1);
  const selY = Y(selAqi);
  const selColor = levelColor(selAqi);
  const badgeX = clamp(selX, 58, width - 58);
  const badgeY = Math.max(2, selY - 34);

  const baselinePoints = points
    .map((point, index) => `${X(index + 1).toFixed(1)},${Y(point.aqi).toFixed(1)}`)
    .join(' ');
  const simPoints = points
    .map((_point, index) => `${X(index + 1).toFixed(1)},${Y(displayAqi(index)).toFixed(1)}`)
    .join(' ');

  const shifted = (value: number, index: number) => value + (simActive ? (simDeltas?.[index] ?? 0) : 0);
  const upperBand = points
    .map((point, index) => `${X(index + 1).toFixed(1)},${Y(shifted(point.upperBound, index)).toFixed(1)}`);
  const lowerBand = points
    .map((point, index) => `${X(index + 1).toFixed(1)},${Y(Math.max(0, shifted(point.lowerBound, index))).toFixed(1)}`)
    .reverse();
  const bandPoints = [...upperBand, ...lowerBand].join(' ');

  const nowAqi = points[0] ? displayAqi(0) : 0;

  const categoryBands: Array<[number, number, string]> = [
    [0, 50, '#62C48F'],
    [50, 100, '#E6C65A'],
    [100, 200, '#EE9A5C'],
    [200, 300, '#E2686B'],
  ];
  const xAxisTicks: Array<[number, string]> = [
    [0, 'Sekarang'],
    ...(horizonHours >= 24 ? [[24, '+24j'] as [number, string]] : []),
    ...(horizonHours >= 48 ? [[48, '+48j'] as [number, string]] : []),
    ...(horizonHours >= 72 ? [[72, '+72j'] as [number, string]] : []),
  ];

  const scrubFromClientX = (clientX: number) => {
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const leadAhead = ((clientX - rect.left - pl) / iw) * horizonHours;
    onSelectLead(clamp(Math.round(leadAhead) - 1, 0, lastLead));
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    const stepMap: Record<string, number> = {
      ArrowRight: 1,
      ArrowLeft: -1,
      ArrowUp: 6,
      ArrowDown: -6,
      PageUp: 12,
      PageDown: -12,
    };
    if (stepMap[e.key] != null) {
      e.preventDefault();
      onSelectLead(clamp(lead + stepMap[e.key], 0, lastLead));
    } else if (e.key === 'Home') {
      e.preventDefault();
      onSelectLead(0);
    } else if (e.key === 'End') {
      e.preventDefault();
      onSelectLead(lastLead);
    }
  };

  if (points.length === 0) {
    return (
      <div className="rounded-[16px] border border-dashed border-[#2C3841] px-4 py-10 text-center text-sm text-[#9AA7AE]">
        Prakiraan belum tersedia untuk titik ini.
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      tabIndex={0}
      role="slider"
      aria-label="Pilih jam pada grafik"
      aria-valuemin={0}
      aria-valuemax={lastLead}
      aria-valuenow={lead}
      onKeyDown={handleKeyDown}
      onPointerDown={(e) => {
        draggingRef.current = true;
        e.currentTarget.setPointerCapture(e.pointerId);
        scrubFromClientX(e.clientX);
      }}
      onPointerMove={(e) => {
        if (draggingRef.current) scrubFromClientX(e.clientX);
      }}
      onPointerUp={() => {
        draggingRef.current = false;
      }}
      onPointerCancel={() => {
        draggingRef.current = false;
      }}
      className="relative cursor-crosshair touch-pan-y select-none focus-visible:outline-2 focus-visible:outline-[#EDE8DC] rounded-lg"
    >
      <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} className="block w-full">
        <defs>
          <linearGradient id="trendAreaGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#8DBEE8" stopOpacity="0.28" />
            <stop offset="1" stopColor="#8DBEE8" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="trendLineGrad" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#8DBEE8" />
            <stop offset="1" stopColor={activePalette[0]} />
          </linearGradient>
        </defs>

        {categoryBands.map(([low, high, fill]) =>
          low < yMax ? (
            <rect
              key={low}
              x={pl}
              y={Y(Math.min(high, yMax))}
              width={iw}
              height={Y(low) - Y(Math.min(high, yMax))}
              fill={fill}
              opacity="0.08"
            />
          ) : null
        )}

        {[50, 100, 150]
          .filter((v) => v < yMax)
          .map((v) => (
            <g key={v}>
              <line x1={pl} x2={width - pr} y1={Y(v)} y2={Y(v)} stroke="#2C3841" />
              <text x={pl - 8} y={Y(v) + 3} textAnchor="end" fontSize="10" fill="#9AA7AE">
                {v}
              </text>
            </g>
          ))}

        <polygon points={bandPoints} fill="#8DBEE8" opacity="0.14" />

        <polygon
          points={`${simActive ? simPoints : baselinePoints} ${X(Math.min(horizonHours, points.length))},${Y(0)} ${X(1)},${Y(0)}`}
          fill="url(#trendAreaGrad)"
        />

        {simActive ? (
          <polyline
            points={baselinePoints}
            fill="none"
            stroke="#B9C4C9"
            strokeWidth="1.8"
            strokeDasharray="5 4"
          />
        ) : null}

        <polyline
          points={simActive ? simPoints : baselinePoints}
          fill="none"
          stroke="url(#trendLineGrad)"
          strokeWidth="2.8"
          strokeLinejoin="round"
          strokeLinecap="round"
        />

        <line x1={X(0)} x2={X(0)} y1={pt} y2={pt + ih} stroke="#8DBEE8" strokeOpacity="0.5" />
        <circle
          cx={X(0)}
          cy={Y(nowAqi)}
          r="5"
          fill="#8DBEE8"
          stroke="#192127"
          strokeWidth="2"
        />

        {xAxisTicks.map(([tick, label]) => (
          <text
            key={label}
            x={clamp(X(tick), pl + 8, width - 18)}
            y={height - 8}
            textAnchor="middle"
            fontSize="10"
            fill={label === 'Sekarang' ? '#8DBEE8' : '#9AA7AE'}
          >
            {label}
          </text>
        ))}

        <line x1={selX} x2={selX} y1={pt} y2={pt + ih} stroke={selColor} strokeDasharray="3 3" />
        <circle cx={selX} cy={selY} r="8" fill={selColor} fillOpacity="0.25" />
        <circle cx={selX} cy={selY} r="4.5" fill={selColor} stroke="#fff" strokeWidth="1.5" />

        <rect
          x={badgeX - 58}
          y={badgeY}
          width="116"
          height="20"
          rx="6"
          fill="#12181C"
          stroke={selColor}
        />
        <text
          x={badgeX}
          y={badgeY + 14}
          textAnchor="middle"
          fontSize="10.5"
          fontWeight="700"
          fill="#EEEBE3"
        >
          {selectedPoint ? formatWibTime(selectedPoint.timestamp) : '--:--'} · AQI {selAqi}
          {simActive ? ' (lokal)' : ''}
        </text>
      </svg>
    </div>
  );
}
