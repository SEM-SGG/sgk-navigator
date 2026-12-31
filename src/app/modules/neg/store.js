// Persistenz und Zustand des Moduls Verhandlung.
// IndexedDB "sgk-navigator-neg" (eigene Datenbank, unabhängig vom SGK-Modul): Store "dossiers" (ganzes Dossier je Id),
// Store "kv" (Liste der Dossiers mit Kurzangaben). Automatisch speichern (verzögert), Statusanzeige, Rückgängig.
// Mehrere Fenster teilen sich die Datenbank: Vor dem Schreiben wird im selben Vorgang verglichen, ob das gespeicherte Dossier noch jenes
// ist, von dem dieses Fenster ausgeht (`updated`, das jede Änderung neu setzt, auch in älteren Versionen des Navigators). Sonst
// wird nicht geschrieben: Der hiesige Stand bleibt im Arbeitsspeicher (conflictStore), bis die Person entscheidet (conflict.js).
import { createStore, getState, go } from '../../state.js';
import { toast } from '../../app.js';
import { t } from '../../lib/i18n.js';
import { exportDossier, importDossier, embeddedDemo, topClassification, keepConsultationSeq } from './core.js';

const DB = 'sgk-navigator-neg';
let dbp = null;
function openDb() {
  if (dbp) return dbp;
  dbp = new Promise((resolve, reject) => {
    if (!('indexedDB' in window) || !window.indexedDB) { reject(new Error('IndexedDB')); return; }
    let req;
    try { req = indexedDB.open(DB, 1); } catch (e) { reject(e); return; }
    req.onupgradeneeded = () => { const db = req.result; db.createObjectStore('dossiers'); db.createObjectStore('kv'); };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('IndexedDB'));
    req.onblocked = () => reject(new Error('IndexedDB blockiert'));
  });
  dbp.catch(() => { dbp = null; });
  return dbp;
}
/** Lesevorgang: Wert zum Schlüssel. */
function read(store, key) {
  return openDb().then((db) => new Promise((resolve, reject) => {
    const tr = db.transaction(store, 'readonly');
    const r = tr.objectStore(store).get(key);
    tr.oncomplete = () => resolve(r.result);
    tr.onerror = () => reject(tr.error || new Error('IndexedDB'));
    tr.onabort = () => reject(tr.error || new Error('IndexedDB abgebrochen'));
  }));
}
/** Dossier und Liste lesen und im selben Vorgang schreiben: fn({ stored, items, dossiers, kv }) -> Rückgabewert. */
function update(id, fn) {
  return openDb().then((db) => new Promise((resolve, reject) => {
    const tr = db.transaction(['dossiers', 'kv'], 'readwrite');
    const dossiers = tr.objectStore('dossiers'), kv = tr.objectStore('kv');
    let res;
    const d = dossiers.get(id), l = kv.get('list');
    l.onsuccess = () => { res = fn({ stored: d.result, items: l.result || [], dossiers, kv }); };
    tr.oncomplete = () => resolve(res);
    tr.onerror = () => reject(tr.error || new Error('IndexedDB'));
    tr.onabort = () => reject(tr.error || new Error('IndexedDB abgebrochen'));
  }));
}

/** Liste: [{ id, title, short, procedure, updated, created, demo, rows, docs, positions, consultations, classification }] */
export const listStore = createStore({ loaded: false, items: [], dbOk: true });
/** Aktives Dossier (oder null) */
export const dossierStore = createStore(null);
/** Speicherstatus: { state: 'idle'|'dirty'|'saving'|'saved'|'error'|'conflict', at, msg, kind } */
export const saveStore = createStore({ state: 'idle', at: null });
/** Dossiers, die ein anderes Fenster geändert oder gelöscht hat und deren hiesiger Stand nicht gespeichert ist: { id: { kind: 'changed'|'deleted', dossier } } */
export const conflictStore = createStore({});
/** Rückgängig-Stapel: [{ label, dossier }] (nur aktives Dossier) */
export const undoStore = createStore([]);
/** Auswahl in der Synopse/Position (nicht im Hash) */
export const selStore = createStore(new Set());

