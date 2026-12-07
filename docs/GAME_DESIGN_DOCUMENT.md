# Game Design Document (GDD) — Stage 1 (Versi 1.1)

> **Versi Dokumen:** v1.1 (Revisi berdasarkan Review Pengguna atas v1.0)  
> **Status Dokumen:** Menunggu Persetujuan Final Stage 1  
> **Judul Kerja (*Working Title*):** *Outland Forge* *(masih bersifat sementara)*  
> **Target Perangkat:** Redmi 10 (Android 13) & Desktop Browser (untuk pengujian)  
> **Target Performa Utama:** **30 FPS Stabil** (*frame budget* ≤ 33.3 ms) pada Redmi 10  
> **Orientasi Layar:** **Landscape**  
> **Bahasa UI Awal:** **Bahasa Indonesia**  
> **Stack Teknologi MVP:** JavaScript, Phaser 3, HTML5 Canvas, HTML/CSS UI, IndexedDB  

---

## Ringkasan Perubahan pada Versi 1.1
Revisi ini mempertahankan seluruh fondasi mekanik v1.0 yang telah benar dan memperbarui dokumen berdasarkan keputusan pengguna:
1. **Keputusan Pengguna Dikunci:** Judul sementara *Outland Forge*, orientasi **Landscape**, arsitektur MVP **Single-Player Offline-First (IndexedDB)**, mekanik makanan **Well-Fed Buff**, **tidak ada item yang hilang saat karakter mati** pada MVP, dan **Bahasa Indonesia** untuk UI awal.
2. **Perspektif Visual Diperbarui:** Menggunakan **2D sprite dengan perspektif 3/4 top-down** (gaya *Last Day on Earth*), menggunakan koordinat dunia Cartesian 2D secara langsung tanpa memaksakan *isometric diamond grid 2:1*.
3. **Target Performa Diperjelas:** **30 FPS stabil** ditetapkan sebagai target performa utama untuk Redmi 10.
4. **Ruang Lingkup MVP Dibatasi:** MVP berfokus pada **1 wilayah hutan, 1 base, gathering (termasuk logging & mining dasar), inventory, crafting, attribute inheritance, dan combat sederhana**. Fitur lanjutan dari 12 sistem tetap terdokumentasi sebagai *Roadmap Pasca-MVP*.
5. **Pendalaman Attribute Inheritance & Formula Matematis:** Menambahkan spesifikasi rinci mengenai atribut material, jumlah slot, bobot kontribusi, peran komponen, pewarisan berantai, preview hasil crafting, dan formula deterministik yang dapat diuji unit-test.
6. **Pemisahan Prototype Offline vs Arsitektur Multiplayer Masa Depan:** Memisahkan dengan tegas antara implementasi MVP offline dan rencana ekspansi MMORPG di masa depan.

---

## 1. Visi, Pilar Desain & Pembatasan Ruang Lingkup

### 1.1 Fakta, Keputusan Terkunci, dan Asumsi
- **Fakta & Keputusan Pengguna (Terkunci untuk Stage 1 v1.1):**
  - Judul kerja sementara: *Outland Forge*.
  - Perspektif visual: 2D sprite 3/4 top-down (*Last Day on Earth* camera feel).
  - Mekanik inti terinspirasi *XD Lands*: *Material Attributes* dan *Attribute Inheritance*.
  - Orientasi: **Landscape**.
  - Penyimpanan & mode MVP: **Single-player Offline-First** menggunakan **IndexedDB**.
  - Makanan: **Well-Fed Buff** (bonus positif, bukan *hard starvation drain*).
  - Kematian pada MVP: **Tidak ada item yang hilang**.
  - Bahasa UI awal: **Bahasa Indonesia**.
  - Target perangkat & FPS: **Redmi 10 (Android 13)** dengan target utama **30 FPS stabil**.
- **Asumsi / Catatan Teknis Terbuka:**
  - *Single-player offline MVP* menggunakan batas chunk & entitas yang ringan terlebih dahulu, namun struktur kode *game logic* tetap dipisahkan dari *rendering* agar dapat direplikasi ke server jika berlanjut ke fase multiplayer.
  - Rumus numerik keseimbangan (*damage*, *durability*, bobot resep) merupakan rancangan GDD awal yang akan divalidasi melalui *unit test* dan *playtest* bertahap.

### 1.2 High Concept Pitch
**Outland Forge** (judul sementara) adalah game **2D 3/4 Top-Down Survival Action RPG** di mana pemain menjelajahi wilayah hutan liar, mengumpulkan bahan alam yang memiliki **atribut material unik**, bertarung secara real-time, membangun markas (*base*), dan menempa peralatan melalui sistem **Attribute Inheritance**—di mana jenis, kualitas, peran komponen, dan kombinasi material menentukan statistik serta sifat khusus peralatan yang dihasilkan.

### 1.3 Pembagian Ruang Lingkup: MVP vs Pasca-MVP (Full Vision)
Agar seluruh visi 12 sistem tetap terjaga tanpa menyebabkan *scope creep*, ruang lingkup dibagi menjadi dua fase tegas:

