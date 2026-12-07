# PROJECT STATE

> **Terakhir Diperbarui:** Stage 1 (Inisiasi & Pembuatan GDD)  
> **Stage Aktif:** Stage 1 — Game Design Document (Menunggu Review & Persetujuan Pengguna)  
> **Status Kode:** Belum ada kode game yang ditulis (sesuai instruksi Stage 1).

---

## 1. Status Tahapan Proyek

| Stage | Nama Tahap | Status | Catatan |
|---|---|---|---|
| Stage 1 | Game Design Document (GDD) | **Selesai (Menunggu Persetujuan)** | `docs/GAME_DESIGN_DOCUMENT.md` telah dibuat |
| Stage 2 | Technical Architecture & Data Schemas | Belum Dimulai | Terblokir hingga Stage 1 disetujui |
| Stage 3 | Core Engine, Isometric World & Movement | Belum Dimulai | - |
| Stage 4 | Exploration, Gathering, Mining/Logging, Inventory & IndexedDB | Belum Dimulai | - |
| Stage 5 | Material Attributes, Attribute Inheritance, Crafting & Equipment | Belum Dimulai | - |
| Stage 6 | Real-Time Combat & Character Progression | Belum Dimulai | - |
| Stage 7 | Base Building & Survival Loop | Belum Dimulai | - |
| Stage 8 | Mobile Optimization & Redmi 10 Verification | Belum Dimulai | - |

---

## 2. Inventaris Workspace Terverifikasi (Fakta)
Template awal workspace berisi React + Vite + TypeScript + Tailwind CSS (belum dimodifikasi pada Stage 1):
- `package.json` (berisi `react`, `vite`, `express`, `tailwindcss`, `typescript`; `phaser` belum terpasang)
- `index.html`, `metadata.json`, `vite.config.ts`, `tsconfig.json`
- `src/App.tsx`, `src/main.tsx`, `src/index.css` (masih kosong/placeholder bawaan template)

---

## 3. Keputusan Desain yang Sudah Disetujui
*Belum ada yang dikunci secara final — seluruh isi Stage 1 menunggu review pengguna.*

---

## 4. Asumsi & Pertanyaan Terbuka (Menunggu Persetujuan Stage 1)
1. **Working Title:** *Outland Forge: Isometric Survival* (apakah disetujui atau diganti?)
2. **Orientasi Mobile:** Landscape (direkomendasikan untuk *LDOE-style* dual-thumb controls).
3. **Scope MMORPG di Fase Prototype:** Single-player offline-first via IndexedDB dengan arsitektur MMORPG-ready (logic terpisah, ID entitas unik, state serializable).
4. **Mekanik Hunger/Thirst:** Model *Well-Fed Buff* vs *Hard Survival Drain*.
5. **Penalti Kematian:** Ringan (kehilangan durability / death crate recoverable) vs tanpa drop item selama prototype.
6. **Bahasa UI In-Game:** Inggris, Indonesia, atau opsi keduanya.
7. **Catatan Teknis Template Workspace:** Workspace saat ini menggunakan template React + Vite + TypeScript (`package.json`), sedangkan ketentuan teknologi proyek menyebut JavaScript + Phaser 3 + HTML/CSS UI. Penyesuaian implementasi di Stage 2/3 (apakah memakai Vanilla JS/ESM dengan Vite + Phaser 3 + HTML/CSS UI murni, atau tetap di dalam container Vite) akan dirinci pada **Stage 2: Technical Architecture**.

---

## 5. Dokumen Tersedia
- `docs/GAME_DESIGN_DOCUMENT.md` — Game Design Document lengkap (v1.0 Draft)
- `MASTER_PLAN.md` — Peta jalan proyek 8 tahap
- `PROJECT_STATE.md` — Pelacak status proyek saat ini
