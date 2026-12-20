import {
  formatNum,
  formatNumber,
  formatPct,
  formatPctInt,
  formatAxisTick,
  inventoryFillRate,
  kingmanCTnorm,
  KINGMAN_V_LEVELS,
  KINGMAN_Y_MAX,
  buildWipThCtChart,
} from "@/lib/mp2k/ops-science";

export type IntroCurve = "little" | "kingman" | "ctwip" | "inventory" | "control";

export const INTRO_CURVES: {
  id: IntroCurve;
  n: string;
  label: string;
  question: string;
}[] = [
  {
    id: "little",
    n: "1",
    label: "Grafik Little's Law",
    question: "Di sistem yang stabil, dua diketahui — yang ketiga wajib berapa?",
  },
  {
    id: "kingman",
    n: "2",
    label: "Grafik Kingman's Equation",
    question: "Mengapa CT meledak dekat kapasitas, dan mengapa V memperparah?",
  },
  {
    id: "ctwip",
    n: "3",
    label: "Grafik CT vs WIP",
    question: "Bagaimana CT berubah saat WIP naik — dan di mana W0 / Wopt?",
  },
  {
    id: "inventory",
    n: "4",
    label: "Grafik Inventory & Fill Rate",
    question: "Berapa stok supaya tidak kosong — dan kapan stok tambahan sia-sia?",
  },
  {
    id: "control",
    n: "5",
    label: "Control & CONWIP",
    question: "Berapa WIP yang boleh hidup di sistem — dan apa akibatnya pada TH dan CT?",
  },
];

/** Satu sistem demo bersama di semua tab — angka harus konsisten. */
export const DEMO_SYSTEM = {
  te: 1,
  m: 2,
  stations: 4,
  /** T0 = te × stations */
  T0: 4,
  /** rb = m / te */
  rb: 2,
  /** W0 = rb × T0 */
  W0: 8,
  /** V = (ca²+ce²)/2 dengan ca=ce=√0.5 */
  V: 0.5,
  /** Wopt ≈ W0 (1+√V) */
  Wopt: 14,
  ca: Math.sqrt(0.5),
  ce: Math.sqrt(0.5),
} as const;

/** Warna identitas lintas tab (titik bisa dicek sama). */
export const DEMO_COLORS = {
  /** Titik operating / CONWIP / marker bersama */
  operating: "#f97316",
  /** Critical WIP W0 */
  W0: "#64748b",
  /** Wopt */
  Wopt: "#94a3b8",
  /** Skenario aktif */
  active: "#141414",
  /** Titik awal (hollow) */
  baseFill: "#ffffff",
  baseStroke: "#141414",
} as const;

export type LittlePoint = { wip: number; th: number; ct: number };

export const LITTLE_BASE: LittlePoint = { wip: 8, th: 2, ct: 4 };

export type IntroScenario<T> = {
  id: string;
  label: string;
  say: string;
  valid: boolean;
  apply: T;
};

export const LITTLE_SCENARIOS: IntroScenario<LittlePoint>[] = [
  {
    id: "L1",
    label: "TH tetap, WIP menjadi 2×",
    say: "Lebih banyak yang mengendap, lama di sistem ikut naik.",
    valid: true,
    apply: { wip: 16, th: 2, ct: 8 },
  },
  {
    id: "L2",
    label: "WIP tetap, TH naik",
    say: "Kalau stok di sistem dikunci, aliran lebih kencang mempersingkat waktu.",
    valid: true,
    apply: { wip: 8, th: 4, ct: 2 },
  },
  {
    id: "L3",
    label: "TH dan CT tetap, WIP diturunkan",
    say: "Tidak boleh menurunkan WIP tanpa mengubah TH atau CT. Tanda X merah = titik yang tidak memenuhi WIP = TH × CT.",
    valid: false,
    apply: { wip: 4, th: 2, ct: 4 },
  },
];

export function littleLine(th: number): { wip: number; ct: number }[] {
  const t = Math.max(th, 0.25);
  const out: { wip: number; ct: number }[] = [];
  for (let w = 0; w <= 20; w += 0.5) out.push({ wip: w, ct: w / t });
  return out;
}

export type KingmanPoint = { u: number; v: number };

/** Base ajar: ū=0.80 (capacity buffer 20%) pada bottleneck rb=2 yang sama. */
export const KINGMAN_BASE: KingmanPoint = { u: 0.8, v: 0.5 };

