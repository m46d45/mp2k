/** Shared operating-curve series. Same names and colors on Pengenalan, Kasus, and Analitik. */
export const CURVE_SERIES = {
  thBest: { name: "TH best", color: "#9ca3af", dash: "6 4", width: 1.5 },
  thVar: { name: "TH +var", color: "#2563eb", width: 2.25 },
  ctBest: { name: "CT best", color: "#d1d5db", dash: "4 3", width: 1.25 },
  ctVar: { name: "CT +var", color: "#f59e0b", width: 2 },
} as const;

export const THEORY_POINT = "#111111";
export const DES_POINT = "#ea580c";

/** Round a chart domain up so axis labels stay short. */
export function niceCeil(n: number, step = 1): number {
  if (!Number.isFinite(n) || n <= 0) return step;
  return Math.ceil(n / step - 1e-9) * step;
}

/** Linear interpolation of a WIP series. Used so cards match the +var curve. */
export function sampleCurve<T extends { wip: number }>(
  series: T[],
  wip: number,
  key: keyof T,
): number {
  if (!series.length) return 0;
  if (wip <= series[0].wip) return Number(series[0][key]);
  for (let i = 1; i < series.length; i++) {
    if (series[i].wip + 1e-9 >= wip) {
      const a = series[i - 1];
      const b = series[i];
      const span = b.wip - a.wip;
      const t = span > 1e-9 ? (wip - a.wip) / span : 0;
      return Number(a[key]) + t * (Number(b[key]) - Number(a[key]));
    }
  }
  return Number(series[series.length - 1][key]);
}

export function axisTicks(max: number, count = 5): number[] {
  const top = niceCeil(max, max >= 20 ? 2 : 1);
  const step = top / count;
  const ticks: number[] = [];
  for (let i = 0; i <= count; i++) ticks.push(Math.round(step * i * 1000) / 1000);
  return ticks;
}

export function axisTicksRange(min: number, max: number, step: number): number[] {
  const ticks: number[] = [];
  for (let v = min; v <= max + step * 1e-9; v += step) {
    ticks.push(Math.round(v * 1000) / 1000);
  }
  return ticks;
}

/** Pengenalan Control & CONWIP — locked across scenarios. */
export const CONTROL_AXES = {
  wipMax: 64,
  wipStep: 8,
  thMax: 2.5,
  thStep: 0.5,
  ctMax: 32,
  ctStep: 8,
} as const;

/** Analitik operating curve — locked across the 6 DES presets. */
export const ANALYTICS_CURVE_AXES = {
  wipMax: 90,
  wipStep: 10,
  thMax: 12,
  thStep: 2,
  ctMax: 24,
  ctStep: 4,
} as const;

export const TRACE_AXES = {
  tMax: 80,
  tStep: 10,
  wipMax: 30,
  wipStep: 5,
} as const;

export const COST_Y_MAX = 1500;
export const COST_Y_STEP = 250;
export const COST_Y_TICKS = axisTicksRange(0, COST_Y_MAX, COST_Y_STEP);
export const COST_BAR_MAX_SIZE = 84;

export const INV_ANALYTICS_Y_MAX = 16;
export const INV_ANALYTICS_Y_STEP = 4;

export const KINGMAN_Y_TICKS = [0, 2, 4, 6, 8, 10];

/** Next clean Kingman ceiling when a point exceeds 10. */
export function kingmanAxisMax(peak: number): number {
  if (!Number.isFinite(peak) || peak <= 10) return 10;
  const candidates = [12, 16, 20, 24, 32, 40, 48];
  return candidates.find((c) => c + 1e-9 >= peak) ?? niceCeil(peak, 4);
}

export function costAxisMax(peak: number, floor = COST_Y_MAX): number {
  if (!Number.isFinite(peak) || peak <= floor) return floor;
  return niceCeil(peak, COST_Y_STEP);
}

/**
 * Cost sweep Y domain always starts at 0.
 * Stock sweep: if S=0 spikes far above the rest, keep 0–1.500 and report overflow
 * so the remaining lines stay readable.
 */
export function costSweepScale(
  points: { x: number; total: number; Kapasitas: number; Inventori: number; Waktu: number }[],
  lever: "S" | "conwip" | "m",
): { yMax: number; ticks: number[]; overflow: number | null } {
  const values = points.flatMap((p) => [p.total, p.Kapasitas, p.Inventori, p.Waktu]);
  const finite = values.filter((v) => Number.isFinite(v));
  const peak = finite.length ? Math.max(...finite) : 0;
  if (lever === "S" && points.length >= 2) {
    const s0 = points.find((p) => p.x === 0);
    const rest = points.filter((p) => p.x !== 0).flatMap((p) => [p.total, p.Kapasitas, p.Inventori, p.Waktu]);
    const restMax = rest.length ? Math.max(...rest) : 0;
    if (s0 && s0.total > COST_Y_MAX && s0.total > restMax * 1.6) {
      return { yMax: COST_Y_MAX, ticks: COST_Y_TICKS, overflow: s0.total };
    }
  }
  const yMax = costAxisMax(peak);
  return { yMax, ticks: axisTicksRange(0, yMax, COST_Y_STEP), overflow: null };
}
