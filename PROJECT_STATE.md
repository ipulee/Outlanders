# PROJECT STATE

> **Terakhir Diperbarui:** Stage 1 Revisi (GDD v1.1)  
> **Stage Aktif:** Stage 1 — Game Design Document v1.1 (Menunggu Persetujuan Final Stage 1)  
> **Status Kode:** Belum ada kode game yang ditulis (sesuai instruksi Stage 1).

---

## 1. Status Tahapan Proyek

| Stage | Nama Tahap | Status | Catatan |
|---|---|---|---|
| Stage 1 | Game Design Document (GDD v1.1) | **Revisi Selesai (Menunggu Persetujuan)** | `docs/GAME_DESIGN_DOCUMENT.md` diperbarui ke v1.1 |
| Stage 2 | Technical Architecture & Data Schemas | Belum Dimulai | Menunggu persetujuan Stage 1 v1.1 |
| Stage 3 | Core Engine, 3/4 Top-Down World & Movement | Belum Dimulai | - |
| Stage 4 | Gathering, Mining/Logging, Inventory & IndexedDB | Belum Dimulai | - |
| Stage 5 | Attribute Inheritance, Crafting & Equipment | Belum Dimulai | - |
| Stage 6 | Real-Time Combat Sederhana & Progression | Belum Dimulai | - |
| Stage 7 | Base Building (1 Base) & Loop MVP | Belum Dimulai | - |
| Stage 8 | Mobile Optimization & Redmi 10 (30 FPS) Verification | Belum Dimulai | - |

---

## 2. Inventaris Workspace Terverifikasi (Fakta)
Template awal workspace belum dimodifikasi:
- `package.json` (berisi `react`, `vite`, `express`, `tailwindcss`, `typescript`; `phaser` belum terpasang)
- `index.html`, `metadata.json`, `vite.config.ts`, `tsconfig.json`
- `src/App.tsx`, `src/main.tsx`, `src/index.css` (masih placeholder bawaan template)
- `docs/GAME_DESIGN_DOCUMENT.md` (v1.1)
- `MASTER_PLAN.md` (sinkron v1.1)
- `PROJECT_STATE.md` (dokumen ini)

---

## 3. Keputusan Pengguna yang Sudah Terkunci (Dari Review Stage 1)
1. **Judul Kerja:** *Outland Forge* (masih bersifat sementara).
2. **Orientasi Layar:** **Landscape**.
3. **Mode MVP:** **Single-player Offline-First** (IndexedDB), terpisah dari rencana arsitektur multiplayer pasca-MVP.
4. **Mekanik Makanan:** **Well-Fed Buff** (memberi bonus positif, bukan penalti mati kelaparan).
5. **Aturan Kematian MVP:** **Tidak ada item yang hilang** ketika karakter mati.
6. **Bahasa UI Awal:** **Bahasa Indonesia**.
7. **Perspektif Visual:** **2D sprite 3/4 top-down** gaya *Last Day on Earth* (tidak memaksakan isometric grid 2:1).
8. **Target Performa Utama:** **30 FPS stabil** pada Redmi 10 (Android 13).
9. **Batasan MVP:** 1 wilayah hutan, 1 base, gathering (termasuk logging & mining dasar), inventory, crafting, attribute inheritance (deterministik & berantai), dan combat sederhana.

---

## 4. Poin Tindak Lanjut untuk Stage 2 (Setelah Stage 1 v1.1 Disetujui)
1. Penyesuaian teknis workspace (`package.json` / struktur JavaScript modular Phaser 3 + HTML/CSS UI di atas Vite) akan dirinci pada `docs/TECHNICAL_ARCHITECTURE.md`.
2. Merancang JSON schema eksplisit untuk `recipes` (slot, peran komponen, matriks bobot, faktor retensi $\alpha$, $N_{\text{maks}}$ trait) dan `materials` agar implementasi formula Stage 1 v1.1 siap diuji unit-test pada tahap implementasi.
