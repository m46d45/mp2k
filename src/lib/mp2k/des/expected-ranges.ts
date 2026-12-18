/**
 * Expected DES metric ranges for classroom answer keys + regression checks.
 * Measured with seed 42, Run maxEvents=8000, after the flow-time / base-stock fix
 * (docs/spesifikasi-metrik-des-v1-2026-12-18.md).
 * Bands sit about ±12% around that deterministic point — wide enough for discussion,
 * tight enough that a return to process-time-only CT or polled fill rate fails.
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
    th: [3.2, 4.2],
    ct: [0.38, 0.52],
    wip: [1.35, 2.0],
    fr: [0.3, 0.44],
    T: [29, 38],
    note: "Acuan. CT = antrian kru + proses. Little Δ ≈ 0. Kingman stasiun panel dekat (± beberapa persen). FR base-stock sekitar 30–40%.",
  },
  var_tinggi: {
    th: [3.1, 4.1],
    ct: [0.6, 0.85],
    wip: [2.15, 3.05],
    fr: [0.4, 0.58],
    T: [29, 40],
    note: "ca/ce naik → komponen antrian CT membengkak (bukan linier). CT sistem jelas di atas Dasar. Δ Kingman stasiun tetap orde 10%.",
  },
  inv_ketat: {
    th: [0.8, 1.25],
    ct: [0.4, 0.58],
    wip: [0.35, 0.65],
    fr: [0, 0.08],
    T: [100, 150],
    note: "S=1 dan L=5: hampir setiap panel stockout, T memanjang, TH jatuh. FR teori juga rendah; sisa Δ relatif besar karena proyek tidak mencapai keadaan tunak.",
  },
  cap_longgar: {
    th: [3.55, 4.7],
    ct: [0.22, 0.32],
    wip: [0.9, 1.35],
    fr: [0.12, 0.24],
    T: [25, 35],
    note: "m naik / te turun → CT sistem turun vs Dasar, antrian kru hampir hilang. λ panel ditawarkan naik sehingga FR base-stock turun.",
  },
  wip_bebas: {
    th: [3.2, 4.2],
    ct: [0.38, 0.52],
    wip: [1.35, 2.0],
    fr: [0.3, 0.44],
    T: [29, 38],
    note: "CONWIP=40 di atas WIP alami (seed 42 sama dengan Dasar). Plafon Control tidak mengikat.",
  },
  conwip_ketat: {
    th: [2.7, 3.65],
    ct: [0.33, 0.47],
    wip: [1.05, 1.55],
    fr: [0.33, 0.5],
    T: [33, 45],
    note: "CONWIP=4 mengikat: jejak WIP ≤ 4, TH turun vs Dasar, CT mendekat ke waktu proses (sistem lapar).",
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
