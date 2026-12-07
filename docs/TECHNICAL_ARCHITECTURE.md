# Technical Architecture — Stage 2

> **Versi Dokumen:** v1.0  
> **Status:** Draft Arsitektur Stage 2 (Menunggu Persetujuan Pengguna sebelum Menulis Kode di Stage 3)  
> **Acuan Desain:** `docs/GAME_DESIGN_DOCUMENT.md` (v1.1) & `MASTER_PLAN.md`  
> **Target Perangkat & Performa:** Redmi 10 (Android 13) — **30 FPS Stabil** (`≤ 33.3 ms/frame`)  
> **Stack MVP:** JavaScript (ESM), Phaser 3, HTML5 Canvas/WebGL, HTML/CSS UI Overlay, IndexedDB  

---

## 1. Prinsip Arsitektur & Penyesuaian Workspace

### 1.1 Fakta Workspace Saat Ini vs Rencana Setup Stage 3
- **Fakta Terverifikasi:** Workspace awal saat ini berisi template Vite + React + TypeScript (`package.json`, `index.html`, `vite.config.ts`, `src/App.tsx`). Dependency `phaser` belum terpasang.
- **Rencana Teknis yang Diusulkan (untuk disetujui sebelum Stage 3):**
  - Tetap memanfaatkan **Vite** sebagai dev server & production bundler (sudah terpasang dan cepat).
  - Menambahkan `phaser` (satu-satunya runtime dependency game baru) pada awal Stage 3.
  - Seluruh modul game ditulis dalam **Modular JavaScript (ESM `.js`)** di bawah `src/game/` dengan **HTML/CSS UI Overlay murni** di `src/game/ui/` untuk menjaga overhead RAM serendah mungkin di Redmi 10 dan memenuhi ketentuan teknologi (*JavaScript, Phaser 3, HTML5 Canvas, HTML/CSS untuk UI, IndexedDB*).
  - Entry point existing (`src/main.tsx` atau `index.html`) cukup menjadi *host shell* tipis yang memanggil `bootstrapGame()` di `src/game/main.js`, tanpa menempatkan state game atau game loop di dalam React.

### 1.2 Empat Aturan Batas Arsitektur (*Architectural Boundaries*)
1. **Pure Logic Zero-Dependency:** Folder `src/game/core/`, `src/game/systems/`, dan `src/game/data/` **dilarang keras** mengimpor `phaser` maupun mengakses `window`/`document`. Semua logika gameplay harus bisa dijalankan dan diuji di Node.js tanpa browser.
2. **One-Way Dependency Flow:**
   - `UI & Input` -> `CommandDispatcher` -> `Systems (Logic)` -> `GameState` -> `EventBus` -> `Phaser Renderer` & `HTML/CSS UI` & `SaveManager`.
   - `Phaser Renderer` **hanya membaca** state dan event; tidak boleh memodifikasi HP, inventory, atau hasil crafting secara langsung.
3. **No Giant Files:** Setiap modul memiliki satu tanggung jawab jelas (target ukuran ideal 80–250 baris per file).
4. **Offline MVP Boundary:** Tidak ada kode WebSocket, autentikasi server, atau sinkronisasi jaringan di MVP, namun seluruh aksi gameplay melewati `CommandDispatcher` agar mudah diperluas di masa depan.

---

## 2. Struktur Folder Proyek (Modular & Konsisten)

