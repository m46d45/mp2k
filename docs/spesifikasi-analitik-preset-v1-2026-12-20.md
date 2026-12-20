# Spesifikasi Analitik, preset, dan precedence MP2K

**Versi:** v1  
**Tanggal:** 2026-12-20  
**Status:** baseline pengajaran setelah audit Analitik. Menggantikan angka seed 42 pada `docs/spesifikasi-metrik-des-v1-2026-12-18.md` untuk preset dan precedence. Definisi CT, WIP, Little, Kingman stasiun, dan FR base-stock tetap.  
**Seed acuan:** 42 · `Run all` · `maxEvents = 8000`.

Dokumen ini untuk disalin ke Drive. Kode tetap di GitHub. Pemodelan biaya dan sapuan multi-seed ada di `docs/spesifikasi-biaya-sesi-uji-v1-2026-12-20.md`.

## 1. Dua sistem acuan

| Sistem | Dipakai di | T0 | rb | W0 | Wopt |
|--------|------------|----|----|----|------|
| Demo Pengenalan | Pengenalan, Kasus, Manual | 4 | m/te = 2 | 8 | ≈ 14 |
| Stasiun bottleneck DES | Analitik setelah Run | te stasiun | m/te | m | W0 (1+√V) |

Analitik tidak lagi memakai `stations = 3` dan TH seluruh sistem. Kingman memakai λ stasiun bottleneck, sama dengan tabel Banding di Simulasi.

## 2. Precedence

- Panel menunggu keempat balok bay zonanya, bukan enam kolom pertama lantai.
- Tangga menunggu kolom C3 dan balok sumbu C3 di L1 dan L2.

## 3. Preset

| Preset | Yang berubah dari Dasar |
|--------|-------------------------|
| Dasar | paced, CONWIP 12, S 4, L 3 |
| Variability tinggi | c_a, c_e |
| Inventory ketat | hanya S: 4 → 1 |
| Capacity longgar | m dan te |
| WIP bebas | rilis push + CONWIP 40 |
| CONWIP ketat | CONWIP 4 |

WIP bebas tidak lagi identik dengan Dasar. Inventory ketat tidak lagi mengubah CONWIP dan L bersamaan. Tunggu stok tetap di luar CT, jadi dampak Inventory dibaca dari FR, T, rata-rata on-hand, dan waktu tunggu stok.

## 4. Tabel seed 42

| Preset | TH | CT | WIP | FR | T | WIP maks | Ī on-hand |
|--------|----|----|-----|----|---|----------|-----------|
| Dasar | 3.512 | 0.521 | 1.831 | 36.2% | 34.73 | 9 | 0.526 |
| Variability tinggi | 3.637 | 0.798 | 2.902 | 53.2% | 33.55 | 12 | 0.717 |
| Inventory ketat | 1.530 | 0.496 | 0.759 | 8.5% | 79.73 | 9 | 0.047 |
| Capacity longgar | 3.974 | 0.296 | 1.175 | 19.1% | 30.70 | 9 | 0.205 |
| WIP bebas | 4.152 | 1.170 | 4.856 | 8.5% | 29.38 | 23 | 0.237 |
| CONWIP ketat | 3.541 | 0.470 | 1.666 | 31.9% | 34.45 | 4 | 0.592 |

Little Δ ≈ 0 pada semua preset. FR teori Dasar tetap ≈ 39.2% pada λ ditawarkan.

## 5. Cara mengulang

```bash
npm test
npm run verify:des
npm run typecheck
npm run build
```
