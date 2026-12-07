# Game Design Document (GDD) — Stage 1

> **Status Dokumen:** Draft v1.0 (Menunggu Review & Persetujuan Pengguna)  
> **Judul Kerja (*Working Title*):** *Outland Forge: Isometric Survival* (dapat diubah sesuai persetujuan)  
> **Target Platform:** Android Mobile Browser / WebView (Target Referensi: **Redmi 10, Android 13**) + Desktop Browser untuk pengujian  
> **Stack Teknologi (Sesuai Ketentuan):** JavaScript, Phaser 3, HTML5 Canvas, HTML/CSS UI, IndexedDB  

---

## 1. Ringkasan Eksekutif & Konsep Inti

### 1.1 Fakta, Asumsi, dan Ruang Lingkup Awal
Untuk menjaga transparansi desain:
- **Fakta (Dari Ketentuan Pengguna):**
  - Genre: 2D Isometric Survival MMORPG.
  - Inspirasi: Mekanik *XD Lands* (terutama gathering, crafting, *material attributes*, *attribute inheritance*) dan perspektif kamera *Last Day on Earth: Survival (LDOE)*.
  - Target perangkat: Redmi 10 Android 13.
  - Teknologi wajib: JavaScript, Phaser 3, HTML5 Canvas, HTML/CSS untuk UI, IndexedDB untuk penyimpanan.
  - Target performa: Stabil 30–60 FPS dengan prioritas stabilitas, texture atlas, object pooling, chunk-based world loading, optimasi RAM, menghindari rendering tidak perlu.
- **Asumsi & Klarifikasi Penting (Perlu Persetujuan):**
  1. **MMORPG vs Client-Side IndexedDB (Fase Prototype):** Karena stack tahap ini berbasis client-side (`Phaser 3 + IndexedDB`) tanpa backend/server multiplayer yang ditentukan, *prototype* bertahap dirancang sebagai **Single-Player Offline-First dengan Arsitektur MMORPG-Ready** (simulasi deterministik, ID entitas unik, *command-event pattern*, pemisahan total antara logic dan renderer) sehingga siap disambungkan ke server WebSocket/authoritative di tahap lanjutan, atau dapat mensimulasikan elemen dunia persistent secara lokal terlebih dahulu.
  2. **Orientasi Layar:** Direkomendasikan **Landscape** (seperti *Last Day on Earth*) agar kontrol *dual-thumb* (virtual joystick kiri + tombol aksi kanan) dan panel UI nyaman pada layar 6.5" Redmi 10.
  3. **Bahasa In-Game & Dokumentasi:** Dokumentasi memakai Bahasa Indonesia + istilah teknis Inggris yang tepat; bahasa UI in-game disarankan Bahasa Inggris atau dwibahasa (ID/EN) — menunggu konfirmasi pengguna.

### 1.2 High Concept Pitch
Game **2D Isometric Survival Action RPG** di mana pemain menjelajahi dunia liar berbasis chunk yang penuh sumber daya dan ancaman, mengumpulkan material alam yang masing-masing memiliki **atribut unik**, lalu menempa senjata, perkakas, armor, serta membangun markas (*base building*) dengan sistem **Attribute Inheritance**—di mana kualitas dan kombinasi bahan mentah menentukan sifat, bonus status, dan performa item yang dihasilkan.

### 1.3 Pilar Desain Utama (*Design Pillars*)
1. **Material Matters (*XD Lands* Inspired):** Setiap kayu, batu, atau bijih bukan sekadar angka kuantitas, melainkan membawa *material attributes* (misal: *Hardness*, *Conductivity*, *Purity*, *Flexibility*) yang diwariskan ke hasil crafting.
2. **Tactile Isometric Survival (*LDOE* Camera & Combat Feel):** Perspektif dimetrik/isometrik 2:1 yang jelas, pergerakan responsif, serangan musuh yang terbaca (*telegraphed*), dan kontrol sentuh yang ringan untuk jempol.
3. **Mobile-First Stability:** Setiap fitur didesain sejak awal dengan mempertimbangkan batas GPU/CPU dan RAM perangkat Android kelas menengah (Redmi 10).
4. **Data-Driven & Modular:** Seluruh item, resep, atribut, node, musuh, dan struktur bangunan didefinisikan lewat skema data JSON/JS terpisah, bukan *hardcoded* di dalam loop rendering.

