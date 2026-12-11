import React from 'react';
import { Icon } from '../Icon';
import { PIPELINE_STEPS, SHAP_FEATURES, MODEL_SUMMARY, getMockModelAccuracy } from '../../data/mockModelData';
import { clamp } from '../../data/mockForecastData';
import type { ForecastDashboard } from '../../hooks/useForecastDashboard';

type Props = { dashboard: ForecastDashboard };

export function ModelTab({ dashboard }: Props) {
  const { cityBase } = dashboard;

  return (
    <main className="flex flex-col gap-3">
      {/* Alur Data & Model (7-Step Pipeline) */}
      <section className="glass-panel rounded-[24px] p-4 sm:p-5">
        <div className="flex items-center gap-2.5 mb-3">
          <span className="w-8 h-8 rounded-[12px] border border-[#EDE8DC]/35 bg-[#EDE8DC]/10 text-[#EDE8DC] grid place-items-center shrink-0">
            <Icon name="cpu" size={16} />
          </span>
          <div>
            <h3 className="font-display text-[15px] font-extrabold leading-tight">Alur Data &amp; Model</h3>
            <p className="text-xs text-[#9AA7AE]">Arsitektur sistem prediksi (rencana implementasi)</p>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
          {PIPELINE_STEPS.map((step, idx) => (
            <div
              key={step.title}
              style={{ '--step-idx': idx } as React.CSSProperties}
              className="pipeline-node bg-[#12181C] border border-[#2C3841] rounded-[14px] p-3"
            >
              <span className="block font-display text-[10px] font-bold text-[#EDE8DC]">0{idx + 1}</span>
              <b className="block text-[13px] font-bold mt-0.5">{step.title}</b>
              <span className="block text-[11.5px] text-[#9AA7AE] mt-0.5 leading-snug">{step.desc}</span>
            </div>
          ))}
        </div>
      </section>

      {/* Bottom Grid: Akurasi Model & Fitur Paling Berpengaruh */}
      <div className="grid grid-cols-1 lg:grid-cols-[1.2fr_1fr] gap-3">
        {/* Akurasi Model */}
        <section className="glass-panel rounded-[24px] p-4 sm:p-5">
          <div className="flex items-center gap-2.5 mb-3">
            <span className="w-8 h-8 rounded-[12px] border border-[#EDE8DC]/35 bg-[#EDE8DC]/10 text-[#EDE8DC] grid place-items-center shrink-0">
              <Icon name="chart" size={16} />
            </span>
            <div>
              <h3 className="font-display text-[15px] font-extrabold leading-tight">Akurasi Model</h3>
              <p className="text-xs text-[#9AA7AE]">Prediksi vs pengukuran 7 hari (contoh angka)</p>
            </div>
          </div>

          {(() => {
            const { actuals, predictions: preds, mae, accuracy: acc } = getMockModelAccuracy(cityBase);
            const n = actuals.length;
            const X = (i) => 30 + (i / (n - 1)) * 556;
            const Y = (v) => 150 - (clamp(v, 0, 200) / 200) * 130;
            const toPts = (arr) => arr.map((v, i) => `${X(i).toFixed(1)},${Y(v).toFixed(1)}`).join(' ');

            return (
              <>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-3">
                  {[
                    { val: `${acc}%`, label: 'Akurasi kategori' },
                    { val: mae.toFixed(1), label: 'MAE (poin AQI)' },
                    { val: MODEL_SUMMARY.rSquared, label: 'R² (+48 jam)' },
                    { val: MODEL_SUMMARY.modelCount, label: MODEL_SUMMARY.horizons },
                  ].map((kpi) => (
                    <div key={kpi.label} className="bg-[#12181C] border border-[#2C3841] rounded-[12px] px-2.5 py-2">
                      <b className="font-display text-base font-bold block">{kpi.val}</b>
                      <span className="font-display text-[11px] font-bold text-[#9AA7AE]">{kpi.label}</span>
                    </div>
                  ))}
                </div>

                <svg viewBox="0 0 600 170" className="w-full" role="img" aria-label="Prediksi vs aktual">
                  {[0, 50, 100, 150].map((v) => (
                    <g key={v}>
                      <line x1="30" x2="590" y1={Y(v)} y2={Y(v)} stroke="#2C3841" />
                      <text x="24" y={Y(v) + 3} textAnchor="end" fontSize="10" fill="#9AA7AE">
                        {v}
                      </text>
                    </g>
                  ))}
                  <polyline points={toPts(actuals)} fill="none" stroke="#EEEBE3" strokeWidth="2.4" />
                  <polyline
                    points={toPts(preds)}
                    fill="none"
                    stroke="#8DBEE8"
                    strokeWidth="2.4"
                    strokeDasharray="6 4"
                  />
                  {actuals.map((v, i) => (
                    <circle key={i} cx={X(i)} cy={Y(v)} r="3.5" fill="#EEEBE3" />
                  ))}
                  <text x="30" y="166" fontSize="10" fill="#9AA7AE">
                    7 hari lalu
                  </text>
                  <text x="590" y="166" textAnchor="end" fontSize="10" fill="#9AA7AE">
                    kemarin
                  </text>
                  <text x="300" y="12" fontSize="11" fill="#EEEBE3">
                    — Aktual
                  </text>
                  <text x="380" y="12" fontSize="11" fill="#8DBEE8">
                    - - Prediksi
                  </text>
                </svg>
              </>
            );
          })()}
        </section>

        {/* Fitur Paling Berpengaruh (SHAP) */}
        <section className="glass-panel rounded-[24px] p-4 sm:p-5">
          <div className="flex items-center gap-2.5 mb-3">
            <span className="w-8 h-8 rounded-[12px] border border-[#EDE8DC]/35 bg-[#EDE8DC]/10 text-[#EDE8DC] grid place-items-center shrink-0">
              <Icon name="sl" size={16} />
            </span>
            <div>
              <h3 className="font-display text-[15px] font-extrabold leading-tight">
                Fitur Paling Berpengaruh
              </h3>
              <p className="text-xs text-[#9AA7AE]">Rata-rata |SHAP| (contoh)</p>
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            {SHAP_FEATURES.map((feat) => (
              <div
                key={feat.name}
                className="grid grid-cols-[145px_1fr_40px] gap-2 items-center text-xs py-1"
              >
                <span className="font-semibold truncate">{feat.name}</span>
                <span className="h-2 bg-[#12181C] rounded-full overflow-hidden">
                  <i
                    className="block h-full bg-[#8DBEE8] rounded-full transition-all duration-700"
                    style={{ width: `${feat.pct}%` }}
                  />
                </span>
                <b className="font-display text-[11px] text-right">{feat.val}</b>
              </div>
            ))}
          </div>
        </section>
      </div>
    </main>
  );
}