| Sistem Gameplay | Ruang Lingkup **MVP** (Prioritas Implementasi) | Roadmap **Pasca-MVP** (Visi Lanjutan) |
|---|---|---|
| **1. Pergerakan (3/4 Top-Down)** | Pergerakan analog 360° & 4–8 arah hadap, *foot collider*, *corner sliding*. | Mount/kendaraan, terrain speed modifier kompleks (lumpur/salju). |
| **2. Eksplorasi & Dunia** | **1 Wilayah Hutan** (*Hutan Pinggiran*) + **1 Base** (*Kamp Awal*), chunk streaming `16×16` tiles (window 3×3 aktif), minimap sederhana. | 4 bioma bertingkat (*Hutan Dalam, Tambang Besi, Reruntuhan Abu*), cuaca dinamis, event dunia. |
| **3. Gathering** | Pengumpulan permukaan: Serat Tumbuhan, Berry, Herbal, Ranting, Batu Kecil. | Perangkap hewan, memancing, node event langka. |
| **4. Mining & Logging** | Pohon (Kayu Lunak/Keras) dengan Kapak & Batu Permukaan/Bijih Tembaga dasar dengan Beliung (cek tier alat). | Bijih Besi, Batu Bara, Kristal Konduktif, tambang bawah tanah. |
| **5. Inventory** | Inventory berbasis slot (20 slot awal), *attribute-aware stacking*, filter & sort, UI Bahasa Indonesia. | Tas ekspansi Tier 2–3, tab khusus koleksi/blueprint. |
| **6. Equipment** | Senjata Utama, Smart Tool Slot (Kapak/Beliung), Armor dasar (Kepala/Badan/Kaki), Tas. | Aksesori/Charm, Set Bonus Armor, skin visual gear dinamis. |
| **7. Crafting** | Hand Craft (Kerajinan Tangan), Api Unggun/Tungku sederhana, Meja Kerja (*Workbench*) + **Live Preview**. | Meja Penyamakan (*Loom*), Meja Alkimia, antrean craft paralel otomatis. |
| **8. Material Attributes** | 5 Atribut Inti (`Kekerasan`, `Ketangguhan`, `Ketajaman`, `Kelenturan`, `Kemurnian`) + Trait dasar pada material. | Atribut elemental lanjutan, sistem *enchanting/tempering*. |
| **9. Attribute Inheritance** | Penuh & deterministik: multi-slot, jumlah unit, bobot kontribusi, peran komponen, pewarisan berantai (2–3 tahap), preview hasil. | Resep modular dengan slot opsional katalis langka & *masterwork bonus*. |
| **10. Real-Time Combat** | **Combat Sederhana:** Serangan melee arc, *dodge roll* (i-frames), 1–2 jenis musuh hutan (misal Serigala/Babi Hutan & Perampok Lemah) dengan *telegraph attack*. | Ranged weapon (Busur/Crossbow), status efek kompleks, Boss Elite & AI kelompok. |
| **11. Character Progression** | XP dasar, Level Up, alokasi poin stat dasar, HP, Stamina, **Well-Fed Buff**, respawn aman di base (**tanpa item hilang**). | Skill Mastery pasif bertingkat, pohon talenta, pencapaian (*achievements*). |
| **12. Base Building** | **1 Area Base** di Homestead: Lantai Kayu, Dinding Kayu, Pintu, Peti Penyimpanan (*Storage Chest*), Stasiun Craft dasar. | Upgrade ke Batu/Besi, Jebakan/Menara Pertahanan, dekorasi & perluasan lahan. |

---

## 2. Target Perangkat & Anggaran Performa (Redmi 10 — Target 30 FPS)

### 2.1 Profil Target Hardware
- **Perangkat Acuan:** Xiaomi Redmi 10 (MediaTek Helio G88, GPU Mali-G52 MC2, RAM 4GB/6GB, Layar 1080×2400 IPS, Android 13).
- **Target Performa Utama:** **30 FPS stabil** (*fixed/capped target* `33.3 ms` per frame) sebagai prioritas mutlak demi konsistensi *frame pacing*, suhu perangkat rendah, dan penghematan baterai.
- *(Catatan: Mode 60 FPS dapat disediakan sebagai opsi eksperimental di pengaturan, tetapi seluruh desain visual dan beban kalkulasi diukur agar **lancar tanpa drop di 30 FPS** pada Redmi 10).*

### 2.2 Strategi Optimasi Mobile
1. **Resolusi & DPR Capping:** Membatasi `devicePixelRatio` maksimal `1.0 – 1.25` di perangkat mobile agar GPU Mali-G52 tidak memproses pixel berlebih pada layar FHD+.
2. **Texture Atlas:** Menggabungkan sprite tanah, vegetasi, karakter, musuh, bangunan, dan item ikon ke dalam atlas berukuran maksimal **2048×2048 px** untuk mencegah *WebGL texture swap* dan menjaga kompatibilitas VRAM.
3. **Object Pooling:** Wajib untuk entitas berumur pendek maupun berulang: *floating damage numbers*, partikel serpihan kayu/batu, indikator telegraph serangan, *ground drops*, dan *tile/chunk containers*.
4. **Chunk-Based Streaming & Culling:** Hanya memuat **3×3 chunk aktif** (`16×16` tile per chunk) di sekitar pemain. Entitas dan sprite di luar *camera viewport* dinonaktifkan rendering-nya (`visible = false` / culled).
5. **Hybrid UI (HTML/CSS di atas Canvas):** Seluruh menu Bahasa Indonesia (Tas, Kerajinan, Peralatan, Bangun Base, Dialog) dibangun dengan HTML/CSS Overlay, bukan dirender sebagai objek teks Phaser yang berat.
6. **Penghematan Memori & GC:** Menghindari pembuatan objek/array baru di dalam `update()` loop per frame; menggunakan *pre-allocated math vectors* dan *event-driven UI updates* (UI hanya di-render ulang saat data berubah).

