/**
 * Total Production Cost — tiga penyangga Operations Science.
 * Satuan: juta Rupiah (Rp jt). Tarif adalah ASUMSI model yang dapat diubah pengguna.
 *
 * C_cap  = Σ_i (m_i × c_cap,i × T)
 * C_inv  = (WIP_rata × c_wip + Ī_on-hand × c_hold) × T
 * C_time = c_oh × T + c_late × max(0, T − T_target)
 * C_total = C_cap + C_inv + C_time
 */

import type { DesMetrics, DesParams, ResourceId } from "./des/engine";

export type CostRates = {
  cCapColumn: number;
  cCapBeam: number;
  cCapPanel: number;
  cCapStair: number;
  cWip: number;
  cHold: number;
  cOh: number;
  cLate: number;
  tTarget: number;
};

/**
 * Nilai bawaan ASUMSI (Rp jt), dikalibrasi agar sapuan S, CONWIP, dan m panel
 * pada skenario Dasar (rata-rata 20 seed mulai 42) membentuk kurva U.
 * Bukan tarif proyek nyata.
 */
export const DEFAULT_COST_RATES: CostRates = {
  cCapColumn: 1.2,
  cCapBeam: 0.9,
  cCapPanel: 0.28,
  cCapStair: 0.55,
  cWip: 1.1,
  cHold: 1.8,
  cOh: 2.4,
  cLate: 14,
  tTarget: 35,
};

export type CostBreakdown = {
  cCap: number;
  cInv: number;
  cTime: number;
  cTotal: number;
  lateDays: number;
  unit: "Rp jt";
};

export type CostInputs = {
  params: DesParams;
  simTime: number;
  avgWip: number;
  avgPanelOnHand: number;
};

export function cloneCostRates(rates: CostRates = DEFAULT_COST_RATES): CostRates {
  return { ...rates };
}

export function sanitizeCostRates(raw: Partial<CostRates> | null | undefined): CostRates {
  const base = cloneCostRates();
  if (!raw || typeof raw !== "object") return base;
  const num = (v: unknown, fallback: number, min = 0) => {
    const n = typeof v === "number" ? v : Number(v);
    if (!Number.isFinite(n)) return fallback;
    return Math.max(min, n);
  };
  return {
    cCapColumn: num(raw.cCapColumn, base.cCapColumn),
    cCapBeam: num(raw.cCapBeam, base.cCapBeam),
    cCapPanel: num(raw.cCapPanel, base.cCapPanel),
    cCapStair: num(raw.cCapStair, base.cCapStair),
    cWip: num(raw.cWip, base.cWip),
    cHold: num(raw.cHold, base.cHold),
    cOh: num(raw.cOh, base.cOh),
    cLate: num(raw.cLate, base.cLate),
    tTarget: num(raw.tTarget, base.tTarget, 0.1),
  };
}

export function capacityRateSum(params: DesParams, rates: CostRates): number {
  return (
    params.mColumn * rates.cCapColumn +
    params.mBeam * rates.cCapBeam +
    params.mPanel * rates.cCapPanel +
    params.mStair * rates.cCapStair
  );
}

/** Compute the three cost buffers from a finished (or averaged) DES point. */
export function computeProductionCost(input: CostInputs, rates: CostRates): CostBreakdown {
  const T = Math.max(0, input.simTime);
  const cCap = capacityRateSum(input.params, rates) * T;
  const cInv = (Math.max(0, input.avgWip) * rates.cWip + Math.max(0, input.avgPanelOnHand) * rates.cHold) * T;
  const lateDays = Math.max(0, T - rates.tTarget);
  const cTime = rates.cOh * T + rates.cLate * lateDays;
  return {
    cCap,
    cInv,
    cTime,
    cTotal: cCap + cInv + cTime,
    lateDays,
    unit: "Rp jt",
  };
}

export function costFromMetrics(
  params: DesParams,
  metrics: Pick<DesMetrics, "simTime" | "avgWip" | "avgPanelOnHand">,
  rates: CostRates,
): CostBreakdown {
  return computeProductionCost(
    {
      params,
      simTime: metrics.simTime,
      avgWip: metrics.avgWip,
      avgPanelOnHand: metrics.avgPanelOnHand,
    },
    rates,
  );
}

export function bottleneckResource(
  metrics: Pick<DesMetrics, "utilColumn" | "utilBeam" | "utilPanel">,
): Exclude<ResourceId, "stair"> {
  const rows: [Exclude<ResourceId, "stair">, number][] = [
    ["column", metrics.utilColumn],
    ["beam", metrics.utilBeam],
    ["panel", metrics.utilPanel],
  ];
  rows.sort((a, b) => b[1] - a[1]);
  return rows[0][0];
}

export function bottleneckUtil(
  metrics: Pick<DesMetrics, "utilColumn" | "utilBeam" | "utilPanel">,
): number {
  const id = bottleneckResource(metrics);
  if (id === "column") return metrics.utilColumn;
  if (id === "beam") return metrics.utilBeam;
  return metrics.utilPanel;
}

export const COST_COLORS = {
  cap: "#2563eb",
  inv: "#0f766e",
  time: "#c2410c",
  total: "#111111",
} as const;

export function formatRpJt(n: number, digits = 1): string {
  if (!Number.isFinite(n)) return "—";
  const abs = Math.abs(n);
  const frac = abs >= 100 ? 0 : abs >= 10 ? 1 : digits;
  return n.toLocaleString("id-ID", {
    minimumFractionDigits: frac,
    maximumFractionDigits: frac,
  });
}

/** Integer Rp jt ticks: 0, 250, 500, 750, 1.000, 1.250, 1.500. */
export function formatRpJtTick(n: number): string {
  if (!Number.isFinite(n)) return "—";
  return Math.round(n).toLocaleString("id-ID");
}
