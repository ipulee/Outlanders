export const DB_NAME = 'outland_forge_db';
export const DB_VERSION = 1;

export class IndexedDBClient {
  constructor(dbName = DB_NAME, version = DB_VERSION) {
    this.dbName = dbName;
    this.version = version;
    this._db = null;
  }

  async open() {
    if (this._db) return this._db;
    if (typeof indexedDB === 'undefined') {
      return null;
    }

    return new Promise((resolve, reject) => {
      const req = indexedDB.open(this.dbName, this.version);

      req.onupgradeneeded = (event) => {
        const db = event.target.result;
        if (!db.objectStoreNames.contains('player_state')) {
          db.createObjectStore('player_state', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('inventory_items')) {
          const invStore = db.createObjectStore('inventory_items', {
            keyPath: 'instanceId',
          });
          invStore.createIndex('by_container', 'containerId', { unique: false });
          invStore.createIndex('by_hash', 'signatureHash', { unique: false });
        }
        if (!db.objectStoreNames.contains('world_chunks')) {
          const chunkStore = db.createObjectStore('world_chunks', {
            keyPath: 'chunkKey',
          });
          chunkStore.createIndex('by_zone', 'zoneId', { unique: false });
        }
        if (!db.objectStoreNames.contains('base_structures')) {
          const baseStore = db.createObjectStore('base_structures', {
            keyPath: 'structureId',
          });
          baseStore.createIndex('by_tile', 'tileKey', { unique: true });
        }
        if (!db.objectStoreNames.contains('game_settings')) {
          db.createObjectStore('game_settings', { keyPath: 'key' });
        }
      };

      req.onsuccess = (event) => {
        this._db = event.target.result;
        resolve(this._db);
      };

      req.onerror = () => reject(req.error || new Error('Gagal membuka IndexedDB.'));
    });
  }

  async get(storeName, key) {
    const db = await this.open();
    if (!db) return null;
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, 'readonly');
      const req = tx.objectStore(storeName).get(key);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
  }

  async getAll(storeName) {
    const db = await this.open();
    if (!db) return [];
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, 'readonly');
      const req = tx.objectStore(storeName).getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
  }

  async put(storeName, record) {
    const db = await this.open();
    if (!db) return;
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, 'readwrite');
      tx.objectStore(storeName).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  async replaceStoreRecords(storeName, records) {
    const db = await this.open();
    if (!db) return;
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, 'readwrite');
      const store = tx.objectStore(storeName);
      store.clear();
      for (let i = 0; i < records.length; i += 1) {
        store.put(records[i]);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  async clearAllStores() {
    const db = await this.open();
    if (!db) return;
    const storeNames = [
      'player_state',
      'inventory_items',
      'world_chunks',
      'base_structures',
      'game_settings',
    ];
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeNames, 'readwrite');
      for (let i = 0; i < storeNames.length; i += 1) {
        tx.objectStore(storeNames[i]).clear();
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }
}
