# Data Schemas & Persistence Contracts — Stage 2

> **Versi Dokumen:** v1.0  
> **Status:** Draft Skema Data Stage 2 (Menunggu Persetujuan Pengguna)  
> **Acuan:** `docs/GAME_DESIGN_DOCUMENT.md` (v1.1) & `docs/TECHNICAL_ARCHITECTURE.md`  

Dokumen ini mendefinisikan struktur data statis (`src/data/`) dan skema penyimpanan persisten **IndexedDB** (`src/persistence/`) sehingga seluruh sistem gameplay bersifat **data-driven**, konsisten, dan siap diuji sebelum penulisan kode dimulai.

---

## 1. Skema Data Statis (`src/data/`)

### 1.1 Struktur Standar Atribut Material (`AttributeVector`)
Seluruh atribut material menggunakan 5 kunci tetap dengan tipe `number` (`0.00` s.d. `100.00`):
```json
{
  "kekerasan": 30.0,
  "ketangguhan": 20.0,
  "ketajaman": 15.0,
  "kelenturan": 5.0,
  "kemurnian": 25.0
}
```

### 1.2 Skema Material (`materials.js`)
Mendefinisikan bahan mentah dan bahan olahan (*intermediate materials*).
```json
{
  "id": "mat_copper_ore",
  "nameId": "Bijih Tembaga",
  "descriptionId": "Bijih logam kemerahan yang dapat dilebur di tungku.",
  "category": "ore",
  "tags": ["metal_ore", "smeltable"],
  "qualityTier": 1,
  "stackMax": 30,
  "baseAttributes": {
    "kekerasan": 30.0,
    "ketangguhan": 20.0,
    "ketajaman": 15.0,
    "kelenturan": 5.0,
    "kemurnian": 25.0
  },
  "defaultTraits": ["trait_padat"],
  "iconKey": "icon_copper_ore"
}
```
*Catatan variasi kualitas:* Saat node berkualitas lebih tinggi (`Bagus` / `Langka`) dipanen, sistem dapat menghasilkan instance material dengan `qualityTier` lebih tinggi dan *multiplier* atribut yang terdefinisi pada data node (`Entities`), sehingga memicu *AttributeSignatureHash* berbeda secara deterministik.

### 1.3 Skema Material Traits (`traits.js`)
```json
{
  "id": "trait_bergerigi",
  "nameId": "Bergerigi",
  "descriptionId": "Meningkatkan peluang luka pendarahan saat menyerang.",
  "compatibleCategories": ["weapon", "tool", "intermediate"],
  "effectType": "bleed_chance",
  "effectValue": 0.15
}
```

### 1.4 Skema Resep & Aturan Inheritance (`recipes.js`)
Menjabarkan secara eksplisit: stasiun, jumlah slot, peran komponen, jumlah unit per slot, bobot per atribut, faktor retensi $\alpha$, dan batas trait warisan.

```json
{
  "id": "craft_copper_axe",
  "nameId": "Kapak Tembaga",
  "station": "workbench",
  "unlockLevel": 2,
  "craftTimeSec": 2.0,
  "outputTemplateId": "tool_copper_axe",
  "outputCategory": "tool",
  "outputQty": 1,
  "maxTraits": 2,
  "baseAttributes": {
    "kekerasan": 0,
    "ketangguhan": 0,
    "ketajaman": 0,
    "kelenturan": 0,
    "kemurnian": 0
  },
  "retentionAlpha": {
    "kekerasan": 1.0,
    "ketangguhan": 1.0,
    "ketajaman": 1.0,
    "kelenturan": 1.0,
    "kemurnian": 1.0
  },
  "slots": [
    {
      "slotId": "head",
      "labelId": "Mata Kapak",
      "role": "KOMPONEN_UTAMA",
      "roleWeight": 1.0,
      "acceptedCategories": ["ingot", "metal_bar"],
      "acceptedTags": [],
      "requiredQty": 1,
      "weights": {
        "kekerasan": 0.75,
        "ketangguhan": 0.40,
        "ketajaman": 0.85,
        "kelenturan": 0.20,
        "kemurnian": 0.50
      }
    },
    {
      "slotId": "handle",
      "labelId": "Gagang Kayu",
      "role": "KOMPONEN_SEKUNDER",
      "roleWeight": 0.6,
      "acceptedCategories": ["wood", "plank"],
      "acceptedTags": [],
      "requiredQty": 2,
      "weights": {
        "kekerasan": 0.25,
        "ketangguhan": 0.60,
        "ketajaman": 0.15,
        "kelenturan": 0.80,
        "kemurnian": 0.50
      }
    }
  ]
}
```
*Aturan Validasi Skema Resep:*
- Untuk setiap atribut $k$, jika `sum(slot.weights[k]) > 0`, `InheritanceEngine` melakukan normalisasi $\hat{w}_{i,k} = w_{i,k} / \sum w_{j,k}$ sehingga resep baru tetap aman meski ada selisih pembulatan konfigurasi.
- Jika output resep adalah material olahan (misal `mat_copper_ingot` dengan `outputCategory: "ingot"`), maka hasil craft disimpan ke Tas sebagai material yang siap dimasukkan ke resep Tahap 2 (*pewarisan berantai*).

