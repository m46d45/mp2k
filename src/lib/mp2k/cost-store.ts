import { create } from "zustand";
import {
  cloneCostRates,
  sanitizeCostRates,
  type CostRates,
} from "./cost";
import { parseCompareRows, type CompareRunRow } from "./compare-runs";
import {
  clampReplications,
  DEFAULT_REPLICATIONS,
} from "./des/replicate";
import type { SweepLever } from "./des/sweep";
import { COST_STORAGE, loadJson, saveJson } from "./persist";

type SweepPrefs = {
  lever: SweepLever;
  replications: number;
};

type CostState = {
  rates: CostRates;
  runs: CompareRunRow[];
  sweepLever: SweepLever;
  replications: number;
  hydrated: boolean;
  hydrate: () => void;
  setRates: (patch: Partial<CostRates>) => void;
  resetRates: () => void;
  addRun: (row: CompareRunRow) => void;
  removeRun: (id: string) => void;
  clearRuns: () => void;
  setSweepLever: (lever: SweepLever) => void;
  setReplications: (n: number) => void;
};

function persistRates(rates: CostRates) {
  saveJson(COST_STORAGE.rates, rates);
}
function persistRuns(runs: CompareRunRow[]) {
  saveJson(COST_STORAGE.runs, runs);
}
function persistSweep(prefs: SweepPrefs) {
  saveJson(COST_STORAGE.sweep, prefs);
}

export const useCostLab = create<CostState>((set, get) => ({
  rates: cloneCostRates(),
  runs: [],
  sweepLever: "S",
  replications: DEFAULT_REPLICATIONS,
  hydrated: false,

  hydrate: () => {
    if (get().hydrated) return;
    const rates = sanitizeCostRates(loadJson<Partial<CostRates>>(COST_STORAGE.rates));
    const runs = parseCompareRows(loadJson(COST_STORAGE.runs));
    const sweep = loadJson<Partial<SweepPrefs>>(COST_STORAGE.sweep);
    const lever: SweepLever =
      sweep?.lever === "conwip" || sweep?.lever === "m" || sweep?.lever === "S" ? sweep.lever : "S";
    set({
      rates,
      runs,
      sweepLever: lever,
      replications: clampReplications(sweep?.replications ?? DEFAULT_REPLICATIONS),
      hydrated: true,
    });
  },

  setRates: (patch) => {
    const rates = sanitizeCostRates({ ...get().rates, ...patch });
    persistRates(rates);
    set({ rates });
  },

  resetRates: () => {
    const rates = cloneCostRates();
    persistRates(rates);
    set({ rates });
  },

  addRun: (row) => {
    const runs = [...get().runs, row];
    persistRuns(runs);
    set({ runs });
  },

  removeRun: (id) => {
    const runs = get().runs.filter((r) => r.id !== id);
    persistRuns(runs);
    set({ runs });
  },

  clearRuns: () => {
    persistRuns([]);
    set({ runs: [] });
  },

  setSweepLever: (sweepLever) => {
    persistSweep({ lever: sweepLever, replications: get().replications });
    set({ sweepLever });
  },

  setReplications: (n) => {
    const replications = clampReplications(n);
    persistSweep({ lever: get().sweepLever, replications });
    set({ replications });
  },
}));
