/** Multi-run comparison table and horizontal CSV (one row per scenario). */

import type { DesParams } from "./des/engine";
import type { CostBreakdown, CostRates } from "./cost";
import type { AveragedRun, SeedMode } from "./des/replicate";

export type CompareRunRow = {
  id: string;
  name: string;
  savedAt: string;
  seedMode: SeedMode;
  seedStart: number;
  replications: number;
  params: DesParams;
  rates: CostRates;
  th: number;
  ct: number;
  wip: number;
  fillRate: number;
  simTime: number;
  avgPanelOnHand: number;
  utilBot: number;
  bottleneck: "column" | "beam" | "panel";
  cost: CostBreakdown;
};

export const COMPARE_CSV_COLUMNS = [
  "nama_skenario",
  "mode_seed",
  "jumlah_replikasi",
  "seed_awal",
  "m_kolom",
  "m_balok",
  "m_panel",
  "m_tangga",
  "te_kolom",
  "te_balok",
  "te_panel",
  "te_tangga",
  "ca",
  "ce",
  "conwip",
  "S",
  "L_panel",
  "mode_rilis",
  "T_target",
  "c_cap_kolom",
  "c_cap_balok",
  "c_cap_panel",
  "c_cap_tangga",
  "c_wip",
  "c_hold",
  "c_oh",
  "c_late",
  "TH",
  "CT",
  "WIP",
  "FR",
  "T",
  "on_hand_rata",
  "util_bottleneck",
  "stasiun_bottleneck",
  "C_cap",
  "C_inv",
  "C_time",
  "C_total",
  "satuan_biaya",
] as const;

export function makeCompareRow(opts: {
  name: string;
  run: AveragedRun;
  rates: CostRates;
  cost: CostBreakdown;
  id?: string;
  savedAt?: string;
}): CompareRunRow {
  return {
    id: opts.id ?? `run-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    name: opts.name.trim() || "Skenario",
    savedAt: opts.savedAt ?? new Date().toISOString(),
    seedMode: opts.run.seedMode,
    seedStart: opts.run.seedStart,
    replications: opts.run.replications,
    params: { ...opts.run.params },
    rates: { ...opts.rates },
    th: opts.run.th,
    ct: opts.run.ct,
    wip: opts.run.wip,
    fillRate: opts.run.fillRate,
    simTime: opts.run.simTime,
    avgPanelOnHand: opts.run.avgPanelOnHand,
    utilBot: opts.run.utilBot,
    bottleneck: opts.run.bottleneck,
    cost: { ...opts.cost },
  };
}

function csvCell(value: string | number): string {
  const s = typeof value === "number" ? formatCsvNumber(value) : String(value);
  if (/[",\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

function formatCsvNumber(n: number): string {
  if (!Number.isFinite(n)) return "";
  return String(Number(n.toFixed(6)));
}

export function compareRowsToHorizontalCsv(rows: CompareRunRow[]): string {
  const lines = [COMPARE_CSV_COLUMNS.join(",")];
  for (const row of rows) {
    const p = row.params;
    const r = row.rates;
    const cells: (string | number)[] = [
      row.name,
      row.seedMode === "multi" ? "multi" : "single",
      row.replications,
      row.seedStart,
      p.mColumn,
      p.mBeam,
      p.mPanel,
      p.mStair,
      p.teColumn,
      p.teBeam,
      p.tePanel,
      p.teStair,
      p.ca,
      p.ce,
      p.conwip,
      p.panelBufferInitial,
      p.panelLeadTime,
      p.releaseMode,
      r.tTarget,
      r.cCapColumn,
      r.cCapBeam,
      r.cCapPanel,
      r.cCapStair,
      r.cWip,
      r.cHold,
      r.cOh,
      r.cLate,
      row.th,
      row.ct,
      row.wip,
      row.fillRate,
      row.simTime,
      row.avgPanelOnHand,
      row.utilBot,
      row.bottleneck,
      row.cost.cCap,
      row.cost.cInv,
      row.cost.cTime,
      row.cost.cTotal,
      "Rp jt",
    ];
    lines.push(cells.map(csvCell).join(","));
  }
  return lines.join("\n");
}

export function parseCompareRows(raw: unknown): CompareRunRow[] {
  if (!Array.isArray(raw)) return [];
  const out: CompareRunRow[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const row = item as Partial<CompareRunRow>;
    if (typeof row.id !== "string" || typeof row.name !== "string") continue;
    if (!row.params || !row.rates || !row.cost) continue;
    out.push(row as CompareRunRow);
  }
  return out;
}
