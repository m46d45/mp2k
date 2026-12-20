/**
 * MP2K Discrete Event Simulation
 * Fixed: product design + process design (case)
 * Tunable levers: Capacity · Variability · Inventory
 */

import {
  type ElementStatus,
  type Floor,
  type ZoneId,
  COL_ROWS,
  COL_COLS,
  columnKey,
  beamKey,
  panelKey,
  panelsForZone,
  stairKey,
  panelJobDeps,
  stairJobDeps,
  TOTALS,
} from "../model";
import { mulberry32, sampleProcessTime, sampleInterarrival } from "./rng";

/**
 * Offered load of the release clock, before CONWIP bites.
 * Mean gap between releases to one resource = (te / m) / RELEASE_U.
 * A simultaneous batch on a single server has a mean flow time that does not
 * depend on ce; spacing arrivals with CV = ca is what lets Kingman's V move CT.
 */
export const DES_RELEASE_U = 0.85;
const RELEASE_U = DES_RELEASE_U;

/** Rate at which the release clock offers jobs to a resource, before stockouts or CONWIP. */
export function offeredReleaseRate(te: number, m: number): number {
  return (DES_RELEASE_U * Math.max(1, m)) / Math.max(te, 1e-6);
}

export type ResourceId = "column" | "beam" | "panel" | "stair";

export type DesParams = {
  // Capacity
  mColumn: number;
  mBeam: number;
  mPanel: number;
  mStair: number;
  teColumn: number;
  teBeam: number;
  tePanel: number;
  teStair: number;
  // Variability
  ca: number;
  ce: number;
  seed: number;
  // Inventory
  conwip: number;
  panelLeadTime: number;
  panelBufferInitial: number;
  /**
   * paced: release clock at 85% of resource capacity (Dasar and the other levers).
   * push: release as soon as precedence is satisfied, still capped by CONWIP.
   */
  releaseMode: "paced" | "push";
};

export const DEFAULT_DES_PARAMS: DesParams = {
  mColumn: 2,
  mBeam: 2,
  mPanel: 1,
  mStair: 1,
  teColumn: 0.5,
  teBeam: 0.35,
  tePanel: 0.25,
  teStair: 4,
  ca: 0.4,
  ce: 0.6,
  seed: 42,
  conwip: 12,
  panelLeadTime: 3,
  panelBufferInitial: 4,
  releaseMode: "paced",
};

export type JobKind = "column" | "beam" | "panel" | "stair";

export type Job = {
  id: string;
  kind: JobKind;
  resource: ResourceId;
  te: number;
  /** element key in visual store */
  elementKey: string;
  floor?: Floor;
  zone?: ZoneId;
  colKey?: string; // for columnFloor
  story?: 1 | 2;
  deps: string[]; // job ids
  status: "pending" | "ready" | "running" | "done";
  /** Release into the line (precedence satisfied and a CONWIP card is free). */
  arrivalT?: number;
  /** Eligible to seize the server: release for M/N, stock allocated for panels. */
  stationT?: number;
  startT?: number;
  endT?: number;
  /** System flow time: completion − release (queue + stock wait + process). */
  ct?: number;
  /** Station flow time: completion − stationT (resource queue + process). */
  stationCt?: number;
  /** Panel demand has been registered once. */
  demanded?: boolean;
  /** Panel on-hand has been allocated to this job. */
  filled?: boolean;
  /** A RELEASE event is already on the calendar. */
  releaseScheduled?: boolean;
  /** Last release attempt was refused because WIP was at CONWIP. */
  holdForConwip?: boolean;
  /** Time the panel demand missed on-hand stock. Wait is outside the line. */
  stockMissT?: number;
};

export type DesEventType =
  | "RELEASE"
  | "START"
  | "END"
  | "ORDER_PANEL"
  | "PANEL_ARRIVE"
  | "CHECK";

export type DesEvent = {
  t: number;
  type: DesEventType;
  jobId?: string;
  panelKey?: string;
  seq: number;
  note?: string;
};

