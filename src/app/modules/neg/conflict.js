// Meldung unter der Dossierleiste: Ein anderes Fenster hat dieses Dossier geändert oder gelöscht, der hiesige Stand ist nicht gespeichert.
// Die Person entscheidet: zusammenführen (merge.js, Konflikte einzeln), neu laden, wieder speichern oder verwerfen. Erkennung: store.js.
import { html } from 'htm/preact';
import { t } from '../../lib/i18n.js';
import { go } from '../../state.js';
import { Icon } from '../../ui/common.js';
import { toast } from '../../app.js';
import { saveStore, dossierStore, readOther, takeOther, keepDeleted, dropLocal } from './store.js';
import { dropDrafts } from './drafts.js';
import { mergeStore } from './merge.js';
import { confirmDialog } from './ui.js';

export function ConflictBar({ route }) {
  const s = saveStore.use();
  const d = dossierStore.use();
  if (s.state !== 'conflict' || !d || route.ds !== d.id || route.view === 'dossiers' || route.view === 'n-anleitung') return null;
  const deleted = s.kind === 'deleted';
  // Ist das Dossier inzwischen gelöscht, wechselt readOther/takeOther die Meldung; ein Lesefehler lässt sie stehen
  const guard = (fn) => () => fn().catch(() => toast(t('neg.conflict.readFailed'), 'error'));
  const merge = guard(async () => {
    const other = await readOther(d.id);
    if (!other) return;
    mergeStore.set({
      dossierId: d.id, choice: {}, texts: {}, win: other.theirs, theirs: other.theirs, theirsName: t('neg.conflict.theirs'),
      base: other.base, baseName: t('neg.conflict.base'),
    });
    go({ view: 'zusammenfuehren', r: null });
  });
  const reload = guard(async () => {
    if (!(await confirmDialog({ title: t('neg.conflict.reload'), text: t('neg.conflict.reloadText'), ok: t('neg.conflict.reloadOk'), danger: true }))) return;
    if (await takeOther(d.id)) mergeStore.set(null);
  });
  const drop = guard(async () => {
    if (!(await confirmDialog({ title: t('neg.conflict.drop'), text: t('neg.conflict.dropText'), ok: t('neg.conflict.drop'), danger: true }))) return;
    await dropLocal(d.id);
    dropDrafts(d.id);
    go({ view: 'dossiers', ds: null, r: null });
  });
  return html`<div class="notice notice-warning nconflict" id="nconflict" role="note"><${Icon} name="warning" />
    <div><strong>${t(deleted ? 'neg.conflict.deletedTitle' : 'neg.conflict.title')}</strong> ${t(deleted ? 'neg.conflict.deletedText' : 'neg.conflict.text')}</div>
    <div class="neg-actions">${deleted ? html`
      <button type="button" class="btn btn-primary btn-sm" id="nconflict-keep" onClick=${() => keepDeleted(d.id)}><${Icon} name="save" />${t('neg.conflict.keep')}</button>
      <button type="button" class="btn btn-tertiary btn-sm" id="nconflict-drop" onClick=${drop}><${Icon} name="trash" />${t('neg.conflict.drop')}</button>` : html`
      <button type="button" class="btn btn-primary btn-sm" id="nconflict-merge" onClick=${merge}><${Icon} name="merge" />${t('neg.conflict.merge')}</button>
      <button type="button" class="btn btn-tertiary btn-sm" id="nconflict-reload" onClick=${reload}><${Icon} name="refresh" />${t('neg.conflict.reload')}</button>`}</div>
  </div>`;
}
