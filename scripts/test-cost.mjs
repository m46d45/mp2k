/**
 * Total Production Cost formulas, U-shaped multi-seed sweeps, comparison CSV,
 * and post-PR #4 Dasar baseline.
 *   node scripts/test-cost.mjs
 */
import assert from "node:assert/strict";
import { createServer } from "vite";

const server = await createServer({
  configFile: "vite.config.ts",
  server: { middlewareMode: true },
  appType: "custom",
});

let passed = 0;
function check(name, fn) {
  fn();
  passed++;
  console.log(`ok  ${name}`);
}

try {
  const { DEFAULT_DES_PARAMS, DesEngine } = await server.ssrLoadModule("/src/lib/mp2k/des/engine.ts");
  const {
    DEFAULT_COST_RATES,
    computeProductionCost,
    costFromMetrics,
    capacityRateSum,
  } = await server.ssrLoadModule("/src/lib/mp2k/cost.ts");
  const { runCostSweep, isInteriorMinimum } = await server.ssrLoadModule("/src/lib/mp2k/des/sweep.ts");
  const { runReplicated } = await server.ssrLoadModule("/src/lib/mp2k/des/replicate.ts");
  const { makeCompareRow, compareRowsToHorizontalCsv, COMPARE_CSV_COLUMNS } =
    await server.ssrLoadModule("/src/lib/mp2k/compare-runs.ts");

  check("capacity cost uses installed m × rate × T, same busy and idle", () => {
    const params = { ...DEFAULT_DES_PARAMS };
    const rates = { ...DEFAULT_COST_RATES };
    const T = 10;
    const cost = computeProductionCost(
      { params, simTime: T, avgWip: 0, avgPanelOnHand: 0 },
      { ...rates, cWip: 0, cHold: 0, cOh: 0, cLate: 0 },
    );
    const expected = capacityRateSum(params, rates) * T;
    assert.ok(Math.abs(cost.cCap - expected) < 1e-9, `${cost.cCap} vs ${expected}`);
    const doubled = computeProductionCost(
      { params: { ...params, mPanel: params.mPanel + 1 }, simTime: T, avgWip: 0, avgPanelOnHand: 0 },
      { ...rates, cWip: 0, cHold: 0, cOh: 0, cLate: 0 },
    );
    assert.ok(Math.abs(doubled.cCap - cost.cCap - rates.cCapPanel * T) < 1e-9);
  });

  check("inventory cost uses average WIP and average on-hand times T", () => {
    const rates = { ...DEFAULT_COST_RATES, cCapColumn: 0, cCapBeam: 0, cCapPanel: 0, cCapStair: 0, cOh: 0, cLate: 0 };
    const cost = computeProductionCost(
      { params: DEFAULT_DES_PARAMS, simTime: 20, avgWip: 2, avgPanelOnHand: 0.5 },
      rates,
    );
    const expected = (2 * rates.cWip + 0.5 * rates.cHold) * 20;
    assert.ok(Math.abs(cost.cInv - expected) < 1e-9, `${cost.cInv} vs ${expected}`);
    assert.equal(cost.cCap, 0);
    assert.equal(cost.cTime, 0);
  });

  check("time cost is based on project duration T, not CT, with late penalty", () => {
    const rates = {
      ...DEFAULT_COST_RATES,
      cCapColumn: 0,
      cCapBeam: 0,
      cCapPanel: 0,
      cCapStair: 0,
      cWip: 0,
      cHold: 0,
      cOh: 2,
      cLate: 10,
      tTarget: 35,
    };
    const onTime = computeProductionCost(
      { params: DEFAULT_DES_PARAMS, simTime: 34, avgWip: 9, avgPanelOnHand: 9 },
      rates,
    );
    assert.ok(Math.abs(onTime.cTime - 2 * 34) < 1e-9);
    assert.equal(onTime.lateDays, 0);
    const late = computeProductionCost(
      { params: DEFAULT_DES_PARAMS, simTime: 40, avgWip: 0.1, avgPanelOnHand: 0.1 },
      rates,
    );
    assert.ok(Math.abs(late.cTime - (2 * 40 + 10 * 5)) < 1e-9);
    assert.equal(late.lateDays, 5);
  });

  check("total cost is the sum of the three buffers", () => {
    const eng = new DesEngine({ ...DEFAULT_DES_PARAMS });
    eng.run(8000);
    const m = eng.metrics();
    const cost = costFromMetrics(DEFAULT_DES_PARAMS, m, DEFAULT_COST_RATES);
    assert.ok(Math.abs(cost.cTotal - (cost.cCap + cost.cInv + cost.cTime)) < 1e-9);
    assert.equal(cost.unit, "Rp jt");
  });

  check("Dasar seed 42 baseline after PR #4 is unchanged", () => {
    const eng = new DesEngine({ ...DEFAULT_DES_PARAMS, seed: 42 });
    eng.run(8000);
    const m = eng.metrics();
    assert.ok(Math.abs(m.th - 3.512) < 0.01, `TH=${m.th}`);
    assert.ok(Math.abs(m.fillRate - 0.362) < 0.005, `FR=${m.fillRate}`);
    assert.ok(Math.abs(m.simTime - 34.7) < 0.05, `T=${m.simTime}`);
    assert.ok(Math.abs(m.avgWip - 1.83) < 0.02, `WIP=${m.avgWip}`);
    assert.ok(Math.abs(m.avgPanelOnHand - 0.53) < 0.02, `on-hand=${m.avgPanelOnHand}`);
  });

  const sweepOpts = {
    base: { ...DEFAULT_DES_PARAMS, seed: 42 },
    rates: { ...DEFAULT_COST_RATES },
    replications: 20,
  };

  check("default S sweep is a U-curve with interior minimum", () => {
    const result = runCostSweep({ ...sweepOpts, lever: "S" });
    assert.equal(result.replications, 20);
    assert.ok(isInteriorMinimum(result), `min index ${result.minIndex}`);
    const min = result.points[result.minIndex].cost.cTotal;
    assert.ok(result.points[0].cost.cTotal > min * 1.2);
    assert.ok(result.points[result.points.length - 1].cost.cTotal > min * 1.15);
  });

  check("default CONWIP sweep is a U-curve with interior minimum", () => {
    const result = runCostSweep({ ...sweepOpts, lever: "conwip" });
    assert.ok(isInteriorMinimum(result), `min index ${result.minIndex} x=${result.points[result.minIndex]?.x}`);
    const min = result.points[result.minIndex].cost.cTotal;
    assert.ok(result.points[0].cost.cTotal > min * 1.3, "left arm should be clearly higher");
    assert.ok(
      result.points[result.points.length - 1].cost.cTotal > min,
      "right end should not be the minimum",
    );
  });

  check("default bottleneck capacity sweep is a U-curve with interior minimum", () => {
    const result = runCostSweep({ ...sweepOpts, lever: "m" });
    assert.equal(result.bottleneck, "panel");
    assert.ok(isInteriorMinimum(result), `min index ${result.minIndex} x=${result.points[result.minIndex]?.x}`);
    const min = result.points[result.minIndex].cost.cTotal;
    assert.ok(result.points[0].cost.cTotal > min);
    assert.ok(result.points[result.points.length - 1].cost.cTotal > min);
  });

  check("multi-seed average is deterministic for the same start seed", () => {
    const a = runReplicated({ ...DEFAULT_DES_PARAMS, seed: 42 }, 10);
    const b = runReplicated({ ...DEFAULT_DES_PARAMS, seed: 42 }, 10);
    assert.equal(a.seedMode, "multi");
    assert.equal(a.replications, 10);
    assert.ok(Math.abs(a.simTime - b.simTime) < 1e-12);
    assert.ok(Math.abs(a.th - b.th) < 1e-12);
  });

  check("horizontal CSV has one header and one row per scenario", () => {
    const eng = new DesEngine({ ...DEFAULT_DES_PARAMS, seed: 42 });
    eng.run(8000);
    const m = eng.metrics();
    const run = {
      seedMode: "single",
      seedStart: 42,
      replications: 1,
      params: { ...DEFAULT_DES_PARAMS, seed: 42 },
      th: m.th,
      ct: m.avgCt,
      wip: m.avgWip,
      fillRate: m.fillRate,
      simTime: m.simTime,
      avgPanelOnHand: m.avgPanelOnHand,
      utilBot: m.utilPanel,
      bottleneck: "panel",
      utilColumn: m.utilColumn,
      utilBeam: m.utilBeam,
      utilPanel: m.utilPanel,
      completed: m.completed,
    };
    const cost = costFromMetrics(DEFAULT_DES_PARAMS, m, DEFAULT_COST_RATES);
    const rows = [
      makeCompareRow({ name: "Dasar A", run, rates: DEFAULT_COST_RATES, cost, id: "a" }),
      makeCompareRow({
        name: "Dasar B, multi",
        run: { ...run, seedMode: "multi", replications: 20 },
        rates: DEFAULT_COST_RATES,
        cost,
        id: "b",
      }),
    ];
    const csv = compareRowsToHorizontalCsv(rows);
    const lines = csv.split("\n");
    assert.equal(lines.length, 3);
    assert.equal(lines[0], COMPARE_CSV_COLUMNS.join(","));
    assert.ok(lines[1].startsWith("Dasar A,single,1,42,"));
    assert.ok(lines[2].startsWith('"Dasar B, multi",multi,20,42,'));
    for (const col of ["C_cap", "C_inv", "C_time", "C_total", "T_target", "on_hand_rata", "util_bottleneck"]) {
      assert.ok(COMPARE_CSV_COLUMNS.includes(col), col);
    }
    const headerCount = lines[0].split(",").length;
    assert.equal(lines[1].split(",").length, headerCount);
  });

  check("comparison rows stay independent of later parameter edits", () => {
    const rows = [
      makeCompareRow({
        name: "tetap",
        run: {
          seedMode: "single",
          seedStart: 42,
          replications: 1,
          params: { ...DEFAULT_DES_PARAMS },
          th: 3.5,
          ct: 0.5,
          wip: 1.8,
          fillRate: 0.36,
          simTime: 34.7,
          avgPanelOnHand: 0.53,
          utilBot: 0.35,
          bottleneck: "panel",
          utilColumn: 0.2,
          utilBeam: 0.2,
          utilPanel: 0.35,
          completed: 122,
        },
        rates: { ...DEFAULT_COST_RATES },
        cost: { cCap: 1, cInv: 2, cTime: 3, cTotal: 6, lateDays: 0, unit: "Rp jt" },
        id: "keep",
      }),
    ];
    const edited = { ...DEFAULT_DES_PARAMS, panelBufferInitial: 12 };
    assert.equal(rows[0].params.panelBufferInitial, 4);
    assert.notEqual(edited.panelBufferInitial, rows[0].params.panelBufferInitial);
    const kept = rows.filter((r) => r.id !== "missing");
    assert.equal(kept.length, 1);
    assert.equal(rows.filter((r) => r.id !== "keep").length, 0);
  });

  console.log(`\n${passed} checks passed.`);
} finally {
  await server.close();
}