---

## 3. Perspektif Visual, Kamera & Kontrol

### 3.1 Perspektif Visual 2D Sprite 3/4 Top-Down (*Last Day on Earth* Style)
Berbeda dari versi 1.0, sistem visual **tidak menggunakan proyeksi isometric diamond grid 2:1**. Sebagai gantinya, game menggunakan **perspektif 2D 3/4 Top-Down (Oblique Angled Top-Down)** seperti *Last Day on Earth*:
- **Ruang Koordinat Cartesian 2D Alami:**
  - Sumbu `X` merepresentasikan kiri–kanan layar; sumbu `Y` merepresentasikan atas–bawah (kedalaman) layar.
  - Tidak ada transformasi sudut miring 45° pada grid peta; tata letak tanah, dinding base, dan jangkauan serangan tampil alami dengan bentuk **kotak/persegi panjang yang miring secara perspektif kamera 3/4** (sisi atas & sisi depan dinding terlihat dalam satu sprite 2D).
- **Keuntungan Teknis & Visual:**
  - Pergerakan joystick 360° dan serangan area lingkaran terasa langsung sinkron 1:1 dengan tampilan layar.
  - Penempatan struktur base (*wall, floor, chest*) lebih intuitif dan rapi tanpa distorsi sudut isometrik.
  - Lebih hemat komputasi proyeksi koordinat di tiap frame.
- **Depth Sorting & Occlusion Fade:**
  - Seluruh objek dunia (pemain, musuh, pohon, batu, dinding base) diurutkan berdasarkan koordinat dasar kaki (`depth = entity.footY`).
  - Jika pemain berjalan di belakang kanopi pohon atau dinding depan base (berdasarkan *bounding box* visual sprite terhadap posisi pemain), sprite penghalang menjadi semi-transparan (`alpha = 0.45`) agar karakter tetap terlihat jelas.

### 3.2 Susunan Layer Rendering
1. `Layer Tanah (Ground)`: Tekstur rumput, tanah jalan setapak, lantai kayu base.
2. `Layer Dekal Tanah (Ground Decals)`: Bayangan lembut entitas, lingkaran target interaksi, zona merah *telegraph* serangan musuh.
3. `Layer Dunia & Entitas (Y-Sorted)`: Pohon, batu, semak, dinding, peti, meja craft, musuh, dan pemain (di-sort per perubahan posisi `footY`).
4. `Layer Efek & Udara (FX)`: Partikel pukul/tebang, garis ayunan senjata, *floating damage text* (pooled).
5. `Layer UI (HTML/CSS Overlay)`: HUD, virtual joystick, panel Tas, Kerajinan, dan Bangun Base.

### 3.3 Skema Kontrol (Landscape Mobile-First)
- **Layar Sentuh (Utama — Redmi 10):**
  - **Kiri Bawah:** Virtual Joystick analog 360° (area sentuh luas, mendukung *walk* pada tarikan ringan dan *run* pada tarikan penuh).
  - **Kanan Bawah:**
    - **Tombol Aksi Utama (Besar, Kontekstual):** Label/ikon otomatis berubah sesuai konteks terdekat (*Serang*, *Tebang*, *Tambang*, *Ambil*, atau *Buka/Gunakan*).
    - **Tombol Hindar (*Dodge Roll*):** Menghindar cepat ke arah gerakan dengan *invulnerability frames* singkat dan konsumsi Stamina.
    - **Slot Cepat (2 Slot):** Konsumsi cepat makanan (*Well-Fed Buff*) atau perban/ramuan penyembuh.
- **Keyboard & Mouse Fallback (Untuk Pengujian Browser Desktop):**
  - `W A S D` / Panah untuk bergerak, `Spasi` / Klik Kiri untuk Aksi Utama, `Shift` untuk Dodge, `E` untuk Interaksi, `I` untuk Tas, `C` untuk Kerajinan, `B` untuk Mode Bangun.

---

## 4. Pemisahan Arsitektur: Prototype Offline MVP vs Rencana Multiplayer (MMORPG)

Untuk menjaga integritas kode dan mencegah kompleksitas prematur, arsitektur proyek memisahkan secara tegas antara **Prototype Offline-First (MVP)** dengan **Arsitektur Multiplayer Masa Depan**:

| Aspek | **Prototype Offline-First (MVP Saat Ini)** | **Rencana Arsitektur Multiplayer (Pasca-MVP / MMORPG)** |
|---|---|---|
| **Sumber Kebenaran (*Authority*)** | **Client-Authoritative Local Simulation:** Seluruh validasi posisi, combat, gathering, crafting, dan inventory berjalan di engine JavaScript lokal. | **Server-Authoritative:** Server Node.js/Game Server memvalidasi pergerakan, *hit detection*, RNG/loot, crafting, dan transaksi inventory; client hanya mengirim *input intent* dan melakukan *prediction/interpolation*. |
| **Penyimpanan Data** | **IndexedDB (Browser/WebView Lokal):** Menyimpan `player_state`, `inventory`, `chunk_deltas`, dan `base_structures` secara lokal di perangkat pemain. | **Database Terpusat Server (PostgreSQL/Redis):** Menyimpan akun, karakter, world shard, guild/base bersama; IndexedDB hanya berfungsi sebagai *cache aset/offline settings*. |
| **Komunikasi & Sinkronisasi** | **In-Memory Event Bus:** Komunikasi sinkron/asinkron antar modul via *Command & Event Dispatcher* internal. | **Network Transport Layer (WebSocket / Binary Delta):** Mengganti/membungkus *Command Dispatcher* agar mengirim aksi pemain ke jaringan dan menerima *state snapshot* pemain lain. |
| **Manajemen Dunia** | 1 Wilayah Hutan + 1 Base lokal; respawn node dikelola oleh timer lokal (`timestamp` di IndexedDB). | Multi-zone instancing / sharding (Shared Open Zone + Private/Instance Homestead Base). |
| **Batasan Implementasi MVP** | **Dilarang** memasukkan library networking, login server, atau kode sinkronisasi multiplayer ke dalam MVP agar pengembangan fokus, stabil 30 FPS, dan bebas bug jaringan. | Integrasi dilakukan pada fase terpisah dengan menyambungkan `NetworkAdapter` ke antarmuka `GameCommandBus` yang sudah terpisah dari renderer Phaser 3. |

---

## 5. Rincian 12 Sistem Gameplay (Menyoroti Batas MVP & Mekanik Inti)

### 5.1 Pergerakan 3/4 Top-Down (*Movement*) [MVP]
- Gerakan 360° mulus di ruang Cartesian 2D (`vx, vy` dinormalisasi agar diagonal tidak lebih cepat).
- Menggunakan **Circular Foot Collider** pada bagian kaki karakter agar karakter meluncur mulus saat menyentuh pinggiran pohon, batu, atau sudut dinding base.
- Status entitas: `DIAM (Idle)`, `BERJALAN/BERLARI`, `MENGHINDAR (Dodge)`, `MENGUMPULKAN (Gathering)`, `MENYERANG`.

### 5.2 Eksplorasi & Dunia Berbasis Chunk [MVP: 1 Hutan + 1 Base]
- **Struktur Dunia:** Grid dunia dibagi menjadi **Chunk `16 × 16` tiles** (ukuran logis tile misal `64 × 64 px` top-down 3/4).
- **Area MVP:**
  1. **Kamp Awal (*Homestead Base*):** Area aman terbuka di tengah/tepi peta yang dikhususkan untuk membangun base dan menyimpan barang.
  2. **Hutan Pinggiran (*Outland Woods*):** Wilayah hutan bersebelahan dengan tingkat bahaya ringan–sedang, berisi pohon, semak berry/serat, bongkahan batu/bijih tembaga permukaan, serta 1–2 jenis musuh berkeliaran.
- **Chunk Delta Persistence:** Hanya perubahan dari kondisi awal chunk (pohon yang sudah ditebang + waktu tumbuh kembali, batu ditambang, bangunan berdiri) yang disimpan di IndexedDB.
- **Pasca-MVP:** Penambahan zona *Hutan Dalam*, *Tambang Ironcrag*, dan *Reruntuhan Abu*.

### 5.3 Gathering (Pengumpulan Permukaan) [MVP]
- Sumber daya tanpa alat berat: *Serat Tumbuhan (Plant Fiber)*, *Buah Berry Liar*, *Herbal*, *Ranting Jatuh*, *Batu Kerikil*.
- Mendekati node memunculkan indikator sorot; menekan tombol Aksi Utama memicu bar progres singkat (`0.6 – 1.0 detik`) dan memasukkan item (lengkap dengan atribut materialnya) ke dalam Tas.

### 5.4 Mining & Logging [MVP Dasar]
- **Logging (Menebang):** Pohon Muda & Pohon Hutan (membutuhkan **Kapak**).
- **Mining (Menambang):** Bongkahan Batu Permukaan & Urat Tembaga Dasar (membutuhkan **Beliung**).
- **Mekanik:**
  - Node memiliki *HP Ketahanan* dan *Tingkat Kekerasan (Hardness Tier)*.
  - Alat memiliki *Tool Tier* dan *Tool Power* (yang dipengaruhi *Attribute Inheritance*). Jika Tier alat < Tier node, tampil pesan UI Bahasa Indonesia: *"Tingkat alat terlalu rendah"*.
  - Setiap ayunan alat memunculkan animasi guncangan sprite, partikel pooled, mengurangi sedikit durabilitas alat, dan menghasilkan material saat node hancur.

### 5.5 Inventory (Tas) [MVP]
- Kapasitas awal **20 slot** (dapat ditambah oleh Tas/Backpack).
- **Aturan Stacking (*Attribute-Aware Stacking*):**
  - Item konsumsi/material identik dengan **Attribute Signature Hash** yang sama dapat ditumpuk hingga batas stack (misal `20` untuk makanan/herbal, `30` untuk kayu/batu/bijih).
  - Material dengan atribut berbeda (misal *Kayu Keras [Kualitas Tinggi]* vs *Kayu Keras [Standar]*) atau trait berbeda menempati slot terpisah agar atributnya tidak hilang/tercampur secara tidak adil.
  - Peralatan (*Weapon, Tool, Armor*) memiliki `stackSize = 1` karena menyimpan durabilitas dan atribut warisan unik per instance.
