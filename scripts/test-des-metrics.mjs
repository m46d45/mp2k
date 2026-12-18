/**
 * Unit + integration checks for DES metric definitions.
 * Seed 42, all six presets. Exits non-zero on the first failed assertion.
 *
 *   node scripts/test-des-metrics.mjs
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
  const { DesEngine, offeredReleaseRate } = await server.ssrLoadModule(
    "/src/lib/mp2k/des/engine.ts",
  );
  const { DES_PRESETS } = await server.ssrLoadModule("/src/lib/mp2k/des/presets.ts");
  const { compareDesToTheory } = await server.ssrLoadModule("/src/lib/mp2k/des/compare.ts");
  const { fillRateAtBaseStock, kingmanVut } = await server.ssrLoadModule(
    "/src/lib/mp2k/ops-science.ts",
  );
  const { verifyAllPresets } = await server.ssrLoadModule(
    "/src/lib/mp2k/des/expected-ranges.ts",
  );

  check("base-stock formula: large S → FR near 1", () => {
    const hi = fillRateAtBaseStock({
      demandRate: 2,
      leadTime: 3,
      demandCv: 0.4,
      baseStock: 40,
    });
    assert.ok(hi.fillRate > 0.98, `FR=${hi.fillRate}`);
  });

  check("base-stock formula: S = 0 → FR near 0", () => {
    const lo = fillRateAtBaseStock({
      demandRate: 2,
      leadTime: 3,
      demandCv: 0.4,
      baseStock: 0,
    });
    assert.ok(lo.fillRate < 0.02, `FR=${lo.fillRate}`);
  });

  check("base-stock formula matches the Dasar offered-rate point", () => {
    const dasar = DES_PRESETS.find((p) => p.id === "dasar");
    const lambda = offeredReleaseRate(dasar.params.tePanel, dasar.params.mPanel);
    const fr = fillRateAtBaseStock({
      demandRate: lambda,
      leadTime: dasar.params.panelLeadTime,
      demandCv: dasar.params.ca,
      baseStock: dasar.params.panelBufferInitial,
    });
    assert.ok(Math.abs(fr.fillRate - 0.392) < 0.02, `FR=${fr.fillRate}`);
  });

  const runs = new Map();
  for (const preset of DES_PRESETS) {
    const eng = new DesEngine({ ...preset.params });
    eng.run(8000);
    runs.set(preset.id, { preset, eng, m: eng.metrics() });
  }

  check("every preset finishes all 122 jobs", () => {
    for (const { preset, eng, m } of runs.values()) {
      assert.equal(eng.complete, true, preset.id);
      assert.equal(m.completed, 122, preset.id);
      assert.equal(m.totalJobs, 122, preset.id);
    }
  });

  check("CT is completion − release and covers the resource queue", () => {
    for (const { preset, eng, m } of runs.values()) {
      let flow = 0;
      let proc = 0;
      let n = 0;
      for (const j of eng.jobs) {
        assert.equal(j.status, "done", `${preset.id} ${j.id}`);
        assert.ok(j.arrivalT !== undefined, j.id);
        assert.ok(j.startT !== undefined && j.endT !== undefined, j.id);
        const ct = j.endT - j.arrivalT;
        const service = j.endT - j.startT;
        assert.ok(Math.abs(j.ct - ct) < 1e-6, `${preset.id} ${j.id}`);
        assert.ok(ct + 1e-6 >= service, `${preset.id} ${j.id} ct=${ct} service=${service}`);
        assert.ok(Math.abs(j.stationCt - j.ct) < 1e-6, j.id);
        flow += ct;
        proc += service;
        n++;
      }
      assert.ok(Math.abs(m.avgCt - flow / n) < 1e-6, preset.id);
      // Process-time-only CT was the bug. At least the high-variability run
      // must carry a real queue above raw service.
      if (preset.id === "var_tinggi") {
        assert.ok(flow / n > proc / n + 0.2, `queue=${flow / n - proc / n}`);
      }
    }
  });

  check("Little identity |WIP − TH×CT| / TH×CT < 0.5%", () => {
    for (const { preset, m } of runs.values()) {
      const predicted = m.th * m.avgCt;
      const rel = Math.abs(m.avgWip - predicted) / predicted;
      assert.ok(rel < 0.005, `${preset.id} rel=${rel} wip=${m.avgWip} th*ct=${predicted}`);
    }
  });

  check("WIP trace never exceeds CONWIP", () => {
    for (const { preset, eng } of runs.values()) {
      for (const p of eng.trace) {
        assert.ok(
          p.wip <= preset.params.conwip + 0.02,
          `${preset.id} t=${p.t} wip=${p.wip} cap=${preset.params.conwip}`,
        );
      }
    }
  });

  check("each panel demand is counted once", () => {
    for (const { preset, m } of runs.values()) {
      assert.equal(m.panelDemands, 47, preset.id);
      assert.equal(m.panelOrders, 47, preset.id);
      assert.ok(m.panelStockouts <= m.panelDemands, preset.id);
      const fr = 1 - m.panelStockouts / m.panelDemands;
      assert.ok(Math.abs(m.fillRate - fr) < 1e-9, `${preset.id} ${m.fillRate} vs ${fr}`);
    }
  });

  check("variability raises system CT and the queue component", () => {
    const dasar = runs.get("dasar");
    const high = runs.get("var_tinggi");
    assert.ok(high.m.avgCt > dasar.m.avgCt * 1.45, `${high.m.avgCt} vs ${dasar.m.avgCt}`);
    const queue = (eng) => {
      let q = 0;
      let n = 0;
      for (const j of eng.jobs) {
        q += j.ct - (j.endT - j.startT);
        n++;
      }
      return q / n;
    };
    const qD = queue(dasar.eng);
    const qH = queue(high.eng);
    assert.ok(qH > qD * 3, `queue ${qH} vs ${qD}`);
    assert.ok(
      high.m.avgCtByResource.column > dasar.m.avgCtByResource.column * 1.4,
      "column station CT should move with V",
    );
  });

  check("Kingman row uses the bottleneck station, Dasar within 15%", () => {
    const { preset, m } = runs.get("dasar");
    const cmp = compareDesToTheory(preset.params, m);
    const row = cmp.rows.find((r) => r.id === "kingman");
    const delta = Number.parseFloat(row.delta);
    assert.ok(Math.abs(delta) < 15, row.delta);
    assert.match(row.metric, /panel/);
    const k = kingmanVut({
      te: preset.params.tePanel,
      th: m.thByResource.panel,
      m: preset.params.mPanel,
      ca: preset.params.ca,
      ce: preset.params.ce,
    });
    assert.ok(Math.abs(m.avgStationCtByResource.panel - k.ct) / k.ct < 0.15);
  });

  check("Dasar fill rate is within 15% of the offered-rate base-stock formula", () => {
    const { preset, m } = runs.get("dasar");
    const cmp = compareDesToTheory(preset.params, m);
    const row = cmp.rows.find((r) => r.id === "fillrate");
    const delta = Number.parseFloat(row.delta);
    assert.ok(Math.abs(delta) < 15, `${row.empiric} vs ${row.theory} (${row.delta})`);
    const little = cmp.rows.find((r) => r.id === "little");
    assert.equal(Math.abs(Number.parseFloat(little.delta)), 0);
  });

  check("inventory and control levers move the physical quantities", () => {
    const dasar = runs.get("dasar").m;
    const inv = runs.get("inv_ketat").m;
    const cap = runs.get("cap_longgar").m;
    const tight = runs.get("conwip_ketat").m;
    const free = runs.get("wip_bebas").m;
    assert.ok(inv.fillRate < 0.05 && inv.fillRate < dasar.fillRate);
    assert.ok(inv.simTime > dasar.simTime * 2);
    assert.ok(cap.avgCt < dasar.avgCt);
    assert.ok(tight.avgWip <= 4.02);
    assert.ok(tight.th < dasar.th);
    assert.ok(Math.abs(free.th - dasar.th) < 1e-9);
    assert.ok(Math.abs(free.avgCt - dasar.avgCt) < 1e-9);
  });

  check("verify:des ranges contain the seed-42 runs", () => {
    const results = verifyAllPresets();
    for (const r of results) {
      assert.equal(r.ok, true, r.ok ? r.id : `${r.id}: ${r.failures.join("; ")}`);
    }
  });

  console.log(`\n${passed} checks passed.`);
} finally {
  await server.close();
}
