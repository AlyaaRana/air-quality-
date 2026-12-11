import { useCallback, useEffect, useRef, useState } from 'react';
import * as mockForecastData from '../data/mockForecastData';

const { ROADS, clamp, lerp, levelRgb } = mockForecastData;

export function useIsometricCityMap({ stations, stationAqis, showZones, trafficLevel, rainLevel, activeAqi }) {
    const containerRef = useRef(null);
    const baseCanvasRef = useRef(null);
    const fxCanvasRef = useRef(null);
    const [pinCoords, setPinCoords] = useState([]);
  
    // Animation mutable state stored in refs for 60fps canvas rendering without React re-renders
    const animState = useRef({
      va: [60, 60, 60, 60, 60],
      vt: stationAqis,
      traffic: trafficLevel,
      rain: rainLevel,
      aqi: activeAqi,
      showZones,
      stations,
      geo: { W: 0, H: 0, A: 0, B: 0, CX: 0, CY: 0 },
      vehicles: Array.from({ length: 44 }, () => ({
        r: Math.floor(Math.random() * ROADS.length),
        p: Math.random(),
        s: 0.03 + Math.random() * 0.05,
        d: Math.random() < 0.5 ? 1 : -1,
      })),
      particles: Array.from({ length: 90 }, () => ({
        x: Math.random(),
        y: Math.random(),
        s: 0.3 + Math.random(),
        r: 0.8 + Math.random() * 1.8,
      })),
      raindrops: Array.from({ length: 60 }, () => ({
        x: Math.random(),
        y: Math.random(),
        l: 8 + Math.random() * 10,
        s: 0.8 + Math.random(),
      })),
    });
  
    useEffect(() => {
      animState.current.vt = stationAqis;
      animState.current.traffic = trafficLevel;
      animState.current.rain = rainLevel;
      animState.current.aqi = activeAqi;
      animState.current.showZones = showZones;
      animState.current.stations = stations;
    }, [stationAqis, trafficLevel, rainLevel, activeAqi, showZones, stations]);
  
    const drawBaseAndPositionPins = useCallback(() => {
      const el = containerRef.current;
      const cb = baseCanvasRef.current;
      const cf = fxCanvasRef.current;
      if (!el || !cb || !cf) return;
  
      const W = el.clientWidth;
      const H = el.clientHeight;
      if (!W || !H) return;
  
      const A = Math.min(W * 0.47, H * 0.94);
      const B = A / 2;
      const CX = W / 2;
      const CY = H * 0.52;
      animState.current.geo = { W, H, A, B, CX, CY };
  
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      [cb, cf].forEach((canvas) => {
        canvas.width = W * dpr;
        canvas.height = H * dpr;
        canvas.getContext('2d').setTransform(dpr, 0, 0, dpr, 0, 0);
      });
  
      const P = (u, v, z = 0) => [CX + (u - v) * A, CY + (u + v - 1) * B - z];
      const c = cb.getContext('2d');
      c.clearRect(0, 0, W, H);
      c.save();
  
      // Diamond ground base
      c.beginPath();
      [
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 1],
      ].forEach(([u, v], i) => {
        const p = P(u, v);
        i ? c.lineTo(...p) : c.moveTo(...p);
      });
      c.closePath();
  
      const gr = c.createLinearGradient(0, CY - B, 0, CY + B);
      gr.addColorStop(0, '#0F161B');
      gr.addColorStop(1, '#0B1115');
      c.fillStyle = gr;
      c.fill();
      c.clip();
  
      // Subtle isometric grid lines
      c.strokeStyle = 'rgba(200,215,225,.05)';
      c.lineWidth = 1;
      for (let i = 1; i < 18; i++) {
        const f = i / 18;
        c.beginPath();
        c.moveTo(...P(f, 0));
        c.lineTo(...P(f, 1));
        c.moveTo(...P(0, f));
        c.lineTo(...P(1, f));
        c.stroke();
      }
  
      // Coastal sea polygon
      const sea = (u) => Math.max(0, 0.42 + 0.06 * Math.sin(u * 14) - u);
      c.beginPath();
      c.moveTo(...P(0, 0));
      for (let i = 0; i <= 24; i++) {
        const u = (i / 24) * 0.48;
        c.lineTo(...P(u, sea(u)));
      }
      c.lineTo(...P(0.48, 0));
      c.closePath();
      c.fillStyle = 'rgba(18,64,82,.55)';
      c.fill();
      c.strokeStyle = 'rgba(141,190,232,.4)';
      c.lineWidth = 1.5;
      c.stroke();
  
      // Glowing curved arterial roads
      c.shadowColor = 'rgba(225,222,210,.35)';
      c.shadowBlur = 7;
      ROADS.forEach((r, idx) => {
        const q = r.map((p) => P(p[0], p[1]));
        c.beginPath();
        c.moveTo(...q[0]);
        for (let i = 1; i < q.length - 1; i++) {
          c.quadraticCurveTo(q[i][0], q[i][1], (q[i][0] + q[i + 1][0]) / 2, (q[i][1] + q[i + 1][1]) / 2);
        }
        c.lineTo(...q[q.length - 1]);
        c.strokeStyle = idx < 3 ? 'rgba(225,222,210,.5)' : 'rgba(225,222,210,.28)';
        c.lineWidth = idx < 3 ? 1.8 : 1.1;
        c.stroke();
      });
      c.shadowBlur = 0;
  
      // 340 depth-sorted 3D isometric buildings
      let seed = 11;
      const rng = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
      const buildings = [];
      for (let i = 0; i < 340; i++) {
        const u = rng() * 0.96;
        const v = rng() * 0.96;
        if (u + v < 0.5 + 0.06 * Math.sin(u * 14)) continue;
        const d = Math.hypot(u - 0.55, v - 0.52);
        buildings.push({
          u,
          v,
          w: 0.012 + rng() * 0.014,
          d: 0.012 + rng() * 0.014,
          h: 3 + rng() * rng() * 16 + 24 * Math.exp((-d * d) / 0.04),
          accent: rng() < 0.14,
        });
      }
      buildings.sort((a, b) => a.u + a.v - (b.u + b.v));
  
      const k = A / 260;
      buildings.forEach((b) => {
        const h = b.h * k;
        const p0 = P(b.u, b.v);
        const p1 = P(b.u + b.w, b.v);
        const p2 = P(b.u + b.w, b.v + b.d);
        const p3 = P(b.u, b.v + b.d);
        const up = (p) => [p[0], p[1] - h];
        const poly = (pts, fill) => {
          c.beginPath();
          pts.forEach((pt, idx) => (idx ? c.lineTo(...pt) : c.moveTo(...pt)));
          c.closePath();
          c.fillStyle = fill;
          c.fill();
        };
        poly([p3, p2, up(p2), up(p3)], '#0D1618');
        poly([p1, p2, up(p2), up(p1)], '#122023');
        poly([up(p0), up(p1), up(p2), up(p3)], b.accent ? '#262A2E' : '#1A2A2E');
        c.strokeStyle = b.accent ? 'rgba(237,232,220,.3)' : 'rgba(200,215,225,.12)';
        c.lineWidth = 0.8;
        c.stroke();
      });
  
      c.restore();
  
      // Diamond perimeter border
      c.beginPath();
      [
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 1],
      ].forEach(([u, v], i) => {
        const p = P(u, v);
        i ? c.lineTo(...p) : c.moveTo(...p);
      });
      c.closePath();
      c.strokeStyle = 'rgba(200,215,225,.25)';
      c.lineWidth = 1.2;
      c.stroke();
  
      setPinCoords(animState.current.stations.map((st) => P(st.u, st.v)));
    }, []);
  
    useEffect(() => {
      drawBaseAndPositionPins();
      const ro = new ResizeObserver(() => drawBaseAndPositionPins());
      if (containerRef.current) ro.observe(containerRef.current);
      return () => ro.disconnect();
    }, [drawBaseAndPositionPins, stations]);
  
    // 60 FPS Dynamic Effects Loop (Heat Zones, Moving Cars, Dust Particles, Rain)
    useEffect(() => {
      let rafId;
      let lastTs = 0;
      const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  
      const tick = (ts) => {
        const dt = Math.min(0.05, (ts - lastTs) / 1000 || 0.016);
        lastTs = ts;
  
        const st = animState.current;
        st.va = st.va.map((v, i) => lerp(v, st.vt[i] ?? 60, reducedMotion ? 1 : 0.07));
  
        const cf = fxCanvasRef.current;
        const { W, H, A, B, CX, CY } = st.geo;
        if (cf && W && H) {
          const f = cf.getContext('2d');
          f.clearRect(0, 0, W, H);
          const P = (u, v) => [CX + (u - v) * A, CY + (u + v - 1) * B];
  
          // Radial AQI Heat Zones
          if (st.showZones) {
            f.globalCompositeOperation = 'lighter';
            st.va.forEach((v, i) => {
              const station = st.stations[i];
              if (!station) return;
              const [x, y] = P(station.u, station.v);
              const r = A * 0.4;
              const rgb = levelRgb(v);
              f.save();
              f.translate(x, y);
              f.scale(1, 0.5);
              const gr = f.createRadialGradient(0, 0, 0, 0, 0, r);
              gr.addColorStop(0, `rgba(${rgb.join(',')},.36)`);
              gr.addColorStop(1, `rgba(${rgb.join(',')},0)`);
              f.fillStyle = gr;
              f.beginPath();
              f.arc(0, 0, r, 0, Math.PI * 2);
              f.fill();
              f.restore();
            });
            f.globalCompositeOperation = 'source-over';
          }
  
          // Animated Vehicle Lights
          st.vehicles.forEach((veh) => {
            if (!reducedMotion) {
              veh.p = (veh.p + dt * veh.s * (0.3 + st.traffic) * veh.d + 1) % 1;
            }
            const pts = ROADS[veh.r];
            const q = veh.p * (pts.length - 1);
            const idx = Math.min(pts.length - 2, Math.floor(q));
            const frac = q - idx;
            const [x, y] = P(lerp(pts[idx][0], pts[idx + 1][0], frac), lerp(pts[idx][1], pts[idx + 1][1], frac));
            f.fillStyle = 'rgba(235,235,225,.16)';
            f.beginPath();
            f.arc(x, y, 4.5, 0, Math.PI * 2);
            f.fill();
            f.fillStyle = 'rgba(245,245,235,.9)';
            f.beginPath();
            f.arc(x, y, 1.5, 0, Math.PI * 2);
            f.fill();
          });
  
          // Floating Ambient Dust Particles
          const particleCount = Math.round(clamp(8 + st.aqi * 0.35, 8, 90));
          for (let i = 0; i < particleCount; i++) {
            const p = st.particles[i];
            if (!reducedMotion) {
              p.x = (p.x + 0.00012 * p.s) % 1;
              p.y -= 0.00006 * p.s;
              if (p.y < 0) p.y = 1;
            }
            f.fillStyle = `rgba(220,225,230,${0.1 + 0.25 * p.s * 0.6})`;
            f.beginPath();
            f.arc(p.x * W, p.y * H, p.r, 0, Math.PI * 2);
            f.fill();
          }
  
          // Animated Rain Streaks
          if (st.rain > 0.12 && !reducedMotion) {
            f.strokeStyle = 'rgba(150,200,255,.45)';
            f.lineWidth = 1;
            f.beginPath();
            const dropCount = Math.round(st.raindrops.length * clamp(st.rain * 1.2, 0, 1));
            for (let i = 0; i < dropCount; i++) {
              const r = st.raindrops[i];
              const y = (((r.y + (ts / 1000) * 0.5 * r.s) % 1) * H);
              const x = r.x * W + y * 0.15;
              f.moveTo(x, y);
              f.lineTo(x - r.l * 0.18, y - r.l);
            }
            f.stroke();
          }
        }
  
        rafId = requestAnimationFrame(tick);
      };
  
      rafId = requestAnimationFrame(tick);
      return () => cancelAnimationFrame(rafId);
    }, []);

  return { containerRef, baseCanvasRef, fxCanvasRef, pinCoords };
}
