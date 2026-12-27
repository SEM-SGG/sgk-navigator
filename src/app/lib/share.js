// Link und Zitat zu einer Bestimmung. Reine Funktionen (Test: test/app/share.test.mjs), Bedienelemente in ui/share.js.
// Der Link führt zur Online-Leseversion (PROJECT.online): Eine Adresse file://… funktioniert nur auf dem eigenen Rechner.
import { DEFAULTS } from '../state.js';
import { PROJECT } from '../config/update-source.js';
import { escapeHtml, plain } from './format.js';
import { safeInline } from './sanitize.js';

/** Felder je Ansicht, die ein Link mitgibt. Suche, Filter und Vorschau bleiben weg. */
const FIELDS = {
  lesen: ['w', 'u', 'k', 's', 'l', 'm', 'd', 'red'],
  chronik: ['w', 'u', 'k', 'l'],
  vergleich: ['w', 'u', 'k', 'a', 'b', 'l', 'cm', 'l2', 'lay', 'sc'],
};

/**
 * Adresse einer Ansicht in der Online-Leseversion. state: Routenwerte mit ausgeschriebenem Stand (s bzw. a und b), damit
 * der Link nach einer neuen Fassung denselben Wortlaut zeigt.
 */
export function shareUrl(view, state, ui) {
  const p = new URLSearchParams();
  for (const k of FIELDS[view]) if (state[k] != null && state[k] !== '' && state[k] !== DEFAULTS[k]) p.set(k, state[k]);
  p.set('ui', ui);
  return `${PROJECT.online}#/${view}?${p}`;
}

/** Bestimmung mit allen untergeordneten Blöcken, in der Reihenfolge des Texts. */
export const blocksOf = (version, key) => ((version && version.blocks) || []).filter((b) => b.k === key || b.k.startsWith(key + '.'));

const isText = (b) => b.ty !== 'img' && b.ty !== 'table';
/** Zitierbar ist eine Bestimmung mit Text (keine Abbildung, keine Tabelle). */
export const canQuote = (version, key) => { const b = blocksOf(version, key)[0]; return !!b && isText(b) && !!plain(b.t || ''); };

/**
 * Wortlaut einer Bestimmung in Anführungszeichen mit Fundstelle: { text, html }. Abbildungen und Tabellen darin stehen
 * als «[…]»; die Gliederungsnummer der Bestimmung selbst entfällt, sie steht in der Fundstelle. source: Fundstelle und Stand, bereits in der Oberflächensprache.
 */
export function quote(version, key, source, ui = 'de') {
  const [open, close] = ui === 'fr' ? ['« ', ' »'] : ['«', '»'];
  const blocks = blocksOf(version, key);
  const line = (b, i, body) => (!isText(b) ? '[…]' : `${b.l && i ? b.l + ' ' : ''}${body}`);
  const text = blocks.map((b, i) => line(b, i, plain(b.t || '')));
  const html = blocks.map((b, i) => line({ ...b, l: escapeHtml(b.l || '') }, i, safeInline(b.t || '')));
  const drop = (l) => l.filter((x, i) => x !== '[…]' || l[i - 1] !== '[…]');
  return {
    text: `${open}${drop(text).join('\n')}${close} (${source})`,
    html: `<p>${open}${drop(html).join('<br>')}${close} (${escapeHtml(source)})</p>`,
  };
}