/** Jejak waktu lab DES — untuk chart Utilization/WIP over Time (bukan kalender proyek). */
export type DesTracePoint = {
  t: number;
  wip: number;
  /** Manual: column + stair */
  utilM: number;
  /** Near-site: beam */
  utilN: number;
  /** Far-supply: panel */
  utilF: number;
};

export type DesMetrics = {
  simTime: number;
  eventsProcessed: number;
  completed: number;
  totalJobs: number;
  wip: number;
  avgWip: number;
  th: number; // completions / simTime
  avgCt: number;
  utilColumn: number;
  utilBeam: number;
  utilPanel: number;
  utilStair: number;
  panelOrders: number;
  panelArrivals: number;
  panelStockouts: number;
  /** Panel installation demands, each job counted once. */
  panelDemands: number;
  fillRate: number;
  busyTime: Record<ResourceId, number>;
  /** Mean system flow time by resource (completion − release). */
  avgCtByResource: Record<ResourceId, number>;
  /** Mean station flow time by resource (resource queue + process; no stock wait). */
  avgStationCtByResource: Record<ResourceId, number>;
  thByResource: Record<ResourceId, number>;
  completedByResource: Record<ResourceId, number>;
  /** Time-average panel on-hand. End-of-run stock is always 0 after the last demand. */
  avgPanelOnHand: number;
  /** Peak line WIP over the full run, not the downsampled trace. */
  maxWip: number;
  /** Mean wait from a missed panel demand until stock is allocated. 0 if never missed. */
  avgPanelStockWait: number;
};

export type VisualPatch = {
  columns?: Record<string, ElementStatus>;
  columnFloor?: Record<string, 0 | 1 | 2>;
  beams?: Record<string, ElementStatus>;
  panels?: Record<string, ElementStatus>;
  stairs?: Record<string, ElementStatus>;
};

export type DesSnapshot = {
  t: number;
  params: DesParams;
  jobs: Job[];
  eventLog: string[];
  lastMessage: string;
  complete: boolean;
  metrics: DesMetrics;
  panelBuffer: number;
  panelInTransit: number;
  wip: number;
  /** Deret waktu lab (downsampled) */
  trace: DesTracePoint[];
  visual: {
    columns: Record<string, ElementStatus>;
    columnFloor: Record<string, 0 | 1 | 2>;
    beams: Record<string, ElementStatus>;
    panels: Record<string, ElementStatus>;
    stairs: Record<string, ElementStatus>;
  };
};

function teFor(kind: JobKind, p: DesParams): number {
  if (kind === "column") return p.teColumn;
  if (kind === "beam") return p.teBeam;
  if (kind === "panel") return p.tePanel;
  return p.teStair;
}

function mFor(r: ResourceId, p: DesParams): number {
  if (r === "column") return p.mColumn;
  if (r === "beam") return p.mBeam;
  if (r === "panel") return p.mPanel;
  return p.mStair;
}