```text
src/
├── main.tsx                         # Host shell tipis untuk mount UI root + bootstrapGame()
└── game/
    ├── main.js                      # Orkestrator startup: init IndexedDB, GameState, Systems, Phaser, UI
    ├── config/
    │   ├── gameConfig.js            # Konstanta MVP (30 FPS, tile 64px, chunk 16x16, kapasitas tas 20)
    │   └── phaserConfig.js          # Konfigurasi Phaser.Game optimal untuk Redmi 10
    │
    ├── core/                        # Mesin simulasi murni (Pure JS, zero Phaser/DOM)
    │   ├── EventBus.js              # Pub/Sub ringan dengan pre-allocated listener arrays
    │   ├── CommandDispatcher.js     # Gerbang tunggal eksekusi aksi gameplay (offline/multiplayer boundary)
    │   ├── GameState.js             # Struktur state aktif di memori + dirty flags untuk persistence
    │   ├── SimulationClock.js       # Fixed-timestep tick logic (30 Hz) & cooldown timer
    │   ├── SpatialGrid.js           # Spatial hash grid untuk query entitas terdekat & collision cepat
    │   └── MathUtils.js             # Vector reusable, clamp, round2, distanceSq, deterministic hash
    │
    ├── data/                        # Data-driven configurations (Read-only JS/JSON)
    │   ├── materials.js             # Raw & refined materials beserta base attributes
    │   ├── traits.js                # Definisi trait material & kompatibilitas kategori
    │   ├── recipes.js               # Resep craft, slot peran, matriks bobot inheritance, retensi alpha
    │   ├── items.js                 # Template senjata, alat, armor, tas, konsumsi
    │   ├── entities.js              # Resource nodes (pohon, batu, berry) & musuh hutan
    │   ├── buildings.js             # Definisi struktur base building (lantai, dinding, pintu, peti, meja)
    │   └── i18n_id.js               # Kamus teks UI Bahasa Indonesia terpusat
    │
    ├── systems/                     # Gameplay systems independen (Pure JS)
    │   ├── MovementSystem.js        # Gerak 360° Cartesian, circular foot collider, corner sliding, dodge
    │   ├── WorldChunkSystem.js      # Generator deterministik 1 base + 1 hutan, window 3x3, chunk delta
    │   ├── GatheringSystem.js       # Interaksi node permukaan, logging (Kapak), mining (Beliung)
    │   ├── InventorySystem.js       # Tas slot-based, AttributeSignatureHash stacking, sort, filter
    │   ├── EquipmentSystem.js       # Gear slots + Smart Tool Slots + hitung ulang derived stats
    │   ├── InheritanceEngine.js     # Pure functions deterministik Attribute Inheritance & Live Preview
    │   ├── CraftingSystem.js        # Validasi resep/stasiun, eksekusi craft, furnace/workbench
    │   ├── CombatSystem.js          # Melee arc hit detection, AI telegraph state machine, damage formula
    │   ├── ProgressionSystem.js     # XP, Level Up, Well-Fed Buff, respawn aman di base (tanpa hilang item)
    │   └── BaseBuildingSystem.js    # Grid snapping, validasi bangun, toggle pintu, penyimpanan peti
    │
    ├── rendering/                   # Phaser 3 Adapter Layer (View-only)
    │   ├── scenes/
    │   │   ├── BootScene.js         # Load Texture Atlas & aset minimal
    │   │   └── WorldScene.js        # Kamera follow, layer management, sync view per frame
    │   ├── ChunkRenderer.js         # Render 3x3 chunk (RenderTexture per chunk tanah) & culling
    │   ├── EntityRenderer.js        # Sprite pool entitas, arah hadap, Y-depth sorting (footY)
    │   ├── OcclusionSystem.js       # Alpha fade (0.45) jika pemain berada di belakang pohon/dinding
    │   ├── BuildPreviewRenderer.js  # Grid overlay & ghost sprite (hijau/merah) saat Mode Bangun
    │   ├── CombatFXRenderer.js      # Telegraph merah di tanah, slash arc, hit flash
    │   └── ObjectPool.js            # Pool generik (floating text, partikel, drops, decals)
    │
    ├── persistence/                 # Penyimpanan Lokal Offline-First (IndexedDB)
    │   ├── IndexedDBClient.js       # Wrapper Promise IndexedDB (open, schema upgrade, batch tx)
    │   ├── SaveManager.js           # Debounced auto-save & immediate flush pada aksi penting
    │   └── Serializers.js           # Konversi bersih state memori <-> record IndexedDB
    │
    └── ui/                          # HTML/CSS Overlay UI (Bahasa Indonesia)
        ├── styles/
        │   ├── hud.css              # Layout landscape HUD & touch controls
        │   └── modals.css           # Styling modal Tas, Kerajinan, Peralatan, Base
        ├── UIManager.js             # Controller utama DOM overlay & event binding
        ├── TouchControls.js         # Virtual Joystick multi-touch + Aksi Kontekstual + Dodge
        ├── HudView.js               # HP, Stamina, status Kenyang, Minimap ringkas, tombol menu
        ├── InventoryModal.js        # Tampilan grid Tas, tab filter, detail atribut & trait
        ├── CraftingModal.js         # Pemilihan bahan per slot + Pratinjau Hasil Inheritance real-time
        ├── EquipmentModal.js        # Slot peralatan & ringkasan status karakter
        └── BaseModal.js             # Toolbar Mode Bangun & tampilan isi Peti Penyimpanan

tests/                               # Unit & simulation tests (dijalankan di Node.js tanpa browser)
├── inheritance.test.js              # Verifikasi formula deterministik & worked example GDD v1.1
├── inventory.test.js                # Verifikasi AttributeSignatureHash & aturan stacking
├── combat.test.js                   # Verifikasi damage, mitigasi, & state machine musuh
└── chunk.test.js                    # Verifikasi generasi chunk, 3x3 window, & delta state
```

