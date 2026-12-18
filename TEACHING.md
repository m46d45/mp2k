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

Angka di bawah adalah **rentang seed 42** setelah definisi CT/WIP/FR dikoreksi (lihat `docs/spesifikasi-metrik-des-v1-2026-12-18.md`). Engine diuji lewat `npm run verify:des` dan `npm test`.

| Preset | TH (job/hari) | CT (hari) | WIP | FR | T (hari) | Catatan fasilitasi |
|--------|---------------|-----------|-----|-----|----------|--------------------|
| **Dasar** | 3.2–4.2 | 0.38–0.52 | 1.35–2.0 | 30–44% | 29–38 | Little Δ ≈ 0. Kingman panel ≈ +2%. FR ≈ 36% vs teori ≈ 39% |
| **Variability tinggi** | 3.1–4.1 | 0.60–0.85 | 2.15–3.05 | 40–58% | 29–40 | CT sistem naik jelas vs Dasar; antrian membesar mengikuti V |
| **Inventory ketat** | 0.8–1.25 | 0.40–0.58 | 0.35–0.65 | 0–8% | 100–150 | S=1, L=5 → stockout hampir semua panel, T panjang |
| **Capacity longgar** | 3.55–4.7 | 0.22–0.32 | 0.9–1.35 | 12–24% | 25–35 | CT turun vs Dasar |
| **WIP bebas** | ≈ Dasar | ≈ Dasar | ≈ Dasar | ≈ Dasar | ≈ Dasar | CONWIP=40 tidak mengikat (WIP alami di bawah 12) |
| **CONWIP ketat** | 2.7–3.65 | 0.33–0.47 | 1.05–1.55 | 33–50% | 33–45 | Jejak WIP ≤ 4; TH turun; CT mendekat ke waktu proses |

**Yang sering “salah paham”**

1. **WIP bebas ≈ Dasar** — pada seed 42 WIP alami di bawah CONWIP 12, jadi 40 dan 12 sama. Control baru mengikat di CONWIP ketat (=4).
2. **Kingman ≠ CT sistem** — baris Kingman adalah CT stasiun tersibuk vs VUT pada λ stasiun itu. Δ kini orde beberapa persen sampai belasan persen, bukan puluhan persen dari definisi yang salah.
3. **FR Dasar bukan 8%** — tiap panel dihitung sekali terhadap base-stock S. Dasar ≈ 36% (teori ≈ 39%). FR jatuh di Inventory ketat.
4. **Strategi Tradisional/Hibrid/Industri** di Kasus = indeks konseptual 1–5; **tidak** mengubah DES.

---

## 4. Pengumpulan tugas

1. Mahasiswa buka **Lembar kerja**, isi nama/kelompok + catatan per preset + 5–7 kalimat Δ.
2. **Salin jawaban** → tempel ke LMS / email.
3. Opsional: di Simulasi, **Ekspor CSV/JSON** setelah tiap Run all.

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
