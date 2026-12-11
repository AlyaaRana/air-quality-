import React from 'react';

export function ForecastTheme() {
  return (
    <style>{`
            @import url('https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,600;12..96,700;12..96,800&family=Nunito:wght@400;500;600;700;800&display=swap');
    
            .font-display { font-family: 'Bricolage Grotesque', 'Nunito', sans-serif; }
            .font-body { font-family: 'Nunito', system-ui, sans-serif; font-variant-numeric: tabular-nums; }
    
            .glass-panel {
              background: linear-gradient(160deg, rgba(36, 47, 55, 0.80), rgba(23, 31, 37, 0.74));
              backdrop-filter: blur(16px);
              -webkit-backdrop-filter: blur(16px);
              border: 1px solid rgba(255, 255, 255, 0.08);
            }
    
            .detail-gradient-card {
              background:
                linear-gradient(160deg, #243038, #182026) padding-box,
                linear-gradient(135deg, var(--a1), var(--a2), var(--a3)) border-box;
              border: 1.5px solid transparent;
            }
    
            .active-cream-pill {
              background: var(--cream-grad);
              color: #1B2226;
            }
    
            .aurora-blob {
              position: fixed;
              width: 60vmax;
              height: 60vmax;
              border-radius: 9999px;
              filter: blur(110px);
              pointer-events: none;
              transition: background-color 1.8s ease;
            }
            @keyframes drift1 { to { transform: translate(12vmax, 8vmax) scale(1.15); } }
            @keyframes drift2 { to { transform: translate(-10vmax, 10vmax) scale(0.9); } }
            @keyframes drift3 { to { transform: translate(8vmax, -8vmax) scale(1.2); } }
    
            @keyframes mascotBob { 50% { transform: translateY(-3px) rotate(-3deg); } }
            .mascot-bob { animation: mascotBob 3.6s ease-in-out infinite; }
    
            @keyframes pipelinePulse {
              0%, 14%, 100% { border-color: #2C3841; box-shadow: none; }
              5% { border-color: #EDE8DC; box-shadow: 0 0 20px rgba(237, 232, 220, 0.25); }
            }
            .pipeline-node {
              animation: pipelinePulse 7.7s infinite;
              animation-delay: calc(var(--step-idx) * 1.1s);
            }
    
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
              background: #2C3841;
            }
            input[type='range'].aqi-slider::-webkit-slider-thumb {
              -webkit-appearance: none;
              width: 18px;
              height: 18px;
              margin-top: -6.5px;
              border-radius: 50%;
              background: #EDE8DC;
              border: 3px solid #202A31;
            }
    
            .no-scrollbar::-webkit-scrollbar { display: none; }
            .no-scrollbar { -ms-overflow-style: none; scrollbar-width: none; }
          `}</style>
  );
}