---

## 2. Target Perangkat & Batasan Performa (Redmi 10 / Android 13)

### 2.1 Profil Target Hardware (Estimasi Referensi)
- **Perangkat Acuan:** Xiaomi Redmi 10 (MediaTek Helio G88, GPU Mali-G52 MC2, RAM 4GB/6GB, layar 1080×2400 IPS 90Hz, OS Android 13).
- **Implikasi Teknis pada HTML5 Canvas / WebGL (Phaser 3):**
  - GPU kelas menengah memiliki batas *fill-rate* dan ukuran tekstur maksimum yang efektif pada **2048×2048 px** per *texture atlas* agar aman dari *context loss* atau lonjakan penggunaan VRAM.
  - Garbage Collection (GC) di JavaScript mobile browser sangat sensitif terhadap alokasi objek per-frame; oleh karena itu **Object Pooling** wajib untuk partikel, proyektil, floating damage text, enemy drops, dan tile/sprite chunk.
  - DOM/CSS UI untuk layar modal (Inventory, Crafting, Equipment) lebih ringan dan tajam dibanding merender ratusan teks/ikon dinamis di dalam WebGL Canvas setiap frame.

### 2.2 Anggaran Performa (*Performance Budget*)
- **Frame Rate Target:** Stabil **30 FPS (mode hemat daya / default stabil)** atau **60 FPS (adaptive/high mode)** tanpa frame pacing spike.
- **Resolusi Render Canvas:** Mendukung *DPR capping* (maksimal `devicePixelRatio` dibatasi `1.5` atau `1.25` di mobile) untuk mencegah beban pixel fill-rate berlebih pada layar FHD+.
- **Chunk Loading Budget:** Hanya memuat **3×3 chunk aktif** di sekitar pemain (`16×16` tile per chunk = maksimal `48×48` tile aktif di memori tampilan), melakukan *culling* di luar viewport kamera, dan mendaur ulang sprite/tile chunk saat berpindah area.
- **Asset Strategy:** Menggunakan **Texture Atlas** (gabungan sprite ground, props, karakter, UI icons ke beberapa atlas besar) untuk menekan *WebGL texture swap* dan *draw calls*.

---

## 3. Perspektif Kamera, Dunia & Kontrol

### 3.1 Perspektif Kamera (Terinspirasi *Last Day on Earth*)
- **Proyeksi:** Isometric 2:1 Dimetric Projection.
  - Ukuran logis tile dasar: `TILE_WIDTH = 64 px`, `TILE_HEIGHT = 32 px` (rasio 2:1).
  - Koordinat dunia disimulasikan dalam **ruang Cartesian 2D seragam** (`worldX`, `worldY`) untuk fisika, jarak, dan collision yang konsisten, lalu diproyeksikan ke layar isometrik (`screenX`, `screenY`):
    - `screenX = (worldX - worldY) * (TILE_WIDTH / 2)`
    - `screenY = (worldX + worldY) * (TILE_HEIGHT / 2)`
- **Kamera:** Mengikuti karakter pemain dengan *smooth lerp* ringan (`0.12 - 0.18`), sudut pandang sedikit menukik ke bawah sehingga dinding depan/pohon tinggi dapat menjadi **semi-transparan (occlusion fade)** apabila menutupi posisi pemain di belakangnya.
- **Depth Sorting:** Berbasis proyeksi kedalaman (`depth = screenY + layerOffset`), dipisahkan ke layer logis:
  1. `Ground Layer` (tanah, rumput, lantai base)
  2. `Ground Decal Layer` (bayangan, jejak, telegraphed attack indicator)
  3. `Entity & Structure Layer` (pemain, musuh, pohon, batu, dinding, meja craft — di-sort dinamis berdasarkan `footY`)
  4. `Overhead / FX Layer` (proyektil terbang, partikel, floating text)
  5. `HTML/CSS UI Overlay` (HUD, joystick, inventory, crafting modal)

