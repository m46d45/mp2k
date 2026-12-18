# Spesifikasi metrik DES MP2K

**Versi:** v1  
**Tanggal:** 2026-12-18  
**Status:** menggantikan definisi CT / WIP / FR yang dipakai sebelum commit perbaikan metrik.  
**Seed acuan:** 42 · `Run all` · `maxEvents = 8000` · enam preset.

Dokumen ini untuk disalin ke Drive (folder bidang terkait, tab INDEKS pada Sheet "Pelacak Abduh"). Kode tetap di GitHub.

## 1. Definisi yang dipakai mesin

| Simbol | Definisi operasional |
|--------|----------------------|
| Rilis | Job masuk garis ketika precedence selesai **dan** ada kartu CONWIP. Untuk panel, stok harus sudah teralokasi **sebelum** rilis. |
| **CT** | Selesai − rilis. Isinya antrian kru + waktu proses. Menunggu stok panel terjadi **di luar** garis, jadi tidak masuk CT dan tidak memakan kartu CONWIP. |
| **WIP** | Jumlah job berstatus antre (`ready`) atau diproses (`running`). Rata-rata = integral waktu / T. |
| **TH** | Jumlah job selesai / T. |
| **Little** | Pada run yang mulai dan selesai dengan garis kosong: WIP = TH × CT secara akuntansi (bukan aproksimasi tunak). |
| **Kingman** | Hanya stasiun tersibuk (kolom, balok, atau panel). Empiris = CT stasiun itu. Teori = aproksimasi VUT G/G/m pada λ = (job stasiun itu) / T, te dan m stasiun itu, V = (ca² + ce²) / 2. Bukan CT rata-rata semua moda, dan bukan TH seluruh sistem. |
| Jam rilis | Job yang sudah eligible masuk kalender rilis dengan jarak rata-rata (te / m) / 0,85 dan CV = ca. Tanpa jarak ini, batch serentak di satu server membuat CT rata-rata tidak bergantung pada ce. |
| **FR** | 1 − (stockout / permintaan panel). Setiap panel **sekali**, pada saat diminta. Terpenuhi hanya jika on-hand > 0 pada saat itu (pengisian kemudian tetap stockout). |
| Base-stock | S = buffer awal = on-hand awal. Setiap permintaan memesan 1 unit (lead time rata-rata L, CV lead time = ca/2) agar posisi persediaan kembali ke S. |
| λ teori FR | λ ditawarkan jam rilis = 0,85 · m_panel / te_panel. Tidak memakai TH sistem dan tidak memakai N/T, karena stockout memanjangkan T dan akan membuat λ horizon terlihat terlalu lembut. |

## 2. Yang diperbaiki

1. **CT** sebelumnya = selesai − mulai proses (hanya waktu proses). Antrian tidak masuk, jadi CT hampir tidak bergerak saat ca/ce naik (Dasar 0,362 hari vs variability tinggi 0,371 hari).
2. **WIP** sebelumnya = server yang sedang sibuk, bukan job di dalam garis. CONWIP ikut memakai definisi itu, sehingga plafon tidak membatasi antrean.
3. **Kingman** sebelumnya memasukkan TH seluruh sistem ke rumus satu stasiun (lalu dipotong paksa ke 98% kapasitas). Teori CT Dasar menjadi 3,43 hari terhadap empiris 0,36 hari (Δ −89%).
4. **FR** sebelumnya menambah stockout setiap kali event loop menanyai job yang sama. Rasio itu bergantung pada kerapatan event, bukan pada persediaan. Teori sebelumnya memakai tingkat layanan 95% yang tetap (~99%), bukan S pada tuas buffer.

## 3. Sisa selisih yang bukan bug metrik

- Kingman mengasumsikan kedatangan renewal tunak. DES masih punya precedence, satu tangga, dan ū yang dirata-ratakan sepanjang horizon. Pada seed 42, Δ Kingman stasiun tersibuk berada di antara −12% dan +2%.
- FR normal (Hopp–Spearman) mengasumsikan demand tunak dan L tetap. DES memakai L acak dan kampanye proyek berhingga. Dasar: 36,2% vs 39,2% (Δ −8%). Variability tinggi: 48,9% vs 34,9% (Δ +40%) karena cv demand = 1 membuat aproksimasi normal lebih pesimis daripada realisasi berhingga. Inventory ketat: 2,1% vs 5,9% (Δ −64%); keduanya menyatakan kebijakan gagal, selisih relatif membesar karena FR-nya kecil dan keadaan tunak tidak tercapai.
- Menaikkan V memperbesar **komponen antrian**, bukan seluruh CT secara linier. Seed 42: antrian rata-rata Dasar 0,070 hari → variability tinggi 0,320 hari (×4,6, sebanding dengan V 0,26 → 1,22). CT sistem 0,445 → 0,717 hari (+61%). CT stasiun kolom 0,711 → 1,332 hari.

