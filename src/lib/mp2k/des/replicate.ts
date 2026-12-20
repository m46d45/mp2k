/** Deterministic multi-seed DES averages for classroom and paper sweeps. */

import { DesEngine, type DesMetrics, type DesParams } from "./engine";
import { bottleneckResource, bottleneckUtil } from "../cost";

export const DEFAULT_REPLICATIONS = 20;
export const MIN_REPLICATIONS = 10;
export const MAX_REPLICATIONS = 30;

export type SeedMode = "single" | "multi";

export type AveragedRun = {
  seedMode: SeedMode;
  seedStart: number;
  replications: number;
  params: DesParams;
  th: number;
  ct: number;
  wip: number;
  fillRate: number;
  simTime: number;
  avgPanelOnHand: number;
  utilBot: number;
  bottleneck: "column" | "beam" | "panel";
  utilColumn: number;
  utilBeam: number;
  utilPanel: number;
  completed: number;
};

export function clampReplications(n: number): number {
  if (!Number.isFinite(n)) return DEFAULT_REPLICATIONS;
  return Math.min(MAX_REPLICATIONS, Math.max(MIN_REPLICATIONS, Math.round(n)));
}

export function runDesOnce(params: DesParams): DesMetrics {
  const eng = new DesEngine({ ...params });
  eng.run(8000);
  return eng.metrics();
}

function fromMetrics(params: DesParams, m: DesMetrics, seedMode: SeedMode, replications: number): AveragedRun {
  return {
    seedMode,
    seedStart: params.seed,
    replications,
    params: { ...params },
    th: m.th,
    ct: m.avgCt,
    wip: m.avgWip,
    fillRate: m.fillRate,
    simTime: m.simTime,
    avgPanelOnHand: m.avgPanelOnHand,
    utilBot: bottleneckUtil(m),
    bottleneck: bottleneckResource(m),
    utilColumn: m.utilColumn,
    utilBeam: m.utilBeam,
    utilPanel: m.utilPanel,
    completed: m.completed,
  };
}

/** Average `replications` sequential seeds starting at `params.seed`. */
export function runReplicated(params: DesParams, replications: number): AveragedRun {
  const n = Math.max(1, Math.round(replications));
  if (n === 1) {
    return fromMetrics(params, runDesOnce(params), "single", 1);
  }
  const acc = {
    th: 0,
    ct: 0,
    wip: 0,
    fillRate: 0,
    simTime: 0,
    avgPanelOnHand: 0,
    utilColumn: 0,
    utilBeam: 0,
    utilPanel: 0,
    completed: 0,
  };
  for (let i = 0; i < n; i++) {
    const m = runDesOnce({ ...params, seed: params.seed + i });
    acc.th += m.th;
    acc.ct += m.avgCt;
    acc.wip += m.avgWip;
    acc.fillRate += m.fillRate;
    acc.simTime += m.simTime;
    acc.avgPanelOnHand += m.avgPanelOnHand;
    acc.utilColumn += m.utilColumn;
    acc.utilBeam += m.utilBeam;
    acc.utilPanel += m.utilPanel;
    acc.completed += m.completed;
  }
  const mean: DesMetrics = {
    simTime: acc.simTime / n,
    eventsProcessed: 0,
    completed: acc.completed / n,
    totalJobs: 122,
    wip: 0,
    avgWip: acc.wip / n,
    th: acc.th / n,
    avgCt: acc.ct / n,
    utilColumn: acc.utilColumn / n,
    utilBeam: acc.utilBeam / n,
    utilPanel: acc.utilPanel / n,
    utilStair: 0,
    panelOrders: 0,
    panelArrivals: 0,
    panelStockouts: 0,
    panelDemands: 0,
    fillRate: acc.fillRate / n,
    busyTime: { column: 0, beam: 0, panel: 0, stair: 0 },
    avgCtByResource: { column: 0, beam: 0, panel: 0, stair: 0 },
    avgStationCtByResource: { column: 0, beam: 0, panel: 0, stair: 0 },
    thByResource: { column: 0, beam: 0, panel: 0, stair: 0 },
    completedByResource: { column: 0, beam: 0, panel: 0, stair: 0 },
    avgPanelOnHand: acc.avgPanelOnHand / n,
    maxWip: 0,
    avgPanelStockWait: 0,
  };
  return fromMetrics(params, mean, "multi", n);
}

export function averagedFromSingle(params: DesParams, metrics: DesMetrics): AveragedRun {
  return fromMetrics(params, metrics, "single", 1);
}
