# PROJECT STATE

> **Terakhir Diperbarui:** Stage 8 (Mobile Performance Pass & Verifikasi Redmi 10)  
> **Stage Aktif:** Stage 8 — Mobile Performance Pass & Verifikasi Redmi 10 (30 FPS) (Selesai — Menunggu Review & Persetujuan Pengguna)  
> **Status Kode:** Seluruh fitur MVP Stage 1–7 aktif, ditambah optimasi Stage 8: penghapusan DOM/SVG thrashing HUD saat buff *Kenyang* (`UIManager`, `HudView`), penghapusan `backdrop-filter` mahal untuk GPU Mali-G52 dan penambahan `@media` viewport landscape Redmi 10 (`gameUi.css`), kamera culling `EnemyRenderer` & `BaseRenderer`, caching state tint/alpha renderer (`EntityRenderer`, `EnemyRenderer`), eliminasi alokasi array per-tick di `EnemyAISystem` & `ChunkRenderer`, serta dokumentasi `docs/MOBILE_PERFORMANCE_REPORT.md` & unit test `tests/performance_audit.test.js`.

---

## 1. Status Tahapan Proyek

| Stage | Nama Tahap | Status | Catatan |
|---|---|---|---|
| Stage 1 | Game Design Document (GDD v1.1) | **Disetujui** | `docs/GAME_DESIGN_DOCUMENT.md` (v1.1) |
| Stage 2 | Technical Architecture & Data Schemas | **Disetujui** | `docs/TECHNICAL_ARCHITECTURE.md` & `docs/DATA_SCHEMAS.md` |
| Stage 3 | Core Engine, 3/4 Top-Down World & Movement | **Disetujui** | Vertical Slice 1 |
| Stage 4 | Gathering, Mining/Logging, Inventory & IndexedDB | **Disetujui** | 11/11 unit test sebelumnya lulus & bug `nearbyTarget.chunkKey` teratasi |
| Stage 5 | Attribute Inheritance, Crafting & Equipment | **Disetujui** | 15/15 unit test lulus & fix Phaser 4 WebGL `CanvasTexture` |
| Stage 6 | Real-Time Combat Sederhana & Progression | **Disetujui** | 20/20 unit test lulus |
| Stage 7 | Base Building (1 Base) & Loop MVP | **Disetujui** | 24/24 unit test lulus (termasuk Stabilization Patch Stage 6–7) |
| Stage 8 | Mobile Optimization & Redmi 10 (30 FPS) Verification | **Selesai (Menunggu Persetujuan)** | Audit atlas/pool/GC/DOM/CSS selesai; panduan uji fisik Redmi 10 tersedia di `docs/MOBILE_PERFORMANCE_REPORT.md` |

---

## 2. Inventaris Workspace Terverifikasi (Fakta)
- `docs/`: `GAME_DESIGN_DOCUMENT.md`, `TECHNICAL_ARCHITECTURE.md`, `DATA_SCHEMAS.md`, `MOBILE_PERFORMANCE_REPORT.md`
- `src/game/data/`: `i18n_id.js`, `traits.js`, `materials.js`, `items.js`, `entities.js`, `recipes.js`, `buildings.js`
- `src/game/core/`: `MathUtils.js`, `AttributeUtils.js`, `EventBus.js`, `GameState.js`, `CommandDispatcher.js`, `SimulationClock.js`, `SpatialGrid.js`
- `src/game/systems/`: `WorldChunkSystem.js`, `MovementSystem.js`, `InventorySystem.js`, `GatheringSystem.js`, `InheritanceEngine.js`, `CraftingSystem.js`, `EquipmentSystem.js`, `ProgressionSystem.js`, `EnemyAISystem.js`, `CombatSystem.js`, `BaseBuildingSystem.js`
- `src/game/persistence/`: `IndexedDBClient.js`, `Serializers.js`, `SaveManager.js`
- `src/game/rendering/`: `ObjectPool.js`, `AtlasBuilder.js`, `ChunkRenderer.js`, `EntityRenderer.js`, `EnemyRenderer.js`, `BaseRenderer.js`, `BuildPreviewRenderer.js`, `OcclusionSystem.js`, `FeedbackFXRenderer.js`, `scenes/BootScene.js`, `scenes/WorldScene.js`
- `src/game/ui/`: `styles/gameUi.css`, `ItemIcons.js`, `TouchControls.js`, `HudView.js`, `InventoryModal.js`, `CraftingModal.js`, `EquipmentModal.js`, `BaseModal.js`, `UIManager.js`
- `tests/`: `chunk.test.js`, `movement.test.js`, `inventory.test.js`, `gathering_persistence.test.js`, `inheritance_crafting.test.js`, `combat_progression.test.js`, `base_building.test.js`, `performance_audit.test.js`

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
9. **Batasan MVP:** 1 wilayah hutan, 1 base, gathering (termasuk logging & mining dasar), inventory, crafting, attribute inheritance (deterministik & berantai), combat sederhana, dan base building di 1 Kamp Awal.

---

## 4. Poin Tindak Lanjut Setelah Stage 8 Disetujui
1. Pengujian langsung pada perangkat fisik **Xiaomi Redmi 10 (Android 13)** mengikuti daftar periksa di `docs/MOBILE_PERFORMANCE_REPORT.md` untuk memverifikasi FPS aktual di lapangan.
2. Setelah MVP dinyatakan tuntas oleh pengguna, fase berikutnya dapat memasuki pengembangan Pasca-MVP (bioma baru, senjata jarak jauh, atau lapisan adapter multiplayer).