function buildJobs(params: DesParams): Job[] {
  const jobs: Job[] = [];
  // Columns L1 then L2
  for (let fl = 1; fl <= 2; fl++) {
    for (let r = 0; r < COL_ROWS; r++) {
      for (let c = 0; c < COL_COLS; c++) {
        const ck = columnKey(r, c);
        const id = `job-${ck}-L${fl}`;
        const deps: string[] = fl === 2 ? [`job-${ck}-L1`] : [];
        jobs.push({
          id,
          kind: "column",
          resource: "column",
          te: params.teColumn,
          elementKey: ck,
          floor: fl as Floor,
          colKey: ck,
          story: fl as 1 | 2,
          deps,
          status: "pending",
        });
      }
    }
  }

  const beamJobs: Job[] = [];
  for (let fl = 1; fl <= 2; fl++) {
    // horizontal beams along rows
    for (let r = 0; r < COL_ROWS; r++) {
      for (let c = 0; c < COL_COLS - 1; c++) {
        const a = columnKey(r, c);
        const b = columnKey(r, c + 1);
        const bk = beamKey(fl as Floor, a, b);
        beamJobs.push({
          id: `job-${bk}`,
          kind: "beam",
          resource: "beam",
          te: params.teBeam,
          elementKey: bk,
          floor: fl as Floor,
          deps: [`job-${a}-L${fl}`, `job-${b}-L${fl}`],
          status: "pending",
        });
      }
    }
    // vertical beams along cols
    for (let r = 0; r < COL_ROWS - 1; r++) {
      for (let c = 0; c < COL_COLS; c++) {
        const a = columnKey(r, c);
        const b = columnKey(r + 1, c);
        const bk = beamKey(fl as Floor, a, b);
        beamJobs.push({
          id: `job-${bk}`,
          kind: "beam",
          resource: "beam",
          te: params.teBeam,
          elementKey: bk,
          floor: fl as Floor,
          deps: [`job-${a}-L${fl}`, `job-${b}-L${fl}`],
          status: "pending",
        });
      }
    }
  }
  jobs.push(...beamJobs);

  // Panels per zone — panelsForZone returns COUNT, keys via panelKey
  for (let fl = 1; fl <= 2; fl++) {
    for (let z = 1; z <= 8; z++) {
      const n = panelsForZone(z as ZoneId, fl as Floor);
      for (let i = 0; i < n; i++) {
        const pk = panelKey(fl as Floor, z as ZoneId, i);
        jobs.push({
          id: `job-${pk}`,
          kind: "panel",
          resource: "panel",
          te: params.tePanel,
          elementKey: pk,
          floor: fl as Floor,
          zone: z as ZoneId,
          deps: panelJobDeps(fl as Floor, z as ZoneId),
          status: "pending",
        });
      }
    }
  }

  jobs.push({
    id: `job-${stairKey()}`,
    kind: "stair",
    resource: "stair",
    te: params.teStair,
    elementKey: stairKey(),
    floor: 1,
    deps: stairJobDeps(),
    status: "pending",
  });

  return jobs;
}

function emptyVisual(): DesSnapshot["visual"] {
  return {
    columns: {},
    columnFloor: {},
    beams: {},
    panels: {},
    stairs: {},
  };
}

export class DesEngine {
  params: DesParams;
  jobs: Job[];
  t = 0;
  seq = 0;
  rng: () => number;
  heap: DesEvent[] = [];
  busy: Record<ResourceId, number> = { column: 0, beam: 0, panel: 0, stair: 0 };
  busyTime: Record<ResourceId, number> = { column: 0, beam: 0, panel: 0, stair: 0 };
  lastBusyMark = 0;
  panelBuffer: number;
  panelInTransit = 0;
  panelOrders = 0;
  panelArrivals = 0;
  panelStockouts = 0;
  /** One count per panel job, at the release/demand epoch — not per event poll. */
  panelDemandAttempts = 0;
  eventLog: string[] = [];
  lastMessage = "";
  complete = false;
  eventsProcessed = 0;
  /** integral of WIP over time for avg WIP (ready + running) */
  wipArea = 0;
  lastWipT = 0;
  panelOnHandArea = 0;
  maxWip = 0;
  panelStockWaitSum = 0;
  panelStockWaitCount = 0;
  ctSum = 0;
  ctCount = 0;
  ctSumBy: Record<ResourceId, number> = { column: 0, beam: 0, panel: 0, stair: 0 };
  ctCountBy: Record<ResourceId, number> = { column: 0, beam: 0, panel: 0, stair: 0 };
  stationCtSumBy: Record<ResourceId, number> = { column: 0, beam: 0, panel: 0, stair: 0 };
  /** time series for lab charts (Phase 1 logger) */
  trace: DesTracePoint[] = [];
  lastSampleT = -1;
  static readonly TRACE_MAX = 200;
  visual: DesSnapshot["visual"];
  /** Next time a release may join this resource's arrival stream. */
  nextReleaseAt: Record<ResourceId, number> = {
    column: 0,
    beam: 0,
    panel: 0,
    stair: 0,
  };
  /** Dedupe CHECK wakes that retry a panel demand when the release clock is due. */
  private panelWakeAt = -1;

