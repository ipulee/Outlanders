# MASTER PLAN — Proyek Outland Forge (Working Title)

> **Acuan Desain:** `docs/GAME_DESIGN_DOCUMENT.md` (v1.1)  
> **Target Perangkat:** Redmi 10 (Android 13) & Desktop Browser (testing)  
> **Target Performa Utama:** **30 FPS Stabil** (orientasi **Landscape**, UI awal **Bahasa Indonesia**)  
> **Stack MVP:** JavaScript, Phaser 3, HTML5 Canvas, HTML/CSS UI, IndexedDB (Offline-First)  

---

## Aturan Eksekusi Proyek
1. Dikerjakan **satu tahap (*stage*) dalam satu waktu**.
2. Tidak melanjutkan ke tahap berikutnya tanpa **persetujuan pengguna**.
3. Desain yang telah disetujui tidak diubah tanpa persetujuan.
4. Tidak menulis kode sebelum Stage 1 (GDD v1.1) dan Stage 2 (Technical Architecture) disetujui.
5. Setiap sistem gameplay harus modular, terpisah antara *logic* dan *rendering*, dan **dapat diuji secara independen**.
6. Prototype MVP berfokus pada **Single-Player Offline-First** yang terpisah tegas dari rencana arsitektur multiplayer/MMORPG pasca-MVP.

---

## Peta Jalan Bertahap (*Phased Roadmap*)

### Stage 1 — Game Design Document (GDD v1.1) [APPROVED]
- **Tujuan:** Menetapkan visi game, perspektif **2D sprite 3/4 top-down** (gaya *Last Day on Earth*), target **30 FPS stabil**, batasan ruang lingkup MVP (1 wilayah hutan, 1 base, gathering, inventory, crafting, attribute inheritance, combat sederhana), formula matematis deterministik *Attribute Inheritance*, serta pemisahan prototype offline dari rencana multiplayer.
- **Deliverable:** `docs/GAME_DESIGN_DOCUMENT.md` (v1.1), `MASTER_PLAN.md`, `PROJECT_STATE.md`.
- **Gate Persetujuan:** Disetujui pengguna.

### Stage 2 — Technical Architecture & Data Schemas [APPROVED]
- **Tujuan:** Merancang arsitektur teknis modular tanpa menulis implementasi game penuh:
  - Struktur folder proyek konsisten (`core/`, `systems/`, `data/`, `rendering/`, `persistence/`, `ui/`).
  - Pemisahan tegas *Pure Game Logic* vs *Phaser 3 Renderer* & *Command/Event Bus* (yang memungkinkan *boundary* bersih antara MVP Offline dan adapter Multiplayer masa depan).
  - Blueprint **Chunk-Based World Streaming (`16×16` tiles, 3×3 active window)**, **Object Pooling**, dan **Texture Atlas Pipeline (<= 2048×2048)** untuk target **30 FPS stabil** di Redmi 10.
  - Skema **IndexedDB** (5 object stores, versioning, debounced save) & kontrak data JSON/JS untuk `materials`, `recipes` (dengan komponen & bobot inheritance), `entities`, dan `buildings`.
  - Rencana strategi pengujian (*unit tests* untuk formula deterministik Attribute Inheritance & *runtime/FPS profiling*).
- **Deliverable:** `docs/TECHNICAL_ARCHITECTURE.md` & `docs/DATA_SCHEMAS.md`.
- **Gate Persetujuan:** Disetujui pengguna.

### Stage 3 — Core Engine, 3/4 Top-Down World & Movement (MVP Vertical Slice 1) [APPROVED]
- **Tujuan:** Fondasi dapat dijalankan di browser/Redmi 10:
  - Setup Phaser 3 (Landscape, DPR cap, 30 FPS target pacing, WebGL settings).
  - Rendering 2D sprite perspektif 3/4 top-down, Y-depth sorting (`footY`), dan *occlusion fade*.
  - Chunk-Based World Loader (1 wilayah hutan + 1 area base, 3×3 active chunks + pooling).
  - Pergerakan karakter (Virtual Joystick + Keyboard fallback) & *Circular Foot Collider*.
  - Pengujian: Verifikasi chunk load/unload tanpa memory leak dan stabilitas 30 FPS.

