# PROJECT STATE

> **Terakhir Diperbarui:** Stage 7 (Base Building & Integrasi Loop MVP)  
> **Stage Aktif:** Stage 7 — Base Building (1 Homestead Base) & Integrasi Loop MVP (Selesai — Menunggu Review & Persetujuan Pengguna)  
> **Status Kode:** Mode Bangun di *Kamp Awal* (Lantai Kayu, Dinding Kayu, Pintu Kayu buka/tutup, Peti Kayu 16 slot, Tungku Api Unggun, Meja Kerja Kamp), pratinjau penempatan 64×64 hijau/merah, occlusion fade dinding, collision pintu pada `SpatialGrid`, interaksi stasiun crafting langsung, serta persistensi IndexedDB (`base_structures` & isi peti) telah aktif & teruji.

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
| Stage 7 | Base Building (1 Base) & Loop MVP | **Selesai (Menunggu Persetujuan)** | 23/23 unit test lulus (termasuk `tests/base_building.test.js`) |
| Stage 8 | Mobile Optimization & Redmi 10 (30 FPS) Verification | Belum Dimulai | Terblokir hingga Stage 7 disetujui |

---

## 2. Inventaris Workspace Terverifikasi (Fakta)
- `src/game/data/`: `i18n_id.js`, `traits.js`, `materials.js`, `items.js`, `entities.js`, `recipes.js`, `buildings.js`
- `src/game/core/`: `MathUtils.js`, `AttributeUtils.js`, `EventBus.js`, `GameState.js`, `CommandDispatcher.js`, `SimulationClock.js`, `SpatialGrid.js`
- `src/game/systems/`: `WorldChunkSystem.js`, `MovementSystem.js`, `InventorySystem.js`, `GatheringSystem.js`, `InheritanceEngine.js`, `CraftingSystem.js`, `EquipmentSystem.js`, `ProgressionSystem.js`, `EnemyAISystem.js`, `CombatSystem.js`, `BaseBuildingSystem.js`
- `src/game/persistence/`: `IndexedDBClient.js`, `Serializers.js`, `SaveManager.js`
- `src/game/rendering/`: `ObjectPool.js`, `AtlasBuilder.js`, `ChunkRenderer.js`, `EntityRenderer.js`, `EnemyRenderer.js`, `BaseRenderer.js`, `BuildPreviewRenderer.js`, `OcclusionSystem.js`, `FeedbackFXRenderer.js`, `scenes/BootScene.js`, `scenes/WorldScene.js`
- `src/game/ui/`: `styles/gameUi.css`, `ItemIcons.js`, `TouchControls.js`, `HudView.js`, `InventoryModal.js`, `CraftingModal.js`, `EquipmentModal.js`, `BaseModal.js`, `UIManager.js`
- `tests/`: `chunk.test.js`, `movement.test.js`, `inventory.test.js`, `gathering_persistence.test.js`, `inheritance_crafting.test.js`, `combat_progression.test.js`, `base_building.test.js`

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

## 4. Poin Tindak Lanjut untuk Stage 8 (Setelah Stage 7 Disetujui)
1. Audit Texture Atlas (`atlas_world`, <= 2048×2048), Object Pooling, GC spikes, dan footprint RAM.
2. Pengujian performa & alur lengkap MVP pada viewport landscape dengan target **30 FPS stabil** untuk Redmi 10 Android 13.