### 3.2 Skema Kontrol (Mobile-First + Desktop Fallback)
- **Mobile Touch (Utama):**
  - **Kiri Bawah:** *Dynamic/Fixed Virtual Joystick* untuk pergerakan 360° mulus (mendukung berjalan pelan pada tarikan kecil dan berlari penuh pada tarikan luar).
  - **Kanan Bawah:**
    - **Primary Action Button (Besar):** *Context-sensitive* — otomatis berubah fungsi sesuai konteks terdekat (Attack jika ada target/senjata siap, Gather/Mine/Chop jika dekat resource node, Interact jika dekat pintu/workbench/chest).
    - **Secondary Action / Dodge Roll:** Menghindar cepat dengan jarak pendek, konsumsi stamina, dan *invulnerability frames* singkat.
    - **Quick Slots (2–3 slot):** Consumable (Food/Medkit) atau ganti cepat Tool/Weapon.
  - **Tap World (Opsional / Interaksi):** Tap node atau bangunan dalam jarak dekat untuk fokus target atau inspeksi tooltip.
- **Desktop Browser Fallback (Untuk Dev & Testing):**
  - `WASD` / Arrow Keys untuk gerak (dipetakan ke arah layar isometrik agar intuitif).
  - `Space` / Klik Kiri untuk Primary Action (Attack/Gather).
  - `Shift` untuk Dodge Roll.
  - `E` untuk Interact, `I` Inventory, `C` Crafting, `B` Build Mode.

---

## 4. Core Gameplay Loop

```
[1. Exploration] -> Menjelajahi chunk/zona dengan tingkat bahaya bertingkat
       │
       ▼
[2. Gathering / Mining / Logging] -> Mengumpulkan raw materials (membawa Material Attributes)
       │
       ▼
[3. Real-Time Combat & Survival] -> Menghadapi ancaman, menjaga HP & Stamina, loot rare drops
       │
       ▼
[4. Return to Base & Storage] -> Menyimpan hasil ke Storage Chest (IndexedDB persistent)
       │
       ▼
[5. Attribute-Inherited Crafting] -> Memilih kombinasi material untuk mewariskan atribut ke Gear/Tools
       │
       ▼
[6. Progression & Base Building] -> Equip gear lebih kuat, naik level, ekspansi & upgrade markas
       │
       └──────────────► Siap menaklukkan zona dengan tier material lebih tinggi
```

---

## 5. Rincian 12 Sistem Gameplay Utama

### 5.1 Isometric Movement
- Pergerakan dilakukan di ruang logis Cartesian (agar kecepatan diagonal konsisten dan lingkaran serangan bulat sempurna), lalu dirender secara isometrik.
- **Collision:** Menggunakan *foot collider* berbentuk lingkaran pada bagian dasar kaki entitas agar karakter mudah meluncur di tepi batu/pohon/dinding tanpa tersangkut (*corner sliding*).
- **States:** `IDLE`, `MOVE`, `SPRINT/DODGE`, `GATHERING`, `ATTACKING`, `STUNNED/DEAD`.
- **Animasi / Arah Hadap:** Minimum 4–8 arah hadap (N, NE, E, SE, S, SW, W, NW) untuk sprite karakter & orientasi serangan.

