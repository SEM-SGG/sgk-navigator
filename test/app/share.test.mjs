// Link und Zitat (src/app/lib/share.js): Adresse in der Online-Leseversion, Wortlaut mit Fundstelle.
// Aufruf: node --test test/app/share.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { PROJECT } from '../../src/app/config/update-source.js';

// state.js liest beim Laden Adresse und Speicher des Browsers
globalThis.window ||= { addEventListener() {}, location: { hash: '' } };
globalThis.location ||= globalThis.window.location;
globalThis.localStorage ||= { getItem: () => null, setItem() {} };
const { shareUrl, blocksOf, canQuote, quote } = await import('../../src/app/lib/share.js');

const params = (u) => Object.fromEntries(new URLSearchParams(u.split('?')[1]));

test('Link: Online-Leseversion, Stand ausgeschrieben, ohne Suche, Filter und Vorschau', () => {
  const u = shareUrl('lesen', { w: 'ees', u: 'art_14', k: 'p1', s: 's02', l: 'fr', m: 'stand', q: 'geheimer Suchbegriff', f: 'x', pv: 'dossier-1' }, 'de');
  assert.ok(u.startsWith(PROJECT.online + '#/lesen?'), u);
  assert.deepEqual(params(u), { w: 'ees', u: 'art_14', k: 'p1', s: 's02', l: 'fr', ui: 'de' });
});

test('Link: alles hinter «#», damit der Server die Stelle nicht erfährt', () => {
  const u = new URL(shareUrl('vergleich', { w: 'sgk', u: 'art_8', a: 's05', b: 's06' }, 'fr'));
  assert.equal(u.search, '');
  assert.deepEqual(params(u.hash), { u: 'art_8', a: 's05', b: 's06', ui: 'fr' });
});

test('Zitat: Wortlaut mit Unterpunkten und Fundstelle, ohne eigene Gliederungsnummer, HTML maskiert', () => {
  const v = { blocks: [
    { k: 'p1', ty: 'p', l: '1.', t: 'Einleitung &amp; <b>Satz</b>:' }, { k: 'p1.a', ty: 'p', l: 'a)', t: 'erstens;' },
    { k: 'p1.t1', ty: 'table', t: '<table></table>' }, { k: 'p1.i1', ty: 'img', t: '' }, { k: 'p10', ty: 'p', l: '10.', t: 'anderer Absatz' },
  ] };
  assert.equal(blocksOf(v, 'p1').length, 4);
  const q = quote(v, 'p1', 'Art. 1 <SGK>', 'de');
  assert.equal(q.text, '«Einleitung & Satz:\na) erstens;\n[…]» (Art. 1 <SGK>)');
  assert.ok(q.html.includes('(Art. 1 &lt;SGK&gt;)') && !q.html.includes('10.'), q.html);
  assert.match(quote(v, 'p1', 'x', 'fr').text, /^«[\s\u00a0\u202f]/);
  assert.equal(canQuote(v, 'p1'), true);
  assert.equal(canQuote(v, 'p1.t1'), false);
  assert.equal(canQuote(v, 'fehlt'), false);
});

test('Online-Leseversion: liegt auf der Download-Seite', () => {
  assert.equal(PROJECT.online, PROJECT.page + 'online.html');
});