- **UI Bahasa Indonesia:** Tab *Semua*, *Bahan*, *Peralatan*, *Konsumsi*; tombol *Gunakan / Pakai*, *Urutkan*, *Buang*, serta panel detail yang menampilkan daftar atribut material & trait.

### 5.6 Equipment (Peralatan) [MVP]
- **Slot Peralatan MVP:**
  - `Senjata Utama` (Gada Kayu, Tombak, Pedang Batu/Tembaga)
  - `Alat Cerdas (Smart Tool Slots)`: `Slot Kapak` & `Slot Beliung` terpisah agar pemain di mobile tidak perlu repot gonta-ganti senjata saat menebang/menambang.
  - `Kepala` (Topi/Helm Kulit/Serat), `Badan` (Rompi/Armor), `Kaki` (Sepatu), `Tas` (menambah kapasitas slot).
- Memasang/melepas peralatan langsung menghitung ulang statistik akhir karakter (*Derived Stats*).

### 5.7 Crafting (Kerajinan) [MVP]
- **Stasiun Crafting MVP:**
  1. **Kerajinan Tangan (Selalu tersedia):** Kapak Batu, Beliung Batu, Gada Kayu, Perban Serat, Api Unggun, Fondasi/Dinding Kayu.
  2. **Api Unggun / Tungku Sederhana (Di Base):** Mengolah makanan (*Daging Panggang / Sup Berry* untuk *Well-Fed Buff*) serta peleburan awal (*Bijih Tembaga -> Batangan Tembaga*, *Kayu -> Arang*) sebagai demonstrasi **pewarisan berantai**.
  3. **Meja Kerja / Workbench (Di Base):** Membuat peralatan dan senjata Tier 2 (*Kapak Tembaga, Tombak Tembaga, Armor Kulit Diperkuat*).
- Setiap resep di UI menampilkan **Preview Hasil Crafting** secara real-time begitu pemain memilih bahan di setiap slot.

---

## 6. Pendalaman Sistem Inti: Material Attributes & Attribute Inheritance

Sistem ini merupakan pembeda utama game yang diadaptasi secara sistematis dari konsep *XD Lands* dan dirancang agar **100% deterministik, transparan bagi pemain, dan mudah diuji dengan unit test**.

### 6.1 Material Attributes (Atribut Material)
Setiap unit material (mentah maupun olahan) memiliki:
1. **5 Atribut Inti Numerik** (skala standar `0.00 – 100.00`, dibulatkan 2 desimal):
   - **`kekerasan` (*Hardness*):** Mempengaruhi *Attack Damage* fisik, *Tool Power* (menebang/menambang), dan *Defense* armor.
   - **`ketangguhan` (*Toughness*):** Mempengaruhi *Max Durability* peralatan dan bonus *Max HP* pada armor.
   - **`ketajaman` (*Sharpness*):** Mempengaruhi *Critical Chance*, *Critical Damage*, dan efisiensi penetrasi pada senjata/alat.
   - **`kelenturan` (*Flexibility*):** Mempengaruhi *Attack Speed*, kecepatan ayunan alat, serta bonus *Movement Speed / Stamina Cost* pada armor ringan.
   - **`kemurnian` (*Purity*):** Mempengaruhi efektivitas bahan olahan/makanan (*Heal & durasi Well-Fed Buff*) serta memperkuat efisiensi pewarisan pada proses peleburan/peracikan.
2. **Tingkat Kualitas (*Quality Tier*):** `Biasa (Common)`, `Bagus (Uncommon)`, `Langka (Rare)`. Node yang lebih jarang atau berada di area hutan lebih dalam menghasilkan material dengan nilai atribut dasar lebih tinggi.
3. **Material Traits (Sifat Khusus, opsional 0–2 trait per material):**
   - Contoh: `Bergerigi` (*+peluang pendarahan/bleed*), `Ringan` (*+attack speed*), `Padat` (*+durability*), `Murni` (*+efek penyembuhan*).

### 6.2 Mekanisme Slot, Peran Komponen & Bobot Kontribusi
Setiap resep crafting $R$ tidak sekadar meminta daftar item, melainkan mendefinisikan **Slot Komponen ($S_1 \dots S_M$)** dengan **Peran Komponen** yang jelas:
- **`KOMPONEN_UTAMA` (Misal: Mata Kapak / Bilah Senjata / Pelat Armor):** Membawa bobot dominan untuk atribut ofensif atau defensif (`kekerasan`, `ketajaman`).
- **`KOMPONEN_SEKUNDER` (Misal: Gagang Kayu / Lapisan Dalam Armor):** Membawa bobot dominan untuk ergonomi dan ketahanan (`kelenturan`, `ketangguhan`).
- **`KOMPONEN_PENGIKAT` (Misal: Tali Serat / Resin / Paku):** Membawa bobot untuk `ketangguhan` dan kestabilan sambungan.
- **`BAHAN_OLAHAN_DASAR` & `KATALIS_PEMBAKAR` (Misal pada Tungku: Bijih + Kayu/Arang):** Bahan olahan dasar menyumbang bobot utama (85–100%), sementara katalis/bahan bakar dapat menyumbang sedikit bonus `kemurnian` (0–15%) atau sekadar syarat proses (`bobot = 0`).