### 5.2 Exploration & Chunk-Based World
- **Struktur Dunia:** Dunia dibagi menjadi grid **Chunk** (`16 × 16` tiles per chunk).
- **Zona / Bioma (Progression Tiers):**
  1. **Homestead Valley (Safe / Tier 1):** Zona awal & lokasi Base Building utama. Sumber daya: Wood, Fiber, Berries, Surface Stone. Ancaman minimal (Pasif / Weak Critters).
  2. **Whispering Woods (Low Risk / Tier 2):** Hutan lebat. Sumber daya: Hardwood, Resin, Herbs, Copper Ore tipis. Ancaman: Wild Boar, Forest Scavenger.
  3. **Ironcrag Quarry (Medium Risk / Tier 3):** Perbukitan berbatu. Sumber daya: Iron Ore, Dense Stone, Coal, Flint. Ancaman: Armored Golem/Raider, Alpha Predator.
  4. **Ashen Ruins (High Risk / Tier 4 — Fase Lanjutan):** Area reruntuhan/terinfeksi dengan material langka (*Conductive Crystal*, *Obsidian Core*) dan boss/elite.
- **Chunk Persistence:** Perubahan pada chunk (pohon ditebang, batu ditambang, timer respawn, struktur dibangun) disimpan sebagai *chunk delta* di IndexedDB, bukan menyimpan seluruh tile statis dunia.
- **Fog of War / Minimap:** Chunk yang sudah dijelajahi terbuka di minimap; resource node utama dan lokasi Base ditandai dengan ikon jelas.

### 5.3 Gathering (Pencarian Sumber Daya Permukaan)
- Mencakup pemetikan sumber daya tanpa alat berat atau dengan alat ringan: *Plant Fiber*, *Wild Berries*, *Medicinal Herbs*, *Fallen Twigs*, *Flint Pebbles*, *Scrap*.
- **Mekanik:** Mendekat dalam radius interaksi -> muncul highlight outline/indicator -> tekan tombol Action -> progress bar singkat (`0.6s – 1.2s`) -> item masuk Inventory (atau jatuh sebagai pickup magnetik jika inventory penuh/drop box).

### 5.4 Mining dan Logging
- **Node Types:**
  - *Logging:* Sapling (Tier 1), Pine/Oak Tree (Tier 1–2), Ironwood Tree (Tier 3). Membutuhkan **Axe**.
  - *Mining:* Stone Boulder (Tier 1), Copper Vein (Tier 2), Iron Vein (Tier 3), Crystal/Rare Node (Tier 4). Membutuhkan **Pickaxe**.
- **Mekanik:**
  - Node memiliki **Durability (HP)** dan **Hardness Tier**.
  - Jika Tier Tool < Hardness Tier Node: serangan hanya menghasilkan *1 damage* / pesan *"Tool tier too low"* sehingga progresi tool tetap bermakna.
  - Setiap ayunan alat mengurangi durability alat (kecil), memicu animasi goyang (*shake*) + partikel serpihan kayu/batu (pooled), dan memberi resource bertahap atau saat node hancur, plus **XP Gathering**.

### 5.5 Inventory
- **Model Slot-Based:** Kapasitas awal misal **20 slot** (dapat ditambah lewat *Equipment Backpack* hingga 30–40 slot).
- **Aturan Stacking Khusus Material Attributes:**
  - Item konsumsi/identik (misal *Berries*, *Basic Twig* tanpa variance) dapat di-stack (misal max 20–50 per stack).
  - **Material dengan Attribute Profile yang sama** (berasal dari tier/trait identical, misalnya sama-sama `Iron Ore [Standard]` atau memiliki *attribute signature hash* yang sama) dapat di-stack bersama.
  - **Equipment / Crafted Tools & Material dengan Affix Unik** tidak di-stack (`stackSize = 1`) karena masing-masing menyimpan data *inherited attributes* dan *durability* per instance.
- **Fitur UI Inventory:** Filter tab (*All, Materials, Gear, Consumables*), Sort by Name/Rarity, Detail Panel saat item di-tap (menampilkan deskripsi, durability, dan tabel **Material Attributes**), serta tombol Quick Equip / Use / Drop / Split.

