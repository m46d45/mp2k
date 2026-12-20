/**
 * Expected DES metric ranges for classroom answer keys + regression checks.
 * Measured with seed 42, Run maxEvents=8000, after precedence, inventory logging,
 * and the Control preset split (docs/spesifikasi-analitik-preset-v1-2026-12-20.md).
 * Bands sit about ±12% around that deterministic point.
 */

import { DesEngine, type DesMetrics, type DesParams } from "./engine";
import { DES_PRESETS, type DesPresetId } from "./presets";

export type MetricRange = {
  th: [number, number];
  ct: [number, number];
  wip: [number, number];
  fr: [number, number];
  /** sim time days */
  T: [number, number];
  note: string;
};

/** Seed-42 snapshot ranges (about ±12% around the measured point). */
export const PRESET_EXPECTED: Record<DesPresetId, MetricRange> = {
  dasar: {
    th: [3.1, 3.95],
    ct: [0.46, 0.58],
    wip: [1.6, 2.05],
    fr: [0.32, 0.41],
    T: [30.5, 39],
    note: "Acuan paced. Panel menunggu balok zona. Little Δ ≈ 0. FR sekitar 36% vs teori ≈ 39%.",
  },
  var_tinggi: {
    th: [3.2, 4.1],
    ct: [0.7, 0.9],
    wip: [2.55, 3.25],
    fr: [0.46, 0.6],
    T: [29.5, 38],
    note: "ca/ce naik → CT dan WIP naik vs Dasar. FR satu seed bisa naik; itu realisasi, bukan hukum.",
  },
  inv_ketat: {
    th: [1.3, 1.75],
    ct: [0.43, 0.56],
    wip: [0.66, 0.86],
    fr: [0.04, 0.14],
    T: [70, 90],
    note: "Hanya S: 4 → 1. FR dan T bergerak; CT sistem hampir tetap karena tunggu stok di luar garis.",
  },
  cap_longgar: {
    th: [3.5, 4.45],
    ct: [0.26, 0.34],
    wip: [1.03, 1.32],
    fr: [0.16, 0.22],
    T: [27, 34.5],
    note: "m naik / te turun → CT turun. λ panel ditawarkan naik sehingga FR bisa turun pada S tetap.",
  },
  wip_bebas: {
    th: [3.65, 4.65],
    ct: [1.02, 1.32],
    wip: [4.25, 5.45],
    fr: [0.04, 0.14],
    T: [25.5, 33],
    note: "Rilis push + CONWIP 40. WIP dan CT naik jelas vs Dasar; jejak WIP melewati plafon alami Dasar.",
  },
  conwip_ketat: {
    th: [3.1, 4.0],
    ct: [0.41, 0.53],
    wip: [1.46, 1.87],
    fr: [0.28, 0.36],
    T: [30, 39],
    note: "CONWIP=4 mengikat: jejak WIP ≤ 4. Bandingkan puncak WIP dengan Dasar, bukan W0 demo = 8.",
  },
};

export type VerifyOk = { id: DesPresetId; ok: true; metrics: DesMetrics };
export type VerifyFail = {
  id: DesPresetId;
  ok: false;
  metrics: DesMetrics;
  failures: string[];
};
export type VerifyResult = VerifyOk | VerifyFail;

function inRange(v: number, [lo, hi]: [number, number]): boolean {
  return Number.isFinite(v) && v >= lo && v <= hi;
}

export function checkMetricsAgainstRange(
  id: DesPresetId,
  m: DesMetrics,
): VerifyResult {
  const r = PRESET_EXPECTED[id];
  const failures: string[] = [];
  if (!inRange(m.th, r.th)) failures.push(`th=${m.th.toFixed(3)} not in [${r.th}]`);
  if (!inRange(m.avgCt, r.ct)) failures.push(`ct=${m.avgCt.toFixed(3)} not in [${r.ct}]`);
  if (!inRange(m.avgWip, r.wip)) failures.push(`wip=${m.avgWip.toFixed(3)} not in [${r.wip}]`);
  if (!inRange(m.fillRate, r.fr)) failures.push(`fr=${m.fillRate.toFixed(3)} not in [${r.fr}]`);
  if (!inRange(m.simTime, r.T)) failures.push(`T=${m.simTime.toFixed(3)} not in [${r.T}]`);
  if (m.completed < 100) failures.push(`completed=${m.completed} (expected ~122)`);
  if (failures.length) return { id, ok: false, metrics: m, failures };
  return { id, ok: true, metrics: m };
}

export function runPresetOnce(params: DesParams): DesMetrics {
  const eng = new DesEngine({ ...params });
  eng.run(8000);
  return eng.metrics();
}

/** Run all guided presets; returns failures for CI / instructor check. */
export function verifyAllPresets(): VerifyResult[] {
  return DES_PRESETS.map((p) => {
    const m = runPresetOnce(p.params);
    return checkMetricsAgainstRange(p.id, m);
  });
}
