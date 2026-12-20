import { useEffect, useRef, useState } from "react";
import {
  DEFAULT_OPS,
  type OpId,
  type OpParams,
  type SolveFor,
  type CalcSnapshot,
  formatNum,
  formatPct,
  formatAxisTick,
  runCalculation,
  KINGMAN_V_LEVELS,
  buildKingmanChart,
} from "@/lib/mp2k/ops-science";
import { DES_METRIC_COLORS } from "@/lib/mp2k/des/operating-point";
import { seedAnalyticsFromDes, operatingZoneNote } from "@/lib/mp2k/des/analytics-map";
import { offsetHRefLabel, staggeredRefLabel } from "@/components/mp2k/chart-labels";
import {
  ANALYTICS_CURVE_AXES,
  CURVE_SERIES,
  INV_ANALYTICS_Y_MAX,
  INV_ANALYTICS_Y_STEP,
  KINGMAN_Y_TICKS,
  THEORY_POINT,
  axisTicksRange,
  kingmanAxisMax,
} from "@/lib/mp2k/chart-style";
import { useMp2k } from "@/lib/mp2k/store";
import { DesOperatingStrip, useDesOperatingPoint } from "@/components/mp2k/des-operating-strip";
import { LabExportBar } from "@/components/mp2k/lab-export";
import { cn } from "@/lib/utils";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Play, RotateCcw } from "lucide-react";
import {
  ResponsiveContainer,
  ComposedChart,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceDot,
  ReferenceLine,
  Legend,
  Area,
} from "recharts";

type CalcTab = "little" | "kingman" | "inventory" | "operating";
const CALC_TABS: { id: CalcTab; label: string }[] = [
  { id: "little", label: "Little's Law" },
  { id: "kingman", label: "Kingman" },
  { id: "inventory", label: "Inventory / FR" },
  { id: "operating", label: "Kurva gabungan & CONWIP" },
];
const GRID = "#e5e7eb";
const MUTED = "#6b7280";

