import {
  hydrateBaseStructures,
  hydrateChunkDelta,
  hydrateInventoryItems,
  hydratePlayerState,
  serializeBaseStructures,
  serializeChunkDelta,
  serializeInventoryItems,
  serializePlayerState,
} from './Serializers.js';

export class SaveManager {
  constructor({ dbClient, gameState, inventorySystem, equipmentSystem = null, baseBuildingSystem = null, eventBus }) {
    this.db = dbClient;
    this.state = gameState;
    this.inventorySystem = inventorySystem;
    this.equipmentSystem = equipmentSystem;
    this.baseBuildingSystem = baseBuildingSystem;
    this.eventBus = eventBus;

    this._debounceTimer = null;
    this._isFlushing = false;
    this._pendingFlush = false;
    this._pendingForcePlayer = false;
    this._boundVisibilityHandler = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
        this.flushDirty(true);
      }
    };
  }

  async loadOrInitialize() {
    try {
      const [playerRec, invRecords, chunkRecords, baseRecords, settingsRecords] = await Promise.all([
        this.db.get('player_state', 'active_player'),
        this.db.getAll('inventory_items'),
        this.db.getAll('world_chunks'),
        this.db.getAll('base_structures'),
        this.db.getAll('game_settings'),
      ]);

      if (playerRec) {
        hydratePlayerState(this.state.player, playerRec);
      }

      if (invRecords && invRecords.length > 0) {
        this.state.inventory.items = hydrateInventoryItems(invRecords);
      } else if (!playerRec) {
        this.inventorySystem.seedStarterInventory();
        this.state.dirtyStores.player = true;
        this.state.dirtyStores.inventory = true;
      }

      if (this.equipmentSystem) {
        this.equipmentSystem.recalculateDerivedStats();
      }

      if (chunkRecords && chunkRecords.length > 0) {
        for (let i = 0; i < chunkRecords.length; i += 1) {
          const rec = hydrateChunkDelta(chunkRecords[i]);
          if (rec) {
            this.state.world.chunkDeltas.set(rec.chunkKey, rec);
          }
        }
      }

      if (baseRecords && baseRecords.length > 0) {
        hydrateBaseStructures(this.state.base.structures, baseRecords);
      }
      if (this.baseBuildingSystem) {
        this.baseBuildingSystem.syncStructuresToSpatialGrid();
      }

      if (settingsRecords && settingsRecords.length > 0) {
        for (let i = 0; i < settingsRecords.length; i += 1) {
          const s = settingsRecords[i];
          if (s.key === 'targetFps') this.state.settings.targetFps = s.value === 60 ? 60 : 30;
          if (s.key === 'joystickMode') {
            this.state.settings.joystickMode = s.value === 'dynamic' ? 'dynamic' : 'fixed';
          }
        }
      }

      this.state.uiFlags.hudDirty = true;
      this.state.uiFlags.inventoryDirty = true;
      this.state.uiFlags.minimapDirty = true;
      this.state.uiFlags.buildDirty = true;

      this._bindAutoSaveListeners();
      await this.flushDirty(true);
    } catch (err) {
      // Fallback cleanly in environments without IndexedDB
      if (this.state.inventory.items.length === 0) {
        this.inventorySystem.seedStarterInventory();
      }
      if (this.equipmentSystem) {
        this.equipmentSystem.recalculateDerivedStats();
      }
    }
  }

  _bindAutoSaveListeners() {
    this.eventBus.on('INVENTORY_CHANGED', () => this.scheduleSave(300));
    this.eventBus.on('EQUIPMENT_CHANGED', () => this.scheduleSave(200));
    this.eventBus.on('CRAFT_COMPLETED', () => this.scheduleSave(200));
    this.eventBus.on('NODE_DEPLETED', () => this.scheduleSave(200));
    this.eventBus.on('NODE_SECONDARY_GATHERED', () => this.scheduleSave(250));
    this.eventBus.on('ZONE_CHANGED', () => this.scheduleSave(800));
    this.eventBus.on('PLAYER_TELEPORTED', () => this.scheduleSave(200));
    this.eventBus.on('PLAYER_LEVEL_UP', () => this.scheduleSave(200));
    this.eventBus.on('PLAYER_RESPAWNED', () => this.scheduleSave(150));
    this.eventBus.on('PLAYER_DAMAGED', () => this.scheduleSave(1200));
    this.eventBus.on('STRUCTURE_PLACED', () => this.scheduleSave(150));
    this.eventBus.on('STRUCTURE_UPDATED', () => this.scheduleSave(200));
    this.eventBus.on('STRUCTURE_REMOVED', () => this.scheduleSave(150));

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', this._boundVisibilityHandler);
    }
  }

  markPlayerDirty() {
    this.state.dirtyStores.player = true;
    this.scheduleSave(1500);
  }

  markSettingsDirty() {
    this.state.dirtyStores.settings = true;
    this.scheduleSave(250);
  }

  scheduleSave(delayMs = 1500) {
    if (this._debounceTimer) clearTimeout(this._debounceTimer);
    this._debounceTimer = setTimeout(() => {
      this._debounceTimer = null;
      this.flushDirty();
    }, delayMs);
  }

  async flushDirty(forcePlayer = false) {
    if (this._isFlushing) {
      this._pendingFlush = true;
      if (forcePlayer) this._pendingForcePlayer = true;
      return;
    }
    this._isFlushing = true;

    try {
      const tasks = [];
      const dirty = this.state.dirtyStores;

      if (dirty.player || forcePlayer) {
        dirty.player = false;
        tasks.push(this.db.put('player_state', serializePlayerState(this.state.player)));
      }

      if (dirty.inventory) {
        dirty.inventory = false;
        tasks.push(
          this.db.replaceStoreRecords(
            'inventory_items',
            serializeInventoryItems(this.state.inventory.items)
          )
        );
      }

      if (dirty.worldChunks.size > 0) {
        const keys = Array.from(dirty.worldChunks);
        dirty.worldChunks.clear();
        for (let i = 0; i < keys.length; i += 1) {
          const delta = this.state.world.chunkDeltas.get(keys[i]);
          if (delta) {
            tasks.push(this.db.put('world_chunks', serializeChunkDelta(delta)));
          }
        }
      }

      if (dirty.baseStructures) {
        dirty.baseStructures = false;
        tasks.push(
          this.db.replaceStoreRecords(
            'base_structures',
            serializeBaseStructures(this.state.base.structures)
          )
        );
      }

      if (dirty.settings) {
        dirty.settings = false;
        tasks.push(
          this.db.put('game_settings', {
            key: 'targetFps',
            value: this.state.settings.targetFps,
          })
        );
        tasks.push(
          this.db.put('game_settings', {
            key: 'joystickMode',
            value: this.state.settings.joystickMode,
          })
        );
      }

      if (tasks.length > 0) {
        await Promise.all(tasks);
      }
    } finally {
      this._isFlushing = false;
      if (this._pendingFlush) {
        const force = this._pendingForcePlayer;
        this._pendingFlush = false;
        this._pendingForcePlayer = false;
        await this.flushDirty(force);
      }
    }
  }

  async resetAllData() {
    if (this._debounceTimer) {
      clearTimeout(this._debounceTimer);
      this._debounceTimer = null;
    }
    await this.db.clearAllStores();
  }
}
