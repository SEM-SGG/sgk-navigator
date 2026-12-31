// Entwürfe des Moduls Verhandlung, nur im Arbeitsspeicher: angefangene Formulare (Position, Zeile, Zelle, manuelle Fassung) und
// angefangener Import, je Dossier. Sie überdauern den Wechsel von Reiter, Zeile und Ansicht und kommen nie von selbst ins Dossier;
// vor dem Schliessen des Fensters warnt der Browser.
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { dossierStore, undoStore } from './store.js';
import { htmlToText } from './core.js';

const subs = new Set();
const notify = () => { for (const f of subs) f(); };
/** Neu zeichnen, wenn sich ein Entwurf ändert. useLayoutEffect: keine Lücke zwischen Zeichnen und Anmelden. */
function useDrafts() {
  const [, redraw] = useState(0);
  useLayoutEffect(() => { const f = () => redraw((n) => n + 1); subs.add(f); return () => subs.delete(f); }, []);
}

// ------------------------------------------------------------------ Formulare
/** Dossier-Id → Schlüssel → { Feld: { from: gespeicherter Wert beim Beginn, value: Entwurf } }; nur geänderte Felder */
const forms = new Map();
// Schlüssel: ['pos', Zeile] | ['row', Zeile] | ['cell', Zeile, Fassung, Spur] | ['manual']
const cellOf = (d, rowId, docId, trackId) => ((d.cells[rowId] || {})[trackId] || []).find((c) => c.doc === docId);
export const toPlain = (h) => htmlToText(String(h || '').replace(/<br\s*\/?>/gi, '\n'));
/** Gespeicherter Stand der Felder eines Formulars. */
const SAVED = {
  pos: (d, rowId) => {
    const p = d.positions[rowId] || {};
    return { stance: p.stance || 'none', priority: p.priority || 'medium', text: p.text || '', proposal: p.proposal || '', fallback: p.fallback || '', owner: p.owner || '', basis: p.basis ? `${p.basis.track}:${p.basis.doc}` : '' };
  },
  row: (d, rowId) => { const r = d.rows.find((x) => x.id === rowId) || {}; return { num: r.num || '', label: r.label || '' }; },
  cell: (d, ...at) => { const c = cellOf(d, ...at) || {}; return { text: toPlain(c.html), status: c.status || '' }; },
  manual: () => ({ kind: 'compromise', ref: '', date: '', title: '', classification: 'internal', tracks: ['council'] }),
};
const savedOf = (d, [kind, ...at]) => SAVED[kind](d, ...at);
const exists = (d, [, rowId, docId]) => (!rowId || d.rows.some((r) => r.id === rowId)) && (!docId || d.documents.some((x) => x.id === docId));
const differs = (a, b) => JSON.stringify(a) !== JSON.stringify(b);
/**
 * Formular: gespeicherter Stand (base), darüber die geänderten Felder des Entwurfs (form).
 * changed: Felder des Entwurfs, deren gespeicherter Wert sich seit dem Beginn geändert hat.
 */