export function OpsPanel() {
  const desPoint = useDesOperatingPoint();
  const desMetrics = useMp2k((s) => s.desMetrics);
  const [ops, setOps] = useState<OpParams[]>(() => DEFAULT_OPS.map((o) => ({ ...o })));
  const [opId, setOpId] = useState<OpId>("system");
  const [calcTab, setCalcTab] = useState<CalcTab>("little");
  const [solveFor] = useState<SolveFor>("wip");
  const [littleOverride, setLittleOverride] = useState({ wip: "", th: "", ct: "" });
  const [snapshot, setSnapshot] = useState<CalcSnapshot | null>(null);
  const [dirty, setDirty] = useState(true);
  const [autoNote, setAutoNote] = useState(false);
  const lastSeedKey = useRef<string>("");
  const op = ops.find((o) => o.id === opId) ?? ops[0];

  function markDirty() {
    setDirty(true);
  }
  function updateOp(patch: Partial<OpParams>) {
    setOps((prev) => prev.map((o) => (o.id === opId ? { ...o, ...patch } : o)));
    markDirty();
  }
  function resetOps() {
    setOps(DEFAULT_OPS.map((o) => ({ ...o })));
    setLittleOverride({ wip: "", th: "", ct: "" });
    setSnapshot(null);
    setDirty(true);
    lastSeedKey.current = "";
    setAutoNote(false);
  }

  function applyDesSeed() {
    if (!desPoint.ready || !desMetrics) return null;
    const seeded = seedAnalyticsFromDes(desPoint.params, desMetrics, desPoint.complete);
    if (!seeded) return null;
    const nextOps = DEFAULT_OPS.map((o) => (o.id === "system" ? { ...seeded.systemOp } : { ...o }));
    const override = {
      wip: String(Number(seeded.little.wip.toFixed(3))),
      th: String(Number(seeded.little.th.toFixed(3))),
      ct: String(Number(seeded.little.ct.toFixed(3))),
    };
    return { nextOps, override, systemOp: nextOps.find((o) => o.id === "system")! };
  }

  function seedFromDes() {
    const seeded = applyDesSeed();
    if (!seeded) return;
    setOps(seeded.nextOps);
    setOpId("system");
    setLittleOverride(seeded.override);
    setDirty(true);
    setAutoNote(false);
  }

  function startCalculation() {
    const current = ops.find((o) => o.id === opId) ?? ops[0];
    setSnapshot(runCalculation(current, solveFor, littleOverride));
    setDirty(false);
    requestAnimationFrame(() => {
      document.getElementById("ops-charts")?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }

  /** Auto-isi + hitung saat DES siap / run baru selesai. */
  useEffect(() => {
    if (!desPoint.ready || !desPoint.complete) return;
    const key = `${desPoint.simTime.toFixed(4)}|${desPoint.th.toFixed(4)}|${desPoint.wip.toFixed(4)}`;
    if (key === lastSeedKey.current) return;
    lastSeedKey.current = key;
    const seeded = applyDesSeed();
    if (!seeded) return;
    setOps(seeded.nextOps);
    setOpId("system");
    setLittleOverride(seeded.override);
    setSnapshot(runCalculation(seeded.systemOp, "wip", seeded.override));
    setDirty(false);
    setAutoNote(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only re-seed when DES operating point changes
  }, [desPoint.ready, desPoint.complete, desPoint.simTime, desPoint.th, desPoint.wip]);

  return (
    <div className="space-y-5">
      <DesOperatingStrip variant="full" />
      <LabExportBar />
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold tracking-tight">Hitung sistem produksi</h2>
          <p className="mt-1 max-w-2xl text-sm text-muted leading-relaxed">
            Setelah Run DES selesai, parameter dan kurva{" "}
            <strong className="text-fg">otomatis diisi</strong> dari titik operasi. Marker oranye =
            posisi DES. Tombol di bawah untuk isi ulang manual atau hitung ulang.
          </p>
          {autoNote ? (
            <p className="mt-1 text-xs text-teal-800">
              Terisi otomatis dari DES terakhir. Ubah parameter lalu tekan Mulai perhitungan jika
              perlu.
            </p>
          ) : null}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={resetOps}>
            <RotateCcw className="size-3.5" /> Reset
          </Button>
          <Button variant="outline" size="sm" onClick={seedFromDes} disabled={!desPoint.ready}>
            Isi dari DES
          </Button>
          <Button size="lg" onClick={startCalculation} className="min-w-[11rem]">
            <Play className="size-4" /> Mulai perhitungan
          </Button>
        </div>
      </div>
      {dirty && (
        <div className="rounded-[var(--radius-sm)] border border-border bg-elevated px-4 py-3 text-sm text-muted">
          Parameter berubah atau belum dihitung.{" "}
          <button type="button" className="font-medium text-fg underline underline-offset-2" onClick={startCalculation}>
            Mulai perhitungan
          </button>
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        {ops.map((o) => (
          <button
            key={o.id}
            type="button"
            onClick={() => {
              setOpId(o.id);
              markDirty();
            }}
            className={cn(
              "min-h-11 rounded-[var(--radius-sm)] border px-3 py-2 text-left text-xs sm:text-sm",
              opId === o.id ? "border-fg bg-primary text-primary-fg" : "border-border bg-surface text-muted hover:text-fg",
            )}
          >
            <span className="font-mono text-[10px] opacity-70">{o.mode}</span>
            <span className="mt-0.5 block font-medium">{o.name}</span>
          </button>
        ))}
      </div>
      <Card>
        <CardHeader className="pb-2">
          <div className="flex flex-wrap items-center gap-2">
            <CardTitle className="text-base">Parameter operasi</CardTitle>
            <Badge variant="default">{op.mode}</Badge>
            {dirty ? <Badge variant="warn">belum dihitung</Badge> : <Badge variant="success">sudah dihitung</Badge>}
          </div>
          <CardDescription>te · stations · TH stasiun · m · c_a/c_e · S · CONWIP — selaraskan dengan DES</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <NumField label="te bottleneck" unit="TH_max=m/te" value={op.te} min={0.01} step={0.05} onChange={(v) => updateOp({ te: v })} />
            <NumField label="stations" unit="T0=te×stations" value={op.stations} min={1} step={1} integer onChange={(v) => updateOp({ stations: v })} />
            <NumField label="TH stasiun" unit="job/hari" value={Number(op.th.toFixed(3))} min={0} step={0.05} onChange={(v) => updateOp({ th: v })} />
            <NumField label="m resource" unit="paralel" value={op.m} min={1} step={1} integer onChange={(v) => updateOp({ m: v })} />
            <NumField label="CONWIP" unit="0=auto Wopt" value={op.conwip} min={0} step={0.5} onChange={(v) => updateOp({ conwip: v })} />
            <NumField label="c_a" unit="CV kedatangan" value={op.ca} min={0} step={0.05} onChange={(v) => updateOp({ ca: v })} />
            <NumField label="c_e" unit="CV proses" value={op.ce} min={0} step={0.05} onChange={(v) => updateOp({ ce: v })} />
            <NumField label="CV demand" unit="inventory" value={op.demandCv} min={0} step={0.05} onChange={(v) => updateOp({ demandCv: v })} />
            <NumField label="Lead time L" unit="hari" value={op.leadTime} min={0.1} step={0.5} onChange={(v) => updateOp({ leadTime: v })} />
            <NumField label="Base-stock S" unit="panel" value={op.baseStock} min={0} step={1} integer onChange={(v) => updateOp({ baseStock: v })} />
            <NumField label="λ panel" unit="job/hari" value={Number(op.panelDemandRate.toFixed(3))} min={0} step={0.05} onChange={(v) => updateOp({ panelDemandRate: v })} />
          </div>
        </CardContent>
      </Card>
      <div className="flex justify-center">
        <Button size="lg" className="min-w-[14rem]" onClick={startCalculation}>
          <Play className="size-4" /> Mulai perhitungan
        </Button>
      </div>
      {snapshot && (
        <div id="ops-charts" className="space-y-4">
          <div className="border-b border-border">
            <div className="flex gap-0 overflow-x-auto">
              {CALC_TABS.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setCalcTab(t.id)}
                  className={cn(
                    "min-h-11 shrink-0 border-b-2 px-4 py-2.5 text-sm font-medium",
                    calcTab === t.id ? "border-fg text-fg" : "border-transparent text-muted hover:text-fg",
                  )}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>
          {calcTab === "little" && <LittleChart snap={snapshot} desPoint={desPoint} />}
          {calcTab === "kingman" && <KingmanChart snap={snapshot} desPoint={desPoint} />}
          {calcTab === "inventory" && <InventoryChart snap={snapshot} desPoint={desPoint} />}
          {calcTab === "operating" && <OperatingConwipChart snap={snapshot} desPoint={desPoint} />}
        </div>
      )}
      {!snapshot && (
        <Card className="border-dashed">
          <CardContent className="flex flex-col items-center gap-4 py-12 text-center">
            <p className="max-w-md text-sm text-muted leading-relaxed">
              Tekan <strong className="text-fg">Mulai perhitungan</strong> untuk empat grafik (termasuk Kurva gabungan & CONWIP).
            </p>
            <Button size="lg" onClick={startCalculation}>
              <Play className="size-4" /> Mulai perhitungan
            </Button>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

type DesPt = ReturnType<typeof useDesOperatingPoint>;

function LittleChart({ snap, desPoint }: { snap: CalcSnapshot; desPoint: DesPt }) {
  const { little } = snap;
  const wipLittle = little.th * little.ct;
  const th = Math.max(little.th, 1e-6);
  const wipMax = 20;
  const ctMax = 8;
  const isolines = [1, 2, 4, 6].filter((v) => Math.abs(v - th) > 0.15);
  const series = Array.from({ length: 41 }, (_, i) => {
    const wip = (wipMax * i) / 40;
    const row: Record<string, number> = { wip, ctActive: wip / th };
    for (const iso of isolines) row[`th${iso}`] = wip / iso;
    return row;
  });
  return (
    <div className="space-y-3">
      <p className="rounded-[var(--radius-sm)] border border-border bg-elevated/60 px-3 py-2 text-sm text-muted">
        Little&apos;s Law: <strong className="text-fg">CT = WIP / TH</strong>. Setiap garis adalah isoline TH tetap —
        WIP naik, CT naik linier. Titik operasi skenario aktif jatuh di garis TH-nya.
      </p>
      <div className="grid gap-3 sm:grid-cols-4 font-mono text-xs">
        <div>WIP DES={formatNum(little.wip)}</div>
        <div>TH={formatNum(little.th)}</div>
        <div>CT={formatNum(little.ct)}</div>
        <div>TH×CT={formatNum(wipLittle)} · Δ={formatNum(little.wip - wipLittle)}</div>
      </div>
      <div className="h-[360px] w-full">
        <ResponsiveContainer width="100%" height={360}>
          <LineChart data={series} margin={{ top: 28, right: 20, left: 10, bottom: 24 }}>
            <CartesianGrid stroke={GRID} strokeDasharray="3 3" />
            <XAxis
              dataKey="wip"
              type="number"
              domain={[0, wipMax]}
              ticks={axisTicksRange(0, wipMax, 4)}
              tickFormatter={(v) => formatAxisTick(Number(v))}
              tick={{ fill: MUTED, fontSize: 11 }}
              label={{ value: "WIP", position: "insideBottom", offset: -10, fill: MUTED, fontSize: 12 }}
            />
            <YAxis
              domain={[0, ctMax]}
              ticks={axisTicksRange(0, ctMax, 2)}
              tickFormatter={(v) => formatAxisTick(Number(v))}
              tick={{ fill: MUTED, fontSize: 11 }}
              label={{ value: "CT", angle: -90, position: "insideLeft", fill: MUTED, fontSize: 11 }}
            />
            <Tooltip
              formatter={(v: number, name: string) => [formatNum(v), name]}
              labelFormatter={(w) => `WIP ${formatNum(Number(w))}`}
            />
            <Legend verticalAlign="top" height={36} wrapperStyle={{ fontSize: 11 }} />
            {isolines.map((iso) => (
              <Line
                key={iso}
                type="linear"
                dataKey={`th${iso}`}
                name={`TH=${formatNum(iso, 0)}`}
                stroke="#d1d5db"
                strokeDasharray="4 3"
                strokeWidth={1.25}
                dot={false}
                isAnimationActive={false}
              />
            ))}
            <Line
              type="linear"
              dataKey="ctActive"
              name={`CT = WIP / TH (${formatNum(th)})`}
              stroke="#2563eb"
              strokeWidth={2.25}
              dot={false}
              isAnimationActive={false}
            />
            <ReferenceDot
              x={Math.min(wipMax, Math.max(0, little.wip))}
              y={Math.min(ctMax, Math.max(0, little.ct))}
              r={6}
              fill={THEORY_POINT}
              stroke="#fff"
              strokeWidth={2}
            />
            {desPoint.ready ? (
              <ReferenceDot
                x={Math.min(wipMax, Math.max(0, desPoint.wip))}
                y={Math.min(ctMax, Math.max(0, desPoint.ct))}
                r={7}
                fill={DES_METRIC_COLORS.des}
                stroke="#fff"
                strokeWidth={2}
              />
            ) : null}
          </LineChart>
        </ResponsiveContainer>
      </div>
      <p className="text-xs text-muted">
        Titik hitam = angka Little yang dihitung. Titik oranye = DES. Jika TH tetap, menggandakan WIP menggandakan CT.
        Kurva gabungan TH/CT vs WIP ada di tab <strong className="text-fg">Kurva gabungan & CONWIP</strong>.
      </p>
    </div>
  );
}

function KingmanChart({ snap, desPoint }: { snap: CalcSnapshot; desPoint: DesPt }) {
  const { kingman, op } = snap;
  const peak = Math.max(
    snap.kingmanChart.point.ctRatio,
    desPoint.ready ? desPoint.ctRatioBot : 0,
    10,
  );
  const yMax = kingmanAxisMax(peak);
  const kingmanChart =
    yMax === snap.kingmanChart.yMax
      ? snap.kingmanChart
      : buildKingmanChart({
          te: op.te,
          m: op.m,
          ca: op.ca,
          ce: op.ce,
          th: op.th,
          yMax,
        });
  const yTicks = yMax === 10 ? KINGMAN_Y_TICKS : axisTicksRange(0, yMax, yMax <= 16 ? 2 : 4);
  const desOverflow = desPoint.ready && desPoint.ctRatioBot > yMax;
  return (
    <div className="space-y-3">
      <p className="font-mono text-xs text-muted">
        {op.name}: te={formatNum(op.te)} · u={formatPct(kingman.u)} · V={formatNum(kingmanChart.Vop)}
      </p>
      <div className="h-[360px] w-full">
        <ResponsiveContainer width="100%" height={360}>
          <LineChart data={kingmanChart.series} margin={{ top: 20, right: 20, left: 10, bottom: 24 }}>
            <CartesianGrid stroke={GRID} strokeDasharray="3 3" />
            <XAxis
              dataKey="u"
              type="number"
              domain={[0, 1]}
              ticks={[0, 0.2, 0.4, 0.6, 0.8, 1]}
              tickFormatter={(v) => formatNum(v, 1)}
              tick={{ fill: MUTED, fontSize: 11 }}
              label={{ value: "Utilisasi (u)", position: "insideBottom", offset: -10, fill: MUTED, fontSize: 12 }}
            />
            <YAxis
              domain={[0, yMax]}
              ticks={yTicks}
              tickFormatter={(v) => formatAxisTick(Number(v))}
              tick={{ fill: MUTED, fontSize: 11 }}
              label={{ value: "CT/te", angle: -90, position: "insideLeft", fill: MUTED, fontSize: 11 }}
            />
            <Tooltip
              formatter={(v: number, name: string) => [formatNum(v), name]}
              labelFormatter={(u) => `u ${formatNum(Number(u))}`}
            />
            <Legend verticalAlign="top" height={40} wrapperStyle={{ fontSize: 11 }} />
            {KINGMAN_V_LEVELS.map((lv) => (
              <Line key={lv.key} type="monotone" dataKey={lv.key} name={lv.label} stroke={lv.color} strokeWidth={lv.v === 0 ? 1.5 : 2.25} strokeDasharray={lv.v === 0 ? "6 4" : undefined} dot={false} connectNulls={false} isAnimationActive={false} />
            ))}
            <ReferenceDot
              x={kingmanChart.point.u}
              y={Math.min(yMax, Math.max(0, kingmanChart.point.ctRatio))}
              r={7}
              fill={THEORY_POINT}
              stroke="#fff"
              strokeWidth={2}
            />
            {desPoint.ready ? (
              <ReferenceDot
                x={Math.min(0.99, Math.max(0.01, desPoint.utilBot))}
                y={Math.min(yMax, Math.max(0, desPoint.ctRatioBot))}
                r={7}
                fill={DES_METRIC_COLORS.des}
                stroke="#fff"
                strokeWidth={2}
                label={
                  desOverflow
                    ? {
                        value: `DES ${formatNum(desPoint.ctRatioBot)}`,
                        position: "top",
                        fill: DES_METRIC_COLORS.des,
                        fontSize: 10,
                      }
                    : undefined
                }
              />
            ) : null}
          </LineChart>
        </ResponsiveContainer>
      </div>
      {desPoint.ready && desPoint.ctRatioBot > 10 ? (
        <p className="text-xs text-muted">
          Titik DES CT/te = {formatNum(desPoint.ctRatioBot)}
          {yMax > 10 ? ` · sumbu Y dinaikkan ke ${formatNum(yMax, 0)} agar tidak dijepit di 10.` : "."}
        </p>
      ) : null}
    </div>
  );
}

function InventoryChart({ snap, desPoint }: { snap: CalcSnapshot; desPoint: DesPt }) {
  const { inv, invChart, op } = snap;
  const yMax = INV_ANALYTICS_Y_MAX;
  return (
    <div className="space-y-3">
      <p className="font-mono text-xs text-muted">
        FR teori={formatPct(inv.fillRate)} · S={formatNum(op.baseStock)} · Ī teori={invChart.point.inv < 0.01 ? "<0.01" : formatNum(invChart.point.inv)}
        {desPoint.ready ? ` · Ī DES=${formatNum(desPoint.invProxy)} · FR DES=${formatPct(desPoint.fillRate)}` : ""}
      </p>
      <p className="text-xs text-muted leading-relaxed">
        Teori = base-stock S, λ panel yang ditawarkan, L panel. Sumbu Y = on-hand harapan (teori) atau rata-rata on-hand DES.
        Jika S masih di bawah λL, on-hand harapan hampir nol meski FR sudah di atas nol. Sumbu X mencakup FR rendah.
      </p>
      <div className="h-[360px] w-full">
        <ResponsiveContainer width="100%" height={360}>
          <ComposedChart data={invChart.series} margin={{ top: 20, right: 20, left: 10, bottom: 24 }}>
            <CartesianGrid stroke={GRID} strokeDasharray="3 3" />
            <XAxis dataKey="fr" type="number" domain={[0, 100]} ticks={[0, 20, 40, 60, 80, 100]} tickFormatter={(v) => formatAxisTick(Number(v))} tick={{ fill: MUTED, fontSize: 11 }} label={{ value: "Fill rate (%)", position: "insideBottom", offset: -10, fill: MUTED, fontSize: 12 }} />
            <YAxis domain={[0, yMax]} ticks={axisTicksRange(0, yMax, INV_ANALYTICS_Y_STEP)} tickFormatter={(v) => formatAxisTick(Number(v))} tick={{ fill: MUTED, fontSize: 11 }} label={{ value: "On-hand", angle: -90, position: "insideLeft", fill: MUTED, fontSize: 11 }} />
            <Tooltip formatter={(v: number, name: string) => [formatNum(v), name === "inv" ? "On-hand" : name]} labelFormatter={(fr) => `FR ${formatNum(Number(fr))}%`} />
            <Legend verticalAlign="top" height={32} wrapperStyle={{ fontSize: 11 }} />
            <Area type="monotone" dataKey="inv" name="Kurva teori" stroke={DES_METRIC_COLORS.fr} fill="#0f766e22" strokeWidth={2.5} dot={false} isAnimationActive={false} />
            <ReferenceDot x={Math.min(100, Math.max(0, invChart.point.fr))} y={invChart.point.inv} r={7} fill={THEORY_POINT} stroke="#fff" strokeWidth={2} />
            {desPoint.ready ? (
              <ReferenceDot x={Math.min(100, Math.max(0, desPoint.fillRate * 100))} y={desPoint.invProxy} r={7} fill={DES_METRIC_COLORS.des} stroke="#fff" strokeWidth={2} />
            ) : null}
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

function OperatingConwipChart({ snap, desPoint }: { snap: CalcSnapshot; desPoint: DesPt }) {
  const { wipThCt } = snap;
  const { meta, point, series, note } = wipThCt;
  const desConwip = desPoint.ready ? desPoint.params.conwip : meta.CONWIP;
  const zone = desPoint.ready
    ? operatingZoneNote({
        wip: desPoint.wip,
        maxWip: desPoint.maxWip,
        conwip: desConwip,
        w0: meta.W_min,
        wOpt: meta.W_opt,
      })
    : note;
  return (
    <div className="space-y-3">
      <p className="rounded-[var(--radius-sm)] border border-border bg-elevated/60 px-3 py-2 text-sm text-muted leading-relaxed">
        <strong className="text-fg">Kurva gabungan</strong> dari hasil run: X=WIP, Y kiri=TH, Y kanan=CT.
        Garis ungu = CONWIP. Titik oranye = DES empiris.
        Envelope TH/CT batas vs aktual = <strong className="text-fg">absolute benchmarking</strong>
        (kinerja vs batas teoritis sistem sendiri, bukan rata-rata industri).{note ? ` ${note}` : ""}
      </p>
      <div className="grid gap-2 sm:grid-cols-4 font-mono text-xs">
        <div className="rounded-[var(--radius-sm)] border border-border bg-elevated px-3 py-2">
          <p className="text-[10px] uppercase text-faint">W0</p>
          <p className="text-base font-semibold">{formatNum(meta.W_min)}</p>
        </div>
        <div className="rounded-[var(--radius-sm)] border border-border bg-elevated px-3 py-2">
          <p className="text-[10px] uppercase text-faint">Wopt</p>
          <p className="text-base font-semibold">{formatNum(meta.W_opt)}</p>
        </div>
        <div className="rounded-[var(--radius-sm)] border border-border bg-elevated px-3 py-2">
          <p className="text-[10px] uppercase text-faint">CONWIP param</p>
          <p className="text-base font-semibold">{formatNum(meta.CONWIP)}</p>
        </div>
        <div className="rounded-[var(--radius-sm)] border border-border bg-elevated px-3 py-2">
          <p className="text-[10px] uppercase text-faint">CONWIP DES</p>
          <p className="text-base font-semibold">{formatNum(desConwip)}</p>
        </div>
      </div>
      {!desPoint.ready ? (
        <p className="rounded-[var(--radius-sm)] border border-dashed border-border bg-elevated/40 px-3 py-2 text-sm text-muted">
          Belum ada run DES. Jalankan <strong className="text-fg">Simulasi → Run all</strong>, lalu{" "}
          <strong className="text-fg">Isi dari DES</strong> + <strong className="text-fg">Mulai perhitungan</strong>.
        </p>
      ) : null}
      <div className="h-[360px] w-full">
        <ResponsiveContainer width="100%" height={360}>
          <ComposedChart data={series} margin={{ top: 36, right: 40, left: 10, bottom: 24 }}>
            <CartesianGrid stroke={GRID} strokeDasharray="3 3" />
            <XAxis dataKey="wip" type="number" domain={[0, ANALYTICS_CURVE_AXES.wipMax]} ticks={axisTicksRange(0, ANALYTICS_CURVE_AXES.wipMax, ANALYTICS_CURVE_AXES.wipStep)} tickFormatter={(v) => formatAxisTick(Number(v))} tick={{ fill: MUTED, fontSize: 11 }} label={{ value: "WIP", position: "insideBottom", offset: -10, fill: MUTED, fontSize: 12 }} />
            <YAxis yAxisId="th" tick={{ fill: DES_METRIC_COLORS.th, fontSize: 11 }} domain={[0, ANALYTICS_CURVE_AXES.thMax]} ticks={axisTicksRange(0, ANALYTICS_CURVE_AXES.thMax, ANALYTICS_CURVE_AXES.thStep)} tickFormatter={(v) => formatAxisTick(Number(v))} label={{ value: "TH", angle: -90, position: "insideLeft", fill: DES_METRIC_COLORS.th, fontSize: 11 }} />
            <YAxis yAxisId="ct" orientation="right" tick={{ fill: DES_METRIC_COLORS.ct, fontSize: 11 }} domain={[0, ANALYTICS_CURVE_AXES.ctMax]} ticks={axisTicksRange(0, ANALYTICS_CURVE_AXES.ctMax, ANALYTICS_CURVE_AXES.ctStep)} tickFormatter={(v) => formatAxisTick(Number(v))} label={{ value: "CT", angle: 90, position: "insideRight", fill: DES_METRIC_COLORS.ct, fontSize: 11 }} />
            <Tooltip formatter={(v: number, name: string) => [formatNum(v), name]} labelFormatter={(w) => `WIP ${formatNum(Number(w))}`} />
            <Legend verticalAlign="top" height={36} wrapperStyle={{ fontSize: 11 }} />
            <ReferenceLine yAxisId="th" x={meta.W_min} stroke="#16a34a" strokeWidth={1.5} label={staggeredRefLabel("W0", "#16a34a", 12, "start")} />
            <ReferenceLine yAxisId="th" x={meta.W_opt} stroke="#ca8a04" strokeDasharray="4 3" label={staggeredRefLabel("Wopt", "#ca8a04", 28, "start")} />
            <ReferenceLine yAxisId="th" x={meta.CONWIP} stroke={DES_METRIC_COLORS.wip} strokeWidth={2} label={staggeredRefLabel("CONWIP", DES_METRIC_COLORS.wip, 44, "start")} />
            <ReferenceLine yAxisId="th" y={Math.min(meta.TH_max, ANALYTICS_CURVE_AXES.thMax)} stroke="#16a34a" strokeDasharray="3 3" label={offsetHRefLabel("rb", "#16a34a", 0.78)} />
            <ReferenceLine yAxisId="ct" y={Math.min(meta.T0, ANALYTICS_CURVE_AXES.ctMax)} stroke="#64748b" strokeDasharray="3 3" label={offsetHRefLabel("T0", "#64748b", 0.9)} />
            <Line yAxisId="th" type="monotone" dataKey="thBest" name={CURVE_SERIES.thBest.name} stroke={CURVE_SERIES.thBest.color} strokeDasharray={CURVE_SERIES.thBest.dash} strokeWidth={CURVE_SERIES.thBest.width} dot={false} isAnimationActive={false} />
            <Line yAxisId="th" type="monotone" dataKey="thVar" name={CURVE_SERIES.thVar.name} stroke={CURVE_SERIES.thVar.color} strokeWidth={CURVE_SERIES.thVar.width} dot={false} isAnimationActive={false} />
            <Line yAxisId="ct" type="monotone" dataKey="ctBest" name={CURVE_SERIES.ctBest.name} stroke={CURVE_SERIES.ctBest.color} strokeDasharray={CURVE_SERIES.ctBest.dash} strokeWidth={CURVE_SERIES.ctBest.width} dot={false} isAnimationActive={false} />
            <Line yAxisId="ct" type="monotone" dataKey="ctVar" name={CURVE_SERIES.ctVar.name} stroke={CURVE_SERIES.ctVar.color} strokeWidth={CURVE_SERIES.ctVar.width} dot={false} isAnimationActive={false} />
            <ReferenceDot yAxisId="th" x={point.wip} y={point.th} r={6} fill={THEORY_POINT} stroke="#fff" strokeWidth={2} />
            <ReferenceDot yAxisId="ct" x={point.wip} y={point.ct} r={6} fill={THEORY_POINT} stroke="#fff" strokeWidth={2} />
            {desPoint.ready ? (
              <>
                <ReferenceDot yAxisId="th" x={Math.min(ANALYTICS_CURVE_AXES.wipMax, Math.max(0, desPoint.wip))} y={desPoint.th} r={8} fill={DES_METRIC_COLORS.des} stroke="#fff" strokeWidth={2} />
                <ReferenceDot yAxisId="ct" x={Math.min(ANALYTICS_CURVE_AXES.wipMax, Math.max(0, desPoint.wip))} y={desPoint.ct} r={8} fill={DES_METRIC_COLORS.des} stroke="#fff" strokeWidth={2} />
              </>
            ) : null}
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      {desPoint.ready ? (
        <p className="text-[11px] leading-relaxed" style={{ color: DES_METRIC_COLORS.des }}>
          Titik oranye DES: WIP={formatNum(desPoint.wip)}, TH={formatNum(desPoint.th)}, CT={formatNum(desPoint.ct)},
          CONWIP={formatNum(desConwip)}. {zone}
        </p>
      ) : null}
      <p className="text-xs text-muted leading-relaxed">
        <strong className="text-fg">Control</strong>: CONWIP membatasi WIP di DES. Absolute benchmark =
        posisi titik empiris relatif envelope teoritis (W0, Wopt, TH/CT batas). Ubah CONWIP di
        Simulasi lalu hitung ulang. W0 di sini adalah stasiun bottleneck DES, bukan W0=8 sistem demo.
      </p>
    </div>
  );
}

function NumField({
  label,
  unit,
  value,
  onChange,
  min,
  max,
  step,
  integer,
}: {
  label: string;
  unit: string;
  value: number;
  onChange: (v: number) => void;
  min?: number;
  max?: number;
  step?: number;
  integer?: boolean;
}) {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-xs font-medium text-fg">{label}</span>
      <input
        type="number"
        className="h-10 rounded-[var(--radius-sm)] border border-border bg-bg px-3 font-mono text-sm text-fg tabular-nums outline-none focus:border-fg"
        value={Number.isFinite(value) ? value : 0}
        min={min}
        max={max}
        step={step}
        onChange={(e) => {
          const raw = parseFloat(e.target.value);
          if (!Number.isFinite(raw)) return;
          let v = integer ? Math.round(raw) : raw;
          if (min !== undefined) v = Math.max(min, v);
          if (max !== undefined) v = Math.min(max, v);
          onChange(v);
        }}
      />
      <span className="text-[10px] text-faint">{unit}</span>
    </label>
  );
}
