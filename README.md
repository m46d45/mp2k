# MP2K — Multi-Moda Produksi Proyek Konstruksi

**Situs live:** [https://mp2k.vercel.app/](https://mp2k.vercel.app/)

Pengelolaan produksi proyek konstruksi multi-moda (**PPM**) dan sains operasi. Alur: Pengenalan → Kasus → Simulasi DES → Analitik.

| Langkah | Fokus |
|--------|--------|
| **0. Pengenalan** | 4 verbs · 5 levers · buffer · Little · Kingman · CT vs WIP · Inventory/FR · Control |
| **1. Kasus** | Product & process design (sudah ditetapkan) |
| **2. Simulasi** | DES pada 3 pengungkit: Capacity · Variability · Inventory |
| **3. Analitik** | Kurva + marker DES · Kurva gabungan & CONWIP |

Konsep diilhami **Project Production Institute (PPI)** dan Factory Physics (Little, Kingman/VUT, base-stock inventory).

---

## 1. Tujuan

Di MP2K dikerjakan:

1. Membandingkan **CPM / bar chart** dengan **PPM** (aliran, antrian, stok).
2. Mengenali **tiga moda produksi** dalam satu sistem: manual (M), near-site (N), far-supply (F).
3. Mengoperasikan **tiga pengungkit** Capacity, Variability, Inventory lewat DES.
4. Membaca **tiga kurva PPI** (CT vs ū / Kingman, TH vs WIP, **CT vs WIP**), **Little’s Law**, **fill rate vs inventory**, dan **Control/CONWIP**, serta membandingkan empiris DES dengan prediksi teori.
5. Menjelaskan mengapa angka DES dan teori bisa berbeda (multi-moda, urutan tangga, fase awal run, buffer diskrit).

---

## 2. Kasus: frame beton 2 lantai

### Geometri & zonasi

- Grid kolom **3 × 5** (tiga ke samping, lima ke arah memanjang).
- **2 lantai**; fondasi & sloof diasumsikan sudah siap.
- Kerja per **zona** dengan urutan gelombang berpasangan, misalnya Z1+Z5 → Z2+Z6 → …
- **Tangga** hanya di lantai 1 zona Z6 (manual); di L1 Z6 hanya 2 panel (satu slot tangga), di L2 Z6 tiga panel.

### Tiga moda produksi

| Moda | Elemen | Karakter |
|------|--------|----------|
| **M — Manual di lokasi** | Kolom beton bertulang | Dikerjakan di workface; butuh kapasitas kru |
| **N — Near-site (dekat lokasi)** | Balok beton | Diproduksi dekat lokasi, lalu diangkat; buffer/lead time relatif pendek |
| **F — Far-supply** | Panel lantai | Datang dari luar ("sudah tinggal pasang"); lead time L & buffer stok menentukan fill rate |

Urutan workface harus **match**: kolom → balok (bertumpu minimal dua kolom) → panel (bertumpu pada balok). Tangga Z6 menunggu kolom C3 + balok terkait selesai.

### Lima pengungkit PPM

- **Product design** & **Process design** → sudah ditetapkan di langkah Kasus (tidak diubah di DES).
- **Capacity**, **Variability**, **Inventory** → yang disimulasikan dan dianalisis.

---

## 3. Cara memakai

### Langkah 0 — Pengenalan

Modul teori interaktif (satu sistem demo: T0=4, rb=2, W0=8, V=0,5, Wopt≈14):

1. **Little's Law** — WIP = TH × CT.
2. **Kingman** — CT vs utilisasi; V memperparah antrian.
3. **CT vs WIP** — kurva ketiga PPI; acuan W0 dan Wopt.
4. **Inventory & Fill Rate** — stock buffer vs layanan.
5. **Control & CONWIP** — kebijakan batas WIP dari kurva operating.

### Langkah 1 — Kasus

- Baca kartu **CPM vs PPM**.
- Lihat denah/elevasi, moda M/N/F, dan urutan zona.
- Tidak ada parameter yang diubah di sini; ini menetapkan sistem yang akan disimulasikan.

### Langkah 2 — Simulasi (DES)

1. Pilih **preset eksperimen** (atau atur pengungkit manual) — enam skenario:
   - **Dasar** — kondisi referensi seimbang.
   - **Variability tinggi** — ca/ce besar → antrian & CT naik.
   - **Inventory ketat** — hanya buffer S diketatkan → FR turun, T memanjang; CT sistem hampir diam karena tunggu stok di luar garis.
   - **Capacity longgar** — m lebih besar / te lebih kecil → utilisasi turun, CT cenderung membaik.
   - **WIP bebas** — rilis push dan CONWIP=40 → WIP dan CT naik dibanding Dasar.
   - **CONWIP ketat** — CONWIP=4 mengikat jejak WIP. W0=8 adalah sistem demo Pengenalan, bukan stasiun DES.
2. Baca **pertanyaan/hint** di bawah preset (panduan diskusi).
3. Tekan **Run all** (jalankan DES sampai selesai atau sesuai kontrol).
4. Amati progress, strip titik operasi, tabel **Banding DES ↔ teori**, lalu **Ekspor** CSV/JSON bila perlu dikumpulkan.
5. Buka **Glosarium** jika istilah belum familiar.

**Cara membaca Δ**

- **Little:** Δ ≈ 0 pada run yang selesai. CT = selesai − rilis (antrian kru + proses); WIP = job di dalam garis (antre + proses).
- **Kingman:** baris ini adalah CT stasiun tersibuk vs VUT pada λ stasiun itu, bukan CT rata-rata seluruh moda vs throughput sistem. Sisa Δ kecil berasal dari precedence dan ū sepanjang horizon.
- **FR:** tiap permintaan panel dihitung sekali. Teori = base-stock pada S = buffer awal dan λ jam rilis. Sisa Δ (terutama saat S sangat kecil atau ca besar) adalah aproksimasi normal pada kampanye yang belum tunak.

### Langkah 3 — Analitik

1. Strip **Titik operasi DES** menampilkan angka yang sama dengan notasi/warna di kurva.
2. Setelah Run selesai, parameter Analitik **otomatis diisi** dari DES (tombol **Isi dari DES** tetap ada untuk ulang manual).
3. Empat grafik: Little, Kingman multi-V, Inventory/FR, Kurva gabungan & CONWIP — marker **oranye = DES**.
4. Diskusikan selisih marker oranye vs prediksi teori.
5. **Total Production Cost** (Rp jt, tarif ASUMSI yang dapat diubah): pemecahan Kapasitas + Inventori + Waktu, kurva trade-off berbentuk U dengan sapuan multi-seed, tabel perbandingan, dan ekspor CSV horizontal.

### Lembar kerja & kelas

- Tombol **Lembar kerja**: isi catatan per preset + penjelasan Δ, lalu **Salin jawaban**.
- Deep link untuk dosen: lihat **`TEACHING.md`** (kunci rentang, skrip 45/90 menit, URL `?door=&step=&preset=`).
- Mode Kasus **Ringkas / Lengkap** untuk menyesuaikan waktu sesi.
- Progres Pengenalan tersimpan di peramban (tetap setelah refresh).

### Statistik

Tombol **Statistik** menampilkan jumlah pengunjung unik, kunjungan, dan simulasi DES yang selesai. Identitas acak disimpan di peramban (tanpa nama). Kunjungan dihitung ulang setelah 30 menit tidak aktif. Label cohort di halaman Statistik hanya catatan lokal di perangkat.

---

## 4. Notasi singkat

| Simbol | Arti | Satuan tipikal |
|--------|------|----------------|
| **TH** | Throughput | job/hari |
| **CT** | Cycle time | hari |
| **WIP** | Work-in-process | job |
| **ū** | Utilisasi resource | 0–1 (atau %) |
| **te** | Waktu proses efektif | hari/job |
| **m** | Jumlah resource paralel | — |
| **ca, ce** | CV kedatangan & proses | — |
| **V** | $(c_a^2 + c_e^2)/2$ | — |
| **FR** | Fill rate (panel) | 0–1 (atau %) |
| **L** | Lead time supply panel | hari |
| **CONWIP** | Batas WIP sistem | job |
| **W0** | Critical WIP (= rb × T0) | job |
| **Wopt** | WIP praktis ≈ W0(1+√V) | job |

**Little:** $\mathrm{WIP} = \mathrm{TH} \times \mathrm{CT}$ (sistem stabil).  
**Kingman:** $\mathrm{CT}/t_e \approx 1 + V \cdot \bar{u}/(1-\bar{u})$.  
**CT vs WIP (best):** CT = T0 jika WIP ≤ W0; CT = WIP/rb jika WIP > W0.  
**FR:** $1 -$ (stockout / permintaan panel), sekali per panel. Teori = base-stock pada S dan λ yang ditawarkan jam rilis.

---

## 5. Saran latihan (30–90 menit)

1. **Dasar** — preset Dasar, Run all. Catat TH, CT, WIP, FR, ū. Cek konsistensi Little.
2. **Variability tinggi** — Apa yang terjadi pada CT dan Δ Kingman?
3. **Inventory ketat** — Amati stockout & FR; longgarkan buffer/L sekali, Run ulang.
4. **Capacity** — Capacity longgar vs Dasar. Apakah TH naik? Bottleneck bergeser?
5. **Control** — WIP bebas lalu CONWIP ketat. Apakah jejak WIP menempel plafon=4?
6. **Sinkronisasi** — Buka Analitik (otomatis terisi). Jelaskan 5–7 kalimat mengapa titik oranye tidak selalu menempel. Isi **Lembar kerja** dan salin.

Detail fasilitasi & kunci rentang: **`TEACHING.md`**.

---

## 6. Batasan model (penting untuk diskusi)

- Frame 2 lantai, grid tetap, urutan zona & tangga disederhanakan.
- Hasil DES dapat diulang dengan seed yang sama; run pendek masih membawa bias fase awal.
- Prediksi teori memakai pendekatan bottleneck tunggal dan model base-stock.
- Skor match visual **bukan** metrik produksi; fokus pada TH, CT, WIP, FR, ū.

---

## 7. Pengembangan lokal & deploy

### Stack

- React 19 · TypeScript · Vite · TanStack Start/Router
- Tailwind CSS v4 · Zustand · Recharts
- Deploy: **Vercel**

### Development

```bash
npm install
npm run dev      # http://localhost:8080
npm run typecheck
npm run verify:des   # regresi angka preset (seed 42)
npm test             # metrik DES, analitik, dan rumus biaya
npm run build
```

Lihat juga **`TEACHING.md`** untuk panduan dosen.

### Deploy (Vercel)

Hubungkan repo GitHub ke Vercel (Import Project), atau:

```bash
npx vercel --prod
```

Build: `npm run build`.  
Tidak wajib `DATABASE_URL` (PGLite fallback).

---

## Lisensi & sumber konsep

Konsep PPM / sains operasi terinspirasi **Project Production Institute (PPI)** dan literatur Factory Physics (Little, Kingman/VUT, inventory fill rate).
