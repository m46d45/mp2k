/**
 * Compare DES empirical metrics to Operations Science predictions.
 * Teaching approximation: system-level, not per-job exact match.
 */

import { DES_RELEASE_U, offeredReleaseRate, type DesMetrics, type DesParams } from "./engine";
import { kingmanVut, fillRateAtBaseStock, formatNum, formatPct } from "../ops-science";

export type CompareRow = {
  id: "little" | "kingman" | "fillrate";
  law: string;
  metric: string;
  empiric: string;
  theory: string;
  delta: string;
  note: string;
};

export type DesCompare = {
  rows: CompareRow[];
  summary: string;
  bottleneck: "column" | "beam" | "panel" | null;
  littleOk: boolean;
};

function relDelta(emp: number, thy: number): string {
  if (!Number.isFinite(emp) || !Number.isFinite(thy)) return "—";
  if (Math.abs(thy) < 1e-9) return emp === 0 ? "0%" : "∞";
  const d = ((emp - thy) / Math.abs(thy)) * 100;
  const sign = d > 0 ? "+" : "";
  return `${sign}${d.toFixed(0)}%`;
}

function bottleneckOf(m: DesMetrics): "column" | "beam" | "panel" {
  const entries: ["column" | "beam" | "panel", number][] = [
    ["column", m.utilColumn],
    ["beam", m.utilBeam],
    ["panel", m.utilPanel],
  ];
  entries.sort((a, b) => b[1] - a[1]);
  return entries[0][0];
}

function teMFor(
  bot: "column" | "beam" | "panel",
  p: DesParams,
): { te: number; m: number; label: string } {
  if (bot === "column") return { te: p.teColumn, m: p.mColumn, label: "kolom" };
  if (bot === "beam") return { te: p.teBeam, m: p.mBeam, label: "balok" };
  return { te: p.tePanel, m: p.mPanel, label: "panel" };
}

/**
 * Build comparison after DES has metrics (best after complete run).
 *
 * Definitions (same words as the engine):
 * - System CT = completion − release. System WIP = queued + running.
 *   Little checks the accounting identity WIP ≟ TH × CT on that pair.
 * - Kingman is a single-station steady-state approximation. The empiric side
 *   is the bottleneck station flow time (resource queue + process), and λ is
 *   that station's own throughput n_r / T — not the sum of every moda.
 * - Fill rate counts each panel demand once. Theory is the normal base-stock
 *   approximation at S = buffer awal, λ = panel demands / T, not a fixed 95% service target.
 */
