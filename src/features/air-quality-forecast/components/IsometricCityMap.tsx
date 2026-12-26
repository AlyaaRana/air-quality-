import React from 'react';
import * as mockForecastData from '../data/mockForecastData';
import { useIsometricCityMap } from '../hooks/useIsometricCityMap';

const { clamp, levelColor } = mockForecastData;

export function IsometricCityMap({
  stations,
  stationAqis,
  selectedStationIdx,
  onSelectStation,
  showZones,
  onToggleZones,
  zoom,
  onZoomChange,
  trafficLevel,
  rainLevel,
  activeAqi,
}) {
  const { containerRef, baseCanvasRef, fxCanvasRef, pinCoords } = useIsometricCityMap({
    stations, stationAqis, showZones, trafficLevel, rainLevel, activeAqi,
  });

  const zoomSteps = [0.8, 1, 1.25, 1.5];
  const stepZoom = (delta) => {
    const idx = clamp(zoomSteps.indexOf(zoom) + delta, 0, zoomSteps.length - 1);
    onZoomChange(zoomSteps[idx]);
  };

  return (
    <div
      ref={containerRef}
      className="isometric-map relative h-[340px] sm:h-[410px] rounded-xl overflow-hidden bg-[#0D1317] border border-[#2C3841] map-ambient-glow"
    >
      <div
        className="absolute inset-0 transition-transform duration-300 ease-out"
        style={{ transform: `scale(${zoom})` }}
      >
        <canvas ref={baseCanvasRef} className="absolute inset-0 w-full h-full block" />
        <canvas ref={fxCanvasRef} className="absolute inset-0 w-full h-full block" />

        {/* Clickable Station Pins */}
        {stations.map((st, idx) => {
          const coords = pinCoords[idx];
          if (!coords) return null;
          const aqi = stationAqis[idx];
          const color = levelColor(aqi);
          const isSelected = idx === selectedStationIdx;
          return (
            <button
              key={st.name}
              type="button"
              onClick={() => onSelectStation(idx)}
              aria-pressed={isSelected}
              aria-label={`${st.name}, AQI ${aqi}`}
              style={{ left: `${coords[0]}px`, top: `${coords[1]}px`, '--pin-c': color } as React.CSSProperties}
              className={`absolute -translate-x-1/2 -translate-y-1/2 bg-transparent border-0 cursor-pointer p-2.5 group ${
                isSelected ? 'z-20' : 'z-10'
              }`}
            >
              <span
                className={`absolute left-1/2 bottom-6 -translate-x-1/2 whitespace-nowrap flex items-center gap-1.5 bg-[#12181C]/90 border rounded-lg px-2 py-0.5 text-[11px] font-bold transition-all ${
                  isSelected
                    ? 'border-[#EDE8DC] shadow-[0_0_16px_rgba(237,232,220,0.28)]'
                    : 'border-[#2C3841] group-hover:border-[#EDE8DC]'
                }`}
              >
                <em className="not-italic font-display font-bold" style={{ color }}>
                  {aqi}
                </em>
                <span className="text-[#EEEBE3]">{st.name}</span>
              </span>
              <span
                className="block w-3 h-3 rounded-full border-2 border-white relative transition-colors duration-500"
                style={{ backgroundColor: color }}
              >
                {isSelected && (
                  <span
                    className="absolute -inset-2 rounded-full border-2 animate-ping opacity-75"
                    style={{ borderColor: color }}
                  />
                )}
              </span>
            </button>
          );
        })}
      </div>

      {/* Top-Right Map Controls */}
      <div className="absolute top-2.5 right-2.5 z-30 flex gap-1.5">
        <button
          type="button"
          onClick={onToggleZones}
          aria-pressed={showZones}
          className={`bg-[#192127]/90 border rounded-lg px-2.5 py-1 font-display font-bold text-[11px] cursor-pointer transition-colors ${
            showZones ? 'border-[#EDE8DC] text-[#EDE8DC]' : 'border-[#2C3841] text-[#9AA7AE] hover:text-[#EEEBE3]'
          }`}
        >
          Zona Udara
        </button>
        <button
          type="button"
          onClick={() => stepZoom(-1)}
          aria-label="Perkecil"
          className="bg-[#192127]/90 border border-[#2C3841] hover:border-[#EDE8DC] rounded-lg px-2.5 py-1 font-display font-bold text-[11px] cursor-pointer"
        >
          −
        </button>
        <span className="bg-[#192127]/90 border border-[#2C3841] rounded-lg px-2 py-1 font-display font-bold text-[11px] text-[#9AA7AE] select-none">
          {zoom.toFixed(1)}x
        </span>
        <button
          type="button"
          onClick={() => stepZoom(1)}
          aria-label="Perbesar"
          className="bg-[#192127]/90 border border-[#2C3841] hover:border-[#EDE8DC] rounded-lg px-2.5 py-1 font-display font-bold text-[11px] cursor-pointer"
        >
          +
        </button>
      </div>

      {/* Bottom-Left ISPU Legend */}
      <div className="absolute left-2.5 bottom-2.5 z-30 flex flex-wrap gap-x-3 gap-y-1 text-[10.5px] text-[#9AA7AE] bg-[#12181C]/85 border border-[#2C3841] rounded-lg px-2.5 py-1.5 max-w-[calc(100%-20px)]">
        <span className="inline-flex items-center gap-1.5">
          <i className="w-2 h-2 rounded-full bg-[#62C48F]" />
          Baik 0–50
        </span>
        <span className="inline-flex items-center gap-1.5">
          <i className="w-2 h-2 rounded-full bg-[#E6C65A]" />
          Sedang 51–100
        </span>
        <span className="inline-flex items-center gap-1.5">
          <i className="w-2 h-2 rounded-full bg-[#EE9A5C]" />
          Tidak sehat 101–200
        </span>
        <span className="inline-flex items-center gap-1.5">
          <i className="w-2 h-2 rounded-full bg-[#E2686B]" />
          Sangat tidak sehat 201+
        </span>
      </div>
    </div>
  );
}