**Dukungan Jumlah Slot & Jumlah Unit dalam Slot:**
- Sebuah resep dapat memiliki **1 hingga 4 slot** (atau lebih di pasca-MVP).
- Setiap slot $S_i$ mensyaratkan jumlah unit tertentu $q_i \ge 1$ (misal: Slot Gagang meminta `2 unit Kayu`).
- Pemain boleh mengisi slot dengan stack material yang memiliki profil atribut sejenis atau berbeda (selama memenuhi kategori bahan yang diminta slot, misal *kategori: Kayu*).
- Nilai efektif atribut pada slot $S_i$ adalah **rata-rata tertimbang per unit** di slot tersebut, sehingga kualitas **semua** unit yang dimasukkan ikut berpengaruh secara adil dan terukur.

### 6.3 Formula Matematis Deterministik Attribute Inheritance
Seluruh perhitungan berikut dijalankan oleh fungsi murni (*pure function*) yang sama untuk **Preview UI** maupun **Eksekusi Craft** (tanpa angka acak/RNG):

#### Langkah 1 — Atribut Efektif per Slot ($S_i$)
Untuk setiap slot $i \in \{1 \dots M\}$ yang diisi $q_i$ unit material $u \in \{1 \dots q_i\}$, dan untuk setiap atribut $k \in \{\text{kekerasan}, \text{ketangguhan}, \text{ketajaman}, \text{kelenturan}, \text{kemurnian}\}$:

$$\bar{A}_{i,k} = \frac{1}{q_i} \sum_{u=1}^{q_i} A_{i,u,k}$$

*(Catatan: Jika slot $S_i$ diisi $q_i$ unit dari stack yang sama, maka $\bar{A}_{i,k}$ langsung sama dengan atribut stack tersebut).*

#### Langkah 2 — Kontribusi Tertimbang Antar-Slot ($I_k$)
Setiap resep $R$ mendefinisikan matriks bobot $w_{i,k} \ge 0$ untuk slot $i$ pada atribut $k$. Agar kontribusi slot selalu terstandar, sistem memastikan normalisasi bobot jika $\sum_{i=1}^{M} w_{i,k} > 0$:

$$\hat{w}_{i,k} = \frac{w_{i,k}}{\sum_{j=1}^{M} w_{j,k}}$$

$$I_k = \sum_{i=1}^{M} \left( \bar{A}_{i,k} \times \hat{w}_{i,k} \right)$$

*(Jika sebuah resep menetapkan $\sum w_{j,k} = 0$, maka atribut $k$ tidak diwariskan dan $I_k = 0$).*

#### Langkah 3 — Nilai Atribut Akhir Item ($O_k$)
Dengan mempertimbangkan nilai dasar resep $B_{R,k}$, faktor retensi/penguatan resep $\alpha_{R,k}$ (default `1.0`, misalnya `1.05` saat peleburan bijih menjadi ingot murni), dan faktor bonus *Craftsmanship* pemain $F_{\text{craft}} = 1.0 + (0.01 \times \text{LevelCraft})$ *(pada MVP default `1.0`)*:

$$O_k = \text{clamp}\Big(\text{round2}\big(B_{R,k} + I_k \times \alpha_{R,k} \times F_{\text{craft}}\big),\; 0,\; 100\Big)$$

di mana $\text{round2}(x) = \frac{\text{Math.round}(x \times 100)}{100}$.

#### Langkah 4 — Pewarisan Trait Deterministik
1. Kumpulkan seluruh *trait* dari semua material di slot input yang kategori kompatibelnya cocok dengan kategori item output.
2. Hitung skor prioritas tiap trait:
   $$\text{SkorTrait}(t) = \max_{i \text{ mengandung } t}\left( W_{\text{peran}, i} \times \text{TierMaterial}_i \right)$$
   *(di mana $W_{\text{peran}, i}$ adalah bobot peran slot, misal `KOMPONEN_UTAMA = 1.0`, `KOMPONEN_SEKUNDER = 0.6`, `PENGIKAT = 0.4`; `TierMaterial`: Biasa=1, Bagus=2, Langka=3).*
3. Urutkan trait secara menurun berdasarkan $\text{SkorTrait}(t)$, lalu urutkan alfabetis berdasarkan `traitId` jika skor sama (*tie-breaker* deterministik).
4. Ambil maksimal $N_{\text{maks}}$ trait sesuai aturan resep (misal `1` untuk item dasar, `2` untuk item olahan/Tier 2).

#### Langkah 5 — Mapping Atribut Warisan ke Statistik Gameplay Item
- **Senjata & Alat (*Weapon / Tool*):**
  - `Damage = Math.round(BaseDamage + (O.kekerasan * 0.40) + (O.ketajaman * 0.60))`
  - `ToolPower = Math.round(BaseToolPower + (O.kekerasan * 0.70) + (O.ketajaman * 0.30))`
  - `MaxDurability = Math.round(BaseDurability * (1 + O.ketangguhan * 0.015))`
  - `AttackSpeed = round2(BaseSpeed * (1 + O.kelenturan * 0.004))`
  - `CritChancePct = clamp(round2(BaseCrit + O.ketajaman * 0.15), 0, 60)`
