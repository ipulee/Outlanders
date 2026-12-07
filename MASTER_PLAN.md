# MASTER PLAN — Proyek 2D Isometric Survival MMORPG

> **Acuan Desain:** `docs/GAME_DESIGN_DOCUMENT.md`  
> **Target Perangkat:** Redmi 10 (Android 13) & Desktop Browser (testing)  
> **Stack Utama:** JavaScript, Phaser 3, HTML5 Canvas, HTML/CSS UI, IndexedDB  

---

## Aturan Eksekusi Proyek
1. Dikerjakan **satu tahap (*stage*) dalam satu waktu**.
2. Tidak melanjutkan ke tahap berikutnya tanpa **persetujuan pengguna**.
3. Desain yang telah disetujui tidak diubah tanpa persetujuan.
4. Tidak menulis kode sebelum Stage 1 (GDD) dan Stage 2 (Technical Architecture) disetujui.
5. Setiap sistem gameplay harus modular, terpisah antara *logic* dan *rendering*, dan **dapat diuji secara independen**.

---

## Peta Jalan Bertahap (*Phased Roadmap*)

### Stage 1 — Game Design Document (GDD) [CURRENT]
- **Tujuan:** Menetapkan visi game, 12 sistem gameplay, konsep kamera/kontrol *LDOE-style*, mekanik *Material Attributes & Attribute Inheritance* (*XD Lands-style*), batasan performa Redmi 10, dan titik keputusan desain.
- **Deliverable:** `docs/GAME_DESIGN_DOCUMENT.md`, `MASTER_PLAN.md`, `PROJECT_STATE.md`.
- **Gate Persetujuan:** Review & persetujuan pengguna atas GDD dan 6 poin keputusan di bagian akhir GDD.

### Stage 2 — Technical Architecture & Data Schemas
- **Tujuan:** Merancang arsitektur teknis modular tanpa menulis implementasi game penuh:
  - Struktur folder proyek yang konsisten (memisahkan `core/`, `systems/`, `data/`, `rendering/`, `persistence/`, `ui/`).
  - Desain arsitektur **Logic vs Rendering Separation** & **Event Bus / State Store**.
  - Blueprint **Chunk-Based World Streaming**, **Object Pooling**, dan **Texture Atlas Pipeline**.
  - Skema **IndexedDB** (object stores, versioning, debounced auto-save).
  - Kontrak data JSON/JS untuk `materials`, `recipes`, `attributes`, `entities`, dan `buildings`.
  - Rencana strategi pengujian (*unit tests* untuk logic murni & *runtime/FPS harness* untuk Phaser).
- **Deliverable:** `docs/TECHNICAL_ARCHITECTURE.md` & `docs/DATA_SCHEMAS.md`.
- **Gate Persetujuan:** Persetujuan pengguna atas arsitektur dan struktur folder sebelum masuk ke setup kode.

### Stage 3 — Core Engine, Isometric World & Movement Prototype (Vertical Slice 1)
- **Tujuan:** Fondasi dapat dijalankan di browser/Redmi 10:
  - Integrasi Phaser 3 + konfigurasi performa (DPR cap, FPS cap 30/60, WebGL settings).
  - Proyeksi Isometric 2:1, Depth Sorting, dan Occlusion Fade dasar.
  - Chunk-Based World Loader (`16×16` tile chunks, 3×3 active window + pooling).
  - Pergerakan karakter (Virtual Joystick + Keyboard fallback) & Collision dasar.
  - Pengujian: Verifikasi koordinat Cartesian <-> Isometric, chunk load/unload tanpa memory leak, dan stabilitas FPS.

### Stage 4 — Exploration, Gathering, Mining, Logging & Inventory + IndexedDB
- **Tujuan:** Loop pengumpulan sumber daya dan penyimpanan persisten:
  - Resource nodes (Fiber/Berries, Trees untuk Logging, Stone/Ore untuk Mining) dengan tool tier check.
  - Sistem **Material Attributes** awal pada material yang dikumpulkan.
  - Sistem **Inventory** (attribute-aware stacking, HTML/CSS UI overlay, filter/sort/inspect).
  - Persistensi **IndexedDB** untuk Player State, Inventory, dan Chunk Delta (respawn timer).
  - Pengujian: Unit test stacking & attribute variance, uji save/reload IndexedDB.

### Stage 5 — Attribute Inheritance, Crafting & Equipment System
- **Tujuan:** Implementasi mekanik inti khas *XD Lands*:
  - Engine perhitungan **Attribute Inheritance** (component weighting & trait inheritance).
  - Sistem **Crafting** (Hand Craft, Workbench, Furnace) dengan **Live Stat Preview**.
  - Sistem **Equipment** (Main Hand, Smart Tool Slots, Armor, Backpack) + recalculation derived stats.
  - Pengujian: Unit test deterministik formula inheritance, uji alur craft -> equip -> stat update.

### Stage 6 — Real-Time Combat & Character Progression
- **Tujuan:** Pertarungan aktif dan perkembangan karakter:
  - Real-time melee/ranged combat, hitboxes, dodge roll (i-frames), object-pooled projectiles & floating damage text.
  - AI Musuh dengan state machine & **Telegraphed Attack Decals** (*LDOE-style*).
  - Sistem **Character Progression** (XP, Level Up, 4 Core Attributes, Mastery, Blueprint Unlocks, Survival Vitals).
  - Pengujian: Unit test kalkulasi damage & mitigasi, uji combat stress/pooling di canvas.

### Stage 7 — Base Building & Full Survival Loop
- **Tujuan:** Pembangunan markas persisten:
  - Build Mode dengan grid snapping isometrik, validasi penempatan, ghost preview.
  - Struktur: Floor, Wall, Doorway, Storage Chest, Crafting Stations, Upgrade & Demolish.
  - Simpan-muat seluruh struktur & isi chest ke IndexedDB.
  - Pengujian: Uji validasi penempatan, collision dinding, dan persistensi base.

### Stage 8 — Performance Optimization Pass & Mobile Verification (Redmi 10 Target)
- **Tujuan:** Audit performa dan keandalan sebelum rilis prototype:
  - Konversi sprite/aset ke **Texture Atlas** teroptimasi (<= 2048×2048).
  - Audit Object Pooling, Draw Calls, Memory Footprint, dan GC pauses.
  - Uji coba penuh seluruh 12 sistem gameplay pada viewport mobile (simulasi & panduan tes fisik Redmi 10 Android 13).