### 5.6 Equipment
- **Slot Equipment:**
  1. `Main Hand` (Weapon: Sword, Spear, Bow — atau aktif bergantian dengan Gathering Tool)
  2. `Tool Slot (Quick Auto-Swap / Dedicated)` — *Catatan UX Mobile:* agar pemain tidak bolak-balik buka inventory saat menebang/menambang, disarankan sistem **Smart Tool Slot** (Axe & Pickaxe terpasang di slot tool terpisah dan otomatis dipakai saat menekan Gather pada pohon/batu, sementara Main Hand dipakai saat Combat).
  3. `Head` (Helmet/Hood)
  4. `Chest` (Armor/Tunic)
  5. `Legs / Boots` (Greaves/Boots — mempengaruhi Movement Speed)
  6. `Backpack` (Menambah kapasitas slot Inventory)
  7. `Accessory` (Charm/Ring — bonus pasif dari material langka)
- Memakai/melepas gear langsung memperbarui **Derived Stats** karakter dan tampilan/indikator senjata di karakter.

### 5.7 Crafting
- **Stasiun Crafting:**
  - **Hand Craft (Selalu tersedia):** Campfire kit, Stone Hatchet, Stone Pickaxe, Wooden Club, Bandage, Basic Floor/Wall.
  - **Workbench (Base):** Senjata & perkakas Tier 2+, Armor, komponen mekanik.
  - **Furnace / Smelter (Base):** Mengubah Raw Ore + Fuel (Wood/Coal) menjadi Ingot yang mempertahankan/menguatkan atribut bijih asalnya.
  - **Tanning / Loom Station (Base):** Mengolah Fiber/Hide menjadi Leather/Cloth untuk slot armor ringan.
- **Alur Crafting:**
  - Pilih resep -> UI menampilkan **Input Slots** (misal: `Blade Slot [1x Ingot]`, `Handle Slot [2x Wood]`).
  - Pemain dapat memilih variasi material di setiap input slot (misal: *Copper Ingot [High Conductivity]* + *Hardwood [High Density]*).
  - Sebelum menekan tombol **Craft**, UI menampilkan **Live Preview Stat & Inherited Attributes** dari kombinasi tersebut!

### 5.8 Material Attributes (Terinspirasi *XD Lands*)
Setiap material mentah dan olahan memiliki struktur atribut standar agar sistem *inheritance* bersifat matematis, konsisten, dan dapat diprediksi oleh pemain.

- **Daftar Core Material Attributes (Skala dasar `0 – 100` per tier, bertambah sesuai Rarity):**
  1. **Hardness (Kekerasan):** Meningkatkan base physical damage (pada senjata/tool) dan physical defense (pada armor), serta *Mining/Logging Power*.
  2. **Toughness (Ketangguhan):** Meningkatkan Max Durability item dan Bonus Max HP pada armor.
  3. **Sharpness / Edge (Ketajaman):** Meningkatkan Critical Chance / Critical Damage dan Armor Penetration.
  4. **Flexibility / Lightness (Kelenturan/Ringan):** Meningkatkan Attack Speed, Gathering Speed, dan Movement Speed / Dodge stamina efficiency.
  5. **Purity / Resonance (Kemurnian/Resonansi):** Meningkatkan efisiensi efek khusus (Heal potency pada herbs, Elemental/Bonus Trait potency pada gear).
- **Material Traits (Opsional Affix dari Node Rare/Epic):**
  - Contoh trait pada raw material:
    - *Jagged (+Bleed chance pada senjata)*
    - *Resilient (+15% Durability)*
    - *Featherweight (-10% Attack cooldown)*
    - *Thermal (+Burn damage / Cold resistance)*
- **Sumber Variasi Atribut:**
  - Material dari zona lebih tinggi atau node berkilau (*Rich/Pristine Node*) memiliki nilai atribut lebih tinggi dan peluang membawa 1–2 *Material Trait*.

### 5.9 Attribute Inheritance (Terinspirasi *XD Lands*)
Mekanisme inti yang membedakan game ini dari survival biasa: **hasil craft adalah cerminan material penyusunnya.**

