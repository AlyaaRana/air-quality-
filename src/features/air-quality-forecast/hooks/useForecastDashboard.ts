import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import * as mockForecastData from '../data/mockForecastData';
import type {
  AdviceCard,
  AirQualityMetric,
  CityName,
  DashboardTab,
  ForecastResponse,
  SimulationOverrides,
} from '../data/forecastTypes';
import { useCityForecasts } from './useCityForecasts';
import { formatWibDate, wibClock, wibDateKey, wibHour } from '../utils/time';

/*
 * API-first dashboard state.
 * AQI, points, daily, alerts and station ranking come from the backend bulk
 * forecast. Weather/pollutants/what-if stay local (mockForecastData) and are
 * labelled "Simulasi lokal" in the UI. There is no silent mock AQI fallback:
 * when the active city fails to load the page shows loading/error+retry.
 */

const DASHBOARD_HORIZON_HOURS = 72;

const {
  CITIES, CITY_NAMES, PALETTES, PROFILES, TIPS, clamp, levelIndex, levelColor,
  levelLabel, computeFactors, computeStationAqi, computePollutants,
} = mockForecastData;

function findStationResponse(
  cityForecast: { stations: ForecastResponse[] } | null | undefined,
  stationName: string,
  index: number
): ForecastResponse | null {
  if (!cityForecast) return null;
  const byName = cityForecast.stations.find(
    (station) => station.station.toLowerCase() === stationName.toLowerCase()
  );
  return byName ?? cityForecast.stations[index] ?? null;
}

