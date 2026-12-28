// «Link kopieren» und «Zitat kopieren» (Lesen, Chronologie, Vergleich). Aufbau von Link und Zitat: lib/share.js.
import { html } from 'htm/preact';
import { Icon } from './common.js';
import { toast, toastStore } from '../app.js';
import { t, uiLang } from '../lib/i18n.js';
import { cite } from '../lib/cite.js';
import { escapeHtml } from '../lib/format.js';
import { shareUrl, quote } from '../lib/share.js';
import { isEmbeddedStage } from '../uploads.js';

let last = null; // vorherige Meldung ersetzen, damit sich nach mehrmaligem Kopieren keine stapeln
function say(text, kind, ms) {
  if (last) toastStore.set((l) => l.filter((x) => x.id !== last));
  last = toast(text, kind, ms);
}

/** Zwischenablage; Testzugang wie beim Kopieren von Karten (window.__sgkLastClip). */
async function copy(h, text, done) {
  try {
    window.__sgkLastClip = { html: h, text };
    const ex = await import('../export.js');
    await ex.copyFormatted(h, text);
    say(done, 'success', 4000);
  } catch (e) {
    console.error(e);
    say(e.message || String(e), 'error');
  }
}

/** Grund, weshalb andere die Ansicht nicht öffnen können (Textschlüssel), oder null. */
function localOnly(data, stages, langs) {
  if (data.wk && data.wk.personal) return 'share.personal';
  if (data.preview) return 'share.preview';
  return stages.some((s) => s && langs.some((l) => !isEmbeddedStage(data.workId, s, l))) ? 'share.uploaded' : null;
}

/**
 * Schaltfläche «Link kopieren». pin: ausgeschriebene Werte der Ansicht (Stand s, Stichtag d oder Stände a und b).
 * Text der Zwischenablage ist die Adresse; formatiert (Word, Outlook) trägt der Link die Fundstelle als Text.
 */
export function ShareLink({ data, view, route, unit, k, pin = {}, small }) {
  const onClick = () => {
    const st = { ...route, w: data.workId, u: unit, k: k || null, ...pin };
    const langs = view === 'vergleich' && st.cm === 'sprache' ? [st.l, st.l2] : [st.l];
    const why = localOnly(data, view === 'vergleich' ? [st.a, st.b] : [st.s], langs);
    if (why) { say(t(why), 'warning', 9000); return; }
    const url = shareUrl(view, st, uiLang());
    const label = cite(data.unitMeta(unit), k && k !== '*' ? k : null, uiLang(), data.abbr);
    copy(`<a href="${escapeHtml(url)}">${escapeHtml(label)}</a>`, url, t('share.linkDone', { cite: label }));
  };
  return html`<button type="button" class=${'btn btn-ghost btn-share' + (small ? ' btn-sm' : '')} title=${t('share.linkTip')} onClick=${onClick}><${Icon} name="link" />${t('share.link')}</button>`;
}

/** Schaltfläche «Zitat kopieren»: Wortlaut der gezeigten Fassung mit Fundstelle und Stand. stand: Text zum Stand. */
export function QuoteButton({ data, version, unit, k, stand, small }) {
  const onClick = () => {
    const label = cite(data.unitMeta(unit), k, uiLang(), data.abbr);
    const q = quote(version, k, `${label}, ${stand}`, uiLang());
    copy(q.html, q.text, t('share.quoteDone', { cite: label }));
  };
  return html`<button type="button" class=${'btn btn-ghost btn-quote' + (small ? ' btn-sm' : '')} title=${t('share.quoteTip')} onClick=${onClick}><${Icon} name="copy" />${t('share.quote')}</button>`;
}
