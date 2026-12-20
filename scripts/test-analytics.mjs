/**
 * Analytics, DES→analytics mapping, presets, and chart formatters.
 *   node scripts/test-analytics.mjs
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
  const { DesEngine, offeredReleaseRate } = await server.ssrLoadModule("/src/lib/mp2k/des/engine.ts");
  const { DES_PRESETS } = await server.ssrLoadModule("/src/lib/mp2k/des/presets.ts");
  const { seedAnalyticsFromDes, operatingZoneNote } = await server.ssrLoadModule(
    "/src/lib/mp2k/des/analytics-map.ts",
  );
  const { compareDesToTheory } = await server.ssrLoadModule("/src/lib/mp2k/des/compare.ts");
  const { runCalculation, formatNum, fillRateAtBaseStock } = await server.ssrLoadModule(
    "/src/lib/mp2k/ops-science.ts",
  );
  const { DEMO_SYSTEM, LITTLE_SCENARIOS, invFixedStockPoint, INV_BASE, ctwipBestAt } =
    await server.ssrLoadModule("/src/lib/mp2k/intro-lessons.ts");
  const { niceCeil, axisTicks, CURVE_SERIES } = await server.ssrLoadModule("/src/lib/mp2k/chart-style.ts");
  const { GLOSSARY } = await server.ssrLoadModule("/src/lib/mp2k/glossary.ts");

  const dasar = DES_PRESETS.find((p) => p.id === "dasar");
  const eng = new DesEngine({ ...dasar.params });
  eng.run(8000);
  const m = eng.metrics();
  const seed = seedAnalyticsFromDes(dasar.params, m, true);
  assert.ok(seed);

  check("Kingman seed uses bottleneck station throughput, not system TH", () => {
    assert.ok(Math.abs(seed.systemOp.th - m.thByResource[seed.point.bottleneck]) < 1e-9);
    assert.ok(seed.systemOp.th < m.th * 0.6, `station λ ${seed.systemOp.th} vs system TH ${m.th}`);
    assert.equal(seed.systemOp.stations, 1);
    assert.ok(Math.abs(seed.kingman.u - (seed.kingman.thBot * seed.kingman.te) / seed.kingman.m) < 1e-9);
    const snap = runCalculation(seed.systemOp, "wip", {
      wip: String(seed.little.wip),
      th: String(seed.little.th),
      ct: String(seed.little.ct),
    });
    assert.ok(Math.abs(snap.kingman.u - seed.kingman.u) < 1e-6);
    assert.ok(snap.kingman.u < 0.6, `ū ${snap.kingman.u}`);
  });

  check("Little tab keeps DES WIP and reports TH × CT separately", () => {
    const snap = runCalculation(seed.systemOp, "wip", {
      wip: String(Number(m.avgWip.toFixed(3))),
      th: String(Number(m.th.toFixed(3))),
      ct: String(Number(m.avgCt.toFixed(3))),
    });
    assert.ok(Math.abs(snap.little.wip - Number(m.avgWip.toFixed(3))) < 1e-9);
    assert.ok(Math.abs(snap.little.wip - snap.little.th * snap.little.ct) < 0.01);
    assert.match(snap.little.note, /WIP DES/);
  });

  check("inventory theory uses base-stock S and offered panel rate", () => {
    const lambda = offeredReleaseRate(dasar.params.tePanel, dasar.params.mPanel);
    const theory = fillRateAtBaseStock({
      demandRate: lambda,
      leadTime: dasar.params.panelLeadTime,
      demandCv: dasar.params.ca,
      baseStock: dasar.params.panelBufferInitial,
    });
    assert.ok(Math.abs(seed.inventory.fillRateTheory - theory.fillRate) < 1e-9);
    assert.ok(Math.abs(theory.fillRate - 0.392) < 0.02);
    const snap = runCalculation(seed.systemOp, "wip", { wip: "", th: "", ct: "" });
    assert.ok(Math.abs(snap.inv.fillRate - theory.fillRate) < 1e-6);
    assert.ok(snap.inv.fillRate < 0.6, "must not be the old 95% service target");
    const cmp = compareDesToTheory(dasar.params, m);
    assert.equal(
      cmp.rows.find((r) => r.id === "fillrate").theory,
      `${(theory.fillRate * 100).toLocaleString("id-ID", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`,
    );
  });

  check("DES inventory marker uses time-average on-hand, and FR is not clamped", () => {
    assert.ok(seed.point.invProxy > 0.2);
    assert.ok(Math.abs(seed.point.invProxy - m.avgPanelOnHand) < 1e-9);
    assert.ok(m.fillRate < 0.7);
    assert.ok(seed.point.fillRate * 100 < 70);
  });

  check("demo W0/Wopt stay the Pengenalan reference; DES curve is the bottleneck station", () => {
    assert.equal(DEMO_SYSTEM.W0, 8);
    assert.equal(DEMO_SYSTEM.rb, DEMO_SYSTEM.m / DEMO_SYSTEM.te);
    const snap = runCalculation(seed.systemOp, "wip", { wip: "", th: "", ct: "" });
    assert.ok(Math.abs(snap.wipThCt.meta.T0 - seed.point.teBot) < 1e-9);
    assert.ok(Math.abs(snap.wipThCt.meta.W_min - seed.point.mBot) < 1e-9);
    assert.notEqual(snap.wipThCt.meta.W_min, DEMO_SYSTEM.W0);
  });

  check("zone note does not tell students to raise a non-binding CONWIP", () => {
    const note = operatingZoneNote({
      wip: m.avgWip,
      maxWip: m.maxWip,
      conwip: dasar.params.conwip,
      w0: 8,
      wOpt: 14,
    });
    assert.match(note, /tidak mengikat/);
    assert.match(note, /tidak menambah WIP/);
    assert.doesNotMatch(note, /sistem lapar; naikkan CONWIP/);
  });

  check("WIP bebas differs from Dasar and inventory preset changes only S", () => {
    const free = DES_PRESETS.find((p) => p.id === "wip_bebas");
    const inv = DES_PRESETS.find((p) => p.id === "inv_ketat");
    assert.equal(free.params.releaseMode, "push");
    assert.equal(dasar.params.releaseMode, "paced");
    assert.equal(inv.params.conwip, dasar.params.conwip);
    assert.equal(inv.params.panelLeadTime, dasar.params.panelLeadTime);
    assert.equal(inv.params.panelBufferInitial, 1);
    assert.equal(inv.params.ca, dasar.params.ca);
    assert.equal(inv.params.mPanel, dasar.params.mPanel);
  });

  check("Little invalid scenario sits off the line", () => {
    const bad = LITTLE_SCENARIOS.find((s) => s.id === "L3");
    assert.equal(bad.valid, false);
    assert.ok(Math.abs(bad.apply.wip - bad.apply.th * bad.apply.ct) > 1);
  });

  check("fixed-stock lead-time scenario keeps S and drops FR", () => {
    const baseS = invFixedStockPoint(INV_BASE.leadTime, INV_BASE.demandCv);
    const longer = invFixedStockPoint(9, INV_BASE.demandCv);
    assert.ok(Math.abs(longer.inv - baseS.inv) < 1e-6);
    assert.ok(longer.fr < baseS.fr - 5);
    assert.ok(longer.fr > 1);
  });

  check("CT at W0 equals T0 and chart ticks stay short", () => {
    assert.equal(ctwipBestAt(DEMO_SYSTEM.W0), DEMO_SYSTEM.T0);
    assert.equal(niceCeil(30.8, 1), 31);
    const ticks = axisTicks(31);
    assert.ok(ticks.every((t) => String(t).length <= 6));
    assert.equal(formatNum(3.675746654396517), "3,68");
    assert.equal(CURVE_SERIES.thVar.name, "TH +var");
  });

  check("glossary defines rb, T0, W0, Wopt, S, and mean on-hand", () => {
    for (const term of ["rb", "T0", "W0", "Wopt", "S", "Ī", "c_a", "c_e"]) {
      assert.ok(GLOSSARY.some((g) => g.term === term), term);
    }
    const conwip = GLOSSARY.find((g) => g.term === "CONWIP");
    assert.match(conwip.def, /Control/);
  });

  console.log(`\n${passed} checks passed.`);
} finally {
  await server.close();
}
