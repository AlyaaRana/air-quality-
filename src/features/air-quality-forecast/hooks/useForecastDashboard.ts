import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import * as mockForecastData from '../data/mockForecastData';
import type {
  AdviceCard,
  AirQualityMetric,
  CityName,
  DashboardTab,
  SimulationOverrides,
} from '../data/forecastTypes';

/*
 * BACKEND INTEGRATION POINT
 * Saat ini semua nilai turunan dashboard berasal dari mockForecastData.ts.
 * Tambahkan pemanggilan createForecastApi() di file ini, lalu pindahkan nilai
 * dari ForecastResponse ke activeAqi, stationAqis, metricsGrid, alertStatus, dan
 * grafik forecast. Pertahankan fallback simulasi hanya untuk development/demo.
 *
 * VITE_FORECAST_API_URL dapat dipakai sebagai base URL backend.
 * Lihat services/forecastApi.ts untuk request/response shape.
 */

const {
  CITIES, PALETTES, PROFILES, PERIOD_HOURS, TIPS, clamp, pad2, levelIndex, levelColor,
  levelLabel, hod, periodName, dayRelativeLabel, computeWeather, computeFactors,
  computeStationAqi, computeConfidence, computePollutants, explainFactor,
} = mockForecastData;

export function useForecastDashboard() {

  // Base hourly anchor fixed at component mount
  const { T0, H0, TMIN, TMAX } = useMemo(() => {
    const baseDate = new Date();
    baseDate.setMinutes(0, 0, 0);
    const h0 = baseDate.getHours();
    return {
      T0: baseDate,
      H0: h0,
      TMIN: h0 - 24,
      TMAX: h0 + 72,
    };
  }, []);

  // Core interactive dashboard states
  const [activeTab, setActiveTab] = useState<DashboardTab>('peta');
  const [city, setCity] = useState<CityName>('Semarang');
  const [stationIdx, setStationIdx] = useState(3); // Default: Simpang Lima
  const [selectedT, setSelectedT] = useState(H0);
  const [profileIdx, setProfileIdx] = useState(0);
  const [sim, setSim] = useState<SimulationOverrides>({});
  const [showZones, setShowZones] = useState(true);
  const [zoom, setZoom] = useState(1);

  // Alert bell & popover states
  const [alertOpen, setAlertOpen] = useState(false);
  const [alertThreshold, setAlertThreshold] = useState(100);
  const [alertEnabled, setAlertEnabled] = useState(false);
  const bellRef = useRef<HTMLDivElement>(null);

  // Playback, tips & toast states
  const [isPlaying, setIsPlaying] = useState(false);
  const [tipIdx, setTipIdx] = useState(0);
  const [toastMsg, setToastMsg] = useState('');
  const [openFactor, setOpenFactor] = useState<string | null>(null);
  const [clockStr, setClockStr] = useState(() => new Date().toTimeString().slice(0, 8));

  const triggerToast = useCallback((msg: string) => {
    setToastMsg(msg);
  }, []);

  useEffect(() => {
    if (!toastMsg) return;
    const timer = setTimeout(() => setToastMsg(''), 2600);
    return () => clearTimeout(timer);
  }, [toastMsg]);

  // Live ticking WIB clock
  useEffect(() => {
    const id = setInterval(() => setClockStr(new Date().toTimeString().slice(0, 8)), 1000);
    return () => clearInterval(id);
  }, []);

  // Rotating "Tahu nggak?" educational tips
  useEffect(() => {
    const id = setInterval(() => setTipIdx((prev) => (prev + 1) % TIPS.length), 9000);
    return () => clearInterval(id);
  }, []);

  // Close alert popover on outside click
  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (bellRef.current && e.target instanceof Node && !bellRef.current.contains(e.target)) {
        setAlertOpen(false);
      }
    };
    document.addEventListener('click', onDocClick);
    return () => document.removeEventListener('click', onDocClick);
  }, []);

  // 24-hour "Putar sehari" simulation playback
  useEffect(() => {
    if (!isPlaying) return;
    const targetDay = clamp(Math.floor(selectedT / 24), 0, 2);
    let hourStep = 0;
    setSelectedT(targetDay * 24);
    const interval = setInterval(() => {
      hourStep += 1;
      if (hourStep > 23) {
        setIsPlaying(false);
        return;
      }
      setSelectedT(targetDay * 24 + hourStep);
    }, 450);
    return () => clearInterval(interval);
  }, [isPlaying]);

  // Derived city & station data
  const cityData = CITIES[city];
  const stations = cityData.stations;
  const activeStation = stations[stationIdx] || stations[0];
  const cityBase = cityData.base;

  const currentCalc = useMemo(() => computeFactors(selectedT, sim, cityBase), [selectedT, sim, cityBase]);
  const stationAqis = useMemo(
    () => stations.map((st) => computeStationAqi(st, selectedT, sim, cityBase)),
    [stations, selectedT, sim, cityBase]
  );

  const activeAqi = stationAqis[stationIdx] ?? currentCalc.aqi;
  const nowStationAqi = useMemo(
    () => computeStationAqi(activeStation, H0, sim, cityBase),
    [activeStation, H0, sim, cityBase]
  );

  const activeColor = levelColor(activeAqi);
  const activeLevel = levelLabel(activeAqi);
  const activePalette = PALETTES[levelIndex(activeAqi)];
  const effectiveAqi = activeAqi + PROFILES[profileIdx].offset;

  // Date & greeting helpers
  const dateForT = useCallback((t: number) => new Date(T0.getTime() + (t - H0) * 3600000), [T0, H0]);
  const dayName = useCallback(
    (t: number) => dateForT(t).toLocaleDateString('id-ID', { weekday: 'long' }),
    [dateForT]
  );

  const greetingText = useMemo(() => {
    const h = new Date().getHours();
    const prefix = h < 11 ? 'Selamat pagi' : h < 15 ? 'Selamat siang' : h < 18 ? 'Selamat sore' : 'Selamat malam';
    return `${prefix}! Yuk cek udara hari ini`;
  }, []);

  // Best outdoor hour today
  const bestOutdoorHour = useMemo(() => {
    const dayStart = Math.floor(selectedT / 24) * 24;
    let bestT = null;
    let bestVal = Infinity;
    for (let i = 0; i < 24; i++) {
      const candidateT = dayStart + i;
      const h = hod(candidateT);
      if (h >= 5 && h <= 20 && candidateT >= H0) {
        const val = computeStationAqi(activeStation, candidateT, sim, cityBase);
        if (val < bestVal) {
          bestVal = val;
          bestT = candidateT;
        }
      }
    }
    return bestT;
  }, [selectedT, H0, activeStation, sim, cityBase]);

  // Contextual Indonesian advisory sentence
  const advisoryText = useMemo(() => {
    const adv =
      effectiveAqi <= 50
        ? 'Udaranya seger banget, bebas mau ngapain aja di luar.'
        : effectiveAqi <= 100
        ? 'Lumayan kok, aman buat aktivitas biasa. Yang gampang batuk atau sesak, bawa masker aja ya.'
        : effectiveAqi <= 200
        ? 'Udaranya mulai berat. Kalau kamu sensitif, kurangi di luar dan pakai masker ya.'
        : 'Udara lagi nggak bersahabat. Mending di dalam dulu, kalau keluar pakai N95.';
    const bestSuffix =
      bestOutdoorHour != null ? ` Jam paling enak buat keluar: ${pad2(hod(bestOutdoorHour))}.00.` : '';
    return `Di ${activeStation.name}, udara lagi ${activeLevel.toLowerCase()} (AQI ${activeAqi}). ${adv}${bestSuffix}`;
  }, [effectiveAqi, bestOutdoorHour, activeStation.name, activeLevel, activeAqi]);

  // 4 Quick Advice Cards
  const adviceCards = useMemo<AdviceCard[]>(() => {
    return [
      {
        icon: 'run',
        label: 'Olahraga',
        val: effectiveAqi <= 50 ? 'Bebas' : effectiveAqi <= 100 ? 'Moderat' : effectiveAqi <= 150 ? 'Ringan' : 'Hindari',
        color:
          effectiveAqi <= 50
            ? '#62C48F'
            : effectiveAqi <= 100
            ? '#E6C65A'
            : effectiveAqi <= 150
            ? '#EE9A5C'
            : '#E2686B',
      },
      {
        icon: 'tree',
        label: 'Luar Ruang',
        val: effectiveAqi <= 50 ? 'Nyaman' : effectiveAqi <= 100 ? 'Aman' : effectiveAqi <= 150 ? 'Batasi' : 'Hindari',
        color: effectiveAqi <= 100 ? '#62C48F' : effectiveAqi <= 150 ? '#EE9A5C' : '#E2686B',
      },
      {
        icon: 'mask',
        label: 'Masker',
        val:
          effectiveAqi <= 50
            ? 'Tak perlu'
            : effectiveAqi <= 100
            ? 'Opsional'
            : effectiveAqi <= 150
            ? 'Disarankan'
            : 'Wajib N95',
        color:
          effectiveAqi <= 50
            ? '#62C48F'
            : effectiveAqi <= 100
            ? '#E6C65A'
            : effectiveAqi <= 150
            ? '#EE9A5C'
            : '#E2686B',
      },
      {
        icon: 'win',
        label: 'Ventilasi',
        val: effectiveAqi <= 100 ? 'Terbuka' : effectiveAqi <= 150 ? 'Terbatas' : 'Tutup',
        color: effectiveAqi <= 100 ? '#62C48F' : effectiveAqi <= 150 ? '#EE9A5C' : '#E2686B',
      },
    ];
  }, [effectiveAqi]);

  // 3x3 Pollutants & Weather Grid
  const metricsGrid = useMemo<AirQualityMetric[]>(() => {
    const polls = computePollutants(activeAqi, currentCalc.w);
    return [
      ...polls,
      { name: 'Suhu', val: currentCalc.w.temp.toFixed(1), unit: '°C', icon: 'temp' },
      { name: 'Angin', val: currentCalc.w.wind.toFixed(1), unit: 'km/h', icon: 'wind' },
      { name: 'Lembap', val: currentCalc.w.hum.toFixed(0), unit: '%', icon: 'drop' },
    ];
  }, [activeAqi, currentCalc.w]);

  // Alert Bell Forecast Check
  const alertStatus = useMemo(() => {
    let hit = null;
    let maxPeak = 0;
    for (let t = H0; t <= TMAX; t++) {
      const a = computeStationAqi(activeStation, t, sim, cityBase);
      if (a > maxPeak) maxPeak = a;
      if (!hit && a > alertThreshold) hit = { t, a };
    }
    return { hit, maxPeak };
  }, [H0, TMAX, activeStation, sim, cityBase, alertThreshold]);

  // What-if simulator comparison
  const simActive = Object.keys(sim).length > 0;
  const originalAqiAtSelected = useMemo(
    () => computeStationAqi(activeStation, selectedT, {}, cityBase),
    [activeStation, selectedT, cityBase]
  );

  const handleCityChange = (nextCity: CityName) => {
    setCity(nextCity);
    setStationIdx((prev) => Math.min(prev, CITIES[nextCity].stations.length - 1));
    triggerToast(`Pindah ke ${nextCity}, yuk intip udaranya`);
  };

  const toggleSimParam = (key: keyof SimulationOverrides, val: number | null) => {
    setSim((prev) => {
      const next = { ...prev };
      if (val === null) delete next[key];
      else next[key] = val;
      return next;
    });
  };

  const copySummary = async (text: string, msg = 'Udah disalin, tinggal tempel!') => {
    try {
      await navigator.clipboard.writeText(text);
      triggerToast(msg);
    } catch {
      triggerToast('Tidak bisa menyalin dari sini. Salin manual ya.');
    }
  };

  const shareSummary = async () => {
    const shareText = `NafasKota · ${activeStation.name}, ${city}: AQI ${activeAqi} (${activeLevel}). ${advisoryText}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: 'NafasKota', text: shareText });
      } else {
        await copySummary(shareText, 'Ringkasan disalin. Tempel ke WhatsApp.');
      }
    } catch {
      triggerToast('Belum bisa dibagikan dari sini.');
    }
  };

  // Mascot SVG expression path based on AQI
  const mascotLevel = activeAqi <= 50 ? 0 : activeAqi <= 100 ? 1 : activeAqi <= 200 ? 2 : 3;
  const mascotMouthPaths = ['M-7 4Q0 11 7 4', 'M-5 6Q0 9 5 6', 'M-5 9Q0 5 5 9', 'M-5 10Q0 5 5 10'];

  // Dynamic CSS custom properties for ambient aurora & gradient pills
  const rootCssVars = {
    '--a1': activePalette[0],
    '--a2': activePalette[1],
    '--a3': activePalette[2],
    '--cream-grad': `linear-gradient(135deg, #F4EEE2 0%, color-mix(in srgb, ${activePalette[2]} 70%, #F4EEE2) 100%)`,
  } as React.CSSProperties;

  return {
    T0, H0, TMIN, TMAX,
    activeTab, setActiveTab, city, setCity,
    stationIdx, setStationIdx, selectedT, setSelectedT,
    profileIdx, setProfileIdx, sim, setSim,
    showZones, setShowZones, zoom, setZoom,
    alertOpen, setAlertOpen, alertThreshold, setAlertThreshold,
    alertEnabled, setAlertEnabled, bellRef, isPlaying,
    setIsPlaying, tipIdx, setTipIdx, toastMsg,
    setToastMsg, openFactor, setOpenFactor, clockStr,
    triggerToast, cityData, stations, activeStation,
    cityBase, currentCalc, stationAqis, activeAqi,
    nowStationAqi, activeColor, activeLevel, activePalette,
    effectiveAqi, dateForT, dayName, greetingText,
    bestOutdoorHour, advisoryText, adviceCards, metricsGrid,
    alertStatus, simActive, originalAqiAtSelected, handleCityChange,
    toggleSimParam, copySummary, shareSummary, mascotLevel,
    mascotMouthPaths, rootCssVars,
  };
}

export type ForecastDashboard = ReturnType<typeof useForecastDashboard>;