- **Armor:**
  - `Defense = Math.round(BaseDefense + (O.kekerasan * 0.50) + (O.ketangguhan * 0.30))`
  - `BonusMaxHP = Math.round((O.ketangguhan * 0.50) + (O.kemurnian * 0.25))`
  - `MoveSpeedBonusPct = round2(O.kelenturan * 0.15)`
  - `MaxDurability = Math.round(BaseDurability * (1 + O.ketangguhan * 0.015))`
- **Makanan / Obat (*Consumable*):**
  - `HealHP = Math.round(BaseHeal * (1 + O.kemurnian * 0.01))`
  - `WellFedDurationSec = Math.round(BaseDuration * (1 + O.kemurnian * 0.008))`

### 6.4 Contoh Numerik Pewarisan Berantai (*Worked Example*)
Berikut ilustrasi 2 tahap pewarisan berantai yang dapat langsung dijadikan kasus uji (*test case*):

- **Tahap 1 (Peleburan di Tungku): `Bijih Tembaga` -> `Batangan Tembaga`**
  - Resep `smelt_copper_ingot`:
    - Slot 1 (`BAHAN_OLAHAN_DASAR`, 2x Bijih Tembaga): `kekerasan=30, ketangguhan=20, ketajaman=15, kelenturan=5, kemurnian=25`
    - Slot 2 (`KATALIS_PEMBAKAR`, 1x Kayu Bakar): `kekerasan=10, ketangguhan=10, ketajaman=0, kelenturan=15, kemurnian=20`
    - Bobot resep: `w_1 = {kekerasan: 1.0, ketangguhan: 1.0, ketajaman: 1.0, kelenturan: 1.0, kemurnian: 0.8}`, `w_2 = {..., kemurnian: 0.2}` (bobot lain 0). Retensi peleburan: $\alpha_{\text{kekerasan}} = 1.05$, lainnya `1.0`, $B_R = 0$, $F_{\text{craft}} = 1.0$.
  - Hasil `Batangan Tembaga` (Material Olahan):
    - `kekerasan = round2(30 * 1.0 * 1.05) = 31.50`
    - `ketangguhan = 20.00`, `ketajaman = 15.00`, `kelenturan = 5.00`
    - `kemurnian = round2((25 * 0.8) + (20 * 0.2)) = 24.00`

- **Tahap 2 (Penempaan di Workbench): `Batangan Tembaga` + `Kayu Keras` -> `Kapak Tembaga`**
  - Resep `craft_copper_axe` (`BaseDamage=10, BaseToolPower=15, BaseDurability=80, BaseSpeed=1.0`):
    - Slot 1 (`KOMPONEN_UTAMA`, 1x `Batangan Tembaga` dari Tahap 1): membawa `kekerasan=31.50, ketangguhan=20.00, ketajaman=15.00, kelenturan=5.00`
    - Slot 2 (`KOMPONEN_SEKUNDER`, 2x `Kayu Keras`): membawa `kekerasan=18.00, ketangguhan=25.00, ketajaman=5.00, kelenturan=30.00`
    - Bobot kontribusi resep:
      - `kekerasan`: Slot 1 = `0.75`, Slot 2 = `0.25`
      - `ketajaman`: Slot 1 = `0.85`, Slot 2 = `0.15`
      - `ketangguhan`: Slot 1 = `0.40`, Slot 2 = `0.60`
      - `kelenturan`: Slot 1 = `0.20`, Slot 2 = `0.80`
  - Atribut Akhir `Kapak Tembaga`:
    - `O.kekerasan = (31.50 * 0.75) + (18.00 * 0.25) = 23.625 + 4.50 = 28.13`
    - `O.ketajaman = (15.00 * 0.85) + (5.00 * 0.15) = 12.75 + 0.75 = 13.50`
    - `O.ketangguhan = (20.00 * 0.40) + (25.00 * 0.60) = 8.00 + 15.00 = 23.00`
    - `O.kelenturan = (5.00 * 0.20) + (30.00 * 0.80) = 1.00 + 24.00 = 25.00`
  - **Statistik Final (Langsung terlihat di Preview Crafting):**
    - `Damage = round(10 + 28.13*0.40 + 13.50*0.60) = round(10 + 11.252 + 8.10) = 29`
    - `ToolPower = round(15 + 28.13*0.70 + 13.50*0.30) = round(15 + 19.691 + 4.05) = 39`
    - `MaxDurability = round(80 * (1 + 23.00 * 0.015)) = round(80 * 1.345) = 108`
    - `AttackSpeed = round2(1.0 * (1 + 25.00 * 0.004)) = 1.10`

### 6.5 Preview Hasil Crafting & Attribute Signature Hash
- **Preview Hasil Crafting:** Panel kerajinan memanggil fungsi kalkulasi deterministik setiap kali pengguna mengganti/memilih bahan di slot komponen, menampilkan perbandingan stat final (`Damage`, `ToolPower`, `Durability`, `AttackSpeed`, serta daftar `Trait` yang akan diwariskan) sebelum tombol **Buat** ditekan.
- **Attribute Signature Hash:** Setiap material yang dibuat atau dikumpulkan memiliki hash deterministik dari `(templateId, O_rounded, sortedTraits)` sehingga dua `Batangan Tembaga` hasil peleburan yang identik otomatis dapat ditumpuk dalam satu slot Tas.

---

