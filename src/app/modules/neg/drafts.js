// Entwürfe des Moduls Verhandlung, nur im Arbeitsspeicher: angefangene Position je Dossier und Zeile, angefangener Import je Dossier.
// Sie überdauern den Wechsel von Reiter, Zeile und Ansicht und kommen nie von selbst ins Dossier; vor dem Schliessen des Fensters warnt der Browser.
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { dossierStore, undoStore } from './store.js';

// ------------------------------------------------------------------ Position
/** Dossier-Id → Zeilen-Id → { Feld: { from: gespeicherter Wert beim Beginn, value: Entwurf } }; nur geänderte Felder */
const positions = new Map();
const savedForm = (p) => ({
  stance: (p && p.stance) || 'none', priority: (p && p.priority) || 'medium', text: (p && p.text) || '', proposal: (p && p.proposal) || '',
  fallback: (p && p.fallback) || '', owner: (p && p.owner) || '', basis: p && p.basis ? `${p.basis.track}:${p.basis.doc}` : '',
});
/**
 * Formular der Position: gespeicherter Stand (base), darüber die geänderten Felder des Entwurfs (form).
 * changed: Felder des Entwurfs, deren gespeicherter Wert sich seit dem Beginn geändert hat.
 */
export function positionDraft(d, rowId) {
  const base = savedForm(d.positions[rowId]);
  const open = Object.entries((positions.get(d.id) || new Map()).get(rowId) || {}).filter(([k, x]) => x.value !== base[k]);
  return { base, form: { ...base, ...Object.fromEntries(open.map(([k, x]) => [k, x.value])) }, dirty: open.length > 0, changed: open.filter(([k, x]) => x.from !== base[k]).map(([k]) => k) };
}
export function editPosition(d, rowId, field, value) {
  const saved = savedForm(d.positions[rowId])[field];
  if (!positions.has(d.id)) positions.set(d.id, new Map());
  const rows = positions.get(d.id);
  const x = { ...rows.get(rowId) };
  const old = x[field];
  if (value === saved) delete x[field];
  else x[field] = { from: old && old.value !== saved ? old.from : saved, value };
  rows.set(rowId, x);
}
export function dropPosition(dossierId, rowId) {
  const rows = positions.get(dossierId);
  if (rows) rows.delete(rowId);
}

// ------------------------------------------------------------------ Import
const imports = new Map(); // Dossier-Id → { st: Schritt mit Angaben, Zuordnung und Entscheiden, busy: Fortschritt beim Lesen }
const NO_IMPORT = { st: { step: 'file' }, busy: null };
const importSubs = new Set();
export const importDraft = (dossierId) => imports.get(dossierId) || NO_IMPORT;
export function setImportDraft(dossierId, patch) {
  const next = { ...importDraft(dossierId), ...patch };
  if (next.st.step === 'file' && !next.busy) imports.delete(dossierId); else imports.set(dossierId, next);
  for (const f of importSubs) f();
}
export function useImportDraft(dossierId) {
  const [, redraw] = useState(0);
  // useLayoutEffect: keine Lücke zwischen Zeichnen und Anmelden, auch wenn das Lesen der Datei im Hintergrund weiterläuft
  useLayoutEffect(() => { const f = () => redraw((n) => n + 1); importSubs.add(f); return () => importSubs.delete(f); }, []);
  return importDraft(dossierId);
}

// ------------------------------------------------------------------ Aufräumen und Warnung
/** Alle Entwürfe eines gelöschten Dossiers entfernen. */
export function dropDrafts(dossierId) { positions.delete(dossierId); imports.delete(dossierId); }
/** Entwürfe zu Zeilen entfernen, die es nicht mehr gibt und die auch «Rückgängig» nicht zurückbringt. */
function prune(d) {
  const rows = positions.get(d.id);
  if (!rows) return;
  const ids = new Set([d, ...undoStore.get().map((u) => u.dossier)].flatMap((x) => (x.id === d.id ? x.rows.map((r) => r.id) : [])));
  for (const rowId of [...rows.keys()]) if (!ids.has(rowId)) rows.delete(rowId);
}
/** Im Host des Moduls eingehängt: räumt auf, wenn sich das Dossier ändert oder ein anderes geöffnet wird. */
export function DraftsHost() {
  const d = dossierStore.use();
  const last = useRef(null);
  useEffect(() => {
    if (last.current && last.current.id !== (d && d.id)) prune(last.current);
    if (d) prune(d);
    last.current = d;
  }, [d]);
  return null;
}
function hasDrafts() {
  if ([...imports.values()].some((x) => x.st.step !== 'file')) return true;
  const d = dossierStore.get();
  return [...positions].some(([id, rows]) => (d && d.id === id
    ? d.rows.some((r) => rows.has(r.id) && positionDraft(d, r.id).dirty)
    : [...rows.values()].some((x) => Object.keys(x).length > 0)));
}
window.addEventListener('beforeunload', (e) => { if (hasDrafts()) { e.preventDefault(); e.returnValue = ''; } });