### 1.5 Skema Item Template (`items.js`)
Mencakup senjata, alat, armor, tas, dan konsumsi:
```json
{
  "id": "tool_copper_axe",
  "nameId": "Kapak Tembaga",
  "category": "tool",
  "toolType": "axe",
  "toolTier": 2,
  "equipSlot": "tool_axe",
  "stackMax": 1,
  "baseStats": {
    "damage": 10,
    "toolPower": 15,
    "durability": 80,
    "attackSpeed": 1.0,
    "critChancePct": 5
  },
  "iconKey": "icon_copper_axe"
}
```
Contoh item konsumsi (*Well-Fed Buff*):
```json
{
  "id": "food_roasted_berry",
  "nameId": "Sup Berry Hangat",
  "category": "consumable",
  "stackMax": 20,
  "baseStats": {
    "healHp": 25,
    "wellFedDurationSec": 120,
    "staminaRegenBonusPct": 25,
    "hpRegenPer5Sec": 2
  },
  "iconKey": "icon_berry_soup"
}
```

### 1.6 Skema Entitas Dunia (`entities.js`)
#### A. Resource Node (Pohon, Batu, Berry, Serat, Bijih)
```json
{
  "id": "node_pine_tree",
  "nameId": "Pohon Pinus",
  "nodeType": "logging",
  "requiredTool": "axe",
  "hardnessTier": 1,
  "maxHp": 45,
  "colliderRadius": 20,
  "isTallOccluder": true,
  "respawnSec": 180,
  "xpReward": 12,
  "drops": [
    {
      "materialId": "mat_softwood",
      "minQty": 2,
      "maxQty": 4,
      "qualityMultiplier": 1.0,
      "chance": 1.0
    },
    {
      "materialId": "mat_resin",
      "minQty": 1,
      "maxQty": 1,
      "qualityMultiplier": 1.0,
      "chance": 0.35
    }
  ],
  "spriteKey": "prop_pine_tree"
}
```
#### B. Musuh Hutan Sederhana (`enemies`)
```json
{
  "id": "enemy_forest_wolf",
  "nameId": "Serigala Hutan",
  "maxHp": 60,
  "damage": 12,
  "defense": 5,
  "moveSpeed": 135,
  "aggroRadius": 240,
  "leashRadius": 420,
  "attackRange": 52,
  "telegraphSec": 0.55,
  "attackCooldownSec": 1.4,
  "xpReward": 25,
  "lootTable": [
    { "materialId": "mat_raw_meat", "minQty": 1, "maxQty": 2, "chance": 0.85 },
    { "materialId": "mat_hide", "minQty": 1, "maxQty": 1, "chance": 0.65 }
  ],
  "spritePrefix": "wolf"
}
```

### 1.7 Skema Bangunan Base (`buildings.js`)
```json
{
  "id": "bld_wooden_chest",
  "nameId": "Peti Kayu",
  "category": "storage",
  "tileWidth": 1,
  "tileHeight": 1,
  "requiresFloor": true,
  "blocksMovement": true,
  "isTallOccluder": false,
  "storageSlots": 16,
  "stationType": null,
  "cost": [
    { "acceptedCategory": "wood", "qty": 6 },
    { "acceptedCategory": "fiber", "qty": 4 }
  ],
  "spriteKey": "bld_chest_wood"
}
```

---

## 2. Skema Penyimpanan Persisten (`IndexedDB`)

- **Nama Database:** `outland_forge_db`
- **Versi Skema:** `1`

### 2.1 Daftar Object Stores

