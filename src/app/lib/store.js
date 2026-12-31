// Persistenz in IndexedDB (hochgeladene Fassungen, Sammelkorb, Einstellungen).
const DB = 'sgk-navigator';
const STORE = 'kv';
let dbp = null;

function open() {
  if (dbp) return dbp;
  dbp = new Promise((resolve, reject) => {
    if (!('indexedDB' in window)) { reject(new Error('IndexedDB nicht verfügbar')); return; }
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('IndexedDB nicht verfügbar'));
  });
  return dbp;
}
export async function kvGet(key, fallback = null) {
  try {
    const db = await open();
    return await new Promise((resolve) => {
      const r = db.transaction(STORE).objectStore(STORE).get(key);
      r.onsuccess = () => resolve(r.result === undefined ? fallback : r.result);
      r.onerror = () => resolve(fallback);
    });
  } catch { return fallback; }
}
export async function kvSet(key, value) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).put(value, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

/** Wert im selben Vorgang lesen und ändern (fn(alt) -> neu), damit die Änderung eines anderen Fensters erhalten bleibt. Liefert den neuen Wert. */
export async function kvUpdate(key, fn) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    const store = tx.objectStore(STORE);
    const req = store.get(key);
    let next;
    req.onsuccess = () => { next = fn(req.result); store.put(next, key); };
    tx.oncomplete = () => resolve(next);
    tx.onabort = () => reject(tx.error);
  });
}

// Ein zweites Fenster darf einen neueren Bibliotheksstand nicht unbemerkt überschreiben.
export async function saveLibrary(revision, next) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    const store = tx.objectStore(STORE);
    const req = store.get('library');
    req.onsuccess = () => {
      if ((req.result?.revision || 0) !== revision) {
        reject(Object.assign(new Error('library'), { code: 'changed' }));
        tx.abort();
      } else store.put(next, 'library');
    };
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error);
  });
}