## 7. Sistem Combat, Progression & Base Building (Detail MVP & Pasca-MVP)

### 7.1 Real-Time Combat Sederhana [MVP]
- **Pertarungan Pemain:**
  - Serangan melee berbentuk sektor/arc di arah hadap karakter (`wind-up -> active hit -> recovery`).
  - **Dodge Roll:** Gerakan menghindar cepat dengan *i-frames* (~0.25s) dan biaya Stamina.
- **Musuh & Telegraphing ala LDOE:**
  - MVP menyertakan 1–2 jenis musuh hutan (misal: **Serigala Hutan** cepat namun rapuh, **Babi Hutan / Pengembara Liar** dengan serangan berat).
  - State AI: `PATROLI/DIAM -> KEJAR -> TELEGRAPH (Indikator Merah di Tanah 0.6s) -> SERANG -> JEDA -> KEMBALI`.
- **Formula Damage Combat:**
  - `Mitigasi = Defense / (Defense + 100)`
  - `DamageAkhir = Math.max(1, Math.round(RawDamage * (1 - Mitigasi)))`
  - Angka damage ditampilkan dengan *floating text* dari Object Pool.

### 7.2 Character Progression, Well-Fed Buff & Aturan Kematian [MVP]
- **XP & Level:** Pemain mendapat XP dari mengumpulkan bahan, menebang/menambang, crafting, dan mengalahkan musuh. Naik level meningkatkan Base Max HP & Stamina serta membuka resep baru (dan poin atribut di tahap lanjutan).
- **Makanan (*Well-Fed Buff* — Keputusan Terkunci):**
  - Tidak ada penalti mati kelaparan. Memakan Berry atau Makanan Matang memulihkan HP serta mengaktifkan status **Kenyang (*Well-Fed*)** selama durasi tertentu (misal +20% regenerasi Stamina & +HP regen pasif berkala), yang durasinya diperkuat atribut `kemurnian` bahan makanan.
- **Aturan Kematian pada MVP (Keputusan Terkunci):**
  - Jika HP mencapai `0`, pemain pingsan dan langsung bangkit kembali (*respawn*) di **Kamp Awal (Base)** dengan HP pulih.
  - **Tidak ada item Tas maupun Peralatan yang hilang atau terjatuh saat mati di MVP**, menjaga sesi pengujian dan pengalaman mobile tetap bebas frustrasi.

### 7.3 Base Building [MVP: 1 Base]
- Berlokasi di area **Kamp Awal (*Homestead Base*)** dengan grid 2D 3/4 top-down yang rapi.
- **Mode Bangun:** Mengaktifkan tampilan grid lantai transparan + pratinjau bangunan berwarna **Hijau** (valid) atau **Merah** (terhalang).
- **Struktur MVP:**
  - `Lantai Kayu` (alas bangunan), `Dinding Kayu`, `Pintu Kayu` (interaktif buka/tutup otomatis atau tombol aksi), `Peti Penyimpanan` (16 slot tambahan, persisten), `Api Unggun/Tungku`, `Meja Kerja (Workbench)`.
- Seluruh struktur dan isi peti tersimpan otomatis di IndexedDB.

---

## 8. Penyimpanan Data Lokal (IndexedDB) & Desain UI Bahasa Indonesia

### 8.1 IndexedDB Object Stores (MVP Offline-First)
1. `player_state`: Posisi, level, XP, HP, Stamina, status *Well-Fed*, peralatan terpasang (*equipment slots*).
2. `inventory_items`: Daftar item instance (`instanceId`, `templateId`, `quantity`, `durability`, `attributes`, `traits`, `signatureHash`).
3. `world_chunks`: Hanya menyimpan *delta* chunk yang berubah (node yang ditebang/ditambang + waktu respawn).
4. `base_structures`: Daftar bangunan yang ditempatkan di Kamp Awal serta isi `Peti Penyimpanan` dan status stasiun craft.
5. `game_settings`: Preferensi pemain (audio, tombol kontrol, opsi FPS).

### 8.2 UI/UX Bahasa Indonesia (HTML/CSS Overlay — Landscape)
- **Kiri Atas:** Info Level, Bar HP (Merah), Bar Stamina (Kuning/Biru), Ikon Status **Kenyang (*Well-Fed*)**.
- **Kanan Atas:** Minimap ringkas (Hutan & posisi Base), Tombol **Tas**, **Kerajinan**, **Bangun**, **Pengaturan**.
- **Kiri Bawah:** Virtual Joystick responsif.
- **Kanan Bawah:** Tombol Aksi Kontekstual (*Serang / Tebang / Tambang / Ambil / Buka*), Tombol **Hindar**, dan 2 Slot Cepat Konsumsi.
- **Layar Kerajinan (Khusus Attribute Inheritance):** Menampilkan daftar resep di kiri, slot input bahan di tengah (dengan tombol pilih variasi material dari Tas), serta panel **Pratinjau Hasil** di kanan yang langsung memperbarui angka atribut dan trait warisan secara real-time.

---

## 9. Poin Persetujuan Stage 1 v1.1

Dengan masuknya seluruh keputusan dan revisi wajib ke dalam **GDD v1.1**, mohon konfirmasi Anda apakah dokumen **Stage 1 v1.1** ini sudah disetujui sebagai acuan resmi untuk melangkah ke **Stage 2: Technical Architecture & Data Schemas**.