export const KINGMAN_SCENARIOS: IntroScenario<KingmanPoint>[] = [
  {
    id: "K1",
    label: "ū 0,80 → 0,90 · V tetap 0,5",
    say: "Mendekati 100% sibuk, antrian meledak — bukan linier. Capacity buffer menipis.",
    valid: true,
    apply: { u: 0.9, v: 0.5 },
  },
  {
    id: "K2",
    label: "V 0,25 → 1,0 · ū tetap 0,80",
    say: "Variability lebih besar = kurva yang lebih jelek, ū yang sama.",
    valid: true,
    apply: { u: 0.8, v: 1 },
  },
  {
    id: "K3",
    label: "V = 0 · ū 0,80 → 0,90",
    say: "Tanpa variability, utilisasi tinggi masih jinak. V yang membuatnya buas.",
    valid: true,
    apply: { u: 0.9, v: 0 },
  },
];

export function kingmanFrom(p: KingmanPoint): { u: number; v: number; ratio: number } {
  const raw = p.v <= 0 ? 1 : kingmanCTnorm(p.u, p.v);
  const ratio = Number.isFinite(raw) ? raw : KINGMAN_Y_MAX;
  return { u: p.u, v: p.v, ratio };
}

export { KINGMAN_V_LEVELS, KINGMAN_Y_MAX };

/* ── CT vs WIP (PPI curve 3) ──
   X = WIP, Y = CT. Best-case: CT=T0 sampai W0, lalu CT=WIP/rb.
   +var: CT lebih tinggi (dari buildWipThCtChart). Angka = DEMO_SYSTEM.
*/

export type CtwipApply = { wip: number };

/** Titik acuan di W0 (critical WIP) — CT best = T0. */
export const CTWIP_BASE: CtwipApply = { wip: DEMO_SYSTEM.W0 };

export const CTWIP_SCENARIOS: IntroScenario<CtwipApply>[] = [
  {
    id: "W1",
    label: "WIP di bawah W0",
    say: "Di bawah critical WIP: CT dekat T0, tetapi TH belum penuh — sistem masih lapar.",
    valid: true,
    apply: { wip: 4 },
  },
  {
    id: "W2",
    label: "WIP ≈ Wopt",
    say: "Dekat Wopt: zona praktis dengan variabilitas. CT terkendali, TH mendekati rb.",
    valid: true,
    apply: { wip: DEMO_SYSTEM.Wopt },
  },
  {
    id: "W3",
    label: "WIP jauh di atas W0",
    say: "WIP berlebih: CT naik tajam (best ≈ WIP/rb; +var lebih buruk). TH hampir tidak naik.",
    valid: true,
    apply: { wip: 28 },
  },
];

/** Kurva CT vs WIP dari sistem demo yang sama (best + var). */
export function ctwipChart() {
  return buildWipThCtChart({
    te: DEMO_SYSTEM.te,
    m: DEMO_SYSTEM.m,
    stations: DEMO_SYSTEM.stations,
    thDemand: DEMO_SYSTEM.rb * 0.95,
    ca: DEMO_SYSTEM.ca,
    ce: DEMO_SYSTEM.ce,
    conwip: DEMO_SYSTEM.Wopt,
    wipMax: 32,
  });
}

/** CT best-case di WIP tertentu: T0 jika WIP≤W0, else WIP/rb. */
export function ctwipBestAt(wip: number): number {
  const { T0, W0, rb } = DEMO_SYSTEM;
  if (wip <= 1e-12) return T0;
  if (wip <= W0) return T0;
  return wip / rb;
}

export function formatCtwip(wip: number, ct: number): string {
  return `WIP=${formatNum(wip)} · CT≈${formatNum(ct)} · W0=${formatNum(DEMO_SYSTEM.W0)} · Wopt≈${formatNum(DEMO_SYSTEM.Wopt)}`;
}

/** demandRate = TH Little = 2; leadTime terkait T0/CT sistem demo. */
export const INV_BASE = { demandRate: 2, leadTime: 4, demandCv: 0.35, z: 1 };

function stockOf(p: typeof INV_BASE): number {
  return inventoryFillRate(p).baseStock;
}

export function fillAtStock(
  demandRate: number,
  leadTime: number,
  demandCv: number,
  stock: number,
) {
  const sigma = demandRate * demandCv * Math.sqrt(Math.max(leadTime, 1e-9));
  const ddlt = demandRate * leadTime;
  const z = (stock - ddlt) / Math.max(sigma, 1e-9);
  return inventoryFillRate({ demandRate, leadTime, demandCv, z });
}

export type InvApply = {
  leadTime: number;
  demandCv: number;
  z: number;
  multiples?: boolean;
};

