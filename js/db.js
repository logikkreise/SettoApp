// Minimal promise wrapper around IndexedDB. All app data lives here, on the device.

const DB_NAME = 'setto';
const DB_VERSION = 1;

export const STORES = ['workouts', 'machines', 'profiles', 'photos', 'meta'];

let dbPromise = null;

function open() {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        // workouts: { id, startedAt, endedAt, note, entries: [...] }
        if (!db.objectStoreNames.contains('workouts')) {
          db.createObjectStore('workouts', { keyPath: 'id' }).createIndex('startedAt', 'startedAt');
        }
        // machines: custom machines the user created (catalog machines ship in data/catalog.json)
        // profiles: per-machine user data { id: machineId, settings, extraSettings, favorite, note, photoId }
        // photos: { id, machineId, blob, createdAt }
        for (const name of ['machines', 'profiles', 'photos']) {
          if (!db.objectStoreNames.contains(name)) db.createObjectStore(name, { keyPath: 'id' });
        }
        // meta: { key, value } for preferences
        if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta', { keyPath: 'key' });
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
      request.onblocked = () => reject(new Error('Database is blocked by another open tab.'));
    });
  }
  return dbPromise;
}

function done(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function complete(tx) {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error('Transaction aborted'));
  });
}

export async function getAll(store) {
  const db = await open();
  return done(db.transaction(store).objectStore(store).getAll());
}

export async function get(store, key) {
  const db = await open();
  return done(db.transaction(store).objectStore(store).get(key));
}

export async function put(store, value) {
  const db = await open();
  const tx = db.transaction(store, 'readwrite');
  tx.objectStore(store).put(value);
  await complete(tx);
  return value;
}

export async function del(store, key) {
  const db = await open();
  const tx = db.transaction(store, 'readwrite');
  tx.objectStore(store).delete(key);
  await complete(tx);
}

/**
 * Writes several stores in one transaction.
 * data: { storeName: [values] }. With clearFirst, each listed store is emptied before writing.
 */
export async function writeMany(data, { clearFirst = false } = {}) {
  const db = await open();
  const names = Object.keys(data);
  const tx = db.transaction(names, 'readwrite');
  for (const name of names) {
    const os = tx.objectStore(name);
    if (clearFirst) os.clear();
    for (const value of data[name]) os.put(value);
  }
  await complete(tx);
}