---

## 3. Aliran Data & Pemisahan Logic vs Rendering

### 3.1 Siklus Eksekusi Per Frame (Target 30 FPS / 33.33 ms)

```text
[1. Input Layer]
   TouchControls / Keyboard -> menghasilkan InputState (moveX, moveY) & ActionCommand
         │
         ▼
[2. CommandDispatcher]
   Memvalidasi & meneruskan Command ke System terkait (mis. CRAFT_ITEM, ATTACK, GATHER)
         │
         ▼
[3. Simulation Step (Fixed 30 Hz — Pure JS)]
   MovementSystem -> CombatSystem -> GatheringSystem -> ProgressionSystem
   (Update GameState, SpatialGrid, tandai dirty flags untuk UI & SaveManager)
         │
         ▼
[4. EventBus Broadcast]
   Hanya mengirim delta event (mis. 'INVENTORY_CHANGED', 'ENTITY_DAMAGED', 'CHUNK_SWAPPED')
         │
         ├──► [5a. Phaser WorldScene] (Update posisi sprite, animasi, Y-sort entitas bergerak, FX pool)
         ├──► [5b. HTML/CSS UI]      (Update DOM HANYA untuk panel yang datanya berubah / dirty)
         └──► [5c. SaveManager]      (Jadwalkan debounced write ke IndexedDB jika ada dirty store)
```

### 3.2 Desain `CommandDispatcher` sebagai Batas Offline vs Multiplayer
Agar arsitektur MVP tetap bersih sekaligus siap jika suatu saat dikembangkan ke MMORPG:
- **Di MVP Offline:**
  `CommandDispatcher.dispatch(cmd)` langsung memanggil fungsi *handler* pada `systems/*` secara lokal dan memancarkan hasil ke `EventBus`.
- **Di Masa Depan (Pasca-MVP Multiplayer):**
  `CommandDispatcher` diganti transport-nya untuk mengirim `cmd` melalui WebSocket ke Server Otoritatif; server menjalankan *exact same pure JS `systems/*`*, lalu mengirim *state snapshot/events* kembali ke client untuk diteruskan ke `EventBus`.
- **Keuntungan:** `rendering/` dan `ui/` tidak pernah tahu apakah data berasal dari simulasi lokal atau server.

---

## 4. Arsitektur Performa untuk Redmi 10 (Target 30 FPS Stabil)

### 4.1 Konfigurasi Phaser 3 & Canvas Scaling
```javascript
// Konsep konfigurasi target Stage 3 (bukan kode produksi final)
{
  type: Phaser.AUTO, // WebGL dengan fallback Canvas
  scale: {
    mode: Phaser.Scale.RESIZE, // Menyesuaikan viewport landscape 100%
    autoCenter: Phaser.Scale.CENTER_BOTH
  },
  fps: {
    target: 30,
    forceSetTimeOut: false,
    smoothStep: true
  },
  render: {
    antialias: false,
    roundPixels: true,        // Mencegah sub-pixel shimmer & meringankan fragment shader
    powerPreference: 'default'
  }
}
```
- **DPR Capping:** Ukuran buffer canvas dibatasi dengan `dpr = Math.min(window.devicePixelRatio || 1, 1.25)`. Pada layar 1080×2400 Redmi 10, ini memangkas beban *pixel fill-rate* GPU Mali-G52 lebih dari 50% dibanding DPR penuh (`2.5–3.0`), sementara teks UI tetap tajam 100% karena dirender lewat HTML/CSS DOM!

### 4.2 Chunk-Based World Streaming & Terrain Baking
- **Ukuran Tile & Chunk:** `TILE_SIZE = 64 px`, `CHUNK_TILES = 16` (`1024 × 1024 px` per chunk).
- **Ukuran Dunia MVP:** `5 × 5` chunks (`80 × 80` tiles = `5120 × 5120 px`), terdiri dari:
  - Chunk tengah `(2, 2)`: **Kamp Awal (*Homestead Base*)** — datar, aman, area bangun base.
  - 24 Chunk sekelilingnya: **Hutan Pinggiran (*Outland Woods*)** — kepadatan pohon, semak, batu/tembaga, dan patroli musuh bervariasi sesuai jarak dari base.
