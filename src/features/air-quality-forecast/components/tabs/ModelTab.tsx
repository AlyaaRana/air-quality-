import React, { useEffect, useMemo, useState } from 'react';
import { Icon } from '../Icon';
import { FEATURE_LABELS, PIPELINE_STEPS } from '../../data/mockModelData';
import type { ForecastDashboard } from '../../hooks/useForecastDashboard';
import { useModelInsights } from '../../hooks/useModelInsights';
import { formatWibDate, formatWibDateTime } from '../../utils/time';

type Props = { dashboard: ForecastDashboard };

const MODEL_HORIZONS = [24, 48, 72] as const;

function fmt(value: number, digits = 2): string {
  return value.toLocaleString('id-ID', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

function reasonText(reason: string | null): string {
  switch (reason) {
    case 'city_not_model_backed':
      return 'Model hanya tersedia untuk Semarang. Kota lain memakai data sintetis backend.';
    case 'snapshot_unavailable':
      return 'Snapshot model tidak tersedia atau tidak valid. Periksa backend dan coba lagi.';
    case 'coefficients_not_exported':
      return 'Koefisien belum diekspor. Jalankan refit dengan `ai/ispu/refit.py`.';
    default:
      return 'Insight model belum tersedia.';
  }
}

export function ModelTab({ dashboard }: Props) {
  const { city, activeStation, stations } = dashboard;
  const [modelHorizon, setModelHorizon] = useState<number>(72);
  const [region, setRegion] = useState<string>(activeStation.name);
  const { summary, accuracy, features, status, error, retry } = useModelInsights(city, modelHorizon);

  useEffect(() => {
    setRegion(activeStation.name);
  }, [activeStation.name]);

  const selectedRegionFeatures = useMemo(() => {
    if (!features?.available) return null;
    return features.byRegion.find((entry) => entry.region === region) ?? features.byRegion[0] ?? null;
  }, [features, region]);

  const coefficientRows = useMemo(() => {
    if (!selectedRegionFeatures) return [];
    const rows = selectedRegionFeatures.coefficients
      .map((item) => ({
        name: item.name,
        label: FEATURE_LABELS[item.name] ?? item.name,
        value: item.value,
      }))
      .sort((a, b) => Math.abs(b.value) - Math.abs(a.value));
    const maxAbs = rows.reduce((max, row) => Math.max(max, Math.abs(row.value)), 0);
    return rows.map((row) => ({ ...row, pct: maxAbs > 0 ? (Math.abs(row.value) / maxAbs) * 50 : 0 }));
  }, [selectedRegionFeatures]);

  const selectedRegionAccuracy = useMemo(() => {
    if (!accuracy?.available) return null;
    return accuracy.byRegion.find((entry) => entry.region === region) ?? accuracy.byRegion[0] ?? null;
  }, [accuracy, region]);

  const regionOptions = features?.available && features.byRegion.length > 0
    ? features.byRegion.map((entry) => entry.region)
    : city === 'Semarang'
      ? stations.map((station) => station.name)
      : [];

  const accuracyMax = useMemo(() => {
    if (!accuracy?.available) return 0;
    return Math.max(
      1,
      ...accuracy.byHorizon.map((entry) => Math.max(entry.mae, entry.rmse)),
      ...(selectedRegionAccuracy?.mae ?? [])
    );
  }, [accuracy, selectedRegionAccuracy]);

  return (
    <main className="flex flex-col gap-3">
      <section className="glass-panel rounded-[24px] p-4 sm:p-5">
        <div className="flex items-center gap-2.5 mb-3">
          <span className="w-8 h-8 rounded-[12px] border border-[#EDE8DC]/35 bg-[#EDE8DC]/10 text-[#EDE8DC] grid place-items-center shrink-0">
            <Icon name="cpu" size={16} />
          </span>
          <div>
            <h3 className="font-display text-[15px] font-extrabold leading-tight">Alur Data &amp; Model</h3>
            <p className="text-xs text-[#9AA7AE]">Pipeline nyata yang berjalan sekarang</p>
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
              {step.planned ? (
                <span className="inline-block mt-1 rounded-full border border-dashed border-[#9AA7AE] px-1.5 py-0.5 text-[9px] font-bold text-[#9AA7AE]">
                  direncanakan
                </span>
              ) : null}
            </div>
          ))}
        </div>

        {summary?.available ? (
          <p className="text-xs text-[#9AA7AE] mt-3">
            <span className="font-bold text-[#EEEBE3]">{summary.model}</span>
            {summary.configuration ? ` · ${summary.configuration}` : ''}
            {summary.family ? ` · ${summary.family}` : ''}
            {summary.originDate ? ` · origin ${formatWibDate(`${summary.originDate}T12:00:00+07:00`)}` : ''}
            {summary.generatedAt ? ` · dibuat ${formatWibDateTime(summary.generatedAt)}` : ''}
            {summary.simulated === true ? ' · simulasi' : ''}
            {summary.stale ? ' · stale' : ''}
            {summary.periods
              ? ` · periode: ${Object.entries(summary.periods)
                  .map(([name, period]) => `${name} ${period.start}…${period.end}`)
                  .join(', ')}`
              : ''}
          </p>
        ) : null}
      </section>

      {status === 'loading' ? (
        <section className="glass-panel rounded-[24px] p-6 text-center">
          <p className="font-display font-extrabold">Memuat insight model…</p>
        </section>
      ) : status === 'error' ? (
        <section className="glass-panel rounded-[24px] p-6 text-center">
          <p className="font-display font-extrabold">Insight model belum bisa dimuat</p>
          <p className="text-sm text-[#9AA7AE] mt-1">{error}</p>
          <button
            type="button"
            onClick={retry}
            className="active-cream-pill mt-3 rounded-full px-4 py-1.5 text-xs font-extrabold cursor-pointer"
          >
            Coba lagi
          </button>
        </section>
      ) : (
        <>
          <div className="grid grid-cols-1 lg:grid-cols-[1.2fr_1fr] gap-3">
            <section className="glass-panel rounded-[24px] p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <div className="flex items-center gap-2.5">
                  <span className="w-8 h-8 rounded-[12px] border border-[#EDE8DC]/35 bg-[#EDE8DC]/10 text-[#EDE8DC] grid place-items-center shrink-0">
                    <Icon name="chart" size={16} />
                  </span>
                  <div>
                    <h3 className="font-display text-[15px] font-extrabold leading-tight">Akurasi Model</h3>
                    <p className="text-xs text-[#9AA7AE]">MAE/RMSE uji dari snapshot model</p>
                  </div>
                </div>
                <label className="text-xs text-[#9AA7AE] flex items-center gap-1.5">
                  Daerah
                  <select
                    value={region}
                    onChange={(e) => setRegion(e.target.value)}
                    aria-label="Pilih daerah untuk akurasi"
                    className="bg-[#202A31] border border-[#2C3841] rounded-full px-2.5 py-1 text-xs font-bold text-[#EEEBE3] cursor-pointer"
                  >
                    {(regionOptions.length > 0 ? regionOptions : [region]).map((name) => (
                      <option key={name} value={name}>
                        {name}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              {!accuracy?.available || !accuracy.overall ? (
                <div className="rounded-[16px] border border-dashed border-[#2C3841] px-4 py-6 text-sm text-[#9AA7AE]">
                  {reasonText(accuracy?.reason ?? summary?.reason ?? null)}
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-3">
                    {[
                      {
                        val: summary?.metrics ? fmt(summary.metrics.validation.mae) : '—',
                        label: 'MAE validasi',
                      },
                      { val: fmt(accuracy.overall.testMae), label: 'MAE uji' },
                      { val: `${fmt(accuracy.overall.improvementPercent)}%`, label: 'Lebih baik dari naïve' },
                      {
                        val: `${summary?.stationCount ?? accuracy.byRegion.length} stasiun`,
                        label: `× ${summary?.horizons?.length ?? 3} horizon`,
                      },
                    ].map((kpi) => (
                      <div key={kpi.label} className="bg-[#12181C] border border-[#2C3841] rounded-[12px] px-2.5 py-2">
                        <b className="font-display text-base font-bold block">{kpi.val}</b>
                        <span className="font-display text-[11px] font-bold text-[#9AA7AE]">{kpi.label}</span>
                      </div>
                    ))}
                  </div>

                  <div className="flex flex-col gap-2.5">
                    {accuracy.byHorizon.map((entry) => (
                      <div key={entry.horizon}>
                        <div className="flex justify-between text-xs font-bold mb-1">
                          <span>H+{entry.horizon}</span>
                          <span className="text-[#9AA7AE]">
                            MAE {fmt(entry.mae)} · RMSE {fmt(entry.rmse)}
                          </span>
                        </div>
                        <div className="grid gap-1">
                          <div className="h-2.5 bg-[#12181C] rounded-full overflow-hidden">
                            <i
                              className="block h-full bg-[#8DBEE8] rounded-full transition-all duration-700"
                              style={{ width: `${accuracyMax > 0 ? (entry.mae / accuracyMax) * 100 : 0}%` }}
                            />
                          </div>
                          <div className="h-2.5 bg-[#12181C] rounded-full overflow-hidden">
                            <i
                              className="block h-full bg-[#E6C65A] rounded-full transition-all duration-700"
                              style={{ width: `${accuracyMax > 0 ? (entry.rmse / accuracyMax) * 100 : 0}%` }}
                            />
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                  <p className="text-[11px] text-[#9AA7AE] mt-2">
                    Biru = MAE rata-rata 5 daerah · Kuning = RMSE gabungan. Seri aktual-vs-prediksi tidak diekspor
                    snapshot, jadi tidak ditampilkan.
                  </p>

                  {selectedRegionAccuracy ? (
                    <div className="mt-3">
                      <p className="font-display text-xs font-bold text-[#9AA7AE] mb-1.5">
                        MAE uji · {selectedRegionAccuracy.region}
                      </p>
                      <div className="grid grid-cols-3 gap-2">
                        {selectedRegionAccuracy.mae.map((value, index) => (
                          <div key={index} className="bg-[#12181C] border border-[#2C3841] rounded-[12px] px-2.5 py-2 text-center">
                            <b className="font-display text-base font-bold block">{fmt(value)}</b>
                            <span className="font-display text-[11px] font-bold text-[#9AA7AE]">H+{index + 1}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : null}
                </>
              )}
            </section>

            <section className="glass-panel rounded-[24px] p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <div className="flex items-center gap-2.5">
                  <span className="w-8 h-8 rounded-[12px] border border-[#EDE8DC]/35 bg-[#EDE8DC]/10 text-[#EDE8DC] grid place-items-center shrink-0">
                    <Icon name="sl" size={16} />
                  </span>
                  <div>
                    <h3 className="font-display text-[15px] font-extrabold leading-tight">
                      Koefisien Fitur
                    </h3>
                    <p className="text-xs text-[#9AA7AE]">Koefisien OLS mentah, bukan SHAP</p>
                  </div>
                </div>
                <div className="flex gap-1" role="group" aria-label="Horizon koefisien">
                  {MODEL_HORIZONS.map((hours) => (
                    <button
                      key={hours}
                      type="button"
                      aria-pressed={modelHorizon === hours}
                      onClick={() => setModelHorizon(hours)}
                      className={`rounded-full px-2.5 py-1 text-[11px] font-extrabold cursor-pointer ${
                        modelHorizon === hours
                          ? 'active-cream-pill'
                          : 'bg-[#202A31] border border-[#2C3841] text-[#9AA7AE]'
                      }`}
                    >
                      {hours}j
                    </button>
                  ))}
                </div>
              </div>

              {!features?.available ? (
                <div className="rounded-[16px] border border-dashed border-[#2C3841] px-4 py-6 text-sm text-[#9AA7AE]">
                  {reasonText(features?.reason ?? null)}
                </div>
              ) : selectedRegionFeatures ? (
                <>
                  <p className="text-xs text-[#9AA7AE] mb-2">
                    {selectedRegionFeatures.region} · intercept {fmt(selectedRegionFeatures.intercept, 3)} ·
                    horizon +{modelHorizon} jam
                  </p>
                  <div className="flex flex-col gap-1.5">
                    {coefficientRows.map((row) => (
                      <div
                        key={row.name}
                        className="grid grid-cols-[150px_1fr_52px] gap-2 items-center text-xs py-1"
                      >
                        <span className="font-semibold truncate" title={`${row.label} (${row.name})`}>
                          {row.label}
                        </span>
                        <span className="relative h-2.5 bg-[#12181C] rounded-full overflow-hidden">
                          <span className="absolute left-1/2 top-0 bottom-0 w-px bg-[#9AA7AE]/70" />
                          <i
                            className="absolute top-0 h-full rounded-full transition-all duration-700"
                            style={{
                              width: `${row.pct}%`,
                              left: row.value >= 0 ? '50%' : `${50 - row.pct}%`,
                              backgroundColor: row.value >= 0 ? '#8DBEE8' : '#EE9A5C',
                            }}
                          />
                        </span>
                        <b className="font-display text-[11px] text-right">
                          {row.value >= 0 ? '+' : '−'}
                          {fmt(Math.abs(row.value), 3)}
                        </b>
                      </div>
                    ))}
                  </div>
                  <p className="text-[11px] text-[#9AA7AE] mt-2">
                    Nilai mentah OLS per fitur untuk satu horizon. Urutan berdasarkan besaran absolut. Bukan nilai
                    SHAP dan bukan bukti sebab-akibat.
                  </p>
                </>
              ) : null}
            </section>
          </div>
        </>
      )}
    </main>
  );
}
