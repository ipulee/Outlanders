# PROJECT STATE

> **Terakhir Diperbarui:** Stage 2 (Technical Architecture & Data Schemas)  
> **Stage Aktif:** Stage 2 — Technical Architecture & Data Schemas (Menunggu Persetujuan Pengguna)  
> **Status Kode:** Belum ada kode game yang ditulis (menunggu persetujuan Stage 2 sebelum masuk Stage 3).

---

## 1. Status Tahapan Proyek

| Stage | Nama Tahap | Status | Catatan |
|---|---|---|---|
| Stage 1 | Game Design Document (GDD v1.1) | **Disetujui** | `docs/GAME_DESIGN_DOCUMENT.md` (v1.1) |
| Stage 2 | Technical Architecture & Data Schemas | **Selesai (Menunggu Persetujuan)** | `docs/TECHNICAL_ARCHITECTURE.md` & `docs/DATA_SCHEMAS.md` |
| Stage 3 | Core Engine, 3/4 Top-Down World & Movement | Belum Dimulai | Terblokir hingga Stage 2 disetujui |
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
- `docs/GAME_DESIGN_DOCUMENT.md` (v1.1 — Disetujui)
- `docs/TECHNICAL_ARCHITECTURE.md` (v1.0 — Menunggu persetujuan)
- `docs/DATA_SCHEMAS.md` (v1.0 — Menunggu persetujuan)
- `MASTER_PLAN.md`
- `PROJECT_STATE.md`

---

## 3. Keputusan Pengguna yang Sudah Terkunci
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

## 4. Poin Konfirmasi Sebelum Stage 3 (Setup Kode)
1. Persetujuan atas struktur folder modular (`src/game/{core,systems,data,rendering,persistence,ui}`) dan pendekatan **Modular JavaScript ESM + HTML/CSS UI Overlay** di atas Vite (dengan `src/main.tsx` bertindak sebagai shell tipis pemanggil `bootstrapGame()`).
2. Persetujuan atas kontrak skema data (`materials`, `traits`, `recipes`, `items`, `entities`, `buildings`) dan 5 object store **IndexedDB** (`outland_forge_db`).
