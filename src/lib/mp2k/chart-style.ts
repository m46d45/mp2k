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