  constructor(params: DesParams = DEFAULT_DES_PARAMS) {
    this.params = { ...params };
    this.rng = mulberry32(params.seed);
    this.jobs = buildJobs(params);
    this.panelBuffer = params.panelBufferInitial;
    this.visual = emptyVisual();
    this.lastMessage =
      "DES siap. Product & process fixed · putar Capacity / Variability / Inventory.";
    this.eventLog = [
      "Fondasi & sloof siap. DES multi-moda: M kolom · N balok · F panel · M stair.",
      `Seed=${params.seed} · CONWIP=${params.conwip} · L_panel=${params.panelLeadTime}`,
    ];
    this.scheduleInitial();
  }

  private pushLog(line: string) {
    this.eventLog = [line, ...this.eventLog].slice(0, 50);
  }

  private schedule(ev: DesEvent) {
    this.heap.push(ev);
    this.heap.sort((a, b) => a.t - b.t || a.seq - b.seq);
  }

  private scheduleInitial() {
    this.schedule({ t: 0, type: "CHECK", seq: this.seq++ });
  }

  /** Jobs in the line: released and not yet complete (queue + in service). */
  private currentWip(): number {
    let n = 0;
    for (const j of this.jobs) {
      if (j.status === "ready" || j.status === "running") n++;
    }
    return n;
  }

  private depsDone(job: Job): boolean {
    for (const d of job.deps) {
      const pred = this.jobs.find((j) => j.id === d);
      if (!pred || pred.status !== "done") return false;
    }
    return true;
  }

  /** Continuous-review base-stock: each demand orders one unit to restore IP = S. */
  private orderPanel(job: Job) {
    const cvL = Math.max(0, this.params.ca * 0.5);
    const L = sampleInterarrival(Math.max(this.params.panelLeadTime, 1e-3), cvL, this.rng);
    this.panelOrders++;
    this.panelInTransit++;
    this.schedule({
      t: this.t + L,
      type: "PANEL_ARRIVE",
      panelKey: job.elementKey,
      seq: this.seq++,
    });
  }

  /** Count a panel demand once, when the server is ready to pull a unit. */
  private demandPanel(job: Job) {
    if (job.demanded) {
      if (!job.filled && this.panelBuffer > 0) {
        this.panelBuffer--;
        job.filled = true;
        this.recordStockWait(job);
      }
      return;
    }
    job.demanded = true;
    this.panelDemandAttempts++;
    this.orderPanel(job);
    if (this.panelBuffer > 0) {
      this.panelBuffer--;
      job.filled = true;
    } else {
      this.panelStockouts++;
      job.filled = false;
      job.stockMissT = this.t;
    }
  }

  private recordStockWait(job: Job) {
    if (job.stockMissT === undefined) return;
    this.panelStockWaitSum += Math.max(0, this.t - job.stockMissT);
    this.panelStockWaitCount++;
    job.stockMissT = undefined;
  }

  /** Mean release gap so the offered load is RELEASE_U before CONWIP. */
  private releaseGap(resource: ResourceId): number {
    const te = teFor(resource, this.params);
    const m = Math.max(1, mFor(resource, this.params));
    const mean = Math.max(te / m / RELEASE_U, 1e-4);
    return sampleInterarrival(mean, Math.max(0, this.params.ca), this.rng);
  }

  /** Oldest ready job on a resource (FCFS). Stockout at the head blocks the server. */
  private headOfQueue(resource: ResourceId): Job | undefined {
    let best: Job | undefined;
    for (const job of this.jobs) {
      if (job.status !== "ready" || job.resource !== resource) continue;
      if (!best) {
        best = job;
        continue;
      }
      const ta = job.arrivalT ?? 0;
      const tb = best.arrivalT ?? 0;
      if (ta < tb || (ta === tb && job.id < best.id)) best = job;
    }
    return best;
  }

  private armPanelWake(t: number) {
    if (!(t > this.t + 1e-8)) return;
    if (Math.abs(this.panelWakeAt - t) < 1e-6) return;
    this.panelWakeAt = t;
    this.schedule({ t, type: "CHECK", seq: this.seq++ });
  }