## 4. Tabel seed 42 — sesudah perbaikan

CT pada tabel ini adalah **CT sistem** (semua job). Δ Kingman adalah **CT stasiun tersibuk vs VUT stasiun itu**. Δ FR adalah **FR DES vs base-stock pada λ ditawarkan**.

| Preset | TH (job/hari) | CT (hari) | WIP (job) | FR | T (hari) | Δ Little | Δ Kingman | Δ FR |
|--------|---------------|-----------|-----------|-----|----------|----------|-----------|------|
| Dasar | 3.676 | 0.445 | 1.634 | 36.2% | 33.19 | −0% | +2% | −8% |
| Variability tinggi | 3.588 | 0.717 | 2.571 | 48.9% | 34.00 | −0% | −12% | +40% |
| Inventory ketat | 0.990 | 0.488 | 0.483 | 2.1% | 123.22 | 0% | −2% | −64% |
| Capacity longgar | 4.115 | 0.267 | 1.097 | 17.0% | 29.65 | 0% | +1% | +21% |
| WIP bebas | 3.676 | 0.445 | 1.634 | 36.2% | 33.19 | −0% | +2% | −8% |
| CONWIP ketat | 3.177 | 0.395 | 1.254 | 40.4% | 38.41 | −0% | −5% | +3% |

WIP bebas identik dengan Dasar: WIP alami seed 42 berada di bawah CONWIP 12, jadi plafon 40 tidak mengikat. CONWIP 4 mengikat (jejak WIP ≤ 4).

### Stasiun bottleneck (Kingman), seed 42

| Preset | Stasiun | CT stasiun DES (hari) | CT VUT (hari) | ū | Δ |
|--------|---------|----------------------|---------------|---|---|
| Dasar | panel | 0.291 | 0.29 | lihat run | +2% |
| Variability tinggi | panel | 0.360 | 0.41 | | −12% |
| Inventory ketat | panel | 0.250 | 0.26 | | −2% |
| Capacity longgar | panel | 0.183 | 0.18 | | +1% |
| WIP bebas | panel | 0.291 | 0.29 | | +2% |
| CONWIP ketat | panel | 0.265 | 0.28 | | −5% |

Angka VUT di tabel perbandingan UI dibulatkan dua–tiga angka penting (`formatNum`). CT stasiun di kolom DES di atas adalah nilai mesin sebelum pembulatan tampilan, kecuali 0.29 / 0.41 / 0.26 / 0.18 / 0.28 yang mengikuti string teori di UI.

## 5. Tabel seed 42 — sebelum perbaikan (jangan dikutip sebagai hasil fisik)

CT di sini hanya waktu proses. WIP hanya server sibuk. Δ Kingman membandingkan CT sistem itu dengan VUT yang diberi TH seluruh sistem. Δ FR membandingkan rasio polling event dengan base-stock z = 0,95.

| Preset | TH | CT | WIP | FR | T | Δ Little | Δ Kingman | Δ FR |
|--------|----|----|-----|-----|---|----------|-----------|------|
| Dasar | 7.052 | 0.362 | 2.554 | 8.5% | 17.30 | −0% | −89% | −91% |
| Variability tinggi | 7.992 | 0.371 | 2.962 | 13.6% | 15.27 | −0% | −98% | −86% |
| Inventory ketat | 5.573 | 0.374 | 2.082 | 19.0% | 21.89 | +0% | −89% | −81% |
| Capacity longgar | 15.928 | 0.259 | 4.125 | 3.1% | 7.66 | +0% | −80% | −97% |
| WIP bebas | 7.052 | 0.362 | 2.554 | 8.5% | 17.30 | −0% | −89% | −91% |
| CONWIP ketat | 5.795 | 0.367 | 2.128 | 35.6% | 21.05 | +0% | −89% | −64% |

## 6. Cara mengulang angka

```bash
npm test
npm run verify:des
```

Keduanya menjalankan seed yang tersimpan di tiap preset (42) dan `DesEngine.run(8000)`.
