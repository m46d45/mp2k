# Spesifikasi pemodelan biaya dan sesi uji MP2K

**Versi:** v1  
**Tanggal:** 2026-12-20  
**Status:** keputusan terkunci PO untuk Total Production Cost, sesi uji mahasiswa bersama Pak Budi, dan bahan paper ICCEPM 2027. Tidak mengubah baseline metrik DES pasca-PR #4.  
**Seed acuan metrik:** 42 · `Run all` · `maxEvents = 8000`.  
**Satuan biaya:** juta Rupiah (`Rp jt`). Seluruh tarif adalah **ASUMSI** model ilustratif yang dapat diubah pengguna.

Dokumen ini untuk disalin ke Drive. Kode tetap di GitHub.

## 1. Rumus

Tiga komponen selaras tiga penyangga Operations Science.

1. Biaya kapasitas, tarif harian sama untuk waktu sibuk dan idle:

   `C_cap = Σ_i (m_i × c_cap,i × T)`

2. Biaya inventori, memakai rata-rata WIP dan rata-rata on-hand stok panel:

   `C_inv = (WIP_rata × c_wip + Ī_on-hand × c_hold) × T`

3. Biaya waktu dan keterlambatan, berbasis durasi proyek T (bukan CT):

   `C_time = c_oh × T + c_late × max(0, T − T_target)`

4. Total:

   `C_total = C_cap + C_inv + C_time`

Default `T_target = 35` hari, dekat baseline Dasar `T = 34,7` hari.

## 2. Tarif bawaan (ASUMSI, Rp jt)

| Parameter | Nilai | Satuan |
|-----------|-------|--------|
| c_cap kolom | 1,20 | per unit kapasitas per hari |
| c_cap balok | 0,90 | per unit kapasitas per hari |
| c_cap panel | 0,28 | per unit kapasitas per hari |
| c_cap tangga | 0,55 | per unit kapasitas per hari |
| c_wip | 1,10 | per job per hari |
| c_hold | 1,80 | per panel on-hand per hari |
| c_oh | 2,40 | per hari proyek |
| c_late | 14 | per hari setelah T_target |
| T_target | 35 | hari |

Tarif panel dibuat lebih rendah daripada kru kolom/balok karena pada Dasar, menambah m panel hanya memendekkan T sedikit. Kalibrasi ini membuat sapuan kapasitas tetap punya minimum di dalam rentang, bukan di ujung. Pengguna dapat mengubah semua tarif dan mereset ke nilai bawaan.

## 3. Baseline yang tidak boleh bergeser

Dasar seed 42: TH `3,51`, FR `36,2%`, T `34,7` hari, WIP `1,83`, on-hand `0,53`.

## 4. Sapuan trade-off

Sapuan memakai rata-rata multi-seed deterministik. Default 20 seed berurutan mulai dari seed aktif; pengguna dapat memilih 10–30.

Pada skenario Dasar dan tarif bawaan, rata-rata 20 seed mulai 42:

| Pengungkit | Rentang | Minimum interior |
|------------|---------|------------------|
| Stok target S | 0…20 | sekitar S = 8 |
| Batas CONWIP | 1…12 | sekitar CONWIP = 8 |
| Kapasitas m panel | 1…4 | m = 2 |

Pada Dasar berjam rilis, CONWIP di atas titik jenuh hampir tidak mengikat, sehingga lengan kanan kurva CONWIP landai. Minimum tetap di dalam rentang, bukan di ujung.

## 5. Tabel perbandingan dan CSV

Mahasiswa atau pengajar menyimpan beberapa skenario. Baris tidak hilang saat parameter diubah. Mode simpan: satu seed, atau rata-rata multi-seed.

CSV horizontal, satu baris per skenario, memuat nama, mode seed/jumlah replikasi, parameter utama, T_target, tarif, TH, CT, WIP, FR, T, rata-rata on-hand, utilisasi bottleneck, serta C_cap, C_inv, C_time, C_total dalam Rp jt.

## 6. Cara mengulang

```bash
npm test
npm run verify:des
npm run typecheck
npm run build
```
