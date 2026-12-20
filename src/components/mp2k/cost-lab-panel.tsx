import { useEffect, useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceDot,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useMp2k } from "@/lib/mp2k/store";
import { useCostLab } from "@/lib/mp2k/cost-store";
import {
  COST_COLORS,
  costFromMetrics,
  formatRpJt,
  formatRpJtTick,
  type CostRates,
} from "@/lib/mp2k/cost";
import {
  compareRowsToHorizontalCsv,
  makeCompareRow,
} from "@/lib/mp2k/compare-runs";
import {
  averagedFromSingle,
  runReplicated,
  type SeedMode,
} from "@/lib/mp2k/des/replicate";
import { runCostSweep, type SweepResult } from "@/lib/mp2k/des/sweep";
import { matchPresetId, DES_PRESETS } from "@/lib/mp2k/des/presets";
import { downloadTextFile } from "@/lib/mp2k/export-lab";
import { formatNum, formatPct, formatAxisTick } from "@/lib/mp2k/ops-science";
import {
  COST_BAR_MAX_SIZE,
  COST_Y_MAX,
  COST_Y_TICKS,
  costSweepScale,
} from "@/lib/mp2k/chart-style";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const GRID = "#e5e7eb";
const MUTED = "#6b7280";

const RATE_FIELDS: { key: keyof CostRates; label: string; hint: string; step: number }[] = [
  { key: "cCapColumn", label: "c_cap kolom", hint: "Rp jt / unit / hari", step: 0.05 },
  { key: "cCapBeam", label: "c_cap balok", hint: "Rp jt / unit / hari", step: 0.05 },
  { key: "cCapPanel", label: "c_cap panel", hint: "Rp jt / unit / hari", step: 0.01 },
  { key: "cCapStair", label: "c_cap tangga", hint: "Rp jt / unit / hari", step: 0.05 },
  { key: "cWip", label: "c_wip", hint: "Rp jt / job / hari", step: 0.05 },
  { key: "cHold", label: "c_hold", hint: "Rp jt / panel / hari", step: 0.05 },
  { key: "cOh", label: "c_oh", hint: "Rp jt / hari", step: 0.1 },
  { key: "cLate", label: "c_late", hint: "Rp jt / hari telat", step: 0.5 },
  { key: "tTarget", label: "T_target", hint: "hari", step: 0.5 },
];

