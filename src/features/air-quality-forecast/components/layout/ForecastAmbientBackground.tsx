import React from 'react';

export function ForecastAmbientBackground() {
  return (
    <div className="fixed inset-0 z-0 overflow-hidden pointer-events-none" aria-hidden="true">
      <div
        className="aurora-blob opacity-35"
        style={{ left: '-20vmax', top: '-24vmax', backgroundColor: 'var(--a1)', animation: 'drift1 26s ease-in-out infinite alternate' }}
      />
      <div
        className="aurora-blob opacity-35"
        style={{ right: '-24vmax', top: '4vmax', backgroundColor: 'var(--a2)', animation: 'drift2 32s ease-in-out infinite alternate' }}
      />
      <div
        className="aurora-blob opacity-25"
        style={{ left: '18vw', bottom: '-36vmax', backgroundColor: 'var(--a3)', animation: 'drift3 38s ease-in-out infinite alternate' }}
      />
    </div>
  );
}