- **Aturan Pewarisan Berdasarkan Peran Komponen Resep (*Component Weighting*):**
  Setiap resep mendefinisikan komponen dan bobot kontribusi atributnya. Contoh pada resep **Axe / Sword**:
  - **Komponen Utama (Head/Blade — Bobot 70%):** Menentukan *Damage*, *Tool Power*, *Sharpness*, dan mewarisi *Offensive Trait* (misal *Jagged*).
  - **Komponen Sekunder (Handle/Grip — Bobot 30%):** Menentukan *Attack Speed* (dari *Flexibility*), *Durability Bonus* (dari *Toughness*), dan mewarisi *Utility Trait* (misal *Featherweight*).
- **Formula Umum (Sederhana, Deterministik, Mudah Diuji):**
  $$\text{ItemAttr}_k = \text{BaseRecipeStat}_k + \sum_{i \in \text{Inputs}} \left( \text{MaterialAttr}_{i,k} \times \text{Weight}_{i,k} \times \text{RecipeScale}_k \right)$$
- **Pewarisan Trait:**
  - Jika material input memiliki *Material Trait* yang kompatibel dengan jenis item (misal trait *Jagged* pada Blade masuk ke Weapon), trait tersebut diwariskan ke item hasil (dibatasi misal maksimal 2–3 trait sesuai rarity hasil craft agar tidak *power-creep*).
- **Pewarisan Berantai (Multi-Stage Inheritance):**
  - `Iron Ore (High Hardness)` -> dilebur di Furnace menjadi `Iron Ingot (mewarisi High Hardness)` -> ditempa di Workbench bersama `Ironwood Handle (High Flexibility)` -> menghasilkan `Balanced Iron Sword` yang memiliki Damage tinggi sekaligus Attack Speed cepat!

### 5.10 Real-Time Combat
- **Gaya Pertarungan:** Real-time action isometric seperti *LDOE* namun tetap ringan di kontrol sentuh.
- **Mekanik Pemain:**
  - **Melee Attack:** Serangan *cone/arc* di depan arah hadap pemain; memiliki fase *wind-up*, *active hit frame*, dan *recovery*.
  - **Ranged Attack (Bow/Crossbow/Sling - Tahap Lanjutan):** Menembakkan proyektil (menggunakan object pool) ke arah bidikan / target terdekat otomatis (*soft auto-aim assist* untuk kenyamanan mobile).
  - **Dodge / Roll:** Gerakan cepat ke arah joystick dengan *i-frames* singkat (~0.25s) dan cooldown/stamina cost agar pertarungan melawan musuh kuat bersifat *skill-based*.
- **AI Musuh & Telegraphing:**
  - State machine sederhana per musuh: `PATROL/IDLE` -> `AGGRO/CHASE` -> `WINDUP (Telegraph)` -> `ATTACK` -> `COOLDOWN` -> `RETURN/LEASH`.
  - **Telegraphing ala LDOE:** Musuh menampilkan indikator zona merah di tanah (`Ground Decal`) selama `0.5s – 1.0s` sebelum serangan berat, memberi waktu pemain menghindar.
- **Perhitungan Damage:**
  - `RawDamage = WeaponDamage * SkillMultiplier * (1 + CritBonus if Crit)`
  - `Mitigation = TargetDefense / (TargetDefense + 100)` *(scaling halus tanpa nilai negatif)*
  - `FinalDamage = max(1, round(RawDamage * (1 - Mitigation)))`

### 5.11 Character Progression
- **Character Level & XP:**
  - Pemain memperoleh XP dari semua pilar aktivitas (Gathering, Mining/Logging, Crafting, Combat) agar setiap gaya bermain terasa menghargai waktu pemain.
  - Setiap naik level memberikan:
    1. Peningkatan kecil Base Max HP & Stamina.
    2. **Attribute Points** yang dapat dialokasikan pemain ke 4 Core Stats:
       - **Might:** +Melee Damage & +Carry/Mining Force
       - **Agility:** +Move Speed, +Attack Speed, +Crit Chance
       - **Vitality:** +Max HP, +Stamina Regen, +Natural Defense
       - **Craftsmanship:** +Bonus % pada *Attribute Inheritance* saat crafting & peluang ekstra material yield
    3. Membuka resep (*Blueprint Unlocks*) sesuai level karakter.
