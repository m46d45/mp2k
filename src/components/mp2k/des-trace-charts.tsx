import { useEffect, useState } from "react";
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ReferenceLine,
} from "recharts";
import { ChevronDown, ChevronRight } from "lucide-react";
import { useMp2k } from "@/lib/mp2k/store";
import { useCostLab } from "@/lib/mp2k/cost-store";
import { formatNum, formatPct, formatPctInt, formatAxisTick } from "@/lib/mp2k/ops-science";
import { TRACE_AXES, axisTicksRange } from "@/lib/mp2k/chart-style";

const C_M = "#2563eb";
const C_N = "#f97316";
const C_F = "#0f766e";
const C_WIP = "#7c3aed";
const C_CONWIP = "#f97316";
const GRID = "#e5e7eb";
const MUTED = "#6b7280";

/**
 * Fase 2: jejak waktu lab DES di Simulasi (toggle).
 * Data dari store.desTrace — tidak mengubah engine.
 */
export function DesTraceCharts() {
  const [open, setOpen] = useState(false);
  const trace = useMp2k((s) => s.desTrace ?? []);
  const conwip = useMp2k((s) => s.desParams.conwip);
  const tTarget = useCostLab((s) => s.rates.tTarget);
  const hydrateCost = useCostLab((s) => s.hydrate);
  useEffect(() => {
    hydrateCost();
  }, [hydrateCost]);
  const ready = trace.length > 1;
  const tracedMax = ready ? Math.max(...trace.map((p) => p.wip), 0) : 0;
  const recordedMax = useMp2k((s) => s.desMetrics?.maxWip ?? 0);
  const maxWip = Math.max(tracedMax, recordedMax);
  const conwipInView = ready && conwip <= TRACE_AXES.wipMax;
  const tTicks = axisTicksRange(0, TRACE_AXES.tMax, TRACE_AXES.tStep);
  const wipTicks = axisTicksRange(0, TRACE_AXES.wipMax, TRACE_AXES.wipStep);

  return (
    <div className="rounded-[var(--radius-md)] border border-border bg-surface">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex min-h-11 w-full items-center justify-between gap-2 px-4 py-2.5 text-left hover:bg-elevated/60"
      >
        <span className="flex flex-wrap items-center gap-2">
          {open ? (
            <ChevronDown className="size-4 text-muted" />
          ) : (
            <ChevronRight className="size-4 text-muted" />
          )}
          <span className="text-sm font-medium text-fg">Jejak waktu</span>
          <span className="rounded-full border border-border px-2 py-0.5 text-[10px] text-muted">
            {ready ? `${trace.length} titik lab` : "setelah Run all"}
          </span>
        </span>
        <span className="text-[10px] text-faint">M · N · F + WIP</span>
      </button>

      {open ? (
        <div className="space-y-4 border-t border-border px-4 pb-4 pt-3">
          <p className="rounded-[var(--radius-sm)] border border-dashed border-border bg-elevated px-3 py-2 text-[11px] text-muted leading-relaxed">
            Jejak <strong className="text-fg">run lab</strong> (estimasi produktivitas),{" "}
            <strong className="text-fg">bukan</strong> kalender proyek / deadline owner.
          </p>

          {!ready ? (
            <p className="text-xs text-muted leading-relaxed">
              Jalankan <strong className="text-fg">Run all</strong> dulu agar deret waktu terisi.
            </p>
          ) : (
            <>
              <div>
                <p className="text-[11px] font-medium uppercase tracking-wide text-faint">
                  Jejak utilisasi
                </p>
                <p className="mt-0.5 text-[11px] text-muted">
                  u instan per moda — garis tangga sibuk/idle, bukan rata-rata Kingman. Garis tegak =
                  T_target.
                </p>
                <div className="mt-2 h-[200px] w-full sm:h-[220px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={trace} margin={{ top: 8, right: 12, left: 0, bottom: 16 }}>
                      <CartesianGrid stroke={GRID} strokeDasharray="3 3" />
                      <XAxis
                        dataKey="t"
                        type="number"
                        domain={[0, TRACE_AXES.tMax]}
                        ticks={tTicks}
                        tick={{ fill: MUTED, fontSize: 11 }}
                        tickFormatter={(v) => formatAxisTick(Number(v))}
                        label={{
                          value: "t (hari lab)",
                          position: "insideBottom",
                          offset: -6,
                          fill: MUTED,
                          fontSize: 11,
                        }}
                      />
                      <YAxis
                        domain={[0, 1]}
                        ticks={[0, 0.25, 0.5, 0.75, 1]}
                        tick={{ fill: MUTED, fontSize: 11 }}
                        tickFormatter={(v) => formatPctInt(v)}
                        width={42}
                      />
                      <Tooltip
                        formatter={(v: number, name: string) => [formatPct(v), name]}
                        labelFormatter={(t: number) => `t ${formatNum(t)} hari`}
                      />
                      <Legend verticalAlign="top" height={24} wrapperStyle={{ fontSize: 11 }} />
                      <ReferenceLine
                        x={tTarget}
                        stroke="#64748b"
                        strokeDasharray="4 3"
                        label={{
                          value: `T_target = ${formatNum(tTarget, 0)} hari`,
                          position: "insideTopRight",
                          fill: MUTED,
                          fontSize: 10,
                        }}
                      />
                      <Line
                        type="stepAfter"
                        dataKey="utilM"
                        name="M"
                        stroke={C_M}
                        strokeWidth={1.75}
                        dot={false}
                        isAnimationActive={false}
                      />
                      <Line
                        type="stepAfter"
                        dataKey="utilN"
                        name="N"
                        stroke={C_N}
                        strokeWidth={1.75}
                        dot={false}
                        isAnimationActive={false}
                      />
                      <Line
                        type="stepAfter"
                        dataKey="utilF"
                        name="F"
                        stroke={C_F}
                        strokeWidth={1.75}
                        dot={false}
                        isAnimationActive={false}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div>
                <p className="text-[11px] font-medium uppercase tracking-wide text-faint">
                  Jejak WIP
                </p>
                <p className="mt-0.5 text-[11px] text-muted">
                  WIP = job antre + sedang diproses. Jejak bisa di-downsample, jadi angka maks di bawah memakai puncak run yang tercatat mesin.
                  {" "}
                  Garis oranye = plafon <strong className="text-fg">CONWIP</strong> (Control). Garis tegak = T_target.
                </p>
                <div className="mt-2 h-[180px] w-full sm:h-[200px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={trace} margin={{ top: 8, right: 12, left: 0, bottom: 16 }}>
                      <CartesianGrid stroke={GRID} strokeDasharray="3 3" />
                      <XAxis
                        dataKey="t"
                        type="number"
                        domain={[0, TRACE_AXES.tMax]}
                        ticks={tTicks}
                        tick={{ fill: MUTED, fontSize: 11 }}
                        tickFormatter={(v) => formatAxisTick(Number(v))}
                        label={{
                          value: "t (hari lab)",
                          position: "insideBottom",
                          offset: -6,
                          fill: MUTED,
                          fontSize: 11,
                        }}
                      />
                      <YAxis
                        domain={[0, TRACE_AXES.wipMax]}
                        ticks={wipTicks}
                        allowDecimals={false}
                        tickFormatter={(v) => formatAxisTick(Number(v))}
                        tick={{ fill: MUTED, fontSize: 11 }}
                        width={32}
                      />
                      <Tooltip
                        formatter={(v: number, name: string) => [formatNum(v), name]}
                        labelFormatter={(t: number) => `t ${formatNum(t)} hari`}
                      />
                      <Legend
                        verticalAlign="top"
                        height={24}
                        wrapperStyle={{ fontSize: 11 }}
                        payload={[
                          { value: "WIP", type: "line", color: C_WIP },
                          { value: "Batas CONWIP", type: "line", color: C_CONWIP },
                        ]}
                      />
                      <ReferenceLine
                        x={tTarget}
                        stroke="#64748b"
                        strokeDasharray="4 3"
                        label={{
                          value: `T_target = ${formatNum(tTarget, 0)} hari`,
                          position: "insideTopRight",
                          fill: MUTED,
                          fontSize: 10,
                        }}
                      />
                      {conwipInView ? (
                        <ReferenceLine
                          y={conwip}
                          stroke={C_CONWIP}
                          strokeDasharray="4 3"
                          strokeWidth={1.5}
                          label={{
                            value: `CONWIP=${formatNum(conwip, 0)}`,
                            position: "insideBottomRight",
                            fill: C_CONWIP,
                            fontSize: 11,
                          }}
                        />
                      ) : null}
                      <Line
                        type="monotone"
                        dataKey="wip"
                        name="WIP"
                        stroke={C_WIP}
                        strokeWidth={2}
                        dot={false}
                        isAnimationActive={false}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
                {!conwipInView && ready ? (
                  <p className="mt-1.5 rounded-[var(--radius-sm)] border border-dashed border-orange-300/60 bg-orange-50/50 px-2.5 py-1.5 text-[11px] text-muted leading-relaxed">
                    <strong className="text-fg">CONWIP = {formatNum(conwip, 0)}</strong> di atas sumbu Y 0–30
                    (WIP maks {formatNum(maxWip)}). Plafon Control praktis tidak mengikat pada jejak ini —
                    bandingkan preset <strong className="text-fg">CONWIP ketat</strong> (4).
                  </p>
                ) : (
                  <p className="mt-1.5 text-[11px] text-muted leading-relaxed">
                    CONWIP aktif = {formatNum(conwip, 0)}. WIP maks run = {formatNum(maxWip)}.
                    Sistem demo Pengenalan: W0=8 · Wopt≈14. Preset <strong className="text-fg">WIP bebas</strong>{" "}
                    (push, CONWIP 40) vs <strong className="text-fg">CONWIP ketat</strong> (4).
                  </p>
                )}
              </div>

              <ul className="list-disc space-y-1 pl-4 text-[11px] text-muted leading-relaxed">
                <li>
                  u rata-rata di Kingman ≠ pola sibuk/idle harian di sini.
                </li>
                <li>
                  WIP lab bisa naik di awal run lalu mendatar — beda dengan sisa pekerjaan proyek yang turun ke nol di tanggal selesai.
                </li>
                <li>
                  Garis CONWIP = batas Control. Jika WIP menempel ke garis, plafon mengikat; jika jauh di bawah, yang membatasi resource/kapasitas.
                </li>
              </ul>
            </>
          )}
        </div>
      ) : null}
    </div>
  );
}
