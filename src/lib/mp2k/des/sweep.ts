/** Multi-seed lever sweeps for Total Production Cost trade-off curves. */

import type { DesParams } from "./engine";
import {
  costFromMetrics,
  type CostBreakdown,
  type CostRates,
  bottleneckResource,
} from "../cost";
import { runDesOnce, runReplicated, type AveragedRun } from "./replicate";

export type SweepLever = "S" | "conwip" | "m";

export type SweepPoint = {
  x: number;
  label: string;
  run: AveragedRun;
  cost: CostBreakdown;
};

export type SweepResult = {
  lever: SweepLever;
  leverLabel: string;
  bottleneck: "column" | "beam" | "panel";
  points: SweepPoint[];
  minIndex: number;
  replications: number;
  seedStart: number;
};

export const SWEEP_S_VALUES = [0, 1, 2, 3, 4, 5, 6, 8, 10, 12, 16, 20];
export const SWEEP_CONWIP_VALUES = [1, 2, 3, 4, 5, 6, 8, 10, 12];

export function sweepValuesFor(lever: SweepLever, bottleneck: "column" | "beam" | "panel"): number[] {
  if (lever === "S") return [...SWEEP_S_VALUES];
  if (lever === "conwip") return [...SWEEP_CONWIP_VALUES];
  if (bottleneck === "panel") return [1, 2, 3, 4];
  return [1, 2, 3, 4, 5, 6];
}

export function applySweepLever(
  base: DesParams,
  lever: SweepLever,
  value: number,
  bottleneck: "column" | "beam" | "panel",
): DesParams {
  if (lever === "S") return { ...base, panelBufferInitial: value };
  if (lever === "conwip") return { ...base, conwip: value };
  if (bottleneck === "column") return { ...base, mColumn: value };
  if (bottleneck === "beam") return { ...base, mBeam: value };
  return { ...base, mPanel: value };
}

export function leverLabel(lever: SweepLever, bottleneck: "column" | "beam" | "panel"): string {
  if (lever === "S") return "Stok target S";
  if (lever === "conwip") return "Batas CONWIP";
  const station = bottleneck === "column" ? "kolom" : bottleneck === "beam" ? "balok" : "panel";
  return `Kapasitas m ${station}`;
}

export function detectBottleneck(params: DesParams): "column" | "beam" | "panel" {
  return bottleneckResource(runDesOnce(params));
}

export function runCostSweep(opts: {
  base: DesParams;
  rates: CostRates;
  lever: SweepLever;
  replications: number;
  bottleneck?: "column" | "beam" | "panel";
}): SweepResult {
  const bottleneck = opts.bottleneck ?? detectBottleneck(opts.base);
  const values = sweepValuesFor(opts.lever, bottleneck);
  const points: SweepPoint[] = values.map((x) => {
    const params = applySweepLever(opts.base, opts.lever, x, bottleneck);
    const run = runReplicated(params, opts.replications);
    const cost = costFromMetrics(
      params,
      { simTime: run.simTime, avgWip: run.wip, avgPanelOnHand: run.avgPanelOnHand },
      opts.rates,
    );
    return { x, label: String(x), run, cost };
  });
  let minIndex = 0;
  for (let i = 1; i < points.length; i++) {
    if (points[i].cost.cTotal < points[minIndex].cost.cTotal) minIndex = i;
  }
  return {
    lever: opts.lever,
    leverLabel: leverLabel(opts.lever, bottleneck),
    bottleneck,
    points,
    minIndex,
    replications: opts.replications,
    seedStart: opts.base.seed,
  };
}

/** True when the minimum total cost is strictly inside the sweep, not at either end. */
export function isInteriorMinimum(result: SweepResult): boolean {
  return result.minIndex > 0 && result.minIndex < result.points.length - 1;
}
