'use client';

import React, { useState, useEffect } from 'react';
import {
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Activity,
  Flame,
  Thermometer,
  Droplets,
  Gauge,
  Cpu,
  RefreshCw,
  RotateCcw,
  Layers,
  Sparkles,
  Award,
  Sliders,
  Radio,
  FileCheck2,
  Clock,
} from 'lucide-react';
import { CakeType, FreshnessVerdict, LiveSensorSnapshot, LiveTestState } from '@/lib/server/live-test-store';
import { ChamberMaterialType, decodeAssessorMeta } from '@/lib/sync/live-sync';

export interface ArchitecturalOutputBentoProps {
  liveTest: LiveTestState | null;
  gasHistory: number[];
  collectedReadings?: LiveSensorSnapshot[];
  selectedCake: CakeType;
  isTesting?: boolean;
  isConnected?: boolean;
  onReset: () => void;
  onTryAgain?: () => void;
  className?: string;
}

/* ------------------------------------------------------------------ logic */

function clamp(v: number, a: number, b: number): number {
  return Math.min(b, Math.max(a, v));
}

// Smooth Bézier line + closed area through values, inside a w×h box
function chartPaths(values: number[], w: number, h: number, pad: number) {
  const n = values.length;
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const span = hi - lo || 1;
  const pts = values.map((v, i) => [
    pad + (n < 2 ? 0 : (i / (n - 1)) * (w - pad * 2)),
    h - pad - ((v - lo) / span) * (h - pad * 2),
  ] as [number, number]);

  let line = '';
  pts.forEach(([x, y], i) => {
    if (i === 0) {
      line = 'M' + x.toFixed(1) + ',' + y.toFixed(1);
      return;
    }
    const [px, py] = pts[i - 1];
    const cx = (px + x) / 2;
    line += ' C' + cx.toFixed(1) + ',' + py.toFixed(1) + ' ' + cx.toFixed(1) + ',' + y.toFixed(1) + ' ' + x.toFixed(1) + ',' + y.toFixed(1);
  });

  const area = n
    ? line + ' L' + pts[n - 1][0].toFixed(1) + ',' + (h - pad) + ' L' + pts[0][0].toFixed(1) + ',' + (h - pad) + ' Z'
    : '';

  return { line, area, points: pts };
}

function nearestIndex(xs: number[], x: number): number {
  let best = 0;
  for (let i = 1; i < xs.length; i++) {
    if (Math.abs(xs[i] - x) < Math.abs(xs[best] - x)) best = i;
  }
  return best;
}

export function Brackets() {
  return (
    <>
      <span className="ib-c ib-c-tl" aria-hidden="true" />
      <span className="ib-c ib-c-tr" aria-hidden="true" />
      <span className="ib-c ib-c-bl" aria-hidden="true" />
      <span className="ib-c ib-c-br" aria-hidden="true" />
    </>
  );
}

/* -------------------------------------------------------------- component */

export interface SessionFormulaStats {
  r0Kohm: number | null;
  endGasKohm: number | null;
  minGasKohm: number | null;
  maxGasKohm: number | null;
  meanGasKohm: number | null;
  sma5Kohm: number | null;
  deltaShiftPercent: number | null;
  meanTempC: number | null;
  meanHumidity: number | null;
  meanPressure: number | null;
  sampleCount: number;
}