  private scheduleEligibleReleases() {
    const cap = Math.max(1, this.params.conwip);
    // One panel may wait on stock outside the line; later panels do not jump it.
    // The next panel is not even demanded until the release clock is due, so a
    // replenishment can rebuild on-hand instead of being swallowed in the same instant.
    let panelStockBlocked = false;
    for (const job of this.jobs) {
      if (job.status !== "pending" || job.releaseScheduled) continue;
      if (job.holdForConwip && this.currentWip() >= cap) continue;
      if (!this.depsDone(job)) continue;

      if (job.kind === "panel" && !job.filled) {
        if (panelStockBlocked) continue;
        const clockDue =
          this.params.releaseMode === "push" ||
          this.panelDemandAttempts === 0 ||
          this.t + 1e-8 >= this.nextReleaseAt.panel;
        if (!clockDue) {
          this.armPanelWake(this.nextReleaseAt.panel);
          panelStockBlocked = true;
          continue;
        }
        // Demand once, while the job is still outside WIP. A miss does not
        // start its cycle-time clock and does not consume a CONWIP card.
        this.demandPanel(job);
        if (!job.filled) {
          panelStockBlocked = true;
          continue;
        }
      }

      job.holdForConwip = false;
      job.releaseScheduled = true;
      const push = this.params.releaseMode === "push";
      const tRel = push ? this.t : Math.max(this.t, this.nextReleaseAt[job.resource]);
      if (!push) {
        this.nextReleaseAt[job.resource] = tRel + this.releaseGap(job.resource);
      }
      this.schedule({
        t: tRel,
        type: "RELEASE",
        jobId: job.id,
        seq: this.seq++,
      });
    }
  }

  private releaseJob(job: Job) {
    if (job.status !== "pending") return;
    if (!this.depsDone(job)) {
      job.releaseScheduled = false;
      return;
    }
    const cap = Math.max(1, this.params.conwip);
    if (this.currentWip() >= cap) {
      job.releaseScheduled = false;
      job.holdForConwip = true;
      return;
    }
    job.holdForConwip = false;
    job.status = "ready";
    job.arrivalT = this.t;
    job.stationT = this.t;
  }

  private markWip(t: number) {
    const dt = Math.max(0, t - this.lastWipT);
    const w = this.currentWip();
    this.wipArea += w * dt;
    this.panelOnHandArea += this.panelBuffer * dt;
    this.maxWip = Math.max(this.maxWip, w);
    this.lastWipT = t;
  }

  /** Instantaneous util by moda + WIP; downsample to TRACE_MAX points. */
  private sampleTrace(t: number) {
    if (t < this.lastSampleT) return;
    if (this.trace.length > 0 && t === this.lastSampleT) return;

    const mC = mFor("column", this.params);
    const mS = mFor("stair", this.params);
    const mB = mFor("beam", this.params);
    const mP = mFor("panel", this.params);
    const denM = Math.max(1, mC + mS);
    const utilM = Math.min(1, (this.busy.column + this.busy.stair) / denM);
    const utilN = mB > 0 ? Math.min(1, this.busy.beam / mB) : 0;
    const utilF = mP > 0 ? Math.min(1, this.busy.panel / mP) : 0;

    this.trace.push({
      t,
      wip: this.currentWip(),
      utilM,
      utilN,
      utilF,
    });
    this.lastSampleT = t;

    if (this.trace.length > DesEngine.TRACE_MAX * 1.2) {
      const keep: DesTracePoint[] = [];
      const n = this.trace.length;
      const cut = Math.floor(n * 0.7);
      for (let i = 0; i < cut; i++) {
        if (i % 2 === 0) keep.push(this.trace[i]);
      }
      for (let i = cut; i < n; i++) keep.push(this.trace[i]);
      this.trace =
        keep.length > DesEngine.TRACE_MAX ? keep.slice(-DesEngine.TRACE_MAX) : keep;
    }
  }