export function summary(d) {
  return {
    id: d.id, title: d.title, short: d.short || '', procedure: d.procedure || '', updated: d.updated, created: d.created, demo: !!d.demo, demoKey: d.demoKey || null,
    rows: d.rows.length, docs: d.documents.length, positions: Object.keys(d.positions || {}).length, consultations: (d.consultations || []).length,
    classification: topClassification(d),
  };
}

/** Liste anzeigen; nicht gespeicherte Stände dieses Fensters bleiben darin erreichbar. */
function showItems(items, patch = {}) {
  const local = Object.values(conflictStore.get()).map((c) => summary(c.dossier));
  listStore.set({ ...listStore.get(), items: [...items.filter((x) => !local.some((y) => y.id === x.id)), ...local], ...patch });
}
export async function loadList() {
  try {
    showItems((await read('kv', 'list')) || [], { loaded: true, dbOk: true });
  } catch (e) {
    listStore.set({ loaded: true, items: listStore.get().items || [], dbOk: false });
  }
}
/** Grundlage dieses Fensters je Dossier: der Stand, den es zuletzt gelesen oder geschrieben hat (null: keiner gespeichert). */
const bases = new Map();
const versionOf = (d) => (d ? d.updated : null);
/** Dossier und Liste schreiben. Liefert false (nichts geschrieben), wenn ein anderes Fenster das Dossier inzwischen geändert hat. replace: absichtlich ersetzen. */
async function putDossier(d, { replace = false } = {}) {
  let res, before;
  try {
    res = await update(d.id, ({ stored, items, dossiers, kv }) => {
      if (!replace && bases.has(d.id) && versionOf(stored) !== versionOf(bases.get(d.id))) return { items, kind: stored ? 'changed' : 'deleted' };
      const next = [...items.filter((x) => x.id !== d.id), summary(d)];
      before = bases.get(d.id);
      dossiers.put(d, d.id);
      kv.put(next, 'list');
      bases.set(d.id, d);
      return { items: next };
    });
  } catch (e) {
    if (bases.get(d.id) === d) { if (before === undefined) bases.delete(d.id); else bases.set(d.id, before); }
    throw e;
  }
  if (res.kind) {
    const cur = dossierStore.get();
    if (pending && pending.id === d.id) pending = null;
    setConflict(d.id, { kind: res.kind, dossier: cur && cur.id === d.id ? cur : d });
    toast(t('neg.conflict.toast', { title: d.short || d.title }), 'warning', 8000);
  }
  showItems(res.items);
  return !res.kind;
}
function setConflict(id, c) {
  conflictStore.set((all) => { const next = { ...all }; if (c) next[id] = c; else delete next[id]; return next; });
  const cur = dossierStore.get();
  if (cur && cur.id === id) saveStore.set(c ? { state: 'conflict', at: null, kind: c.kind } : { state: 'idle', at: null });
}

let timer = null;
let pending = null;
let writing = Promise.resolve();
function flush() {
  if (pending) writing = write();
  return writing;
}
async function write() {
  const d = pending;
  pending = null;
  saveStore.set({ state: 'saving', at: null });
  try {
    if (await putDossier(d)) saveStore.set({ state: pending ? 'dirty' : 'saved', at: new Date() });
  } catch (e) {
    saveStore.set({ state: 'error', at: new Date(), msg: e && e.message });
    listStore.set({ ...listStore.get(), dbOk: false });
  }
}
/** Sofort speichern (z. B. vor dem Schliessen); wartet auch auf einen laufenden Schreibvorgang. */
export function saveNow() { clearTimeout(timer); return flush(); }
function schedule(d) {
  const c = conflictStore.get()[d.id];
  if (c) { setConflict(d.id, { ...c, dossier: d }); return; }
  pending = d;
  saveStore.set({ state: 'dirty', at: null });
  clearTimeout(timer);
  timer = setTimeout(flush, 350);
}
window.addEventListener('beforeunload', (e) => {
  if (pending) flush();
  // Noch nicht geschrieben oder nur in diesem Fenster vorhanden: Der Browser fragt nach
  if (['dirty', 'saving'].includes(saveStore.get().state) || Object.keys(conflictStore.get()).length) { e.preventDefault(); e.returnValue = true; }
});