- **Active Window `3 × 3`:**
  - Di memori tampilan (*Phaser Scene*), maksimal hanya **9 chunk** yang aktif pada satu waktu.
  - **Terrain Baking via `RenderTexture`:** Saat sebuah chunk masuk ke window `3 × 3`, tile tanahnya (`16 × 16 = 256` tile) digambar **satu kali saja** ke sebuah `Phaser.GameObjects.RenderTexture` berukuran `1024 × 1024` (atau `512 × 512` scaled 2x untuk menghemat VRAM). Dengan demikian, **256 tile tanah per chunk hanya memakan 1 draw call**, dan hanya 9 `RenderTexture` tanah yang aktif bersamaan (total ~9 draw calls untuk seluruh lantai dunia!).
  - Saat pemain pindah chunk, 3 `RenderTexture` yang keluar jendela **tidak dihancurkan**, melainkan dikembalikan ke `ChunkRenderPool` dan digambar ulang untuk 3 chunk baru yang masuk.

### 4.3 Object Pooling & Anti-GC Budget
- **Zero Per-Frame Allocation:** Loop `update()` tidak boleh membuat `{}` atau `[]` baru untuk query jarak/collision. `MathUtils` menyediakan *reusable scratch vectors*, dan `SpatialGrid.queryRadius(x, y, r, outArray)` mengisi ulang array yang sudah dialokasikan.
- **Kapasitas Pool Awal MVP:**
  - `ChunkRenderPool`: 9 slot `RenderTexture` + container prop.
  - `ResourcePropPool`: ~120 sprite (pohon, semak, batu — didaur ulang antar chunk).
  - `FloatingTextPool`: 24 `BitmapText` atau pooled `Phaser.GameObjects.Text` (diubah teksnya hanya saat spawn, tidak setiap frame).
  - `ParticleBurstPool`: 32 sprite serpihan/hit spark.
  - `TelegraphDecalPool`: 10 sprite indikator serangan merah.
  - `EnemyPool`: 16 sprite entitas musuh.

### 4.4 Texture Atlas Strategy
- Seluruh sprite dunia dikemas ke maksimal **2 Texture Atlas** (`<= 2048 × 2048 px`):
  1. `atlas_world.png` + `atlas_world.json`: Tile tanah/lantai base, pohon, semak, batu, bijih, dinding, pintu, peti, meja craft, stasiun api unggun.
  2. `atlas_actors_fx.png` + `atlas_actors_fx.json`: Frame animasi karakter pemain (4–8 arah idle/walk/attack/dodge), Serigala Hutan, Babi Hutan/Pengembara, shadow blob, telegraph circle, hit sparks.
- Ikon item untuk HTML/CSS UI (Inventory/Crafting/HUD) memakai CSS sprite sheet atau file SVG/PNG kecil terpisah agar tidak memakan VRAM WebGL Phaser.

### 4.5 Y-Depth Sorting & Occlusion Fade
- Pada perspektif **2D 3/4 Top-Down**, setiap objek punya titik dasar kaki `footY`.
- Prop statis (pohon, batu, dinding) langsung diberi `sprite.setDepth(footY)` **hanya sekali saat chunk dimuat**.
- Hanya entitas bergerak (pemain, musuh) yang memanggil `sprite.setDepth(footY)` saat `footY` berubah.
- `OcclusionSystem` memeriksa maksimal 4–8 objek tinggi terdekat pemain dari `SpatialGrid` (pohon/dinding). Jika `player.footY < prop.footY` dan bounding box sprite prop menimpa badan pemain, prop di-fade ke `alpha = 0.45`, lalu kembali ke `1.0` saat pemain keluar.

---

## 5. Desain Modul Inti & Kontrak Antar-Sistem

### 5.1 `InheritanceEngine.js` (Pure Function & Deterministik)
Bertanggung jawab penuh atas formula GDD v1.1 Bagian 6:
- `computeSlotEffectiveAttributes(slotItems)`: Menghitung rata-rata per atribut dari seluruh unit dalam satu slot.
- `computeInheritedAttributes(recipe, slotInputs, craftsmanshipLevel)`: Menghitung normalisasi bobot $\hat{w}_{i,k}$, faktor retensi $\alpha_{R,k}$, pembulatan 2 desimal `round2`, dan `clamp(0, 100)`.
- `computeInheritedTraits(recipe, slotInputs)`: Menghitung `SkorTrait`, mengurutkan menurun + *tie-breaker* alfabetis `traitId`, dan memotong hingga `recipe.maxTraits`.
- `deriveItemGameplayStats(template, inheritedAttrs)`: Menghasilkan `Damage`, `ToolPower`, `MaxDurability`, `AttackSpeed`, `CritChancePct`, `Defense`, `BonusMaxHP`, `HealHP`, `WellFedDurationSec`.
- `computeAttributeSignatureHash(templateId, attrs, traits)`: Menghasilkan string deterministik (mis. `copper_ingot|k:31.50,t:20.00,j:15.00,l:5.00,m:24.00|tr:`) untuk menentukan apakah dua item boleh di-stack di Tas.
- `calculateCraftPreview(recipe, slotInputs, playerContext)`: Dipanggil baik oleh **CraftingModal UI** (preview real-time) maupun **CraftingSystem** (eksekusi craft), menjamin 100% konsistensi tanpa duplikasi rumus.

