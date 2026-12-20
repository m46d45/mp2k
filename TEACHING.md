# TEACHING.md — Panduan dosen MP2K

Lab virtual **Multi-Moda Produksi Proyek Konstruksi** untuk kelas PPM / sains operasi.
Situs: [https://mp2k.vercel.app/](https://mp2k.vercel.app/)

Mahasiswa **tidak perlu akun**. Semua progres Pengenalan & lembar kerja tersimpan di peramban lokal.

---

## 1. Deep link (bagikan ke kelas)

| Tujuan | Contoh URL |
|--------|------------|
| Pengenalan · Little | `/?door=intro&curve=little` |
| Pengenalan · CONWIP | `/?door=intro&curve=control` |
| Kasus ringkas | `/?door=lab&step=case&case=ringkas` |
| Simulasi · Variability tinggi | `/?door=lab&step=sim&preset=var_tinggi` |
| Simulasi · CONWIP ketat | `/?door=lab&step=sim&preset=conwip_ketat` |
| Analitik | `/?door=lab&step=analytics` |
| Analitik · biaya | `/?door=lab&step=analytics` (panel biaya di bawah kurva) |
| Lembar kerja | `/?step=worksheet` |
| Manual | `/?step=manual` |

Preset id: `dasar` · `var_tinggi` · `inv_ketat` · `cap_longgar` · `wip_bebas` · `conwip_ketat`.

---

## 2. Skrip waktu

### 45 menit (demo + 2 preset)

1. **5′** — Framing CPM vs PPM (mode Kasus **Ringkas**).
2. **10′** — Pengenalan: Little + Kingman (satu skenario if–then masing-masing).
3. **15′** — Simulasi: preset **Dasar** lalu **Variability tinggi**; catat TH/CT/WIP/FR.
4. **10′** — Analitik (otomatis terisi); bahas Δ Kingman.
5. **5′** — Kunci: “Little harus rapat. Kingman dibandingkan di stasiun tersibuk. Sisa Δ FR adalah aproksimasi tunak.”

### 90 menit (latihan penuh)

1. **20′** Pengenalan (semua modul singkat; biarkan progres tersimpan).
2. **15′** Kasus **Lengkap** atau Ringkas + strategi konseptual (ingat: strategi ≠ DES).
3. **35′** Enam preset + lembar kerja (salin teks di akhir).
4. **20′** Analitik + diskusi “mengapa oranye tidak nempel.”

### 180 menit / dua pertemuan

- Pertemuan 1: Pengenalan + Kasus + Dasar/Var/Inv.
- Pertemuan 2: Capacity + WIP bebas vs CONWIP ketat + Analitik + pengumpulan lembar kerja.

---

## 3. Kunci rentang (seed 42, Run all)

Angka di bawah adalah **rentang seed 42** setelah precedence, preset Control, dan lapisan Analitik dikoreksi (lihat `docs/spesifikasi-analitik-preset-v1-2026-12-20.md`). Engine diuji lewat `npm run verify:des` dan `npm test`.

| Preset | TH (job/hari) | CT (hari) | WIP | FR | T (hari) | Catatan fasilitasi |
|--------|---------------|-----------|-----|-----|----------|--------------------|
| **Dasar** | 3.1–3.95 | 0.46–0.58 | 1.6–2.05 | 32–41% | 30.5–39 | Little Δ ≈ 0. FR ≈ 36% vs teori ≈ 39% |
| **Variability tinggi** | 3.2–4.1 | 0.70–0.90 | 2.55–3.25 | 46–60% | 29.5–38 | CT sistem naik vs Dasar. FR satu seed bisa naik |
| **Inventory ketat** | 1.3–1.75 | 0.43–0.56 | 0.66–0.86 | 4–14% | 70–90 | Hanya S=1. FR dan T bergerak; CT hampir tetap |
| **Capacity longgar** | 3.5–4.45 | 0.26–0.34 | 1.03–1.32 | 16–22% | 27–34.5 | CT turun vs Dasar |
| **WIP bebas** | 3.65–4.65 | 1.02–1.32 | 4.25–5.45 | 4–14% | 25.5–33 | Rilis push: WIP dan CT naik vs Dasar |
| **CONWIP ketat** | 3.1–4.0 | 0.41–0.53 | 1.46–1.87 | 28–36% | 30–39 | Jejak WIP ≤ 4 |

**Yang sering “salah paham”**

1. **WIP bebas ≠ Dasar** — WIP bebas memakai rilis push. CONWIP ketat (=4) mengikat puncak jejak WIP. W0=8 adalah sistem demo, bukan stasiun DES.
2. **Kingman ≠ CT sistem** — baris Kingman adalah CT stasiun tersibuk vs VUT pada λ stasiun itu. Δ kini orde beberapa persen sampai belasan persen, bukan puluhan persen dari definisi yang salah.
3. **FR Dasar bukan 8%** — tiap panel dihitung sekali terhadap base-stock S. Dasar ≈ 36% (teori ≈ 39%). FR jatuh di Inventory ketat.
4. **Strategi Tradisional/Hibrid/Industri** di Kasus = indeks konseptual 1–5; **tidak** mengubah DES.

---

## 4. Pengumpulan tugas

1. Mahasiswa buka **Lembar kerja**, isi nama/kelompok + catatan per preset + 5–7 kalimat Δ.
2. **Salin jawaban** → tempel ke LMS / email.
3. Opsional: di Simulasi, **Ekspor CSV/JSON** setelah tiap Run all.
4. Untuk sesi uji bersama Pak Budi dan bahan paper ICCEPM 2027: simpan beberapa skenario ke **tabel perbandingan** (satu seed atau rata-rata multi-seed), lalu **Ekspor CSV horizontal** (satu baris per skenario). Tabel tidak hilang saat pengungkit diubah.
5. Tarif biaya dalam **Rp jt** adalah ASUMSI. Mahasiswa dapat mengubahnya dan mereset ke nilai bawaan. Biaya keterlambatan memakai durasi T, default T_target = 35 hari.

Label cohort di halaman Statistik hanya di perangkat dosen (catatan lokal), tidak mengubah DB.

---

## 5. Statistik & infrastruktur

- Statistik = pengunjung unik + kunjungan + simulasi selesai (anonim, `localStorage` visitor id).
- Deploy Vercel + `DATABASE_URL` (Neon) → statistik persisten.
- Tanpa Neon (PGLite) → statistik hilang saat proses server restart.
- **Tidak perlu login** untuk lab. Scaffold auth template tidak dipakai fitur kelas.
- Regresi numerik: `npm run verify:des` (harus exit 0 sebelum release kelas).

---

## 6. Rubrik singkat (opsional)

| Aspek | Cukup | Baik |
|-------|-------|------|
| Data preset | Mencatat ≥3 metrik | Bandingkan ke Dasar dengan arah yang benar |
| Little | Menyebut WIP≈TH×CT | Menjelaskan bila Δ besar (transient) |
| Kingman | Menyebut ū × V | Menjelaskan multi-moda vs bottleneck |
| Control | Membedakan WIP bebas vs ketat | Menghubungkan ke W0 / Wopt |
| Written Δ | 3–4 kalimat generik | 5–7 kalimat spesifik run mereka |

---

## 7. Checklist 5 menit sebelum kelas

- [ ] Buka situs live / deploy terbaru
- [ ] Proyektor: warna M (amber) / N (biru) / F (teal) terbaca
- [ ] Siapkan 2–3 deep link di slide
- [ ] Ingatkan: Run all sampai selesai; seed 42
- [ ] Tunjukkan Lembar kerja + Salin