- **Skill Mastery (Pasif):**
  - *Logging Mastery*, *Mining Mastery*, *Smithing Mastery*, *Combat Mastery* — naik secara bertahap seiring pemakaian untuk memberi bonus efisiensi (misal -5% stamina cost atau +5% bonus durability hasil craft).
- **Survival Vitals:**
  - **HP (Health Points):** Jika 0, pemain pingsan/respawn di Home Base dengan penalti ringan (misal kehilangan sebagian durability gear atau item tertentu jatuh di death crate sesuai aturan survival standar — detail penalti kematian disederhanakan agar ramah mobile, menunggu persetujuan pengguna).
  - **Stamina:** Dipakai untuk Dodge, Sprint, dan Mining/Logging beruntun; beregenerasi otomatis dengan cepat saat tidak dipakai.
  - **Hunger/Thirst (Opsional / Ringan):** Direkomendasikan sebagai *Well-Fed Buff* (makan memberi bonus HP regen & stamina regen, daripada *instakill* karena lupa makan) agar tidak membuat pemain mobile frustrasi. *(Ditandai sebagai desain usulan untuk persetujuan pengguna).*

### 5.12 Base Building
- **Lokasi:** Terpusat pada **Homestead Chunk** (grid tile isometrik yang rata dan aman).
- **Mode Bangun (*Build Mode*):**
  - Toggle tombol Build membuka grid overlay isometrik tipis di sekitar pemain.
  - Preview bangunan (*Ghost Sprite*) berwarna **Hijau** (valid: tile kosong, tidak bertumpuk, biaya cukup) atau **Merah** (terhalang entitas/air/di luar area base).
- **Kategori Struktur:**
  1. **Floors (Lantai):** Alas wajib sebelum mendirikan dinding/stasiun tertentu (Wood Floor -> Stone Floor).
  2. **Walls & Doorways:** Pembatas ruangan & pintu otomatis/interaktif.
  3. **Crafting Stations:** Campfire, Workbench, Furnace, Loom.
  4. **Storage:** Wooden Chest (16 slot), Reinforced Chest (32 slot).
  5. **Defense / Utility (Lanjutan):** Spikes/Barricade, Torch (sumber cahaya area).
- **Upgrade & Demolish:** Bangunan yang sudah berdiri dapat di-upgrade ke tier lebih tinggi atau dibongkar (mengembalikan sebagian material). Seluruh data posisi, rotasi/orientasi, tipe, tier, dan isi chest tersimpan otomatis ke IndexedDB.

---

## 6. Struktur Data Konseptual & Penyimpanan (IndexedDB)

Agar siap untuk tahap Technical Architecture (Stage 2), berikut model konseptual data yang harus dipersiapkan:
- **Static Game Data (Read-Only Configs):**
  - `materials.json/js`: Definisi material, base attributes, trait pool, stack rules.
  - `recipes.json/js`: Input slots, component weights untuk attribute inheritance, station requirement, craft time.
  - `entities.json/js`: Musuh, resource nodes, loot tables.
  - `buildings.json/js`: Ukuran grid, syarat lantai, biaya material, fungsi stasiun.
- **Persistent Save Data (IndexedDB Object Stores):**
  - `player_state`: Posisi, level, XP, allocated stats, vitals, equipment slots.
  - `inventory_items`: Daftar item instance (menyimpan `templateId`, `quantity`, `durability`, `attributes`, `traits`, `hash`).
  - `world_chunks`: Hanya menyimpan chunk yang berubah (*delta state*: resource node depleted + respawn timestamp, dropped loot).
  - `base_structures`: Daftar bangunan di Homestead + state stasiun (isi chest, progres smelting/crafting).
  - `meta_settings`: Pengaturan FPS cap (30/60), volume audio, kontrol layout.

---

## 7. Desain UI/UX (HTML/CSS Overlay di Atas Canvas Phaser 3)

