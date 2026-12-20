# Spesifikasi standarisasi sumbu grafik dan perbaikan diagram MP2K

**Versi:** v1  
**Tanggal:** 2026-12-20  
**Status:** perbaikan visual yang disetujui setelah audit grafik dan denah. Tidak mengubah baseline metrik DES, preset, atau rumus biaya.  
**Seed acuan:** 42 · `Run all` · `maxEvents = 8000`.

Dokumen ini untuk disalin ke Drive. Kode tetap di GitHub. Definisi Analitik dan biaya tetap di `docs/spesifikasi-analitik-preset-v1-2026-12-20.md` dan `docs/spesifikasi-biaya-sesi-uji-v1-2026-12-20.md`.

## 1. Format angka

Tick dan tooltip grafik memakai `formatNumber` / `id-ID`: koma desimal dan titik ribuan. Contoh: `3,68` · `1.500`.

## 2. Sumbu terkunci

| Grafik | X | Y |
|--------|---|---|
| Pengenalan Little | 0–20 | CT 0–12 |
| Pengenalan Kingman | utilisasi 0–100%, langkah 10% | CT/te 0–10, langkah 2 |
| Pengenalan CT vs WIP | WIP 0–32 | CT 0–20 |
| Pengenalan Inventory | FR 0–100% | S 0–30, langkah 5 |
| Pengenalan Control | WIP 0–64, langkah 8 | TH 0–2,5 langkah 0,5 · CT 0–32 langkah 8 |
| Analitik Little | WIP 0–20 | CT 0–8 · isoline `CT = WIP / TH` |
| Analitik kurva gabungan | WIP 0–90, langkah 10 | TH 0–12 langkah 2 · CT 0–24 langkah 4 |
| Analitik Kingman | u 0–1 | CT/te 0–10 langkah 2; jika titik > 10, batas naik ke 12 / 16 / 20 |
| Analitik Inventory / FR | FR 0–100% | on-hand 0–16, langkah 4 |
| Jejak utilisasi | 0–80 hari, langkah 10 | 0–100%, tick 0/25/50/75/100% |
| Jejak WIP | 0–80 hari, langkah 10 | WIP 0–30, langkah 5 |
| Batang biaya | — | 0–1.500 Rp jt, langkah 250 |
| Sapuan biaya | sumbu X numerik | mulai 0; sapuan S=0 yang melonjak dianotasi |
| Kasus strategi | 1–5 | 1–5 atau 0–5 |

Jejak utilisasi memakai garis tangga tanpa isian. Garis tegak `T_target` memakai parameter aktif (bawaan 35 hari). Label `W0` / `Wopt` / `CONWIP` / `rb` / `T0` digeser agar tidak saling menumpuk.

## 3. Diagram

- Label zona Z1–Z8 memakai latar bersih dan kontras tinggi.
- Legenda: `Z6* = 2 panel + void tangga L1`. Lingkaran void memakai arsiran.
- Label elevasi `panel` dan `L1→L2` di samping C3. Keterangan fondasi di bawah label C1–C5.
- Garis bantu denah–elevasi lebih tegas. Keadaan kosong lebih kontras.
- Peta proses Kasus menampilkan CONWIP, S, dan T_target yang aktif.

## 4. Yang tidak berubah

TH, CT, WIP, FR, T seed 42 pada enam preset. Rumus C_cap, C_inv, C_time. Precedence panel dan tangga.

## 5. Cara mengulang

```bash
npm test
npm run verify:des
npm run typecheck
npm run build
```