### 5.2 `GatheringSystem.js` + `CombatSystem.js` (Smart Context Action)
Untuk mendukung tombol Aksi Utama kontekstual di layar sentuh Redmi 10:
- `ContextResolver.resolvePrimaryContext(player, spatialGrid)`:
  1. Jika ada bangunan interaktif terdekat (Pintu/Peti/Workbench/Api Unggun) dalam radius interaksi `<= 56px` dan tidak ada musuh agresif sangat dekat -> Konteks: `INTERACT_BUILDING` (label: *Buka / Gunakan*).
  2. Jika ada musuh dalam jarak serang melee (`<= weaponRange`) -> Konteks: `ATTACK` (label: *Serang*).
  3. Jika ada resource node dalam radius interaksi (`<= 60px`):
     - Pohon -> otomatis gunakan `Smart Tool: Kapak` (`LOG`).
     - Batu/Bijih -> otomatis gunakan `Smart Tool: Beliung` (`MINE`).
     - Semak/Ranting -> `GATHER` (tanpa alat).
  4. Default jika tidak ada target -> `ATTACK` (ayunan senjata bebas arah hadap).

---

## 6. Strategi Persistensi Offline-First (`IndexedDB`)

- **Database:** `outland_forge_db` (`version: 1`)
- **5 Object Stores:**
  1. `player_state` (1 record aktif `'active_player'`)
  2. `inventory_items` (daftar slot tas & item instance)
  3. `world_chunks` (hanya menyimpan chunk yang dimodifikasi / *delta* resource node)
  4. `base_structures` (seluruh struktur di Kamp Awal + isi Peti Penyimpanan)
  5. `game_settings` (preferensi audio, opsi FPS 30/60, ukuran joystick)
- **Strategi Penulisan (*Write Optimization*):**
  - Tidak menulis ke IndexedDB setiap frame!
  - Perubahan rutin (posisi pemain, XP, pengurangan durability) menandai *dirty flag* dan di-flush oleh `SaveManager` menggunakan **debounced batch transaction** setiap `1500 ms` (atau saat pemain berhenti bergerak/menutup aplikasi via `visibilitychange`).
  - Perubahan krusial (*Craft item*, *Bangun struktur*, *Simpan/Ambil Peti*, *Respawn*) memicu *immediate batch flush* agar progres penting tidak pernah hilang jika browser di-kill oleh Android 13.

---

## 7. Strategi Pengujian (*Testability*)

Setiap tahap kode (Stage 3–8) wajib menyertakan pengujian terukur:
1. **Unit Tests (Node.js — Tanpa Browser/DOM):**
   - Menguji `InheritanceEngine` termasuk verifikasi eksak *Worked Example* 2 tahap (`Bijih Tembaga -> Batangan Tembaga -> Kapak Tembaga`) dari GDD v1.1.
   - Menguji `InventorySystem` (penumpukan item dengan `AttributeSignatureHash` sama vs pemisahan item dengan atribut/trait berbeda, batas kapasitas slot).
   - Menguji `CombatSystem` (kalkulasi mitigasi `Defense / (Defense + 100)`, i-frames saat dodge, transisi state telegraph musuh).
   - Menguji `WorldChunkSystem` (determinisme generasi chunk, perpindahan window `3 × 3`, pencatatan & pemulihan *chunk delta*).
2. **Persistence & UI Integration Checks:**
   - Verifikasi simpan-muat `IndexedDB` melalui reload halaman.
   - Verifikasi layout responsif landscape pada rasio layar Redmi 10 (`20:9`, misal `800×360` CSS px / viewport mobile DevTools).
3. **Performance Profiling (Stage 3 & Stage 8):**
   - Mengukur kestabilan frame time (`≤ 33.3 ms`), jumlah draw calls, dan tren heap memory saat berpindah-pindah chunk selama 5 menit berturut-turut.