export function CostLabPanel({ compact = false }: { compact?: boolean }) {
  const desParams = useMp2k((s) => s.desParams);
  const desMetrics = useMp2k((s) => s.desMetrics);
  const desComplete = useMp2k((s) => s.desComplete);
  const rates = useCostLab((s) => s.rates);
  const runs = useCostLab((s) => s.runs);
  const sweepLever = useCostLab((s) => s.sweepLever);
  const replications = useCostLab((s) => s.replications);
  const hydrate = useCostLab((s) => s.hydrate);
  const setRates = useCostLab((s) => s.setRates);
  const resetRates = useCostLab((s) => s.resetRates);
  const addRun = useCostLab((s) => s.addRun);
  const removeRun = useCostLab((s) => s.removeRun);
  const clearRuns = useCostLab((s) => s.clearRuns);
  const setSweepLever = useCostLab((s) => s.setSweepLever);
  const setReplications = useCostLab((s) => s.setReplications);

  const [saveMode, setSaveMode] = useState<SeedMode>("single");
  const [scenarioName, setScenarioName] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [sweep, setSweep] = useState<SweepResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    hydrate();
  }, [hydrate]);

  const activeCost = useMemo(() => {
    if (!desMetrics || desMetrics.completed <= 0 || desMetrics.simTime <= 0) return null;
    return costFromMetrics(desParams, desMetrics, rates);
  }, [desMetrics, desParams, rates]);

  const preset = DES_PRESETS.find((p) => p.id === matchPresetId(desParams));

  function defaultName() {
    const stamp = new Date().toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" });
    return `${preset?.label ?? "Kustom"} · ${stamp}`;
  }

  async function saveCurrent() {
    setError(null);
    const name = scenarioName.trim() || defaultName();
    try {
      if (saveMode === "single") {
        if (!desComplete || !desMetrics) {
          setError("Jalankan Run all sampai selesai sebelum menyimpan mode satu seed.");
          return;
        }
        const run = averagedFromSingle(desParams, desMetrics);
        const cost = costFromMetrics(desParams, desMetrics, rates);
        addRun(makeCompareRow({ name, run, rates, cost }));
      } else {
        setBusy("Menghitung rata-rata multi-seed…");
        await tick();
        const run = runReplicated(desParams, replications);
        const cost = costFromMetrics(
          desParams,
          { simTime: run.simTime, avgWip: run.wip, avgPanelOnHand: run.avgPanelOnHand },
          rates,
        );
        addRun(makeCompareRow({ name, run, rates, cost }));
      }
      setScenarioName("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal menyimpan skenario.");
    } finally {
      setBusy(null);
    }
  }

  async function runSweep() {
    setError(null);
    setBusy("Menyapu pengungkit dengan rata-rata multi-seed…");
    await tick();
    try {
      const result = runCostSweep({
        base: desParams,
        rates,
        lever: sweepLever,
        replications,
      });
      setSweep(result);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Sapuan gagal.");
    } finally {
      setBusy(null);
    }
  }

  function exportCsv() {
    if (!runs.length) return;
    const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-");
    downloadTextFile(`mp2k-perbandingan-${stamp}.csv`, compareRowsToHorizontalCsv(runs), "text/csv;charset=utf-8");
  }

  const stackActive = activeCost
    ? [
        {
          name: "Skenario aktif",
          Kapasitas: round1(activeCost.cCap),
          Inventori: round1(activeCost.cInv),
          Waktu: round1(activeCost.cTime),
        },
      ]
    : [];

  const stackCompare = runs.map((r) => ({
    name: r.name,
    Kapasitas: round1(r.cost.cCap),
    Inventori: round1(r.cost.cInv),
    Waktu: round1(r.cost.cTime),
  }));

  const sweepChart =
    sweep?.points.map((p) => ({
      x: p.x,
      total: round1(p.cost.cTotal),
      Kapasitas: round1(p.cost.cCap),
      Inventori: round1(p.cost.cInv),
      Waktu: round1(p.cost.cTime),
    })) ?? [];
  const sweepScale = costSweepScale(sweepChart, sweep?.lever ?? "conwip");
  const sweepDomain: [number, number] = [0, sweepScale.yMax];
  const sweepX = sweepChart.map((p) => p.x);
  const sweepXMin = sweepX.length ? Math.min(...sweepX) : 0;
  const sweepXMax = sweepX.length ? Math.max(...sweepX) : 1;
  const stockPeak = sweep?.lever === "S" ? sweepChart.find((p) => p.x === 0) : undefined;

  return (
    <div className="space-y-4">
      {!compact ? (
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm">Pengaturan biaya · Total Production Cost</CardTitle>
          <CardDescription>
            Satuan <strong className="text-fg">Rp jt</strong> (juta Rupiah). Seluruh tarif adalah{" "}
            <strong className="text-fg">ASUMSI</strong> model ilustratif dan dapat diubah. Biaya waktu
            memakai durasi proyek T, bukan CT, karena tunggu stok panel berada di luar CT.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="rounded-[var(--radius-sm)] border border-border bg-elevated px-3 py-2 text-[11px] text-muted leading-relaxed">
            C_cap = Σ (m_i × c_cap,i × T) · C_inv = (WIP rata-rata × c_wip + Ī on-hand × c_hold) × T ·
            C_time = c_oh × T + c_late × max(0, T − T_target) · C_total = C_cap + C_inv + C_time.
            Tarif harian kapasitas dihitung dari kapasitas terpasang, termasuk waktu idle.
          </p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {RATE_FIELDS.map((f) => (
              <label key={f.key} className="flex flex-col gap-0.5">
                <span className="text-[10px] font-medium uppercase tracking-wide text-faint">{f.label}</span>
                <input
                  type="number"
                  min={f.key === "tTarget" ? 0.1 : 0}
                  step={f.step}
                  value={rates[f.key]}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    if (!Number.isFinite(v)) return;
                    setRates({ [f.key]: v });
                  }}
                  className="h-9 rounded-[var(--radius-sm)] border border-border bg-bg px-2 font-mono text-sm tabular-nums text-fg outline-none focus:border-fg"
                />
                <span className="text-[10px] text-faint">{f.hint}</span>
              </label>
            ))}
          </div>
          <Button type="button" variant="secondary" size="sm" onClick={resetRates}>
            Reset ke nilai bawaan
          </Button>
        </CardContent>
      </Card>
      ) : null}

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm">Pemecahan biaya skenario aktif</CardTitle>
          <CardDescription>
            Tiga penyangga: kapasitas, inventori, dan waktu. Angka mengikuti tarif ASUMSI yang aktif.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {activeCost && desMetrics ? (
            <>
              <div className="mb-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                <CostStat label="C_cap" value={activeCost.cCap} color={COST_COLORS.cap} />
                <CostStat label="C_inv" value={activeCost.cInv} color={COST_COLORS.inv} />
                <CostStat label="C_time" value={activeCost.cTime} color={COST_COLORS.time} />
                <CostStat label="C_total" value={activeCost.cTotal} color={COST_COLORS.total} />
              </div>
              <p className="mb-2 text-[11px] text-muted">
                T = {formatNum(desMetrics.simTime)} hari · target {formatNum(rates.tTarget)} hari ·
                keterlambatan {formatNum(activeCost.lateDays)} hari · WIP {formatNum(desMetrics.avgWip)} ·
                Ī {formatNum(desMetrics.avgPanelOnHand)}
                {!desComplete ? " · run belum selesai, angka masih sementara" : ""}
              </p>
              <StackedCostChart data={stackActive} />
            </>
          ) : (
            <p className="text-sm text-muted leading-relaxed">
              Jalankan <strong className="text-fg">Run all</strong> di Simulasi untuk melihat pemecahan
              biaya skenario aktif.
            </p>
          )}
        </CardContent>
      </Card>

      {!compact ? (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Kurva trade-off Total Biaya</CardTitle>
            <CardDescription>
              Sapuan satu pengungkit dengan rata-rata multi-seed deterministik, agar tidak bias satu
              seed. Titik minimum C_total ditandai.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex flex-wrap gap-2">
              {(
                [
                  { id: "S" as const, label: "Stok target S" },
                  { id: "conwip" as const, label: "Batas CONWIP" },
                  { id: "m" as const, label: "Kapasitas m bottleneck" },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setSweepLever(opt.id)}
                  className={cn(
                    "min-h-10 rounded-[var(--radius-sm)] border px-3 text-xs font-medium",
                    sweepLever === opt.id
                      ? "border-fg bg-primary text-primary-fg"
                      : "border-border bg-surface text-fg hover:bg-elevated",
                  )}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap items-end gap-3">
              <label className="flex flex-col gap-0.5">
                <span className="text-[10px] font-medium uppercase tracking-wide text-faint">
                  Jumlah seed (10–30)
                </span>
                <input
                  type="number"
                  min={10}
                  max={30}
                  step={1}
                  value={replications}
                  onChange={(e) => setReplications(Number(e.target.value))}
                  className="h-9 w-24 rounded-[var(--radius-sm)] border border-border bg-bg px-2 font-mono text-sm tabular-nums"
                />
              </label>
              <p className="text-[11px] text-muted">
                Seed berurutan mulai dari seed aktif ({desParams.seed}).
              </p>
              <Button type="button" size="sm" onClick={runSweep} disabled={!!busy}>
                Jalankan sapuan
              </Button>
            </div>
            {sweep ? (
              <>
                <p className="text-xs text-muted leading-relaxed">
                  Pengungkit <strong className="text-fg">{sweep.leverLabel}</strong> · {sweep.replications}{" "}
                  seed mulai {sweep.seedStart} · minimum C_total di {sweep.leverLabel} ={" "}
                  <strong className="text-fg">{sweep.points[sweep.minIndex]?.x}</strong> (
                  {formatRpJt(sweep.points[sweep.minIndex]?.cost.cTotal ?? 0)} Rp jt).
                  {sweep.lever === "conwip"
                    ? " Pada skenario Dasar berjam rilis, CONWIP di atas titik jenuh hampir tidak mengikat, sehingga lengan kanan kurva landai."
                    : ""}
                </p>
                {sweepScale.overflow != null && stockPeak ? (
                  <p className="rounded-[var(--radius-sm)] border border-amber-600/30 bg-amber-50 px-3 py-2 text-[11px] text-muted leading-relaxed">
                    Lonjakan di <strong className="text-fg">S = 0</strong>: C_total ={" "}
                    <strong className="text-fg">{formatRpJt(sweepScale.overflow)} Rp jt</strong>
                    {" "}(di atas sumbu 0–{formatRpJtTick(sweepScale.yMax)}). Sumbu dikunci agar garis lain tetap terbaca.
                  </p>
                ) : null}
                <div className="h-[280px] w-full sm:h-[320px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={sweepChart} margin={{ top: 16, right: 12, left: 8, bottom: 18 }}>
                      <CartesianGrid stroke={GRID} strokeDasharray="3 3" />
                      <XAxis
                        dataKey="x"
                        type="number"
                        domain={[sweepXMin, sweepXMax]}
                        ticks={sweepX}
                        tick={{ fill: MUTED, fontSize: 11 }}
                        tickFormatter={(v) => formatAxisTick(Number(v))}
                        label={{ value: sweep.leverLabel, position: "insideBottom", offset: -8, fill: MUTED, fontSize: 11 }}
                      />
                      <YAxis
                        domain={sweepDomain}
                        ticks={sweepScale.ticks}
                        tick={{ fill: MUTED, fontSize: 11 }}
                        tickFormatter={(v) => formatRpJtTick(Number(v))}
                        label={{ value: "Rp jt", angle: -90, position: "insideLeft", fill: MUTED, fontSize: 11 }}
                      />
                      <Tooltip formatter={(v: number, name: string) => [`${formatRpJt(v)} Rp jt`, name]} />
                      <Legend verticalAlign="top" height={32} wrapperStyle={{ fontSize: 11 }} />
                      <Line type="monotone" dataKey="total" name="C_total" stroke={COST_COLORS.total} strokeWidth={2.4} dot={{ r: 3 }} isAnimationActive={false} />
                      <Line type="monotone" dataKey="Kapasitas" name="C_cap" stroke={COST_COLORS.cap} strokeWidth={1.6} dot={false} isAnimationActive={false} />
                      <Line type="monotone" dataKey="Inventori" name="C_inv" stroke={COST_COLORS.inv} strokeWidth={1.6} dot={false} isAnimationActive={false} />
                      <Line type="monotone" dataKey="Waktu" name="C_time" stroke={COST_COLORS.time} strokeWidth={1.6} dot={false} isAnimationActive={false} />
                      {sweep.points[sweep.minIndex] ? (
                        <ReferenceDot
                          x={sweep.points[sweep.minIndex].x}
                          y={Math.min(sweepScale.yMax, round1(sweep.points[sweep.minIndex].cost.cTotal))}
                          r={7}
                          fill="#ea580c"
                          stroke="#fff"
                          strokeWidth={2}
                        />
                      ) : null}
                      {sweepScale.overflow != null && stockPeak ? (
                        <ReferenceDot
                          x={0}
                          y={sweepScale.yMax}
                          r={6}
                          fill="#b45309"
                          stroke="#fff"
                          strokeWidth={2}
                          label={{
                            value: `S=0 · ${formatRpJt(sweepScale.overflow)}`,
                            position: "right",
                            fill: "#b45309",
                            fontSize: 10,
                          }}
                        />
                      ) : null}
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </>
            ) : (
              <p className="text-xs text-muted">
                Pilih pengungkit, lalu jalankan sapuan. Default 20 seed mulai dari seed aktif.
              </p>
            )}
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm">Tabel perbandingan multi-run</CardTitle>
          <CardDescription>
            Baris tersimpan tidak hilang saat parameter diubah. Ekspor CSV horizontal: satu baris per
            skenario, untuk sesi uji mahasiswa dan bahan paper.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid gap-2 sm:grid-cols-[1fr_auto_auto]">
            <input
              type="text"
              value={scenarioName}
              onChange={(e) => setScenarioName(e.target.value)}
              placeholder={defaultName()}
              className="h-10 rounded-[var(--radius-sm)] border border-border bg-bg px-3 text-sm text-fg outline-none focus:border-fg"
            />
            <div className="flex rounded-[var(--radius-sm)] border border-border p-0.5">
              <button
                type="button"
                onClick={() => setSaveMode("single")}
                className={cn(
                  "min-h-9 flex-1 rounded-[calc(var(--radius-sm)-2px)] px-3 text-xs font-medium",
                  saveMode === "single" ? "bg-primary text-primary-fg" : "text-muted",
                )}
              >
                Satu seed
              </button>
              <button
                type="button"
                onClick={() => setSaveMode("multi")}
                className={cn(
                  "min-h-9 flex-1 rounded-[calc(var(--radius-sm)-2px)] px-3 text-xs font-medium",
                  saveMode === "multi" ? "bg-primary text-primary-fg" : "text-muted",
                )}
              >
                Multi-seed
              </button>
            </div>
            <Button type="button" size="sm" onClick={saveCurrent} disabled={!!busy}>
              Simpan skenario
            </Button>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="secondary" size="sm" onClick={exportCsv} disabled={!runs.length}>
              Ekspor CSV horizontal
            </Button>
            <Button type="button" variant="secondary" size="sm" onClick={clearRuns} disabled={!runs.length}>
              Bersihkan tabel
            </Button>
          </div>
          {error ? <p className="text-xs text-danger">{error}</p> : null}
          {busy ? <p className="text-xs text-muted">{busy}</p> : null}

          {runs.length ? (
            <>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[52rem] text-left text-xs">
                  <thead>
                    <tr className="border-b border-border text-faint">
                      <th className="py-1.5 pr-2 font-medium">Skenario</th>
                      <th className="py-1.5 pr-2 font-medium">Seed</th>
                      <th className="py-1.5 pr-2 font-medium">TH</th>
                      <th className="py-1.5 pr-2 font-medium">CT</th>
                      <th className="py-1.5 pr-2 font-medium">WIP</th>
                      <th className="py-1.5 pr-2 font-medium">FR</th>
                      <th className="py-1.5 pr-2 font-medium">T</th>
                      <th className="py-1.5 pr-2 font-medium">Ī</th>
                      <th className="py-1.5 pr-2 font-medium">C_total</th>
                      <th className="py-1.5 font-medium"> </th>
                    </tr>
                  </thead>
                  <tbody className="font-mono tabular-nums">
                    {runs.map((r) => (
                      <tr key={r.id} className="border-b border-border/60">
                        <td className="py-2 pr-2 font-sans text-fg">{r.name}</td>
                        <td className="py-2 pr-2">
                          {r.seedMode === "multi" ? `${r.replications}× dari ${r.seedStart}` : `seed ${r.seedStart}`}
                        </td>
                        <td className="py-2 pr-2">{formatNum(r.th)}</td>
                        <td className="py-2 pr-2">{formatNum(r.ct)}</td>
                        <td className="py-2 pr-2">{formatNum(r.wip)}</td>
                        <td className="py-2 pr-2">{formatPct(r.fillRate)}</td>
                        <td className="py-2 pr-2">{formatNum(r.simTime)}</td>
                        <td className="py-2 pr-2">{formatNum(r.avgPanelOnHand)}</td>
                        <td className="py-2 pr-2 font-semibold">{formatRpJt(r.cost.cTotal)}</td>
                        <td className="py-2">
                          <button
                            type="button"
                            onClick={() => removeRun(r.id)}
                            className="text-[11px] font-sans text-muted underline underline-offset-2 hover:text-fg"
                          >
                            Hapus
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div>
                <p className="mb-2 text-[11px] font-medium uppercase tracking-wide text-faint">
                  Perbandingan antar-skenario
                </p>
                <StackedCostChart data={stackCompare} />
              </div>
            </>
          ) : (
            <p className="text-xs text-muted leading-relaxed">
              Belum ada baris. Simpan skenario aktif sebagai satu seed atau rata-rata multi-seed.
              Tabel tetap ada setelah pengungkit diubah.
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function CostStat({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <div className="rounded-[var(--radius-sm)] border border-border bg-elevated px-3 py-2">
      <p className="text-[10px] uppercase tracking-wide text-faint">{label}</p>
      <p className="font-mono text-base font-semibold tabular-nums" style={{ color }}>
        {formatRpJt(value)} <span className="text-[10px] font-normal text-muted">Rp jt</span>
      </p>
    </div>
  );
}

function StackedCostChart({
  data,
}: {
  data: { name: string; Kapasitas: number; Inventori: number; Waktu: number }[];
}) {
  return (
    <div className="h-[240px] w-full sm:h-[280px]">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, left: 12, bottom: 28 }}>
          <CartesianGrid stroke={GRID} strokeDasharray="3 3" />
          <XAxis dataKey="name" tick={{ fill: MUTED, fontSize: 10 }} interval={0} angle={data.length > 3 ? -20 : 0} textAnchor={data.length > 3 ? "end" : "middle"} height={48} />
          <YAxis
            domain={[0, COST_Y_MAX]}
            ticks={COST_Y_TICKS}
            tick={{ fill: MUTED, fontSize: 11 }}
            tickFormatter={(v) => formatRpJtTick(Number(v))}
            label={{ value: "Rp jt", angle: -90, position: "insideLeft", fill: MUTED, fontSize: 11 }}
          />
          <Tooltip formatter={(v: number, name: string) => [`${formatRpJt(v)} Rp jt`, name]} />
          <Legend verticalAlign="top" height={28} wrapperStyle={{ fontSize: 11 }} />
          <Bar dataKey="Kapasitas" stackId="cost" fill={COST_COLORS.cap} maxBarSize={COST_BAR_MAX_SIZE} isAnimationActive={false} />
          <Bar dataKey="Inventori" stackId="cost" fill={COST_COLORS.inv} maxBarSize={COST_BAR_MAX_SIZE} isAnimationActive={false} />
          <Bar dataKey="Waktu" stackId="cost" fill={COST_COLORS.time} maxBarSize={COST_BAR_MAX_SIZE} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function tick(): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, 20);
  });
}
