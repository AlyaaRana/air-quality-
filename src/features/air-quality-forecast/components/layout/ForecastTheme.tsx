import React from 'react';

export function ForecastTheme() {
  return (
    <style>{`
            .font-display,
            .font-body {
              font-family: Inter, 'Segoe UI', system-ui, sans-serif;
              font-variant-numeric: tabular-nums;
            }
    
            .glass-panel {
              background: #ffffff;
              border: 1px solid #dbe6e1;
              box-shadow: 0 5px 18px rgba(35, 74, 61, 0.07);
              transition: border-color 180ms ease, box-shadow 180ms ease;
            }
            .glass-panel:hover {
              border-color: #c7dcd3;
              box-shadow: 0 8px 22px rgba(35, 74, 61, 0.09);
            }
    
            .detail-gradient-card {
              background: #ffffff;
              border: 1px solid #dbe6e1;
            }
    
            .active-cream-pill {
              background: #167c6d;
              color: #ffffff;
              box-shadow: 0 2px 7px rgba(22, 124, 109, 0.2);
            }
    
            .forecast-page {
              background:
                radial-gradient(ellipse at 8% 0%, rgba(194, 231, 215, 0.45), transparent 31rem),
                #f0f5f2;
              color: #263632;
            }
    
            .forecast-page [class~="bg-[#12181C]"] { background-color: #f5f8f6; }
            .forecast-page [class~="bg-[#192127]"] { background-color: #ffffff; }
            .forecast-page [class~="bg-[#202A31]"] { background-color: #f3f7f5; }
            .forecast-page [class~="border-[#2C3841]"] { border-color: #dce6e1; }
            .forecast-page [class~="text-[#EDE8DC]"] { color: #167c6d; }
            .forecast-page [class~="text-[#EEEBE3]"] { color: #243630; }
            .forecast-page [class~="text-[#9AA7AE]"] { color: #5e7169; }
            .forecast-page [class~="border-[#EDE8DC]"] { border-color: #167c6d; }
            .forecast-page [class~="hover:border-[#EDE8DC]"]:hover { border-color: #167c6d; }
            .forecast-page [class~="hover:text-[#EDE8DC]"]:hover { color: #167c6d; }
            .forecast-page [class~="bg-[#EDE8DC]/10"] { background-color: #e8f4ed; }
            .forecast-page [class~="border-[#EDE8DC]/35"] { border-color: #b9d8ca; }
            .forecast-page select { color: #243630; }
            .forecast-page option { background: #ffffff; color: #243630; }
            .forecast-page .isometric-map [class~="text-[#EDE8DC]"] { color: #8bd2c2; }
            .forecast-page .isometric-map [class~="text-[#EEEBE3]"] { color: #e8eef0; }
            .forecast-page .isometric-map [class~="text-[#9AA7AE]"] { color: #a6b5b8; }
            .forecast-page .isometric-map [class~="border-[#2C3841]"] { border-color: #35434b; }
            .forecast-page .isometric-map .active-cream-pill {
              background: #167c6d;
              color: #ffffff;
            }
            @keyframes dashboard-enter {
              from { opacity: 0; transform: translateY(10px); }
              to { opacity: 1; transform: translateY(0); }
            }
            .forecast-page > .relative > header,
            .forecast-page > .relative > main {
              animation: dashboard-enter 420ms cubic-bezier(0.2, 0.7, 0.25, 1) both;
            }
            .forecast-page button,
            .forecast-page select {
              transition: color 160ms ease, background-color 160ms ease,
                border-color 160ms ease, box-shadow 160ms ease;
            }
            .forecast-page select:focus-visible,
            .forecast-page button:focus-visible,
            .forecast-page input:focus-visible {
              outline: 2px solid #167c6d;
              outline-offset: 2px;
            }
            .pipeline-node { animation: none; }
            input[type='range'].aqi-slider {
              -webkit-appearance: none;
              appearance: none;
              background: transparent;
              height: 24px;
              cursor: pointer;
            }
            input[type='range'].aqi-slider::-webkit-slider-runnable-track {
              height: 5px;
              border-radius: 3px;
              background: #d5e2dc;
            }
            input[type='range'].aqi-slider::-webkit-slider-thumb {
              -webkit-appearance: none;
              width: 18px;
              height: 18px;
              margin-top: -6.5px;
              border-radius: 50%;
              background: #167c6d;
              border: 3px solid #ffffff;
            }
            .no-scrollbar::-webkit-scrollbar { display: none; }
            .no-scrollbar { -ms-overflow-style: none; scrollbar-width: none; }
            @media (prefers-reduced-motion: reduce) {
              *, *::before, *::after {
                animation-duration: 0.01ms !important;
                animation-iteration-count: 1 !important;
                scroll-behavior: auto !important;
                transition-duration: 0.01ms !important;
              }
            }
          `}</style>
  );
}
