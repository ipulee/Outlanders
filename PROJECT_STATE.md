# PROJECT STATE

> **Terakhir Diperbarui:** Stage 3 (Core Engine, 3/4 Top-Down World & Movement)  
> **Stage Aktif:** Stage 3 — MVP Vertical Slice 1 (Selesai — Menunggu Review & Persetujuan Pengguna)  
> **Status Kode:** Fondasi mesin game, world chunking, movement, renderer 3/4 top-down, dan HUD Landscape aktif & terkompilasi.

---

## 1. Status Tahapan Proyek

| Stage | Nama Tahap | Status | Catatan |
|---|---|---|---|
| Stage 1 | Game Design Document (GDD v1.1) | **Disetujui** | `docs/GAME_DESIGN_DOCUMENT.md` (v1.1) |
| Stage 2 | Technical Architecture & Data Schemas | **Disetujui** | `docs/TECHNICAL_ARCHITECTURE.md` & `docs/DATA_SCHEMAS.md` |
| Stage 3 | Core Engine, 3/4 Top-Down World & Movement | **Selesai (Menunggu Persetujuan)** | Vertical Slice 1 berjalan & 5/5 unit tests lulus |
| Stage 4 | Gathering, Mining/Logging, Inventory & IndexedDB | Belum Dimulai | Terblokir hingga Stage 3 disetujui |
| Stage 5 | Attribute Inheritance, Crafting & Equipment | Belum Dimulai | - |
| Stage 6 | Real-Time Combat Sederhana & Progression | Belum Dimulai | - |
| Stage 7 | Base Building (1 Base) & Loop MVP | Belum Dimulai | - |
| Stage 8 | Mobile Optimization & Redmi 10 (30 FPS) Verification | Belum Dimulai | - |

---

## 2. Inventaris Workspace Terverifikasi (Fakta)
- `package.json`: `phaser` terpasang (`^4.2.1` — kompatibel Scene/GameObject Phaser 3 + API `RenderTexture.stamp/render` terverifikasi dari `.d.ts`).
- `index.html` & `metadata.json`: Disesuaikan untuk *Outland Forge* (Bahasa Indonesia, viewport mobile landscape).
- `src/main.tsx`: Host shell tipis pemanggil `bootstrapGame()`.
- `src/game/config/`: `gameConfig.js`, `phaserConfig.js`
- `src/game/core/`: `MathUtils.js`, `EventBus.js`, `GameState.js`, `CommandDispatcher.js`, `SimulationClock.js`, `SpatialGrid.js`
- `src/game/data/`: `i18n_id.js`
- `src/game/systems/`: `WorldChunkSystem.js`, `MovementSystem.js`
- `src/game/rendering/`: `ObjectPool.js`, `AtlasBuilder.js`, `ChunkRenderer.js`, `EntityRenderer.js`, `OcclusionSystem.js`, `scenes/BootScene.js`, `scenes/WorldScene.js`
- `src/game/ui/`: `styles/gameUi.css`, `TouchControls.js`, `HudView.js`, `UIManager.js`
- `tests/`: `chunk.test.js`, `movement.test.js` (5/5 test lulus via `node --test`)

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

## 4. Poin Tindak Lanjut untuk Stage 4 (Setelah Stage 3 Disetujui)
1. Implementasi data-driven `materials.js`, `traits.js`, `items.js`, dan `entities.js`.
2. Implementasi `GatheringSystem.js` (Gathering permukaan + Logging dengan Kapak + Mining dasar dengan Beliung + pengurangan HP node & respawn delta).
3. Implementasi `InventorySystem.js` (20 slot, `AttributeSignatureHash` stacking, panel UI Tas Bahasa Indonesia) & persistensi **IndexedDB** (`IndexedDBClient.js`, `SaveManager.js`, `Serializers.js`).