| No | Nama Store | `keyPath` | Indexes | Isi & Fungsi |
|---|---|---|---|---|
| 1 | `player_state` | `id` | — | Data pemain aktif (`id: "active_player"`), posisi, stat, level, XP, buff, equipment IDs. |
| 2 | `inventory_items` | `instanceId` | `by_container` (`containerId`), `by_hash` (`signatureHash`) | Seluruh item milik pemain (Tas + slot Peti Penyimpanan dipisah lewat `containerId`). |
| 3 | `world_chunks` | `chunkKey` | `by_zone` (`zoneId`) | *Chunk Delta* saja: daftar node yang habis + `respawnAt` timestamp. |
| 4 | `base_structures` | `structureId` | `by_tile` (`tileKey`) | Seluruh bangunan di Kamp Awal (`x`, `y`, `buildingId`, `isOpen` untuk pintu). |
| 5 | `game_settings` | `key` | — | Preferensi lokal (`targetFps: 30`, `musicVolume`, `sfxVolume`, `joystickMode`). |

### 2.2 Contoh Record Tersimpan

#### A. Record `player_state`
```json
{
  "id": "active_player",
  "worldX": 1600,
  "worldY": 1600,
  "facing": "se",
  "level": 3,
  "xp": 140,
  "hp": 110,
  "maxHp": 110,
  "stamina": 100,
  "maxStamina": 100,
  "wellFedUntil": 1733558400000,
  "equipment": {
    "weapon": "inst_eq_001",
    "tool_axe": "inst_eq_002",
    "tool_pickaxe": "inst_eq_003",
    "head": null,
    "chest": null,
    "feet": null,
    "backpack": null
  },
  "updatedAt": 1733558100000
}
```

#### B. Record `inventory_items` (Menyimpan Material maupun Gear Warisan)
```json
{
  "instanceId": "inst_eq_002",
  "containerId": "player_bag",
  "slotIndex": 0,
  "templateId": "tool_copper_axe",
  "itemType": "equipment",
  "quantity": 1,
  "durability": 98,
  "maxDurability": 108,
  "attributes": {
    "kekerasan": 28.13,
    "ketangguhan": 23.00,
    "ketajaman": 13.50,
    "kelenturan": 25.00,
    "kemurnian": 24.50
  },
  "traits": ["trait_padat"],
  "derivedStats": {
    "damage": 29,
    "toolPower": 39,
    "attackSpeed": 1.10,
    "critChancePct": 7.03
  },
  "signatureHash": "tool_copper_axe|28.13,23.00,13.50,25.00,24.50|trait_padat"
}
```
*Catatan Desain:* Menyimpan item Tas dan item Peti Penyimpanan dalam store `inventory_items` dengan field `containerId` (`"player_bag"`, `"equipped"`, atau `"chest_<structureId>"`) membuat pemindahan barang antara Tas <-> Equipment <-> Peti hanya berupa **1 transaksi atomik** di IndexedDB sehingga mencegah item hilang atau terduplikasi!

#### C. Record `world_chunks` (Delta Only)
```json
{
  "chunkKey": "forest_2_1",
  "zoneId": "outland_woods",
  "cx": 2,
  "cy": 1,
  "depletedNodes": {
    "node_2_1_04": { "respawnAt": 1733558520000 },
    "node_2_1_11": { "respawnAt": 1733558600000 }
  },
  "updatedAt": 1733558100000
}
```

#### D. Record `base_structures`
```json
{
  "structureId": "str_001",
  "buildingId": "bld_wooden_chest",
  "tileX": 24,
  "tileY": 25,
  "tileKey": "24_25",
  "state": {
    "isOpen": false
  },
  "createdAt": 1733557900000
}
```

---

## 3. Aturan Integritas & Migrasi Data
1. **Atomic Transfers:** Perpindahan barang (Craft -> Tas, Tas -> Equipment, Tas -> Peti) dilakukan pada state memori dulu, lalu ditandai untuk batch transaction IndexedDB pada satu object store (`inventory_items`) atau multi-store (`player_state` + `inventory_items`).
2. **Schema Versioning:** `IndexedDBClient.js` menangani `onupgradeneeded` berbasis `oldVersion` tanpa menghapus save pemain secara diam-diam.
3. **Seeded World Determinism:** Posisi awal pohon/batu per chunk dihasilkan dari *deterministic PRNG* berbasis `(worldSeed, cx, cy)` sehingga peta hutan selalu konsisten antar sesi tanpa perlu menyimpan posisi ratusan pohon statis di IndexedDB.