/**
 * Änderung am aktiven Dossier: fn(dossier) -> dossier. label: Text für "Rückgängig".
 * Rückgabe: neues Dossier.
 */
export function mutate(fn, label) {
  const cur = dossierStore.get();
  if (!cur) return null;
  const next = fn(cur);
  if (!next || next === cur) return cur;
  if (label) undoStore.set((l) => [...l.slice(-14), { label, dossier: cur }]);
  dossierStore.set(next);
  schedule(next);
  return next;
}
export function undo() {
  const l = undoStore.get();
  if (!l.length) return;
  const last = l[l.length - 1];
  undoStore.set(l.slice(0, -1));
  if ('base' in last) bases.set(last.dossier.id, last.base); // Zusammenführen zurückgenommen: Der Stand weicht wieder vom gespeicherten ab
  // Die Id einer rückgängig gemachten Konsultationsrunde bleibt vergeben: Ihr Word-Dokument kann schon verschickt sein
  const d = keepConsultationSeq(last.dossier, dossierStore.get());
  dossierStore.set(d);
  schedule(d);
  toast(t('neg.undo.done', { what: last.label }), 'info', 3500);
}

/** Dossier lesen: der nicht gespeicherte Stand dieses Fensters, sonst der gespeicherte. */
export async function readDossier(id) {
  const c = conflictStore.get()[id];
  return c ? c.dossier : read('dossiers', id);
}
/** Gespeicherter Stand zu einem Konflikt (vom anderen Fenster) und gemeinsame Grundlage; null, wenn das Dossier inzwischen gelöscht ist. */
export async function readOther(id) {
  const theirs = await read('dossiers', id);
  const c = conflictStore.get()[id];
  if (c && !theirs) setConflict(id, { ...c, kind: 'deleted' });
  return theirs ? { theirs, base: bases.get(id) || null } : null;
}
/** Konflikt lösen: gespeicherten Stand übernehmen, den hiesigen verwerfen. */
export async function takeOther(id) {
  const other = await readOther(id);
  if (!other) return false;
  bases.set(id, other.theirs);
  setConflict(id, null);
  undoStore.set([]);
  selStore.set(new Set());
  dossierStore.set(other.theirs);
  showItems(listStore.get().items.map((x) => (x.id === id ? summary(other.theirs) : x)));
  return true;
}
/** Konflikt lösen: zusammengeführten Stand speichern. Hat das andere Fenster nochmals gespeichert, meldet es der Schreibvorgang wieder. */
export function saveMerged(merged, theirs, label) {
  const base = bases.has(merged.id) ? bases.get(merged.id) : null;
  bases.set(merged.id, theirs);
  setConflict(merged.id, null);
  mutate(() => merged, label);
  undoStore.set((l) => [...l.slice(0, -1), { ...l[l.length - 1], base }]);
}
/** Konflikt lösen: im anderen Fenster gelöschtes Dossier wieder speichern. */
export function keepDeleted(id) {
  const c = conflictStore.get()[id];
  bases.set(id, null);
  setConflict(id, null);
  schedule(c.dossier);
}
/** Konflikt lösen: im anderen Fenster gelöschtes Dossier auch hier verwerfen. */
export async function dropLocal(id) {
  memory.delete(id);
  bases.delete(id);
  setConflict(id, null);
  undoStore.set([]);
  dossierStore.set(null);
  await loadList();
}
/** Dossier öffnen (aus IndexedDB, sonst aus dem Speicher der aktuellen Sitzung). */
export async function openDossier(id) {
  const cur = dossierStore.get();
  if (cur && cur.id === id) return cur;
  await saveNow();
  let d = null;
  try {
    d = await readDossier(id);
    if (d && !conflictStore.get()[id]) bases.set(id, d);
    if (!d && bases.has(id)) memory.delete(id); // war gespeichert: in einem anderen Fenster gelöscht
  } catch { d = null; }
  if (!d && memory.has(id)) d = memory.get(id);
  undoStore.set([]);
  selStore.set(new Set());
  const c = conflictStore.get()[id];
  if (c) saveStore.set({ state: 'conflict', at: null, kind: c.kind });
  else if (saveStore.get().state === 'conflict') saveStore.set({ state: 'idle', at: null });
  dossierStore.set(d || null);
  return d;
}
const memory = new Map(); // Rückfall ohne IndexedDB