function formDraft(d, key) {
  const base = savedOf(d, key);
  const open = Object.entries((forms.get(d.id) || new Map()).get(JSON.stringify(key)) || {}).filter(([k, x]) => differs(x.value, base[k]));
  return { base, form: { ...base, ...Object.fromEntries(open.map(([k, x]) => [k, x.value])) }, dirty: open.length > 0, changed: open.filter(([k, x]) => differs(x.from, base[k])).map(([k]) => k) };
}
/** Entwurf eines Formulars mit set(feld, wert) und discard(). */
export function useFormDraft(d, ...key) {
  useDrafts();
  const id = JSON.stringify(key);
  const set = (field, value) => {
    const saved = savedOf(d, key)[field];
    if (!forms.has(d.id)) forms.set(d.id, new Map());
    const all = forms.get(d.id);
    const x = { ...all.get(id) };
    const old = x[field];
    if (!differs(value, saved)) delete x[field];
    else x[field] = { from: old && differs(old.value, saved) ? old.from : saved, value };
    all.delete(id); // zuletzt bearbeitetes Formular ans Ende (lastCellDraft)
    if (Object.keys(x).length) all.set(id, x);
    notify();
  };
  const discard = () => { if (forms.has(d.id)) forms.get(d.id).delete(id); notify(); };
  return { ...formDraft(d, key), set, discard };
}
/** Zuletzt bearbeitete Zelle der Zeile mit offenem Entwurf: [Fassung, Spur] oder null. */
export function lastCellDraft(d, rowId) {
  const open = [...(forms.get(d.id) || new Map()).keys()].map((k) => JSON.parse(k)).filter((k) => k[0] === 'cell' && k[1] === rowId && exists(d, k) && formDraft(d, k).dirty);
  return open.length ? open[open.length - 1].slice(2) : null;
}

// ------------------------------------------------------------------ Import
const imports = new Map(); // Dossier-Id → { st: Schritt mit Angaben, Zuordnung und Entscheiden, busy: Fortschritt beim Lesen }
const NO_IMPORT = { st: { step: 'file' }, busy: null };
export const importDraft = (dossierId) => imports.get(dossierId) || NO_IMPORT;
export function setImportDraft(dossierId, patch) {
  const next = { ...importDraft(dossierId), ...patch };
  if (next.st.step === 'file' && !next.busy) imports.delete(dossierId); else imports.set(dossierId, next);
  notify();
}
export function useImportDraft(dossierId) {
  useDrafts();
  return importDraft(dossierId);
}

// ------------------------------------------------------------------ Aufräumen und Warnung
/** Alle Entwürfe eines gelöschten Dossiers entfernen. */
export function dropDrafts(dossierId) { forms.delete(dossierId); imports.delete(dossierId); }
function dropForms(dossierId, test) {
  const all = forms.get(dossierId);
  const gone = all ? [...all.keys()].filter((k) => test(JSON.parse(k))) : [];
  for (const k of gone) all.delete(k);
  if (gone.length) notify();
}
/** Entwürfe zu Zeilen und Fassungen entfernen, die es nicht mehr gibt und die auch «Rückgängig» nicht zurückbringt. */
function prune(d) {
  const known = [d, ...undoStore.get().map((u) => u.dossier).filter((x) => x.id === d.id)];
  dropForms(d.id, (k) => !known.some((x) => exists(x, k)));
}
/** Im Host des Moduls eingehängt: räumt auf, wenn sich das Dossier ändert oder ein anderes geöffnet wird. */
export function DraftsHost() {
  const d = dossierStore.use();
  const last = useRef({ d: null, undo: [] });
  useEffect(() => {
    const { d: old, undo } = last.current;
    if (old && old.id !== (d && d.id)) prune(old);
    // Kennungen gelöschter Zeilen und Fassungen werden neu vergeben: Nur «Rückgängig» bringt die alte samt Entwurf zurück
    // («Rückgängig» setzt Zeilen und Fassungen eines Stands aus dem Stapel wieder ein)
    else if (old && !undo.some((u) => u.dossier.rows === d.rows && u.dossier.documents === d.documents)) dropForms(d.id, (k) => !exists(old, k) && exists(d, k));
    if (d) prune(d);
    last.current = { d, undo: undoStore.get() };
  }, [d]);
  return null;
}
function hasDrafts() {
  if ([...imports.values()].some((x) => x.st.step !== 'file')) return true;
  const d = dossierStore.get();
  return [...forms].some(([id, all]) => (d && d.id === id
    ? [...all.keys()].map((k) => JSON.parse(k)).some((k) => exists(d, k) && formDraft(d, k).dirty)
    : all.size > 0));
}
window.addEventListener('beforeunload', (e) => { if (hasDrafts()) { e.preventDefault(); e.returnValue = ''; } });