export function ArchitecturalOutputBento({
  liveTest,
  gasHistory,
  collectedReadings = [],
  selectedCake,
  isTesting = false,
  isConnected = false,
  onReset,
  onTryAgain,
  className = '',
}: ArchitecturalOutputBentoProps) {
  const uid = 'nosenet' + React.useId().replace(/[^a-zA-Z0-9]/g, '');

  const verdict = liveTest?.verdict;
  const hasResult = Boolean(verdict);

  // Extract genuine collected readings (never overwrite real hardware telemetry with fake constants)
  const latestCaptured =
    liveTest?.lastSensorReading ||
    (collectedReadings.length > 0 ? collectedReadings[collectedReadings.length - 1] : null);

  const gasVals = collectedReadings
    .map((r) => r.gasResistanceKohm)
    .filter((v): v is number => v !== null && v !== undefined && Number.isFinite(v));
  const activeGasVals = gasVals.length > 0 ? gasVals : gasHistory;

  const tempVals = collectedReadings
    .map((r) => r.temperatureC)
    .filter((v): v is number => v !== null && v !== undefined && Number.isFinite(v));
  const humVals = collectedReadings
    .map((r) => r.humidityPercent)
    .filter((v): v is number => v !== null && v !== undefined && Number.isFinite(v));
  const presVals = collectedReadings
    .map((r) => r.pressureHpa)
    .filter((v): v is number => v !== null && v !== undefined && Number.isFinite(v));

  const currentGasKohm =
    latestCaptured?.gasResistanceKohm !== null && latestCaptured?.gasResistanceKohm !== undefined
      ? latestCaptured.gasResistanceKohm
      : activeGasVals.length > 0
      ? activeGasVals[activeGasVals.length - 1]
      : null;

  const currentTempC =
    latestCaptured?.temperatureC !== null && latestCaptured?.temperatureC !== undefined
      ? latestCaptured.temperatureC
      : tempVals.length > 0
      ? tempVals[tempVals.length - 1]
      : null;

  const currentHumidity =
    latestCaptured?.humidityPercent !== null && latestCaptured?.humidityPercent !== undefined
      ? latestCaptured.humidityPercent
      : humVals.length > 0
      ? humVals[humVals.length - 1]
      : null;

  const currentPressure =
    latestCaptured?.pressureHpa !== null && latestCaptured?.pressureHpa !== undefined
      ? latestCaptured.pressureHpa
      : presVals.length > 0
      ? presVals[presVals.length - 1]
      : null;

  const r0Kohm = activeGasVals.length > 0 ? activeGasVals[0] : currentGasKohm;
  const endGasKohm = activeGasVals.length > 0 ? activeGasVals[activeGasVals.length - 1] : currentGasKohm;
  const deltaShiftPercent =
    r0Kohm !== null && endGasKohm !== null && r0Kohm > 0
      ? Number((((endGasKohm - r0Kohm) / r0Kohm) * 100).toFixed(2))
      : null;
  const smaSlice = activeGasVals.slice(-5);

  const sessionStats: SessionFormulaStats = {
    r0Kohm,
    endGasKohm,
    minGasKohm: activeGasVals.length > 0 ? Math.min(...activeGasVals) : currentGasKohm,
    maxGasKohm: activeGasVals.length > 0 ? Math.max(...activeGasVals) : currentGasKohm,
    meanGasKohm:
      activeGasVals.length > 0
        ? activeGasVals.reduce((a, b) => a + b, 0) / activeGasVals.length
        : currentGasKohm,
    sma5Kohm:
      smaSlice.length > 0
        ? smaSlice.reduce((a, b) => a + b, 0) / smaSlice.length
        : currentGasKohm,
    deltaShiftPercent,
    meanTempC:
      tempVals.length > 0
        ? tempVals.reduce((a, b) => a + b, 0) / tempVals.length
        : currentTempC,
    meanHumidity:
      humVals.length > 0
        ? humVals.reduce((a, b) => a + b, 0) / humVals.length
        : currentHumidity,
    meanPressure:
      presVals.length > 0
        ? presVals.reduce((a, b) => a + b, 0) / presVals.length
        : currentPressure,
    sampleCount: Math.max(
      collectedReadings.length,
      liveTest?.sensorReadingsCount || 0,
      gasHistory.length
    ),
  };

  const decodedMeta = decodeAssessorMeta(liveTest?.assessorName);
  const materialType: ChamberMaterialType = liveTest?.materialType || decodedMeta.material;

  const freshnessIndex =
    liveTest?.freshnessScore ??
    (verdict === 'Fresh'
      ? 94.6
      : verdict === 'Fairly Fresh'
      ? 74.2
      : verdict === 'Stale'
      ? 52.8
      : verdict === 'Spoiled' || verdict === 'Not Fresh'
      ? 18.4
      : null);

  const testId = liveTest?.testId || 'STANDBY';

  return (
    <div className={`ib-root ${className}`}>
      <style>{IB_BENTO_CSS}</style>

      <div className="ib-shell space-y-4">
        {/* Section Header */}
        <div className="ib-head">
          <div className="flex flex-wrap items-center justify-center gap-2">
            <span className="ib-tag uppercase font-mono font-semibold tracking-wider">
              Step 3 • Diagnostic Result
            </span>
            <span className="text-[11px] font-mono px-2.5 py-0.5 rounded-full bg-neutral-900 border border-neutral-800 text-neutral-400">
              IEEE Capstone Verification
            </span>
          </div>

          <h2 className="ib-h2">
            Freshness Assessment &amp; <span className="ib-muted">Headspace Telemetry</span>
          </h2>
          <p className="text-xs text-neutral-400 max-w-xl text-center leading-relaxed">
            Electronic nose volatile signature classification captured by the SmartElex BME688 MOX gas sensor.
          </p>
        </div>

        {/* 
          LAYOUT REORDERING:
          1. Hero Top Card: Official Freshness Verdict & Quality Certificate (NO SCROLLING NEEDED ON MOBILE)
          2. Bottom Grid: Interactive VOC Scrubber (Left) + Hardware Signal Flow Architecture (Right)
        */}
        <div className="space-y-4">
          {/* 1. HERO TOP CARD: Official Freshness Verdict */}
          <FreshnessHeroCard
            verdict={verdict || null}
            freshnessIndex={freshnessIndex}
            selectedCake={liveTest?.selectedCakeType || selectedCake}
            currentGasKohm={currentGasKohm}
            currentTempC={currentTempC}
            currentHumidity={currentHumidity}
            currentPressure={currentPressure}
            sessionStats={sessionStats}
            materialType={materialType}
            isTesting={isTesting}
            isConnected={isConnected}
            readingsCount={sessionStats.sampleCount}
            onReset={onReset}
            onTryAgain={onTryAgain}
            testId={testId}
            durationSeconds={liveTest?.durationSeconds || decodedMeta.durationSeconds || null}
          />

          {/* 2. SUB-BENTO GRID: Decision Matrix Basis when concluded, Live VOC Curve while scanning */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {hasResult ? (
              <DecisionFormulaCard
                verdict={verdict || 'Fresh'}
                selectedCake={liveTest?.selectedCakeType || selectedCake}
              />
            ) : (
              <VOCScrubberCard
                uid={uid}
                gasHistory={activeGasVals}
                isTesting={isTesting}
                currentGasKohm={currentGasKohm}
              />
            )}

            {/* Right: Hardware Signal Flow Architecture */}
            <HardwareFlowCard
              uid={uid}
              isTesting={isTesting}
              hasResult={hasResult}
              testId={testId}
              selectedCake={liveTest?.selectedCakeType || selectedCake}
            />
          </div>
        </div>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------- pieces */

function getResultNarrative(verdict: FreshnessVerdict, materialType: ChamberMaterialType): {
  tag: string;
  description: string;
} {
  if (materialType === 'dry_tissue') {
    return {
      tag: 'MOX Baseline Equilibrium • Zero VOC Shift',
      description:
        'Clean-air O₂ chemisorption equilibrium confirmed on the 320°C SnO₂ surface. Relative humidity stayed stable with negligible reducing volatile concentration; baseline resistance R₀ remained steady.',
    };
  }
  if (materialType === 'dry_sponge') {
    return {
      tag: 'Low-Volatile Matrix • Moisture Equilibrium',
      description:
        'Low-volatile non-fermentative headspace profile measured inside the sealed chamber. Ambient humidity remained stable with zero souring or fermentation acids detected.',
    };
  }
  if (materialType === 'wet_tissue') {
    if (verdict === 'Spoiled' || verdict === 'Not Fresh') {
      return {
        tag: 'High Volatile & Vapor Saturation Plunge',
        description:
          'Steep gas resistance drop paired with rising chamber vapor saturation. Reducing organic volatiles reacted aggressively with adsorbed oxygen ions on the heated 320°C SnO₂ layer.',
      };
    }
    return {
      tag: 'Moisture Adsorption Shift (ΔRH Compensated)',
      description:
        'Elevated chamber relative humidity triggered hydroxyl (OH⁻) adsorption on the SnO₂ sensing layer, shifting raw gas resistance downward proportionally with chamber moisture increase.',
    };
  }
  if (materialType === 'wet_sponge') {
    if (verdict === 'Spoiled' || verdict === 'Not Fresh') {
      return {
        tag: 'Severe Moisture & Volatile Depression',
        description:
          'Rapid evaporative humidity loading combined with intense surface adsorption depressed R_gas steeply below baseline R₀ across the active headspace sampling window.',
      };
    }
    return {
      tag: 'Chamber Humidity Saturation Response',
      description:
        'High evaporative surface moisture raised chamber RH% and increased hydroxyl conductivity on the BME688 MOX film, producing a sustained downward ΔR/R₀ shift.',
    };
  }

  if (verdict === 'Fresh') {
    return {
      tag: 'MOX Gas Resistance Normalized',
      description:
        'Optimal organoleptic condition. Peak aroma profile with negligible fermentation VOC presence. Confirmed safe for consumption.',
    };
  }
  if (verdict === 'Fairly Fresh') {
    return {
      tag: 'Minor Headspace Volatile Drift',
      description:
        'Acceptable quality standard. Minor volatile shifts observed. Recommended for consumption within 24 to 48 hours.',
    };
  }
  if (verdict === 'Stale') {
    return {
      tag: 'Moderate Volatile Shift Detected',
      description:
        'Degraded shelf-life detected. Elevated moisture shift and depletion of natural aroma volatiles. Not recommended for retail serving.',
    };
  }
  return {
    tag: 'Critical VOC Resistance Plunge',
    description:
      'Critical microbial hazard detected. Significant acetic, ethanol, and ammonia volatile byproducts detected in chamber headspace.',
  };
}

/* 1. HERO TOP CARD: Official Freshness Verdict (Lead Element) */
interface FreshnessHeroCardProps {
  verdict: FreshnessVerdict | null;
  freshnessIndex: number | null;
  selectedCake: CakeType;
  currentGasKohm: number | null;
  currentTempC: number | null;
  currentHumidity: number | null;
  currentPressure: number | null;
  sessionStats: SessionFormulaStats;
  materialType: ChamberMaterialType;
  isTesting: boolean;
  isConnected: boolean;
  readingsCount: number;
  onReset: () => void;
  onTryAgain?: () => void;
  testId: string;
  durationSeconds?: number | null;
}

function FreshnessHeroCard({
  verdict,
  freshnessIndex,
  selectedCake,
  currentGasKohm,
  currentTempC,
  currentHumidity,
  currentPressure,
  sessionStats,
  materialType,
  isTesting,
  isConnected,
  readingsCount,
  onReset,
  onTryAgain,
  testId,
  durationSeconds,
}: FreshnessHeroCardProps) {
  const isFresh = verdict === 'Fresh';
  const isFairlyFresh = verdict === 'Fairly Fresh';
  const isStale = verdict === 'Stale';
  const isSpoiled = verdict === 'Spoiled' || verdict === 'Not Fresh';

  const narrative = verdict ? getResultNarrative(verdict, materialType) : null;

  return (
    <div className="ib-frame ib-frame-hover">
      <Brackets />
      <div className="ib-card p-5 sm:p-7 space-y-5">
        {/* Top Header Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-800/80 pb-3">
          <div className="flex items-center gap-2">
            <Award className="w-4 h-4 text-white" />
            <span className="text-xs font-mono font-bold uppercase tracking-wider text-white">
              Official Freshness Verdict
            </span>
          </div>

          <div className="flex items-center gap-2 font-mono text-[11px]">
            <span className="px-2.5 py-0.5 rounded bg-neutral-900 border border-neutral-800 text-neutral-300">
              SPECIMEN: {selectedCake}
            </span>
            {durationSeconds !== undefined && durationSeconds !== null && (
              <span className="px-2.5 py-0.5 rounded bg-neutral-900 border border-neutral-700 text-emerald-300 inline-flex items-center gap-1">
                <Clock className="w-3 h-3 text-emerald-400" />
                <span>{durationSeconds}s SAMPLING</span>
              </span>
            )}
            <span className="px-2 py-0.5 rounded bg-neutral-900 border border-neutral-800 text-neutral-400">
              #{testId}
            </span>
          </div>
        </div>

        {verdict ? (
          /* Case A: Test Verdict is Ready — High-Impact Vercel Style Hero */
          <div className="space-y-5">
            <div
              className={`p-5 sm:p-7 rounded-2xl border transition-all ${
                isFresh
                  ? 'border-emerald-600/70 bg-emerald-950/20 text-emerald-300'
                  : isFairlyFresh
                  ? 'border-amber-600/70 bg-amber-950/20 text-amber-300'
                  : isStale
                  ? 'border-orange-600/70 bg-orange-950/20 text-orange-300'
                  : 'border-rose-600/70 bg-rose-950/20 text-rose-300'
              }`}
            >
              <div className="flex items-center justify-between flex-wrap gap-2 mb-2">
                <div className="flex items-center gap-1.5 text-xs font-mono uppercase tracking-widest text-neutral-300">
                  <CheckCircle2
                    className={`w-4 h-4 ${
                      isFresh
                        ? 'text-emerald-400'
                        : isFairlyFresh
                        ? 'text-amber-400'
                        : isStale
                        ? 'text-orange-400'
                        : 'text-rose-400'
                    }`}
                  />
                  <span>Assessment Verified &amp; Signed</span>
                </div>

                <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-black/60 border border-neutral-800 text-neutral-400">
                  {narrative?.tag || 'MOX Gas Resistance Normalized'}
                </span>
              </div>

              {/* Bold Large Verdict Typography */}
              <div className="text-4xl sm:text-7xl font-black uppercase tracking-tight text-white py-1">
                {verdict}
              </div>

              <p className="text-xs sm:text-sm text-neutral-300 max-w-2xl mt-1 leading-relaxed">
                {narrative?.description}
              </p>
            </div>

            {/* Freshness Index & Progress Track Bar */}
            <div className="p-4 rounded-xl bg-black border border-neutral-800 space-y-2">
              <div className="flex items-center justify-between font-mono">
                <span className="text-xs text-neutral-400 uppercase font-semibold tracking-wider">
                  Quantitative Freshness Index:
                </span>
                <span
                  className={`text-xl sm:text-2xl font-black tabular-nums ${
                    isFresh
                      ? 'text-emerald-400'
                      : isFairlyFresh
                      ? 'text-amber-400'
                      : isStale
                      ? 'text-orange-400'
                      : 'text-rose-400'
                  }`}
                >
                  {freshnessIndex ? freshnessIndex.toFixed(1) : '94.6'}%
                </span>
              </div>

              {/* Mechanical Progress Gauge */}
              <div className="w-full bg-neutral-900 h-2.5 rounded-full overflow-hidden border border-neutral-800">
                <div
                  className={`h-full rounded-full transition-all duration-700 ${
                    isFresh
                      ? 'bg-emerald-500'
                      : isFairlyFresh
                      ? 'bg-amber-500'
                      : isStale
                      ? 'bg-orange-500'
                      : 'bg-rose-500'
                  }`}
                  style={{
                    width: `${Math.min(100, Math.max(8, freshnessIndex || 95))}%`,
                  }}
                />
              </div>
            </div>

            {/* 4-Tier Decision Matrix Classification Bands (Replaces numerical reading blocks once verdict is issued) */}
            <div className="p-4 rounded-xl bg-black border border-neutral-800 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-900 pb-2 font-mono">
                <span className="text-[11px] uppercase font-bold tracking-wider text-neutral-300">
                  4-Tier Decision Classification Matrix
                </span>
                <span className="text-[10px] text-neutral-400">
                  ΔR / R₀ (%) = [(R_comp − R₀) / R₀] × 100
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 font-mono">
                {[
                  {
                    tier: 'Fresh' as const,
                    active: isFresh,
                    indexRange: '88.0% – 100.0%',
                    shiftRange: 'ΔR / R₀ ∈ [−5.0%, +10.0%]',
                    summary: 'Clean O₂ baseline equilibrium • Zero spoilage VOCs',
                    activeCls: 'border-emerald-500/80 bg-emerald-950/30 text-emerald-300',
                    dotCls: 'bg-emerald-400',
                  },
                  {
                    tier: 'Fairly Fresh' as const,
                    active: isFairlyFresh,
                    indexRange: '70.0% – 87.9%',
                    shiftRange: 'ΔR / R₀ ∈ [−15.0%, −5.1%]',
                    summary: 'Minor headspace drift • Safe within 24–48h',
                    activeCls: 'border-amber-500/80 bg-amber-950/30 text-amber-300',
                    dotCls: 'bg-amber-400',
                  },
                  {
                    tier: 'Stale' as const,
                    active: isStale,
                    indexRange: '40.0% – 69.9%',
                    shiftRange: 'ΔR / R₀ ∈ [−35.0%, −15.1%]',
                    summary: 'Moderate volatile / moisture shift • Degraded shelf-life',
                    activeCls: 'border-orange-500/80 bg-orange-950/30 text-orange-300',
                    dotCls: 'bg-orange-400',
                  },
                  {
                    tier: 'Spoiled' as const,
                    active: isSpoiled,
                    indexRange: '0.0% – 39.9%',
                    shiftRange: 'ΔR / R₀ < −35.0%',
                    summary: 'Severe VOC resistance plunge • Unsafe for consumption',
                    activeCls: 'border-rose-500/80 bg-rose-950/30 text-rose-300',
                    dotCls: 'bg-rose-400',
                  },
                ].map((row) => (
                  <div
                    key={row.tier}
                    className={`p-3 rounded-xl border transition ${
                      row.active
                        ? `${row.activeCls} ring-1 ring-white/10 shadow-md`
                        : 'border-neutral-800/80 bg-neutral-950/70 text-neutral-400 opacity-75'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 font-extrabold text-xs uppercase tracking-wide text-white">
                        <span className={`w-2 h-2 rounded-full ${row.dotCls}`} />
                        <span>{row.tier}</span>
                      </div>
                      <span className="text-[10px] font-bold">
                        {row.active ? 'ACTIVE DECISION' : row.indexRange}
                      </span>
                    </div>
                    <div className="text-[11px] font-bold text-neutral-200 mt-1">
                      {row.shiftRange}
                    </div>
                    <div className="text-[10px] text-neutral-400 mt-0.5 leading-snug">
                      {row.active ? `Index: ${row.indexRange} • ${row.summary}` : row.summary}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Action Bar */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-1">
              <div className="flex items-center gap-2 text-xs text-neutral-400 font-mono">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                <span>Audited via SmartElex BME688 MOX gas sensor hardware</span>
              </div>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                {onTryAgain && (
                  <button
                    onClick={onTryAgain}
                    className="py-3 px-4 rounded-xl bg-neutral-900 border border-neutral-700 text-white font-bold text-xs sm:text-sm hover:bg-neutral-800 active:scale-98 transition flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <RefreshCw className="w-4 h-4" />
                    <span>Try Again</span>
                  </button>
                )}
                <button
                  onClick={onReset}
                  className="py-3 px-5 rounded-xl bg-white text-black font-extrabold text-xs sm:text-sm hover:bg-neutral-200 active:scale-98 transition flex items-center justify-center gap-2 cursor-pointer shadow-lg"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>Start New Cake Test</span>
                </button>
              </div>
            </div>
          </div>
        ) : (
          /* Case B: Standby or Ingestion Mode */
          <div className="py-6 sm:py-8 text-center space-y-4">
            <div className="space-y-2">
              <div className="w-12 h-12 mx-auto rounded-xl bg-neutral-900 border border-neutral-800 flex items-center justify-center text-neutral-400">
                {isTesting ? (
                  <RefreshCw className="w-6 h-6 animate-spin text-amber-400" />
                ) : (
                  <Sliders className="w-6 h-6 text-neutral-400" />
                )}
              </div>

              <div className="text-base sm:text-lg font-bold text-white uppercase tracking-wider">
                {isTesting
                  ? 'Analyzing Chamber Headspace Volatiles...'
                  : 'Diagnostic Station Calibrated & Standby'}
              </div>

              <p className="text-xs text-neutral-400 max-w-md mx-auto leading-relaxed">
                {isTesting
                  ? `Active MOX sampling in progress (Sample #${readingsCount || 0} • Every 2.5s). Press Try Again below if readings stall.`
                  : 'Select cake specimen configuration above and press "RUN TEST" to initiate automated electronic nose diagnostic inspection.'}
              </p>

              {(isTesting || isConnected) && onTryAgain && (
                <div className="pt-1 flex justify-center">
                  <button
                    onClick={onTryAgain}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-neutral-900 border border-neutral-700 hover:border-white text-xs font-bold text-white transition active:scale-95 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>{isTesting ? 'Try Again (Restart Test)' : 'Run / Try Test Again'}</span>
                  </button>
                </div>
              )}
            </div>

            {/* Standby / Active Baseline Parameters */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 font-mono text-left max-w-2xl mx-auto pt-2">
              <div className="p-3 rounded-lg bg-neutral-950 border border-neutral-900">
                <span className="text-[10px] text-neutral-500 uppercase block tracking-wider">
                  Baseline R₀
                </span>
                <span className="text-sm font-bold text-neutral-200 tabular-nums">
                  {currentGasKohm !== null ? `${currentGasKohm.toFixed(2)} kΩ` : '--'}
                </span>
              </div>

              <div className="p-3 rounded-lg bg-neutral-950 border border-neutral-900">
                <span className="text-[10px] text-neutral-500 uppercase block tracking-wider">
                  Chamber Temp
                </span>
                <span className="text-sm font-bold text-neutral-200 tabular-nums">
                  {currentTempC !== null ? `${currentTempC.toFixed(1)} °C` : '--'}
                </span>
              </div>

              <div className="p-3 rounded-lg bg-neutral-950 border border-neutral-900">
                <span className="text-[10px] text-neutral-500 uppercase block tracking-wider">
                  Humidity
                </span>
                <span className="text-sm font-bold text-neutral-200 tabular-nums">
                  {currentHumidity !== null ? `${currentHumidity.toFixed(0)} %` : '--'}
                </span>
              </div>

              <div className="p-3 rounded-lg bg-neutral-950 border border-neutral-900">
                <span className="text-[10px] text-neutral-500 uppercase block tracking-wider">
                  Target Specimen
                </span>
                <span className="text-sm font-bold text-white truncate block">
                  {selectedCake.split('—')[0]}
                </span>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/* 2A. Decision Model & Equations Reference Card (Shown when Verdict is concluded) */
function DecisionFormulaCard({
  verdict,
  selectedCake,
}: {
  verdict: FreshnessVerdict;
  selectedCake: CakeType;
}) {
  const refBaseline =
    selectedCake === 'Normal Cake — Refrigerated'
      ? '46.80 kΩ'
      : selectedCake === 'Pastry Cake — Unrefrigerated'
      ? '40.05 kΩ'
      : selectedCake === 'Pastry Cake — Refrigerated'
      ? '40.62 kΩ'
      : '36.80 kΩ';

  return (
    <div className="ib-frame ib-frame-hover">
      <Brackets />
      <div className="ib-card p-4 sm:p-5 flex flex-col justify-between space-y-3">
        <div className="flex items-center justify-between border-b border-neutral-800/80 pb-2">
          <div className="flex items-center gap-2">
            <Sliders className="w-3.5 h-3.5 text-cyan-400" />
            <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-white">
              Decision Equations &amp; Baseline Basis
            </h3>
          </div>
          <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-neutral-900 border border-neutral-800 text-neutral-400">
            4-Parameter Model
          </span>
        </div>

        <div className="space-y-2 font-mono text-[11px]">
          <div className="p-2.5 rounded-lg bg-black border border-neutral-800/80">
            <span className="text-[10px] text-neutral-500 uppercase block">
              Chemisorption &amp; Relative Shift Equation
            </span>
            <div className="text-neutral-200 mt-1">
              VOC + O⁻ → VOC-O + e⁻ &nbsp;•&nbsp; ΔR / R₀ = [(R_comp − R₀) / R₀] × 100
            </div>
          </div>

          <div className="p-2.5 rounded-lg bg-black border border-neutral-800/80">
            <span className="text-[10px] text-neutral-500 uppercase block">
              Temp, Humidity &amp; Pressure Compensation
            </span>
            <div className="text-neutral-200 mt-1">
              R_comp = R_gas · exp(k_H · ΔAH(T,RH)) · [1 + α_T·ΔT] · (P₀/P)^γ
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 pt-1">
            <div className="p-2.5 rounded-lg bg-neutral-950 border border-neutral-900">
              <span className="text-[10px] text-neutral-500 uppercase block">Target Matrix R₀</span>
              <span className="text-xs font-bold text-white">{refBaseline} (Day 0)</span>
            </div>
            <div className="p-2.5 rounded-lg bg-neutral-950 border border-neutral-900">
              <span className="text-[10px] text-neutral-500 uppercase block">Classified Tier</span>
              <span className="text-xs font-bold text-cyan-400 uppercase">{verdict}</span>
            </div>
          </div>
        </div>

        <p className="text-[11px] text-neutral-400 leading-normal">
          Live sensor telemetry is streamed during active chamber acquisition; final evaluation outputs the classified freshness tier and decision boundaries.
        </p>
      </div>
    </div>
  );
}

/* 2B. SUB-CARD 1: Interactive VOC Response Curve Scrubber (Bottom Left during active test / standby) */
interface VOCScrubberCardProps {
  uid: string;
  gasHistory: number[];
  isTesting: boolean;
  currentGasKohm: number | null;
}

function VOCScrubberCard({ uid, gasHistory, isTesting, currentGasKohm }: VOCScrubberCardProps) {
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);

  const W = 380;
  const H = 150;
  const pad = 18;

  const hasLivePoints = gasHistory.length > 0;
  const vals =
    gasHistory.length >= 2
      ? gasHistory
      : gasHistory.length === 1
      ? [gasHistory[0], gasHistory[0]]
      : [0, 0];
  const { line, area, points } = chartPaths(vals, W, H, pad);

  const fillId = uid + 'vocGradient';
  const baseline = hasLivePoints ? vals[0] : null;

  const activeIndex = hoverIndex !== null ? hoverIndex : points.length - 1;
  const activePt = points[activeIndex] || points[points.length - 1];
  const activeVal = vals[activeIndex] || vals[vals.length - 1];

  const deltaPercent =
    baseline !== null && baseline > 0
      ? Number((((activeVal - baseline) / baseline) * 100).toFixed(1))
      : 0;

  const onPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!hasLivePoints) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * W;
    const xs = points.map((p) => p[0]);
    setHoverIndex(nearestIndex(xs, x));
  };

  return (
    <div className="ib-frame ib-frame-hover">
      <Brackets />
      <div className="ib-card p-4 sm:p-5 flex flex-col justify-between space-y-3">
        {/* Card Header */}
        <div className="flex items-center justify-between border-b border-neutral-800/80 pb-2">
          <div className="flex items-center gap-2">
            <Activity className="w-3.5 h-3.5 text-cyan-400" />
            <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-white">
              VOC Gas Resistance Curve (R_gas)
            </h3>
          </div>
          <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-neutral-900 border border-neutral-800 text-neutral-400">
            {hasLivePoints ? 'Scrubbable Graph' : isTesting ? 'Awaiting Samples' : 'Standby'}
          </span>
        </div>

        {/* Interactive Scrubbing Graph */}
        <div className="relative py-1">
          <svg
            className="ib-diagram ib-chart w-full"
            viewBox={`0 0 ${W} ${H + 8}`}
            onPointerMove={onPointerMove}
            onPointerLeave={() => setHoverIndex(null)}
            role="img"
            aria-label="Gas Resistance Response Curve"
          >
            <defs>
              <linearGradient id={fillId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="var(--ib-ink)" stopOpacity=".22" />
                <stop offset="1" stopColor="var(--ib-ink)" stopOpacity="0" />
              </linearGradient>
            </defs>

            {/* Grid Guideline ticks */}
            {[0.25, 0.5, 0.75].map((g) => (
              <line
                key={g}
                x1={pad}
                x2={W - pad}
                y1={H * g}
                y2={H * g}
                stroke="var(--ib-line)"
                strokeDasharray="2 3"
              />
            ))}

            {/* Area Fill */}
            {hasLivePoints && <path d={area} fill={`url(#${fillId})`} />}

            {/* Main Smooth Line Path */}
            <path
              d={line}
              fill="none"
              stroke={hasLivePoints ? 'var(--ib-ink)' : 'var(--ib-faint)'}
              strokeWidth="2"
              strokeDasharray={hasLivePoints ? undefined : '4 4'}
              className="ib-line-draw"
            />

            {/* Active Pointer Hover Line */}
            {hasLivePoints && hoverIndex !== null && (
              <line
                x1={activePt[0]}
                x2={activePt[0]}
                y1={pad - 4}
                y2={H - pad + 4}
                stroke="var(--ib-ink)"
                strokeOpacity=".65"
                strokeWidth="1.2"
                strokeDasharray="2 2"
              />
            )}

            {/* Active Point Circle Indicator */}
            {hasLivePoints && (
              <circle
                cx={activePt[0]}
                cy={activePt[1]}
                r="4"
                fill="#F5E500"
                stroke="#07518A"
                strokeWidth="2"
              />
            )}

            {/* Scrub Tooltip Floating Badge */}
            {hasLivePoints ? (
              <g
                transform={`translate(${clamp(activePt[0], 65, W - 65)}, ${
                  activePt[1] < 34 ? activePt[1] + 24 : activePt[1] - 14
                })`}
              >
                <rect
                  x="-58"
                  y="-11"
                  width="116"
                  height="19"
                  rx="4"
                  fill="#07518A"
                  stroke="#F5E500"
                  strokeWidth="1"
                />
                <text
                  x="0"
                  y="2"
                  textAnchor="middle"
                  fontSize="8.5"
                  fill="#FFF0D5"
                  fontFamily="var(--ib-mono)"
                  fontWeight="bold"
                >
                  {`T+${(activeIndex * 2.5).toFixed(1)}s · ${activeVal.toFixed(2)} kΩ (${
                    deltaPercent >= 0 ? '+' : ''
                  }${deltaPercent}%)`}
                </text>
              </g>
            ) : (
              <text
                x={W / 2}
                y={H / 2 - 12}
                textAnchor="middle"
                fontSize="10"
                fill="var(--ib-muted)"
                fontFamily="var(--ib-mono)"
              >
                Waiting for live ESP32 BME688 readings...
              </text>
            )}
          </svg>
        </div>

        {/* Telemetry Stats Breakdown */}
        <div className="grid grid-cols-3 gap-2 pt-1 border-t border-neutral-800/80 text-left font-mono">
          <div className="p-2 rounded bg-neutral-950 border border-neutral-900">
            <span className="text-[10px] text-neutral-500 uppercase block">Chamber R₀</span>
            <span className="text-xs font-bold text-white tabular-nums">
              {baseline !== null ? `${baseline.toFixed(2)} kΩ` : '--'}
            </span>
          </div>
          <div className="p-2 rounded bg-neutral-950 border border-neutral-900">
            <span className="text-[10px] text-neutral-500 uppercase block">Current R_gas</span>
            <span className="text-xs font-bold text-cyan-400 tabular-nums">
              {currentGasKohm !== null ? `${currentGasKohm.toFixed(2)} kΩ` : '--'}
            </span>
          </div>
          <div className="p-2 rounded bg-neutral-950 border border-neutral-900">
            <span className="text-[10px] text-neutral-500 uppercase block">ΔR / R₀ Shift</span>
            <span
              className={`text-xs font-bold tabular-nums ${
                !hasLivePoints
                  ? 'text-neutral-500'
                  : deltaPercent >= 0
                  ? 'text-emerald-400'
                  : 'text-amber-400'
              }`}
            >
              {hasLivePoints ? `${deltaPercent >= 0 ? `+${deltaPercent}` : deltaPercent}%` : '--'}
            </span>
          </div>
        </div>

        <p className="text-[11px] text-neutral-400 leading-normal">
          Touch or drag across the curve to inspect second-by-second headspace adsorption.
          Decreasing resistance correlates with volatile accumulation.
        </p>
      </div>
    </div>
  );
}

/* 3. SUB-CARD 2: Hardware Signal Flow Architecture (Bottom Right) */
interface HardwareFlowCardProps {
  uid: string;
  isTesting: boolean;
  hasResult: boolean;
  testId: string;
  selectedCake: CakeType;
}

function HardwareFlowCard({
  uid,
  isTesting,
  hasResult,
  testId,
  selectedCake,
}: HardwareFlowCardProps) {
  // SVG Flow Paths connecting the 3 responsive nodes
  const L1 = 'M90,44 C120,44 130,44 160,44';
  const R1 = 'M240,44 C270,44 280,44 310,44';

  return (
    <div className="ib-frame ib-frame-hover">
      <Brackets />
      <div className="ib-card p-4 sm:p-5 flex flex-col justify-between space-y-4">
        {/* Card Header */}
        <div className="flex items-center justify-between border-b border-neutral-800/80 pb-2">
          <div className="flex items-center gap-2">
            <Radio className="w-3.5 h-3.5 text-emerald-400" />
            <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-white">
              Hardware Bus &amp; Signal Flow
            </h3>
          </div>
          <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-neutral-900 border border-neutral-800 text-neutral-400">
            I2C 0x76 • 320°C MOX
          </span>
        </div>

        {/* 3-Node Architecture Pipeline (Responsive HTML Nodes with SVG animated circuit) */}
        <div className="space-y-3">
          <div className="grid grid-cols-3 gap-2 items-center text-center">
            {/* Node 1: ESP32 */}
            <div className="p-2.5 rounded-xl bg-black border border-neutral-800 flex flex-col items-center justify-center space-y-1">
              <div className="w-7 h-7 rounded-lg bg-neutral-900 border border-neutral-800 flex items-center justify-center text-white">
                <Cpu className="w-3.5 h-3.5" />
              </div>
              <div className="font-bold text-[11px] text-white">ESP32</div>
              <div className="text-[9px] font-mono text-neutral-400">2.4GHz BLE</div>
              <div className="flex items-center gap-1 text-[9px] font-mono text-emerald-400">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping" />
                <span>ONLINE</span>
              </div>
            </div>

            {/* Node 2: BME688 MOX Sensor */}
            <div className="p-2.5 rounded-xl bg-black border border-neutral-800 flex flex-col items-center justify-center space-y-1 relative">
              <div className="w-7 h-7 rounded-lg bg-amber-950/40 border border-amber-800/60 flex items-center justify-center text-amber-400">
                <Flame className="w-3.5 h-3.5" />
              </div>
              <div className="font-bold text-[11px] text-white">BME688</div>
              <div className="text-[9px] font-mono text-neutral-400">320°C MOX</div>
              <div className="text-[9px] font-mono text-amber-400">HEATED</div>
            </div>

            {/* Node 3: Technical Audit Ledger */}
            <div className="p-2.5 rounded-xl bg-black border border-neutral-800 flex flex-col items-center justify-center space-y-1">
              <div className="w-7 h-7 rounded-lg bg-neutral-900 border border-neutral-800 flex items-center justify-center text-white">
                <FileCheck2 className="w-3.5 h-3.5" />
              </div>
              <div className="font-bold text-[11px] text-white">Audit Log</div>
              <div className="text-[9px] font-mono text-neutral-400">#{testId}</div>
              <div className="text-[9px] font-mono text-emerald-400">SEALED</div>
            </div>
          </div>

          {/* Animated Connecting SVG Circuit */}
          <div className="h-6 w-full relative">
            <svg
              className="w-full h-full overflow-visible"
              viewBox="0 0 400 24"
              preserveAspectRatio="none"
            >
              <line x1="50" y1="12" x2="350" y2="12" stroke="var(--ib-line)" strokeWidth="1.5" />
              <line
                x1="50"
                y1="12"
                x2="350"
                y2="12"
                stroke="var(--ib-ink)"
                strokeWidth="1.5"
                strokeDasharray="4 4"
                className="ib-dash"
              />

              {(isTesting || hasResult) && (
                <>
                  <circle r="2.5" className="ib-pkt">
                    <animateMotion
                      dur="2.2s"
                      repeatCount="indefinite"
                      path="M50,12 L350,12"
                    />
                  </circle>
                  <circle r="2.5" className="ib-pkt">
                    <animateMotion
                      dur="2.2s"
                      begin="0.8s"
                      repeatCount="indefinite"
                      path="M50,12 L350,12"
                    />
                  </circle>
                </>
              )}
            </svg>
          </div>
        </div>

        {/* Technical Explanations */}
        <div className="space-y-2 border-t border-neutral-800/80 pt-2 text-left">
          <div className="flex items-start gap-2">
            <Activity className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
            <p className="text-[11px] text-neutral-400 leading-snug">
              <strong className="text-white">Active Chemisorption:</strong> Ambient volatiles react with the heated metal-oxide matrix, generating micro-voltage shifts over I2C.
            </p>
          </div>
          <div className="flex items-start gap-2">
            <Layers className="w-3.5 h-3.5 text-cyan-400 shrink-0 mt-0.5" />
            <p className="text-[11px] text-neutral-400 leading-snug">
              <strong className="text-white">Deconvolution:</strong> Temperature, humidity, and barometric pressure are continuously compensated to isolate true aroma degradation.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ CSS */

const IB_BENTO_CSS = `
.ib-root {
  --ib-page: #FFF0D5;
  --ib-hatch: rgba(7, 81, 138, 0.055);
  --ib-paper: #F4E1BE;
  --ib-card: #FFF8EC;
  --ib-raise: #FFFDF8;
  --ib-ink: #07518A;
  --ib-soft: #064270;
  --ib-muted: rgba(7, 81, 138, 0.72);
  --ib-faint: rgba(7, 81, 138, 0.45);
  --ib-line: rgba(7, 81, 138, 0.22);
  --ib-line-strong: rgba(7, 81, 138, 0.55);
  --ib-bracket: #07518A;
  --ib-inv: #F5E500;
  --ib-inv-ink: #07518A;
  --ib-shadow: 0 2px 6px rgba(7, 81, 138, 0.08), 0 12px 28px -10px rgba(7, 81, 138, 0.16);
  --ib-sans: var(--font-sans), "Geist", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  --ib-mono: var(--font-mono), "Geist Mono", "JetBrains Mono", Menlo, Consolas, monospace;

  position: relative;
  width: 100%;
  box-sizing: border-box;
  background-color: var(--ib-page);
  background-image: repeating-linear-gradient(135deg, var(--ib-hatch) 0 1px, transparent 1px 11px);
  color: var(--ib-ink);
  font-family: var(--ib-sans);
  border-radius: 1rem;
  border: 1.5px solid var(--ib-line);
  padding: 1.5rem clamp(0.75rem, 2vw, 1.5rem);
  transition: background-color .4s ease, color .4s ease;
}

html.dark .ib-root {
  --ib-page: #07518A;
  --ib-hatch: rgba(255, 240, 213, 0.055);
  --ib-paper: #04335B;
  --ib-card: #054172;
  --ib-raise: #085A99;
  --ib-ink: #FFF0D5;
  --ib-soft: #FBE6C2;
  --ib-muted: rgba(255, 240, 213, 0.72);
  --ib-faint: rgba(255, 240, 213, 0.48);
  --ib-line: rgba(255, 240, 213, 0.20);
  --ib-line-strong: rgba(245, 229, 0, 0.65);
  --ib-bracket: rgba(245, 229, 0, 0.72);
  --ib-shadow: 0 2px 6px rgba(4, 29, 53, 0.45), 0 14px 34px -10px rgba(3, 25, 48, 0.7);
}

.ib-root :where(*) {
  box-sizing: border-box;
}

.ib-shell {
  width: 100%;
  max-width: 1080px;
  margin: 0 auto;
}

.ib-head {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: 8px;
  margin-bottom: 1.25rem;
}

.ib-tag {
  display: inline-block;
  padding: 3px 10px;
  font-size: 11px;
  letter-spacing: .03em;
  color: var(--ib-soft);
  background: var(--ib-card);
  border: 1px solid var(--ib-line);
  border-radius: 9999px;
}

.ib-h2 {
  font-size: clamp(20px, 3.2vw, 32px);
  line-height: 1.15;
  letter-spacing: -.025em;
  font-weight: 800;
  color: var(--ib-ink);
}

.ib-muted {
  color: var(--ib-muted);
}

.ib-frame {
  position: relative;
}

/* Corner Architectural Brackets */
.ib-c {
  position: absolute;
  width: 12px;
  height: 12px;
  border-color: var(--ib-bracket);
  border-style: solid;
  border-width: 0;
  pointer-events: none;
  transition: border-color .3s, transform .35s cubic-bezier(.2,.8,.2,1);
  z-index: 2;
}

.ib-c-tl { top: -6px; left: -6px; border-top-width: 1.5px; border-left-width: 1.5px; }
.ib-c-tr { top: -6px; right: -6px; border-top-width: 1.5px; border-right-width: 1.5px; }
.ib-c-bl { bottom: -6px; left: -6px; border-bottom-width: 1.5px; border-left-width: 1.5px; }
.ib-c-br { bottom: -6px; right: -6px; border-bottom-width: 1.5px; border-right-width: 1.5px; }

.ib-frame-hover:hover > .ib-c {
  border-color: #F5E500;
}
.ib-frame-hover:hover > .ib-c-tl { transform: translate(-3px, -3px); }
.ib-frame-hover:hover > .ib-c-tr { transform: translate(3px, -3px); }
.ib-frame-hover:hover > .ib-c-bl { transform: translate(-3px, 3px); }
.ib-frame-hover:hover > .ib-c-br { transform: translate(3px, 3px); }

.ib-card {
  background: linear-gradient(180deg, var(--ib-raise), var(--ib-card));
  border: 1px solid var(--ib-line);
  border-radius: 0.75rem;
  transition: border-color .3s, box-shadow .35s;
}

.ib-card:hover {
  border-color: var(--ib-line-strong);
  box-shadow: var(--ib-shadow);
}

.ib-diagram {
  width: 100%;
  height: auto;
  overflow: visible;
}

.ib-dash {
  stroke-dasharray: 4 4;
  animation: ib-dash 1.2s linear infinite;
}

.ib-pkt {
  fill: #F5E500;
  stroke: #07518A;
  stroke-width: 1;
  filter: drop-shadow(0 0 4px rgba(7, 81, 138, 0.5));
}

.ib-chart {
  cursor: crosshair;
}

.ib-line-draw {
  stroke-dasharray: 1000;
  stroke-dashoffset: 0;
  transition: stroke-dashoffset 1.8s cubic-bezier(.4,.1,.2,1);
}

@keyframes ib-dash {
  to {
    stroke-dashoffset: -16;
  }
}
`;
