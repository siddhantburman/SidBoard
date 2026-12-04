const DB_NAME = 'sidboard-db';
const DB_VERSION = 1;
export const BOARDS_STORE_NAME = 'boards';

export const STORAGE_KEYS = {
  CURRENT_BOARD_ID: 'sidboard.currentBoardId',
  RECENT_BOARDS: 'sidboard.recentBoards',
  THEME: 'sidboard.theme',
  PREFERENCES: 'sidboard.preferences',
};

let dbPromise = null;
let memoryFallbackBoards = new Map();

export function hasLocalStorage() {
  try {
    return (
      typeof window !== 'undefined' &&
      typeof window.localStorage !== 'undefined'
    );
  } catch {
    return false;
  }
}

export function hasIndexedDB() {
  try {
    return (
      typeof window !== 'undefined' &&
      typeof window.indexedDB !== 'undefined'
    );
  } catch {
    return false;
  }
}

export function getLocalItem(key, fallback = null) {
  if (!hasLocalStorage()) return fallback;
  try {
    const value = window.localStorage.getItem(key);
    return value === null ? fallback : value;
  } catch {
    return fallback;
  }
}

export function setLocalItem(key, value) {
  if (!hasLocalStorage()) return false;
  try {
    window.localStorage.setItem(key, String(value));
    return true;
  } catch {
    return false;
  }
}

export function removeLocalItem(key) {
  if (!hasLocalStorage()) return false;
  try {
    window.localStorage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}

export function getLocalJson(key, fallback = null) {
  const raw = getLocalItem(key, null);
  if (raw === null) return fallback;
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

export function setLocalJson(key, value) {
  try {
    const serialized = JSON.stringify(value);
    return setLocalItem(key, serialized);
  } catch {
    return false;
  }
}

/**
 * Resets cached IndexedDB connection (primarily useful after close/versionchange or in tests).
 */
export function resetDatabaseConnection() {
  dbPromise = null;
}

/**
 * Clears in-memory fallback map (used only when IndexedDB is unavailable).
 */
export function clearMemoryFallback() {
  memoryFallbackBoards = new Map();
}

export function openDatabase() {
  if (!hasIndexedDB()) {
    return Promise.resolve(null);
  }

  if (dbPromise) {
    return dbPromise;
  }

  dbPromise = new Promise((resolve, reject) => {
    try {
      const request = window.indexedDB.open(DB_NAME, DB_VERSION);

      request.onupgradeneeded = (event) => {
        const db = event.target.result;
        if (!db.objectStoreNames.contains(BOARDS_STORE_NAME)) {
          const store = db.createObjectStore(BOARDS_STORE_NAME, {
            keyPath: 'id',
          });
          store.createIndex('updatedAt', 'updatedAt', {unique: false});
        }
      };

      request.onsuccess = () => {
        const db = request.result;
        db.onversionchange = () => {
          db.close();
          dbPromise = null;
        };
        db.onclose = () => {
          dbPromise = null;
        };
        resolve(db);
      };

      request.onerror = () => {
        dbPromise = null;
        reject(
          request.error || new Error('Failed to open SidBoard IndexedDB')
        );
      };

      request.onblocked = () => {
        dbPromise = null;
        reject(new Error('SidBoard IndexedDB connection was blocked'));
      };
    } catch (error) {
      dbPromise = null;
      reject(error);
    }
  });

  return dbPromise;
}

export async function idbGet(storeName, key) {
  const db = await openDatabase();
  if (!db) {
    return memoryFallbackBoards.get(key) ?? null;
  }

  return new Promise((resolve, reject) => {
    try {
      const tx = db.transaction(storeName, 'readonly');
      const store = tx.objectStore(storeName);
      const req = store.get(key);

      req.onsuccess = () => {
        resolve(req.result ?? null);
      };
      req.onerror = () => {
        reject(req.error || new Error('IndexedDB read failed'));
      };
      tx.onabort = () => {
        reject(tx.error || new Error('IndexedDB read transaction aborted'));
      };
    } catch (error) {
      reject(error);
    }
  });
}

export async function idbGetAll(storeName) {
  const db = await openDatabase();
  if (!db) {
    return Array.from(memoryFallbackBoards.values());
  }

  return new Promise((resolve, reject) => {
    try {
      const tx = db.transaction(storeName, 'readonly');
      const store = tx.objectStore(storeName);
      const req = store.getAll();

      req.onsuccess = () => {
        resolve(Array.isArray(req.result) ? req.result : []);
      };
      req.onerror = () => {
        reject(req.error || new Error('IndexedDB list failed'));
      };
      tx.onabort = () => {
        reject(tx.error || new Error('IndexedDB list transaction aborted'));
      };
    } catch (error) {
      reject(error);
    }
  });
}

export async function idbPut(storeName, record) {
  const db = await openDatabase();
  if (!db) {
    memoryFallbackBoards.set(record.id, record);
    return record;
  }

  return new Promise((resolve, reject) => {
    try {
      const tx = db.transaction(storeName, 'readwrite');
      const store = tx.objectStore(storeName);
      const req = store.put(record);

      req.onerror = () => {
        reject(req.error || new Error('IndexedDB write failed'));
      };
      tx.oncomplete = () => {
        resolve(record);
      };
      tx.onabort = () => {
        reject(tx.error || new Error('IndexedDB write transaction aborted'));
      };
      tx.onerror = () => {
        reject(tx.error || new Error('IndexedDB write transaction failed'));
      };
    } catch (error) {
      reject(error);
    }
  });
}

export async function idbDelete(storeName, key) {
  const db = await openDatabase();
  if (!db) {
    memoryFallbackBoards.delete(key);
    return true;
  }

  return new Promise((resolve, reject) => {
    try {
      const tx = db.transaction(storeName, 'readwrite');
      const store = tx.objectStore(storeName);
      const req = store.delete(key);

      req.onerror = () => {
        reject(req.error || new Error('IndexedDB delete failed'));
      };
      tx.oncomplete = () => {
        resolve(true);
      };
      tx.onabort = () => {
        reject(tx.error || new Error('IndexedDB delete transaction aborted'));
      };
      tx.onerror = () => {
        reject(tx.error || new Error('IndexedDB delete transaction failed'));
      };
    } catch (error) {
      reject(error);
    }
  });
}