  private accumulateBusy(t: number) {
    const dt = Math.max(0, t - this.lastBusyMark);
    if (dt > 0) {
      (Object.keys(this.busy) as ResourceId[]).forEach((r) => {
        this.busyTime[r] += this.busy[r] * dt;
      });
    }
    this.lastBusyMark = t;
  }

  private tryStartJobs() {
    this.scheduleEligibleReleases();
    const resources: ResourceId[] = ["column", "beam", "panel", "stair"];
    for (const resource of resources) {
      const m = mFor(resource, this.params);
      while (this.busy[resource] < m) {
        const job = this.headOfQueue(resource);
        if (!job) break;
        // Panels enter the line only after stock is allocated, so a miss here
        // is a logic error we refuse to paper over by skipping the queue.
        if (job.kind === "panel" && !job.filled) break;

        this.busy[resource]++;
        job.status = "running";
        job.startT = this.t;
        if (job.stationT === undefined) job.stationT = this.t;
        const pt = sampleProcessTime(job.te, this.params.ce, this.rng);
        job.endT = this.t + pt;
        this.schedule({
          t: job.endT,
          type: "END",
          jobId: job.id,
          seq: this.seq++,
        });
      }
    }
  }

  step(): boolean {
    if (this.complete) return false;
    if (this.heap.length === 0) {
      this.tryStartJobs();
      if (this.heap.length === 0) {
        this.checkComplete();
        return false;
      }
    }
    const ev = this.heap.shift()!;
    this.t = ev.t;
    this.eventsProcessed++;
    this.accumulateBusy(ev.t);
    this.markWip(ev.t);
    this.sampleTrace(ev.t);

    if (ev.type === "RELEASE" && ev.jobId) {
      const job = this.jobs.find((j) => j.id === ev.jobId);
      if (job) this.releaseJob(job);
    } else if (ev.type === "PANEL_ARRIVE") {
      this.panelArrivals++;
      this.panelInTransit = Math.max(0, this.panelInTransit - 1);
      this.panelBuffer++;
      this.pushLog(`PANEL_ARRIVE t=${this.t.toFixed(2)}`);
    } else if (ev.type === "END" && ev.jobId) {
      const job = this.jobs.find((j) => j.id === ev.jobId);
      if (job && job.status === "running") {
        job.status = "done";
        const end = job.endT ?? this.t;
        const arrival = job.arrivalT ?? job.startT ?? end;
        // Stock wait is outside the line (job stays pending until filled), so
        // system flow time and station flow time are the same quantity:
        // completion − release = resource queue + process.
        job.ct = Math.max(0, end - arrival);
        const proc = Math.max(0, end - (job.startT ?? end));
        job.stationCt = Math.max(proc, job.ct);
        this.ctSum += job.ct;
        this.ctCount++;
        this.ctSumBy[job.resource] += job.ct;
        this.ctCountBy[job.resource]++;
        this.stationCtSumBy[job.resource] += job.stationCt;
        this.busy[job.resource] = Math.max(0, this.busy[job.resource] - 1);
        this.pushLog(`END ${job.kind} t=${this.t.toFixed(2)}`);
        // visual updates
        if (job.kind === "column" && job.colKey && job.story) {
          this.visual.columnFloor[job.colKey] = job.story;
          this.visual.columns[job.colKey] = "installed";
        } else if (job.kind === "beam") {
          this.visual.beams[job.elementKey] = "installed";
        } else if (job.kind === "panel") {
          this.visual.panels[job.elementKey] = "installed";
        } else if (job.kind === "stair") {
          this.visual.stairs[job.elementKey] = "installed";
        }
      }
    }

    this.tryStartJobs();
    this.checkComplete();
    return !this.complete || this.eventsProcessed > 0;
  }

  run(maxEvents = 5000): void {
    let n = 0;
    while (!this.complete && n < maxEvents) {
      if (!this.step()) break;
      n++;
    }
  }

  private checkComplete() {
    if (this.jobs.every((j) => j.status === "done")) {
      this.complete = true;
      this.markWip(this.t);
      this.accumulateBusy(this.t);
      this.sampleTrace(this.t);
      this.lastMessage = `DES selesai · T=${this.t.toFixed(2)} hari · ${this.jobs.length} jobs`;
      this.pushLog(`COMPLETE t=${this.t.toFixed(2)}`);
    }
  }