/** Neues oder importiertes Dossier speichern und öffnen. */
export async function addDossier(d) {
  await saveNow();
  setConflict(d.id, null);
  memory.set(d.id, d);
  undoStore.set([]);
  selStore.set(new Set());
  dossierStore.set(d);
  try { await putDossier(d, { replace: true }); saveStore.set({ state: 'saved', at: new Date() }); }
  catch (e) {
    listStore.set({ ...listStore.get(), items: [...listStore.get().items.filter((x) => x.id !== d.id), summary(d)], dbOk: false });
    saveStore.set({ state: 'error', at: new Date(), msg: e && e.message });
  }
  return d;
}
export async function deleteDossier(id) {
  memory.delete(id);
  bases.delete(id);
  if (pending && pending.id === id) pending = null;
  setConflict(id, null);
  if (dossierStore.get() && dossierStore.get().id === id) { dossierStore.set(null); undoStore.set([]); }
  let items = listStore.get().items;
  try {
    items = await update(id, ({ items: l, dossiers, kv }) => { const next = l.filter((x) => x.id !== id); dossiers.delete(id); kv.put(next, 'list'); return next; });
  } catch { /* ohne Speicher: Liste dieser Sitzung */ }
  showItems(items.filter((x) => x.id !== id));
}

/** Beispiel-Dossier laden (eingebettet, erst jetzt entpackt). */
export async function loadDemo(key) {
  const d = embeddedDemo(key);
  if (!d) throw new Error(t('neg.dossiers.noDemo'));
  d.demo = true;
  return addDossier(d);
}

// ------------------------------------------------------------------ Projektdatei
const pad = (n) => String(n).padStart(2, '0');
export function projectFileName(d) {
  const x = new Date();
  const name = (d.short || d.procedure || d.title || d.id).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60);
  return `Verhandlung_${name}_${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}.json`;
}
/** Dateiname ohne Sonderzeichen (Browser ersetzen sonst den ganzen Namen durch "download"). */
export const safeFileName = (n) => String(n).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ß/g, 'ss').replace(/[^A-Za-z0-9._-]+/g, '-').replace(/-+/g, '-');
export function download(blob, name) {
  name = safeFileName(name);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
export function exportProjectFile(d) {
  download(new Blob([exportDossier(d, { compact: true })], { type: 'application/json' }), projectFileName(d));
}
/** Projektdatei lesen; liefert { dossier, warnings } oder wirft mit verständlicher Meldung. */
export async function readProjectFile(file) {
  const txt = await file.text();
  const r = importDossier(txt);
  if (!r.dossier) throw new Error(t('neg.dossiers.importBad', { msg: (r.errors || []).slice(0, 3).join('; ') }));
  return r;
}

/** Aktives Dossier aus dem Hash nachladen. */
export async function syncFromRoute() {
  const id = getState().ds;
  const cur = dossierStore.get();
  if (!id) return;
  if (cur && cur.id === id) return;
  const d = await openDossier(id);
  if (!d) { toast(t('neg.dossiers.notFound'), 'warning'); go({ view: 'dossiers', ds: null, r: null }, { replace: true }); }
}
