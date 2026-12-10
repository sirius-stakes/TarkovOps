/**
 * Small IndexedDB wrapper with a LocalStorage fallback.
 *
 * tarkov.dev data sets are far larger than a comfortable localStorage value,
 * so IndexedDB is the primary store. If IndexedDB is unavailable (private
 * mode, embedded webviews, storage denied) the wrapper transparently falls
 * back to localStorage. All failures resolve to `null` instead of throwing so
 * the application never crashes because of storage.
 */

const DB_NAME = 'tarkov_ops_cache';
const STORE_NAME = 'datasets';
const DB_VERSION = 1;
const LS_PREFIX = 'tarkov_ops_cache_fallback:';

let dbPromise: Promise<IDBDatabase | null> | null = null;

function openDatabase(): Promise<IDBDatabase | null> {
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve) => {
    if (typeof window === 'undefined' || !('indexedDB' in window)) {
      resolve(null);
      return;
    }

    let request: IDBOpenDBRequest;
    try {
      request = window.indexedDB.open(DB_NAME, DB_VERSION);
    } catch {
      resolve(null);
      return;
    }

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => resolve(null);
    request.onblocked = () => resolve(null);
  });

  return dbPromise;
}

function readLocal<T>(key: string): T | null {
  try {
    const raw = window.localStorage.getItem(LS_PREFIX + key);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function writeLocal<T>(key: string, value: T): boolean {
  try {
    window.localStorage.setItem(LS_PREFIX + key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

function removeLocal(key: string): void {
  try {
    window.localStorage.removeItem(LS_PREFIX + key);
  } catch {
    // Ignore storage permission errors.
  }
}

export async function readCacheRecord<T>(key: string): Promise<T | null> {
  const db = await openDatabase();
  if (db) {
    try {
      const value = await new Promise<T | null>((resolve) => {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const request = tx.objectStore(STORE_NAME).get(key);
        request.onsuccess = () => resolve((request.result as T | undefined) ?? null);
        request.onerror = () => resolve(null);
        tx.onabort = () => resolve(null);
      });
      if (value !== null) return value;
    } catch {
      // Fall through to localStorage.
    }
  }
  return readLocal<T>(key);
}

export async function writeCacheRecord<T>(key: string, value: T): Promise<void> {
  const db = await openDatabase();
  if (db) {
    try {
      const ok = await new Promise<boolean>((resolve) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).put(value, key);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
        tx.onabort = () => resolve(false);
      });
      if (ok) {
        removeLocal(key);
        return;
      }
    } catch {
      // Fall through to localStorage.
    }
  }
  writeLocal(key, value);
}

export async function removeCacheRecord(key: string): Promise<void> {
  removeLocal(key);
  const db = await openDatabase();
  if (!db) return;
  try {
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    });
  } catch {
    // Ignore storage errors.
  }
}