  metrics(): DesMetrics {
    const completedBy: Record<ResourceId, number> = {
      column: 0,
      beam: 0,
      panel: 0,
      stair: 0,
    };
    let completed = 0;
    for (const j of this.jobs) {
      if (j.status === "done") {
        completed++;
        completedBy[j.resource]++;
      }
    }
    const T = Math.max(this.t, 1e-6);
    const avgWip = this.wipArea / T;
    const util = (r: ResourceId) => {
      const m = mFor(r, this.params);
      return m > 0 ? Math.min(1, this.busyTime[r] / (T * m)) : 0;
    };
    const mean = (sum: number, n: number) => (n > 0 ? sum / n : 0);
    const avgCtByResource: Record<ResourceId, number> = {
      column: mean(this.ctSumBy.column, this.ctCountBy.column),
      beam: mean(this.ctSumBy.beam, this.ctCountBy.beam),
      panel: mean(this.ctSumBy.panel, this.ctCountBy.panel),
      stair: mean(this.ctSumBy.stair, this.ctCountBy.stair),
    };
    const avgStationCtByResource: Record<ResourceId, number> = {
      column: mean(this.stationCtSumBy.column, this.ctCountBy.column),
      beam: mean(this.stationCtSumBy.beam, this.ctCountBy.beam),
      panel: mean(this.stationCtSumBy.panel, this.ctCountBy.panel),
      stair: mean(this.stationCtSumBy.stair, this.ctCountBy.stair),
    };
    const thByResource: Record<ResourceId, number> = {
      column: completedBy.column / T,
      beam: completedBy.beam / T,
      panel: completedBy.panel / T,
      stair: completedBy.stair / T,
    };
    const fillRate =
      this.panelDemandAttempts > 0
        ? 1 - this.panelStockouts / this.panelDemandAttempts
        : 1;

    return {
      simTime: this.t,
      eventsProcessed: this.eventsProcessed,
      completed,
      totalJobs: this.jobs.length,
      wip: this.currentWip(),
      avgWip,
      th: completed / T,
      avgCt: this.ctCount > 0 ? this.ctSum / this.ctCount : 0,
      utilColumn: util("column"),
      utilBeam: util("beam"),
      utilPanel: util("panel"),
      utilStair: util("stair"),
      panelOrders: this.panelOrders,
      panelArrivals: this.panelArrivals,
      panelStockouts: this.panelStockouts,
      panelDemands: this.panelDemandAttempts,
      fillRate,
      busyTime: { ...this.busyTime },
      avgCtByResource,
      avgStationCtByResource,
      thByResource,
      completedByResource: completedBy,
      avgPanelOnHand: this.panelOnHandArea / T,
      maxWip: this.maxWip,
      avgPanelStockWait:
        this.panelDemandAttempts > 0 ? this.panelStockWaitSum / this.panelDemandAttempts : 0,
    };
  }

  snapshot(): DesSnapshot {
    return {
      t: this.t,
      params: { ...this.params },
      jobs: this.jobs.map((j) => ({ ...j, deps: [...j.deps] })),
      eventLog: [...this.eventLog],
      lastMessage: this.lastMessage,
      complete: this.complete,
      metrics: this.metrics(),
      panelBuffer: this.panelBuffer,
      panelInTransit: this.panelInTransit,
      wip: this.currentWip(),
      trace: this.trace.map((p) => ({ ...p })),
      visual: {
        columns: { ...this.visual.columns },
        columnFloor: { ...this.visual.columnFloor },
        beams: { ...this.visual.beams },
        panels: { ...this.visual.panels },
        stairs: { ...this.visual.stairs },
      },
    };
  }
}

export function desJobTotals() {
  return {
    columns: TOTALS.columns * 2,
    beams: TOTALS.beams,
    panels: TOTALS.panels,
    stairs: 1,
    all: TOTALS.columns * 2 + TOTALS.beams + TOTALS.panels + 1,
  };
}
