import { DEFAULT_DES_PARAMS, type DesParams } from "./engine";

export type DesPresetId =
  | "dasar"
  | "var_tinggi"
  | "inv_ketat"
  | "cap_longgar"
  | "wip_bebas"
  | "conwip_ketat";

export type DesPreset = {
  id: DesPresetId;
  label: string;
  short: string;
  /** Which lever this scenario emphasizes */
  lever: "baseline" | "variability" | "inventory" | "capacity" | "control";
  question: string;
  hint: string;
  params: DesParams;
};

/**
 * Guided experiment presets for the Simulasi lab.
 * Product & process design stay fixed; only C / V / I / Control change.
 *
 * CONWIP pedagogy (DEMO_SYSTEM):
 *   T0 = te×stations = 4,  rb = m/te = 2,  W0 = rb×T0 = 8
 *   V = 0.5,  Wopt ≈ W0(1+√V) ≈ 14
 */
export const DES_PRESETS: DesPreset[] = [
  {
    id: "dasar",
    label: "Dasar",
    short: "Titik acuan seimbang",
    lever: "baseline",
    question: "Catat TH, CT, WIP, T, fill rate, dan rata-rata stok panel sebagai titik acuan.",
    hint: "Dasar memakai jam rilis 85% kapasitas dan CONWIP=12. FR Dasar tidak mendekati 95%: S=4 masih di bawah demand selama lead time. Bandingkan skenario lain ke angka ini, dan lihat T serta stok — CT sistem hampir tidak memuat tunggu stok.",
    params: { ...DEFAULT_DES_PARAMS },
  },
  {
    id: "var_tinggi",
    label: "Variability tinggi",
    short: "ce & ca naik",
    lever: "variability",
    question: "Naikkan variability: apa yang terjadi pada CT dibanding Dasar? Apakah FR pada satu seed selalu turun?",
    hint: "Kingman: komponen antrian CT membengkak saat V naik. FR satu seed bisa bergerak berlawanan arah karena lead time acak — catat FR, jangan hanya CT.",
    params: {
      ...DEFAULT_DES_PARAMS,
      ca: 1.0,
      ce: 1.2,
      seed: 42,
    },
  },
  {
    id: "inv_ketat",
    label: "Inventory ketat",
    short: "Hanya buffer S diketatkan",
    lever: "inventory",
    question: "Hanya buffer awal S diturunkan (4 → 1). Apa yang terjadi pada FR, T, dan rata-rata stok? Apakah CT sistem ikut anjlok?",
    hint: "Satu pengungkit Inventory: S saja. CONWIP, L, kapasitas, dan variability tetap seperti Dasar. Tunggu stok ada di luar garis, jadi CT hampir diam; dampaknya terlihat di FR, T, dan rata-rata on-hand.",
    params: {
      ...DEFAULT_DES_PARAMS,
      panelBufferInitial: 1,
      seed: 42,
    },
  },
  {
    id: "cap_longgar",
    label: "Capacity longgar",
    short: "m naik, te turun",
    lever: "capacity",
    question: "Capacity ditambah: T dan TH berubah ke arah mana? Mengapa FR bisa turun padahal S tetap?",
    hint: "Kapasitas panel naik, jadi laju permintaan panel yang ditawarkan jam rilis ikut naik. S tetap, sehingga FR base-stock bisa turun. Itu efek Inventory yang tertinggal, bukan bukti bahwa kapasitas merusak layanan.",
    params: {
      ...DEFAULT_DES_PARAMS,
      mColumn: 3,
      mBeam: 3,
      mPanel: 2,
      teColumn: 0.35,
      teBeam: 0.25,
      tePanel: 0.18,
      seed: 42,
    },
  },
  {
    id: "wip_bebas",
    label: "WIP bebas",
    short: "Rilis push, CONWIP longgar",
    lever: "control",
    question:
      "Rilis push (tanpa jam 85%) dan CONWIP=40: apakah WIP dan CT naik dibanding Dasar? Apa yang masih menahan — resource, precedence, atau Control?",
    hint:
      "WIP bebas di sini adalah pembanding push: job masuk garis segera setelah precedence, tanpa jarak jam rilis. CONWIP=40 hanya plafon longgar. Dasar tetap paced. Angka W0=8 adalah sistem demo Pengenalan, bukan stasiun bottleneck DES.",
    params: {
      ...DEFAULT_DES_PARAMS,
      conwip: 40,
      releaseMode: "push",
      seed: 42,
    },
  },
  {
    id: "conwip_ketat",
    label: "CONWIP ketat",
    short: "Plafon CONWIP mengikat",
    lever: "control",
    question:
      "CONWIP=4: apakah jejak WIP mendatar di 4? TH dan T dibanding Dasar dan WIP bebas bagaimana?",
    hint:
      "CONWIP=4 mengikat pada garis DES (WIP alami Dasar bisa mencapai sekitar 9). W0=8 adalah acuan sistem demo Pengenalan, bukan WIP kritis stasiun bottleneck DES. Bandingkan garis oranye CONWIP di jejak waktu.",
    params: {
      ...DEFAULT_DES_PARAMS,
      conwip: 4,
      seed: 42,
    },
  },
];

export function presetById(id: DesPresetId): DesPreset {
  return DES_PRESETS.find((p) => p.id === id) ?? DES_PRESETS[0];
}

/** True if current params match a preset (ignoring floating noise). */
export function matchPresetId(params: DesParams): DesPresetId | null {
  for (const p of DES_PRESETS) {
    if (paramsClose(params, p.params)) return p.id;
  }
  return null;
}

function paramsClose(a: DesParams, b: DesParams): boolean {
  const keys = Object.keys(b) as (keyof DesParams)[];
  return keys.every((k) => {
    if (typeof b[k] === "string" || typeof a[k] === "string") return a[k] === b[k];
    return Math.abs(Number(a[k]) - Number(b[k])) < 1e-6;
  });
}
