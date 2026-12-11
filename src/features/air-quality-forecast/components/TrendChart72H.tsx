import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as mockForecastData from '../data/mockForecastData';

const {
  PALETTES,
  clamp,
  pad2,
  levelIndex,
  levelColor,
  hod,
  computeWeather,
  computeStationAqi,
  computeUncertainty,
} = mockForecastData;

/* ============================================================================
   5. INTERACTIVE 72-HOUR TREND CHART COMPONENT
   ============================================================================ */

export function TrendChart72H({ selectedT, onSelectT, H0, TMIN, TMAX, station, sim, cityBase, activeAqi }) {
  const containerRef = useRef(null);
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
  const totalSteps = TMAX - TMIN;

  const { series, yMax } = useMemo(() => {
    const timestamps = Array.from({ length: totalSteps + 1 }, (_, i) => TMIN + i);
    const forecast = timestamps.map((t) => computeStationAqi(station, t, sim, cityBase));
    const original = timestamps.map((t) => computeStationAqi(station, t, {}, cityBase));
    const historical = timestamps.map((t, i) => original[i] + Math.round(Math.sin(t * 1.7) * 3));
    const uncertainties = timestamps.map((t) => computeUncertainty(t, H0, computeWeather(t, sim)));
    const maxVal = Math.max(160, ...forecast.map((v) => v + 25));
    return {
      series: { timestamps, forecast, original, historical, uncertainties },
      yMax: maxVal,
    };
  }, [station, sim, cityBase, H0, TMIN, totalSteps]);

  const X = useCallback((t) => pl + ((t - TMIN) / totalSteps) * iw, [pl, TMIN, totalSteps, iw]);
  const Y = useCallback((v) => pt + ih - (v / yMax) * ih, [pt, ih, yMax]);

  const nowIdx = H0 - TMIN;
  const simActive = Object.keys(sim).length > 0;
  const activePalette = PALETTES[levelIndex(activeAqi)];

  const futPoints = series.timestamps
    .slice(nowIdx)
    .map((t, j) => `${X(t).toFixed(1)},${Y(series.forecast[nowIdx + j]).toFixed(1)}`);

  const upperBand = series.timestamps
    .slice(nowIdx)
    .map((t, j) => `${X(t).toFixed(1)},${Y(series.forecast[nowIdx + j] + series.uncertainties[nowIdx + j]).toFixed(1)}`);

  const lowerBand = series.timestamps
    .slice(nowIdx)
    .map(
      (t, j) =>
        `${X(t).toFixed(1)},${Y(Math.max(5, series.forecast[nowIdx + j] - series.uncertainties[nowIdx + j])).toFixed(1)}`
    )
    .reverse();

  const histPoints = series.timestamps
    .slice(0, nowIdx + 1)
    .map((t, j) => `${X(t).toFixed(1)},${Y(series.historical[j]).toFixed(1)}`)
    .join(' ');

  const origPoints = series.timestamps
    .slice(nowIdx)
    .map((t, j) => `${X(t).toFixed(1)},${Y(series.original[nowIdx + j]).toFixed(1)}`)
    .join(' ');

  const selectedIdx = clamp(selectedT - TMIN, 0, totalSteps);
  const selX = X(selectedT);
  const selAqi = series.forecast[selectedIdx];
  const selY = Y(selAqi);
  const selColor = levelColor(selAqi);
  const badgeX = clamp(selX, 52, width - 52);
  const badgeY = Math.max(2, selY - 34);
  const categoryBands: Array<[number, number, string]> = [
    [0, 50, '#62C48F'],
    [50, 100, '#E6C65A'],
    [100, 200, '#EE9A5C'],
    [200, 300, '#E2686B'],
  ];
  const xAxisTicks: Array<[number, string]> = [
    [TMIN, '-24j'],
    [H0, 'Sekarang'],
    [H0 + 24, '+24j'],
    [H0 + 48, '+48j'],
    [H0 + 72, '+72j'],
  ];

  const scrubFromClientX = (clientX) => {
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const rawT = TMIN + ((clientX - rect.left - pl) / iw) * totalSteps;
    onSelectT(clamp(Math.round(rawT), TMIN, TMAX));
  };

  const handleKeyDown = (e) => {
    const stepMap = {
      ArrowRight: 1,
      ArrowLeft: -1,
      ArrowUp: 6,
      ArrowDown: -6,
      PageUp: 12,
      PageDown: -12,
    };
    if (stepMap[e.key] != null) {
      e.preventDefault();
      onSelectT(clamp(selectedT + stepMap[e.key], TMIN, TMAX));
    } else if (e.key === 'Home') {
      e.preventDefault();
      onSelectT(TMIN);
    } else if (e.key === 'End') {
      e.preventDefault();
      onSelectT(TMAX);
    }
  };

  return (
    <div
      ref={containerRef}
      tabIndex={0}
      role="slider"
      aria-label="Pilih jam pada grafik"
      aria-valuemin={0}
      aria-valuemax={totalSteps}
      aria-valuenow={selectedIdx}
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

        {/* ISPU Category Horizontal Bands */}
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

        {/* Horizontal Gridlines & Y-Axis Ticks */}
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

        {/* Uncertainty Shaded Polygon */}
        <polygon points={[...upperBand, ...lowerBand].join(' ')} fill="#8DBEE8" opacity="0.14" />

        {/* Area Fill Under Forecast */}
        <polygon
          points={`${futPoints.join(' ')} ${X(TMAX)},${Y(0)} ${X(H0)},${Y(0)}`}
          fill="url(#trendAreaGrad)"
        />

        {/* Historical Curve (-24h to Now) */}
        <polyline
          points={histPoints}
          fill="none"
          stroke="#6b7a77"
          strokeWidth="2"
          strokeDasharray="4 4"
        />

        {/* Original Unsimulated Baseline Curve (when What-If simulation is active) */}
        {simActive && (
          <polyline
            points={origPoints}
            fill="none"
            stroke="#B9C4C9"
            strokeWidth="1.8"
            strokeDasharray="5 4"
          />
        )}

        {/* Active 72h Forecast Curve */}
        <polyline
          points={futPoints.join(' ')}
          fill="none"
          stroke="url(#trendLineGrad)"
          strokeWidth="2.8"
          strokeLinejoin="round"
          strokeLinecap="round"
        />

        {/* Current Hour Marker ("Sekarang") */}
        <line x1={X(H0)} x2={X(H0)} y1={pt} y2={pt + ih} stroke="#8DBEE8" strokeOpacity="0.5" />
        <circle
          cx={X(H0)}
          cy={Y(series.forecast[nowIdx])}
          r="5"
          fill="#8DBEE8"
          stroke="#192127"
          strokeWidth="2"
        />

        {/* X-Axis Labels */}
        {xAxisTicks.map(([tickT, label]) => (
          <text
            key={label}
            x={clamp(X(tickT), pl + 8, width - 18)}
            y={height - 8}
            textAnchor="middle"
            fontSize="10"
            fill={label === 'Sekarang' ? '#8DBEE8' : '#9AA7AE'}
          >
            {label}
          </text>
        ))}

        {/* Scrubber Vertical Line & Floating Tooltip */}
        <line x1={selX} x2={selX} y1={pt} y2={pt + ih} stroke={selColor} strokeDasharray="3 3" />
        <circle cx={selX} cy={selY} r="8" fill={selColor} fillOpacity="0.25" />
        <circle cx={selX} cy={selY} r="4.5" fill={selColor} stroke="#fff" strokeWidth="1.5" />

        <rect
          x={badgeX - 46}
          y={badgeY}
          width="92"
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
          {pad2(hod(selectedT))}:00 · AQI {selAqi}
        </text>
      </svg>
    </div>
  );
}

