# Laporan Audit Performa Mobile & Panduan Verifikasi Redmi 10 (Stage 8)

> **Proyek:** Outland Forge (MVP Prototype)  
> **Target Perangkat:** Xiaomi Redmi 10 (MediaTek Helio G88, GPU Mali-G52 MC2, RAM 4/6 GB, Android 13, Browser Chrome Android, orientasi **Landscape**)  
> **Target Performa:** **30 FPS Stabil**

---

## 1. Ringkasan Audit Teknis (Terverifikasi di Kode & Unit Test)

### A. Texture Atlas & Footprint Memori Tekstur
| Aset Tekstur | Dimensi | Batas Maksimum | Estimasi Footprint RGBA | Status |
|---|---:|---:|---:|---|
| `atlas_world` | `1024 × 512` | `<= 2048 × 2048` | ~2,0 MB | Lulus |
| `atlas_actors` | `512 × 256` | `<= 2048 × 2048` | ~0,5 MB | Lulus |
| `ChunkRenderer._groundPool` | `9 × (1024 × 1024)` | 9 slot aktif (3×3 chunk) | ~36,0 MB | Konstan O(1) |

- Seluruh tile tanah, prop alam, struktur base (*Lantai, Dinding, Pintu, Peti, Tungku, Meja Kerja*), partikel, dan sprite karakter/musuh digabungkan ke 2 atlas utama (`atlas_world` & `atlas_actors`) untuk meminimalkan *WebGL texture bind switches*.
- Tekstur tanah chunk (`1024 × 1024` `CanvasTexture`) didaur ulang penuh oleh `_groundPool` (9 slot tetap) saat pemain melintasi batas chunk, sehingga perpindahan antar wilayah tidak menambah alokasi tekstur GPU baru.

### B. Audit Object Pooling & Camera Culling
- **`ChunkRenderer`:** `_groundPool` (9 slot), `_propPool` (140 sprite), dan `cullToCamera(cam)` menyembunyikan ground/prop di luar viewport + padding (`128px`).
- **`BaseRenderer`:** `_spritePool` (128 sprite) dan `cullToCamera(cam)` menyembunyikan struktur base saat pemain menjelajah chunk hutan luar.
- **`EnemyRenderer`:** `_spritePool` (16), `_shadowPool` (16), `_barPool` (16), `_telegraphPool` (12), ditambah `cullToCamera(cam)` untuk seluruh elemen musuh di luar layar.
- **`FeedbackFXRenderer`:** `_textPool` (24 teks damage/loot) dan `_chipPool` (32 partikel serpihan).

### C. Penghapusan GC Spikes & DOM/SVG Thrashing (Perbaikan Stage 8)
1. **`UIManager.flushDirty()` & `HudView.updateHud()`:**
   - Sebelumnya, selama buff *Kenyang* (*Well-Fed*) aktif, `UIManager.flushDirty()` memicu `HudView.updateHud()` **30 kali/detik** dan `_syncQuickSlots()` menjalankan `.filter()` serta menulis ulang `iconEl.innerHTML` SVG penuh setiap frame.
   - Sekarang `UIManager` melacak detik hitung mundur (`_lastWellFedSec`) sehingga timer *Kenyang* hanya memperbarui HUD **maksimal 1 kali per detik**, sementara `HudView` melakukan *diff-cache* pada semua bar/teks/tombol dan *single-pass lookup* untuk 2 quick slot agar SVG DOM tidak pernah di-*reparse* bila item tidak berubah.
2. **`EnemyAISystem.js`:**
   - Menghapus `Array.from(activeEnemies.values())` pada `spawnEnemiesForChunk()` dan `update()` per tick; perbandingan jarak awal menggunakan *squared distance* sebelum `Math.sqrt`.
3. **`EntityRenderer.js`, `EnemyRenderer.js`, & `ChunkRenderer.js`:**
   - Caching state tint/alpha (`_wasDodging`, `_lastRingTint`, `view.lastTintState`) agar setter WebGL hanya dipanggil saat terjadi transisi state.
   - Menghapus `.find()` closure pada `ChunkRenderer.shakeProp()`.

### D. Optimasi GPU Mobile (Mali-G52 MC2) & Viewport Landscape
- **`phaserConfig.js`:** `targetFps: 30`, `Scale.RESIZE`, `antialias: false`, `roundPixels: true`, `stencil: false` (mencegah error WebGL *Framebuffer Unsupported*), `batchSize: 2048`.
- **`gameUi.css`:** Menghapus `backdrop-filter: blur(4px)` pada `.hud-vitals-panel` (menggantinya dengan permukaan solid semi-transparan `--hud-surface: rgba(19, 25, 22, 0.92)`) guna menghindari *offscreen blur pass* mahal pada GPU Mali-G52. Menambahkan `@media (max-height: 450px), (max-width: 920px)` untuk menyesuaikan panel vital, minimap `54×54`, tombol HUD atas yang rapi membungkus (*wrap*), joystick `130×130`, tombol aksi `68×68`, dan modal ringkas pada viewport landscape Redmi 10 (`~800–920 × 360–420` CSS px).

---

## 2. Daftar Periksa Verifikasi Perangkat Fisik Redmi 10 (Android 13)

> **Catatan Kejujuran Pengujian:** Pengukuran FPS aktual di perangkat keras Xiaomi Redmi 10 (Android 13) belum dijalankan oleh environment sandbox ini dan perlu diverifikasi langsung pada perangkat fisik.

1. **Persiapan Koneksi:**
   - Hubungkan Redmi 10 (Android 13) ke PC melalui USB (*USB Debugging* aktif) dan buka `chrome://inspect/#devices` di Chrome Desktop, atau akses URL dev/build di Chrome Android mode **Landscape**.
2. **Validasi Layout Landscape:**
   - Pastikan panel vital kiri atas tidak bertabrakan dengan deretan tombol HUD kanan atas (`Tas`, `Kerajinan`, `Peralatan`, `Bangun`, `Pengaturan`) dan minimap.
   - Pastikan Virtual Joystick kiri bawah dan cluster `Slot Cepat 1–2`, `Hindar`, serta `Aksi` kanan bawah nyaman disentuh ibu jari tanpa terpotong *navigation bar* / *notch*.
3. **Validasi 30 FPS & Frame Pacing (Chrome DevTools Performance):**
   - Rekam trace **Performance** selama 15–20 detik saat berlari melintasi 2–3 batas chunk sambil menebang pohon, bertarung dengan Serigala/Babi Hutan (dengan buff *Kenyang* aktif), dan kembali ke *Kamp Awal* yang memiliki bangunan base.
   - Pastikan rata-rata frame time berada di kisaran `<= 33,3 ms` (`30 FPS`) tanpa lonjakan GC (*Major GC*) atau *Layout Thrashing* dari HUD.
4. **Validasi Persistensi Offline:**
   - Simpan bangunan, isi *Peti Kayu*, dan item hasil craft; tutup tab browser lalu buka kembali; pastikan seluruh state termuat utuh dari IndexedDB.