export const INV_SCENARIOS: IntroScenario<InvApply>[] = [
  {
    id: "I1",
    label: "Buffer 1× → 2× → 3×",
    say: "Stok tambahan makin tidak sebanding.",
    valid: true,
    apply: { leadTime: 4, demandCv: 0.35, z: 1.85, multiples: true },
  },
  {
    id: "I2",
    label: "CV naik, stok tetap",
    say: "Permintaan lebih liar, stok yang sama tidak cukup.",
    valid: true,
    apply: { leadTime: 4, demandCv: 0.8, z: 1 },
  },
  {
    id: "I3",
    label: "Lead time memanjang, stok tetap",
    say: "Pasokan lebih lama = stok lama ketinggalan.",
    valid: true,
    apply: { leadTime: 9, demandCv: 0.35, z: 1 },
  },
];

export const INV_Z_STEPS = [0.4, 1.05, 1.85] as const;

/** Intro inventory axis: Y = base-stock S, X = fill rate. Curve starts at FR near 0. */
export const INV_Y_MAX = 30;

export function invCurve(leadTime: number, demandCv: number) {
  const series: { inv: number; fr: number; s: number }[] = [];
  for (let s = 0; s <= INV_Y_MAX; s++) {
    const r = fillAtStock(INV_BASE.demandRate, leadTime, demandCv, s);
    series.push({
      inv: s,
      s,
      fr: r.fillRate * 100,
    });
  }
  return series.sort((a, b) => a.fr - b.fr || a.s - b.s);
}

export function invPoint(leadTime: number, demandCv: number, z: number) {
  const r = inventoryFillRate({
    demandRate: INV_BASE.demandRate,
    leadTime,
    demandCv,
    z,
  });
  const S = Math.max(0, r.baseStock);
  const atS = fillAtStock(INV_BASE.demandRate, leadTime, demandCv, S);
  return { inv: S, fr: atS.fillRate * 100, baseStock: S };
}

export function invFixedStockPoint(leadTime: number, demandCv: number) {
  const S = stockOf(INV_BASE);
  const r = fillAtStock(INV_BASE.demandRate, leadTime, demandCv, S);
  return {
    inv: S,
    fr: r.fillRate * 100,
    baseStock: S,
    S,
  };
}

/* ── Control & CONWIP ──
   Sistem demo bersama: te=1, m=2, stations=4 → T0=4, rb=2, W0=8
   V=0.5 → Wopt ≈ 14  |  LITTLE_BASE (8,2,4) = best-case di W0
*/

export const CONTROL_DEMO = {
  te: DEMO_SYSTEM.te,
  m: DEMO_SYSTEM.m,
  stations: DEMO_SYSTEM.stations,
  thDemand: 1.9,
  ca: DEMO_SYSTEM.ca,
  ce: DEMO_SYSTEM.ce,
  /** ≈ Wopt */
  conwipBase: DEMO_SYSTEM.Wopt,
} as const;

export type ControlApply = { conwip: number };

export const CONTROL_SCENARIOS: IntroScenario<ControlApply>[] = [
  {
    id: "C1",
    label: "CONWIP di bawah W0",
    say: "Sistem kelaparan — TH belum penuh, CT dekat T₀. Di Little, WIP kecil dengan TH rendah. Menambah WIP masih menambah output.",
    valid: true,
    apply: { conwip: 4 },
  },
  {
    id: "C2",
    label: "CONWIP ≈ Wopt",
    say: "Zona seimbang di Wopt≈14. TH mendekati rb=2 (kapasitas Little), CT terkendali. Ini Control yang baik.",
    valid: true,
    apply: { conwip: 14 },
  },
  {
    id: "C3",
    label: "CONWIP jauh di atas W0",
    say: "WIP berlebih hanya memanjangkan CT (lihat Little: WIP↑ → CT↑ bila TH tetap). TH hampir tidak naik.",
    valid: true,
    apply: { conwip: 28 },
  },
];

export function controlChart(conwip: number) {
  return buildWipThCtChart({
    te: CONTROL_DEMO.te,
    m: CONTROL_DEMO.m,
    stations: CONTROL_DEMO.stations,
    thDemand: CONTROL_DEMO.thDemand,
    ca: CONTROL_DEMO.ca,
    ce: CONTROL_DEMO.ce,
    conwip,
    wipMax: 64,
  });
}

export function formatTriple(p: LittlePoint): string {
  return `WIP=${formatNum(p.wip)} · TH=${formatNum(p.th)} · CT=${formatNum(p.ct)}`;
}

export function formatKingman(p: KingmanPoint): string {
  const r = kingmanFrom(p);
  return `ū=${formatPct(p.u)} · V=${formatNum(p.v)} · CT/te=${formatNum(r.ratio)}`;
}

export { formatNum, formatNumber, formatPct, formatPctInt, formatAxisTick };