export function useForecastDashboard() {
  const [activeTab, setActiveTab] = useState<DashboardTab>('peta');
  const [city, setCity] = useState<CityName>('Semarang');
  const [stationIdx, setStationIdx] = useState(0); // Default: Simpang Lima (backend order)
  const [selectedLeadState, setSelectedLeadState] = useState(0);
  const [profileIdx, setProfileIdx] = useState(0);
  const [sim, setSim] = useState<SimulationOverrides>({});
  const [showZones, setShowZones] = useState(true);
  const [zoom, setZoom] = useState(1);

  const [alertOpen, setAlertOpen] = useState(false);
  const [alertThreshold, setAlertThreshold] = useState(100);
  const [alertEnabled, setAlertEnabled] = useState(false);
  const bellRef = useRef<HTMLDivElement>(null);

  const [isPlaying, setIsPlaying] = useState(false);
  const [tipIdx, setTipIdx] = useState(0);
  const [toastMsg, setToastMsg] = useState('');
  const [openFactor, setOpenFactor] = useState<string | null>(null);
  const [clockStr, setClockStr] = useState(() => wibClock());

  const { byCity, active: activeCityForecast, failures, status, error, retry } =
    useCityForecasts(city, DASHBOARD_HORIZON_HOURS);

  const triggerToast = useCallback((msg: string) => {
    setToastMsg(msg);
  }, []);

  useEffect(() => {
    if (!toastMsg) return;
    const timer = setTimeout(() => setToastMsg(''), 2600);
    return () => clearTimeout(timer);
  }, [toastMsg]);

  useEffect(() => {
    const id = setInterval(() => setClockStr(wibClock()), 1000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    const id = setInterval(() => setTipIdx((prev) => (prev + 1) % TIPS.length), 9000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (bellRef.current && e.target instanceof Node && !bellRef.current.contains(e.target)) {
        setAlertOpen(false);
      }
    };
    document.addEventListener('click', onDocClick);
    return () => document.removeEventListener('click', onDocClick);
  }, []);

  const cityData = CITIES[city];
  const stations = cityData.stations;
  const activeStation = stations[stationIdx] || stations[0];
  const cityBase = cityData.base;

  const stationForecasts = useMemo(
    () =>
      stations.map((station, index) =>
        findStationResponse(activeCityForecast, station.name, index)
      ),
    [activeCityForecast, stations]
  );

  const activeForecast = stationForecasts[stationIdx] ?? null;
  const points = useMemo(() => activeForecast?.points ?? [], [activeForecast]);
  const daily = useMemo(() => activeForecast?.daily ?? [], [activeForecast]);

  const maxLead = Math.max(0, points.length - 1);
  const selectedLead = clamp(selectedLeadState, 0, maxLead);
  const setSelectedLead = useCallback(
    (lead: number) => setSelectedLeadState(clamp(Math.round(lead), 0, maxLead)),
    [maxLead]
  );

  const selectedPoint = points[selectedLead] ?? null;
  const selectedTimestamp = selectedPoint?.timestamp ?? null;

  // Local what-if delta per lead. clockIndex feeds the local weather engine
  // with the WIB hour of the first API point plus the lead.
  const firstPointHour = points[0] ? wibHour(points[0].timestamp) : 0;
  const clockIndexForLead = useCallback(
    (lead: number) => firstPointHour + lead,
    [firstPointHour]
  );

  const simDeltas = useMemo(() => {
    if (Object.keys(sim).length === 0) return points.map(() => 0);
    return points.map((_point, lead) => {
      const clock = firstPointHour + lead;
      return (
        computeStationAqi(activeStation, clock, sim, cityBase) -
        computeStationAqi(activeStation, clock, {}, cityBase)
      );
    });
  }, [points, sim, activeStation, cityBase, firstPointHour]);

  const simActive = Object.keys(sim).length > 0;
  const baselineAqi = selectedPoint?.aqi ?? 0;
  const simDelta = simDeltas[selectedLead] ?? 0;
  const activeAqi = simActive ? clamp(Math.round(baselineAqi + simDelta), 0, 500) : baselineAqi;
  const originalAqiAtSelected = baselineAqi;
  const nowStationAqi = points[0]?.aqi ?? 0;

  // "Putar sehari" playback: animate the 24-lead block containing the selection.
  useEffect(() => {
    if (!isPlaying) return;
    if (points.length === 0) {
      setIsPlaying(false);
      return;
    }
    const blockStart = Math.min(Math.floor(selectedLead / 24) * 24, maxLead);
    let hourStep = 0;
    setSelectedLeadState(blockStart);
    const interval = setInterval(() => {
      hourStep += 1;
      if (hourStep > 23 || blockStart + hourStep > maxLead) {
        setIsPlaying(false);
        return;
      }
      setSelectedLeadState(blockStart + hourStep);
    }, 450);
    return () => clearInterval(interval);
    // Playback anchors to the selection at play time only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPlaying, points.length]);

  const currentCalc = useMemo(
    () => computeFactors(clockIndexForLead(selectedLead), sim, cityBase),
    [clockIndexForLead, selectedLead, sim, cityBase]
  );

  const stationAqis = useMemo(
    () =>
      stations.map((_station, index) => {
        if (index === stationIdx && simActive) return activeAqi;
        const forecast = stationForecasts[index];
        const point = forecast?.points[Math.min(selectedLead, Math.max(0, forecast.points.length - 1))];
        return point?.aqi ?? 0;
      }),
    [stations, stationForecasts, selectedLead, stationIdx, simActive, activeAqi]
  );

  const cityRepresentatives = useMemo(() => {
    const representatives: Record<CityName, number | null> = {
      Semarang: null,
      Jakarta: null,
      Bandung: null,
      Surabaya: null,
      Yogyakarta: null,
    };
    for (const cityName of CITY_NAMES) {
      const response = byCity[cityName];
      if (!response || response.stations.length === 0) continue;
      const values = response.stations
        .map((station) => station.points[Math.min(selectedLead, Math.max(0, station.points.length - 1))]?.aqi)
        .filter((value): value is number => typeof value === 'number');
      if (values.length > 0) {
        representatives[cityName] = Math.round(values.reduce((a, b) => a + b, 0) / values.length);
      }
    }
    return representatives;
  }, [byCity, selectedLead]);

  const activeColor = levelColor(activeAqi);
  const activeLevel = levelLabel(activeAqi);
  const activePalette = PALETTES[levelIndex(activeAqi)];
  const effectiveAqi = activeAqi + PROFILES[profileIdx].offset;

  const greetingText = useMemo(() => {
    const h = wibHour(new Date().toISOString());
    const prefix = h < 11 ? 'Selamat pagi' : h < 15 ? 'Selamat siang' : h < 18 ? 'Selamat sore' : 'Selamat malam';
    return `${prefix}! Yuk cek udara hari ini`;
  }, []);

  const bestOutdoor = useMemo(() => {
    if (!selectedPoint) return null;
    const selectedDate = wibDateKey(selectedPoint.timestamp);
    let best: { lead: number; hour: number; timestamp: string; aqi: number } | null = null;
    points.forEach((point, lead) => {
      if (wibDateKey(point.timestamp) !== selectedDate) return;
      const hour = wibHour(point.timestamp);
      if (hour < 5 || hour > 20) return;
      if (!best || point.aqi < best.aqi) best = { lead, hour, timestamp: point.timestamp, aqi: point.aqi };
    });
    return best;
  }, [points, selectedPoint]);

  const advisoryText = useMemo(() => {
    const adv =
      effectiveAqi <= 50
        ? 'Kualitas udara baik. Aktivitas luar ruang dapat dilakukan seperti biasa.'
        : effectiveAqi <= 100
        ? 'Aktivitas normal masih dapat dilakukan. Kelompok sensitif sebaiknya membatasi paparan dan mempertimbangkan masker.'
        : effectiveAqi <= 200
        ? 'Kualitas udara tidak sehat bagi kelompok sensitif. Kurangi aktivitas luar ruang dan gunakan masker bila diperlukan.'
        : 'Kualitas udara tidak sehat. Batasi aktivitas luar ruang dan gunakan masker dengan filtrasi tinggi bila harus keluar.';
    const bestSuffix = bestOutdoor
      ? ` Waktu dengan prakiraan AQI terendah hari ini sekitar pukul ${String(bestOutdoor.hour).padStart(2, '0')}.00.`
      : '';
    const simSuffix = simActive ? ' Nilai ini termasuk simulasi lokal what-if.' : '';
    return `Di ${activeStation.name}, udara lagi ${activeLevel.toLowerCase()} (AQI ${activeAqi}). ${adv}${bestSuffix}${simSuffix}`;
  }, [effectiveAqi, bestOutdoor, activeStation.name, activeLevel, activeAqi, simActive]);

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

  const metricsGrid = useMemo<AirQualityMetric[]>(() => {
    const polls = computePollutants(activeAqi, currentCalc.w);
    return [
      ...polls,
      { name: 'Suhu', val: currentCalc.w.temp.toFixed(1), unit: '°C', icon: 'temp' },
      { name: 'Angin', val: currentCalc.w.wind.toFixed(1), unit: 'km/h', icon: 'wind' },
      { name: 'Lembap', val: currentCalc.w.hum.toFixed(0), unit: '%', icon: 'drop' },
    ];
  }, [activeAqi, currentCalc.w]);

  const alertStatus = useMemo(() => {
    let hit: { lead: number; timestamp: string; aqi: number } | null = null;
    let maxPeak = 0;
    points.forEach((point, lead) => {
      if (point.aqi > maxPeak) maxPeak = point.aqi;
      if (!hit && point.aqi > alertThreshold) hit = { lead, timestamp: point.timestamp, aqi: point.aqi };
    });
    return { hit, maxPeak };
  }, [points, alertThreshold]);

  const source = activeForecast?.source ?? null;
  const isModelBacked = source === 'model-snapshot';
  const sourceLabel = isModelBacked ? 'Snapshot model · simulasi' : source === 'synthetic' ? 'Sintetis' : null;
  const lastDailyDate = daily.length > 0 ? daily[daily.length - 1].date : null;
  const staleLabel = activeForecast?.stale
    ? lastDailyDate
      ? `Stale · s.d. ${formatWibDate(`${lastDailyDate}T12:00:00+07:00`)}`
      : 'Stale'
    : null;

  const handleCityChange = (nextCity: CityName) => {
    setCity(nextCity);
    setStationIdx((prev) => Math.min(prev, CITIES[nextCity].stations.length - 1));
    setSelectedLeadState(0);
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

  const mascotLevel = activeAqi <= 50 ? 0 : activeAqi <= 100 ? 1 : activeAqi <= 200 ? 2 : 3;
  const mascotMouthPaths = ['M-7 4Q0 11 7 4', 'M-5 6Q0 9 5 6', 'M-5 9Q0 5 5 9', 'M-5 10Q0 5 5 10'];

  const rootCssVars = {
    '--a1': activePalette[0],
    '--a2': activePalette[1],
    '--a3': activePalette[2],
    '--cream-grad': `linear-gradient(135deg, #F4EEE2 0%, color-mix(in srgb, ${activePalette[2]} 70%, #F4EEE2) 100%)`,
  } as React.CSSProperties;

  return {
    // API status
    status, error, retry, failures, byCity,
    horizonHours: DASHBOARD_HORIZON_HOURS,
    activeCityForecast, activeForecast, stationForecasts,
    points, daily, generatedAt: activeForecast?.generatedAt ?? activeCityForecast?.generatedAt ?? null,
    source, simulated: activeForecast?.simulated ?? activeCityForecast?.simulated ?? null,
    stale: activeForecast?.stale ?? false, isModelBacked, sourceLabel, staleLabel,
    originDate: activeForecast?.originDate ?? null,
    modelGeneratedAt: activeForecast?.modelGeneratedAt ?? null,
    model: activeForecast?.model ?? null,
    cityRepresentatives,
    // Interactive state
    activeTab, setActiveTab, city, setCity,
    stationIdx, setStationIdx, selectedLead, setSelectedLead,
    profileIdx, setProfileIdx, sim, setSim,
    showZones, setShowZones, zoom, setZoom,
    alertOpen, setAlertOpen, alertThreshold, setAlertThreshold,
    alertEnabled, setAlertEnabled, bellRef, isPlaying,
    setIsPlaying, tipIdx, setTipIdx, toastMsg,
    setToastMsg, openFactor, setOpenFactor, clockStr,
    triggerToast, cityData, stations, activeStation,
    cityBase, currentCalc, stationAqis, activeAqi,
    baselineAqi, originalAqiAtSelected, simDeltas, simDelta, clockIndexForLead,
    nowStationAqi, activeColor, activeLevel, activePalette,
    effectiveAqi, selectedPoint, selectedTimestamp, greetingText,
    bestOutdoor, advisoryText, adviceCards, metricsGrid,
    alertStatus, simActive, handleCityChange,
    toggleSimParam, copySummary, shareSummary, mascotLevel,
    mascotMouthPaths, rootCssVars,
  };
}

export type ForecastDashboard = ReturnType<typeof useForecastDashboard>;
