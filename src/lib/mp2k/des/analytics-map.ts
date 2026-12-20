/**
 * One mapping from a finished DES run into the Analitik layer.
 * Kingman uses the bottleneck station's own throughput.
 * Little keeps the DES averages and checks WIP against TH × CT.
 * Inventory uses base-stock S, offered panel rate, and time-average on-hand.
 */

import { offeredReleaseRate, type DesMetrics, type DesParams } from "./engine";
import { buildOperatingPoint, type DesOperatingPoint } from "./operating-point";
import {
  fillRateAtBaseStock,
  kingmanVut,
  type OpParams,
} from "../ops-science";

export type DesAnalyticsSeed = {
  point: DesOperatingPoint;
  systemOp: OpParams;
  little: {
    wip: number;
    th: number;
    ct: number;
    wipFromLittle: number;
    delta: number;
  };
  kingman: {
    thBot: number;
    te: number;
    m: number;
    u: number;
    ctStation: number;
    ctTheory: number;
  };
  inventory: {
    baseStock: number;
    leadTime: number;
    demandRate: number;
    demandCv: number;
    fillRateTheory: number;
    avgOnHand: number;
  };
};

export function seedAnalyticsFromDes(
  params: DesParams,
  des: DesMetrics,
  complete: boolean,
): DesAnalyticsSeed | null {
  const point = buildOperatingPoint(params, des, complete, des.avgPanelOnHand);
  if (!point.ready) return null;

  const bot = point.bottleneck;
  const thBot = Math.max(des.thByResource[bot] ?? 0, 0.01);
  const kingman = kingmanVut({
    te: point.teBot,
    th: thBot,
    m: point.mBot,
    ca: params.ca,
    ce: params.ce,
  });

  const demandRate = offeredReleaseRate(params.tePanel, params.mPanel);
  const inv = fillRateAtBaseStock({
    demandRate,
    leadTime: params.panelLeadTime,
    demandCv: Math.max(params.ca, 0.05),
    baseStock: params.panelBufferInitial,
  });

  const wipFromLittle = point.th * point.ct;
  const systemOp: OpParams = {
    id: "system",
    name: "Stasiun bottleneck DES",
    mode: "SYS",
    te: point.teBot,
    th: thBot,
    m: point.mBot,
    // One station: T0 = te, rb = m/te, W0 = m. Not the Pengenalan demo line (W0 = 8).
    stations: 1,
    ca: params.ca,
    ce: params.ce,
    demandCv: Math.max(params.ca, 0.05),
    leadTime: params.panelLeadTime,
    serviceLevel: 0.95,
    conwip: params.conwip,
    baseStock: params.panelBufferInitial,
    panelDemandRate: demandRate,
  };

  return {
    point,
    systemOp,
    little: {
      wip: point.wip,
      th: point.th,
      ct: point.ct,
      wipFromLittle,
      delta: point.wip - wipFromLittle,
    },
    kingman: {
      thBot,
      te: point.teBot,
      m: point.mBot,
      u: kingman.u,
      ctStation: des.avgStationCtByResource[bot] ?? point.ct,
      ctTheory: Number.isFinite(kingman.ct) ? kingman.ct : point.teBot,
    },
    inventory: {
      baseStock: params.panelBufferInitial,
      leadTime: params.panelLeadTime,
      demandRate,
      demandCv: Math.max(params.ca, 0.05),
      fillRateTheory: inv.fillRate,
      avgOnHand: des.avgPanelOnHand,
    },
  };
}

/** Shared zone sentence for Little and the combined operating chart. */
export function operatingZoneNote(input: {
  wip: number;
  maxWip: number;
  conwip: number;
  w0: number;
  wOpt: number;
}): string {
  const binds = input.maxWip >= input.conwip - 0.05;
  if (binds && input.wip + 0.05 < input.w0) {
    return `CONWIP=${input.conwip} mengikat (WIP maks ${input.maxWip.toFixed(1)}). Rata-rata WIP di bawah W0 stasiun bottleneck — Control menahan aliran.`;
  }
  if (!binds && input.wip + 0.05 < input.w0) {
    return `Rata-rata WIP di bawah W0, tetapi CONWIP=${input.conwip} tidak mengikat (WIP maks ${input.maxWip.toFixed(1)}). Yang membatasi adalah precedence, jam rilis, atau stok — menaikkan CONWIP tidak menambah WIP.`;
  }
  if (input.wip > input.wOpt * 1.25) {
    return `WIP di atas Wopt stasiun bottleneck. TH hampir tidak naik; CT bertambah mengikuti Little.`;
  }
  return `Titik DES dekat zona kerja stasiun bottleneck (W0 … Wopt). Bandingkan arah, karena WIP oranye adalah WIP seluruh garis.`;
}
