import React from 'react';
import type { IconName } from '../data/forecastTypes';

/* ============================================================================
   3. REUSABLE SVG ICON SYSTEM
   ============================================================================ */

const ICON_PATHS = {
  pin: 'M12 21s7-6 7-11a7 7 0 1 0-14 0c0 5 7 11 7 11z M12 12a2 2 0 1 0 0-4 2 2 0 0 0 0 4',
  cmp: 'M5 20V11 M12 20V4 M19 20v-6',
  cal: 'M4 6h16v14H4z M4 10h16 M8 3v4 M16 3v4',
  cpu: 'M7 7h10v10H7z M10 3v4 M14 3v4 M10 17v4 M14 17v4 M3 10h4 M3 14h4 M17 10h4 M17 14h4',
  bell: 'M6 16V11a6 6 0 1 1 12 0v5l2 2H4z M10 21h4',
  sl: 'M4 8h10 M18 8h2 M4 16h2 M10 16h10 M14 5v6 M6 13v6',
  play: 'M7 5v14l11-7z',
  stop: 'M7 6h10v12H7z',
  reset: 'M4 12a8 8 0 1 0 2.5-5.8 M4 4v4h4',
  run: 'M13 3L5 14h6l-1 7 8-11h-6z',
  tree: 'M12 3l5 7h-3l4 6H6l4-6H7z M12 16v5',
  mask: 'M4 9c3-2 13-2 16 0v4c0 4-4 7-8 7s-8-3-8-7z M8 13h8',
  win: 'M4 4h16v16H4z M12 4v16 M4 12h16',
  copy: 'M9 9h11v11H9z M5 15V5h10',
  drop: 'M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z',
  temp: 'M10 14V5a2 2 0 1 1 4 0v9a4 4 0 1 1-4 0z',
  wind: 'M3 8h10a3 3 0 1 0-3-3 M3 12h15a3 3 0 1 1-3 3 M3 16h7',
  pm: 'M8 8h.01 M16 7h.01 M12 13h.01 M7 17h.01 M17 16h.01',
  chart: 'M4 19V5 M4 19h16 M8 15l3-4 3 2 4-6',
};

interface IconProps {
  name: IconName;
  size?: number;
  className?: string;
}

export function Icon({ name, size = 16, className = '' }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <path d={ICON_PATHS[name]} />
    </svg>
  );
}