### Stage 4 — Gathering, Mining/Logging Dasar, Inventory & IndexedDB [APPROVED]
- **Tujuan:** Loop pengumpulan sumber daya hutan dan penyimpanan persisten:
  - Node permukaan (Serat, Berry, Herbal, Ranting) + Pohon (Kapak) & Batu/Bijih Tembaga dasar (Beliung).
  - Implementasi **Material Attributes** pada bahan terkumpul.
  - **Inventory UI Bahasa Indonesia** (attribute-aware stacking, filter/sort, panel detail atribut).
  - Persistensi **IndexedDB** (Player State, Inventory, Chunk Delta).
  - Pengujian: Unit test `AttributeSignatureHash` & stacking; uji save/reload IndexedDB.

### Stage 5 — Attribute Inheritance, Crafting & Equipment System [APPROVED]
- **Tujuan:** Implementasi mekanik inti *XD Lands-style* sesuai formula GDD v1.1:
  - Engine deterministik **Attribute Inheritance** (multi-slot, rata-rata unit per slot, peran komponen, bobot kontribusi, normalisasi bobot, pewarisan berantai, dan pewarisan trait deterministik).
  - **Crafting UI Bahasa Indonesia** (Hand Craft, Api Unggun/Tungku, Meja Kerja) dengan **Live Preview** akurat 100%.
  - **Equipment System** (Senjata Utama, Smart Tool Slots, Armor, Tas) + *derived stats recalculation*.
  - Pengujian: Unit test deterministik seluruh formula matematis & *worked example* GDD v1.1.

### Stage 6 — Real-Time Combat Sederhana & Character Progression [APPROVED]
- **Tujuan:** Pertarungan dan progresi dasar MVP:
  - Serangan melee arc, *dodge roll* (i-frames), 1–2 musuh hutan dengan *telegraphed attack* (indikator merah tanah).
  - Object pooling untuk *floating damage text* & partikel.
  - XP, Level Up, **Well-Fed Buff** dari makanan, dan respawn aman di base (**tanpa item hilang**).
  - Pengujian: Unit test kalkulasi damage/mitigasi & uji combat pooling.

### Stage 7 — Base Building (1 Homestead Base) & Integrasi Loop MVP [APPROVED]
- **Tujuan:** Pembangunan markas persisten:
  - Mode Bangun di area Kamp Awal (Lantai Kayu, Dinding Kayu, Pintu, Peti Penyimpanan, Stasiun Craft).
  - Grid snapping 2D 3/4 top-down, validasi penempatan (hijau/merah), dan persistensi penuh ke IndexedDB.
  - Pengujian: Uji validasi bangunan, collision dinding/pintu, dan save/load isi Peti Penyimpanan.

### Stage 8 — Mobile Performance Pass & Verifikasi Redmi 10 (30 FPS) [APPROVED]
- **Tujuan:** Audit performa sebelum prototype MVP dinyatakan selesai:
  - Optimasi Texture Atlas (<= 2048×2048), audit Object Pooling, GC spikes, dan RAM footprint.
  - Pengujian penuh seluruh alur MVP pada viewport landscape & panduan verifikasi perangkat Redmi 10 Android 13 pada target **30 FPS stabil**.

---

## Fase Pasca-MVP (Di Luar Lingkup Prototype Awal)
- Penambahan bioma Tier 2–4 (*Hutan Dalam, Tambang Ironcrag, Reruntuhan Abu*).
- Senjata jarak jauh (*Bow/Crossbow*), status efek lanjutan, boss/elite enemies, serta Skill Mastery & Talent Tree penuh.
- Arsitektur Multiplayer / MMORPG (*Authoritative Server*, WebSocket Transport Adapter, Shared World Shards) dibangun di atas interface *Game Logic* yang telah dipisahkan sejak Stage 2.