export function compareDesToTheory(params: DesParams, des: DesMetrics): DesCompare {
  const th = Math.max(des.th, 1e-9);
  const ctEmp = des.avgCt;
  const wipEmp = des.avgWip;
  const runReady = des.completed > 0 && des.simTime > 1e-6;

  // Little identity on DES averages: WIP ≟ TH × CT
  const wipLittle = th * ctEmp;
  const littleRel =
    wipLittle > 1e-9 ? Math.abs(wipEmp - wipLittle) / wipLittle : 0;
  const littleOk = littleRel < 0.02;

  // Kingman on the bottleneck station only (own λ, own station CT)
  const bot = bottleneckOf(des);
  const { te, m, label } = teMFor(bot, params);
  const thBot = Math.max(0, des.thByResource?.[bot] ?? 0);
  const ctBot = des.avgStationCtByResource?.[bot] ?? ctEmp;
  const k = kingmanVut({
    te,
    th: thBot,
    m,
    ca: params.ca,
    ce: params.ce,
  });
  const ctThy = Number.isFinite(k.ct) ? k.ct : te;

  // Offered panel demand, not completions/T. Stockouts stretch T and would
  // make a horizon-average λ look artificially gentle.
  const panelLambda = offeredReleaseRate(params.tePanel, params.mPanel);
  const inv = fillRateAtBaseStock({
    demandRate: panelLambda,
    leadTime: params.panelLeadTime,
    demandCv: Math.max(params.ca, 0.05),
    baseStock: params.panelBufferInitial,
  });

  const rows: CompareRow[] = [
    {
      id: "little",
      law: "Little",
      metric: "WIP rata-rata",
      empiric: formatNum(wipEmp),
      theory: formatNum(wipLittle),
      delta: relDelta(wipEmp, wipLittle),
      note: littleOk
        ? "Identitas akuntansi: WIP (antre + proses) ≈ TH × CT, dengan CT = selesai − rilis. Pada run yang mulai dan selesai kosong, Δ Little harus ≈ 0."
        : "WIP ≉ TH×CT. CT harus memakai selesai−rilis dan WIP harus menghitung job antre + proses pada horizon yang sama. Perpanjang Run bila simulasi terpotong.",
    },
    {
      id: "kingman",
      law: "Kingman",
      metric: `CT stasiun (${label})`,
      empiric: formatNum(ctBot),
      theory: formatNum(ctThy),
      delta: relDelta(ctBot, ctThy),
      note: Number.isFinite(k.ct)
        ? `VUT pada ${label} saja: λ=${formatNum(thBot)} job/hari (pencapaian, bukan jumlah semua moda), ū=${formatPct(k.u)}, V=${formatNum(k.v)}, te=${formatNum(te)}. Empiris = antrian kru + proses. Rilis dijarakkan dengan CV=ca. Sisa Δ: precedence, CONWIP, dan ū rata-rata sepanjang horizon, bukan CT yang memotong antrian.`
        : "Utilisasi stasiun ≥ 100% pada λ nominal — antrian tunak tidak terdefinisi. Naikkan m atau turunkan te.",
    },
    {
      id: "fillrate",
      law: "Inventory/FR",
      metric: "Fill rate panel",
      empiric: formatPct(des.fillRate),
      theory: formatPct(inv.fillRate),
      delta: relDelta(des.fillRate, inv.fillRate),
      note: `Base-stock S=${formatNum(params.panelBufferInitial)}, L=${formatNum(params.panelLeadTime)} hari, λ ditawarkan=${formatNum(panelLambda)}/hari (jam rilis ū=${formatNum(DES_RELEASE_U)}), z=(S−λL)/σ → ${formatNum(inv.zUsed)}. DES: ${des.panelDemands ?? 0} permintaan dihitung sekali, ${des.panelStockouts} stockout. Sisa Δ: L di DES acak (CV=ca/2), gelombang awal belum tunak, dan CONWIP/stockout bisa membuat λ tercapai lebih rendah daripada λ ditawarkan.`,
    },
  ];

  let worst = rows[0];
  let worstAbs = 0;
  for (const r of rows) {
    const n = parseFloat(r.delta);
    if (!Number.isFinite(n)) continue;
    if (Math.abs(n) >= worstAbs) {
      worstAbs = Math.abs(n);
      worst = r;
    }
  }

  let summary: string;
  if (!runReady) {
    summary = "Jalankan DES (Run all) dulu untuk membandingkan empiris vs teori.";
  } else if (worst.id === "kingman" && worstAbs > 25) {
    summary =
      "CT stasiun bottleneck dan Kingman/VUT sudah dibandingkan pada resource yang sama, tetapi Δ masih ada: rumus Kingman mengasumsikan kedatangan tunak, sedangkan DES melepas job per gelombang setelah precedence dan merata-ratakan ū di seluruh horizon. Itu selisih aproksimasi, bukan CT yang hanya menghitung waktu proses. Naikkan variability untuk melihat CT stasiun memanjang.";
  } else if (worst.id === "fillrate" && worstAbs > 15) {
    summary =
      "Fill rate DES dan teori base-stock memakai S = buffer awal dan λ panel, tetapi demand proyek datang bergelombang dan lead time DES acak. Selisih yang tersisa adalah aproksimasi normal/stasioner, bukan penghitungan stockout berulang. Ketatkan S atau perpanjang L untuk melihat FR turun di kedua sisi.";
  } else if (worst.id === "little" && !littleOk) {
    summary =
      "Little belum rapat (WIP ≉ TH×CT) — perpanjang run atau abaikan fase awal (transient). Setelah stabil, Δ Little biasanya kecil.";
  } else {
    summary =
      "Empiris dekat prediksi. Selisih sisa berasal dari multi-moda, urutan tangga Z6, dan fase awal run. Lanjut ke Analitik untuk melihat marker oranye di ketiga kurva.";
  }

  return { rows, summary, bottleneck: bot, littleOk };
}