Menggunakan pendekatan **Hybrid Rendering**: Canvas WebGL/Phaser 3 murni untuk dunia isometrik, sedangkan seluruh menu, teks tajam, dan tombol sentuh memakai **HTML/CSS Layer** (`pointer-events: none` pada wrapper, `pointer-events: auto` pada elemen interaktif) agar:
1. Teks sangat tajam di layar Redmi 10 tanpa membebani texture memory Phaser.
2. Scroll list inventory/crafting native browser terasa mulus di Android.
3. Mudah diuji dan dimodifikasi terpisah dari loop game.

**Layout HUD Utama (Landscape):**
- **Kiri Atas:** Avatar/Level, Bar HP, Bar Stamina, Buff icons (Well-Fed, dll).
- **Kanan Atas:** Minimap ringkas, Nama Zona & Tier, Tombol Inventory / Craft / Build / Settings.
- **Kiri Bawah:** Virtual Joystick Area (transparan hingga disentuh atau fixed translucent).
- **Kanan Bawah:** Primary Action Button (ikon dinamis: Sword / Axe / Pickaxe / Hand), Tombol Dodge, dan 2 Quick-Consumable Slots.
- **Tengah Atas (Kontekstual):** Progress bar Gathering/Mining atau Target Enemy HP Bar saat bertarung.

---

## 8. Risiko Teknis & Mitigasi Awal

| Risiko | Dampak pada Redmi 10 | Rencana Mitigasi (Detail di Stage 2) |
|---|---|---|
| Terlalu banyak sprite statis per chunk | Drop FPS di Mali-G52 & draw call tinggi | Texture Atlas + Chunk Tile Baking / RenderTexture atau Tilemap pooling + Frustum culling |
| Alokasi objek berlebih di combat/gathering | Stutter akibat Garbage Collection (GC) | Object Pooling untuk proyektil, partikel, floating text, loot drops, dan vektor matematika reusable |
| Data item dengan *material attributes* membengkak di storage | Save/load lambat di IndexedDB | Gunakan `templateId` + `instance delta` + debounced auto-save & batch transaction IndexedDB |
| Kontrol sentuh kurang nyaman di layar kecil | Salah tekan saat combat | Hit-area tombol besar (>= 48–56px), deadzone joystick terkalibrasi, smart context button |
| Fitur terlalu luas di awal (*scope creep*) | Proyek macet sebelum playable | Eksekusi bertahap per milestone kecil yang dapat diuji (Vertical Slice -> Sistem per sistem) |

---

## 9. Poin Keputusan untuk Persetujuan Pengguna Sebelum Stage 2

Sebelum melanjutkan ke **Stage 2 (Technical Architecture)**, mohon konfirmasi atau koreksi atas beberapa keputusan desain berikut:
1. **Judul Game:** Apakah judul kerja *"Outland Forge: Isometric Survival"* disetujui, atau Anda memiliki judul khusus?
2. **Orientasi Layar Mobile:** Apakah setuju menggunakan **Landscape** sebagai orientasi utama (seperti *Last Day on Earth*)?
3. **Model MMORPG pada Prototype:** Apakah setuju membangun **Single-Player Offline-First (IndexedDB)** dengan arsitektur *MMORPG-ready* (modular & state-separated) selama tahap prototype ini?
4. **Mekanik Hunger/Thirst:** Apakah lebih suka model **Well-Fed Buff** (ramah kasual/mobile, makan memberi bonus) atau **Hard Survival Drain** (lapar/haus mengurangi HP jika habis)?
5. **Penalti Kematian:** Apakah setuju dengan penalti ringan (kehilangan sebagian durability & item ransel jatuh di lokasi mati/bisa diambil lagi) atau tanpa drop item saat prototype?
6. **Bahasa In-Game UI:** Apakah UI in-game menggunakan **Bahasa Inggris**, **Bahasa Indonesia**, atau **Opsi Keduanya**?

---

*Dokumen ini disiapkan sebagai hasil Stage 1. Tidak ada kode aplikasi yang ditulis pada tahap ini sesuai aturan kerja.*
