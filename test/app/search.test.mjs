// Suche (src/app/lib/search.js, stem.js): Fundstellen, Wortformen, mehrere Begriffe, Rechtsakt in der Eingabe.
// Aufruf: node --test test/app/search.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { festerStand, STAND } from '../fester-stand.mjs';
import { parseRef, parseTerms, resolvePath, search, searchText, splitWork } from '../../src/app/lib/search.js';
import { stem } from '../../src/app/lib/stem.js';
import { cite, citeShort, parseKey } from '../../src/app/lib/cite.js';

// Datenschicht mit esbuild bündeln: Sie verwendet das virtuelle Modul sgk-core/model.
const ROOT = new URL('../../', import.meta.url).pathname;
const plugin = { name: 'sgk-core', setup(b) { b.onResolve({ filter: /^sgk-core\/(model|parser)$/ }, (a) => ({ path: join(ROOT, 'src/core', a.path.endsWith('model') ? 'model.js' : 'parser.js') })); } };
const bundle = await build({ entryPoints: [join(ROOT, 'src/app/data.js')], bundle: true, write: false, format: 'esm', platform: 'node', plugins: [plugin], logLevel: 'error' });
const file = join(mkdtempSync(join(tmpdir(), 'sgk-suche-')), 'data.mjs');
writeFileSync(file, bundle.outputFiles[0].text);
const { Data } = await import(pathToFileURL(file).href);

const read = (f) => JSON.parse(readFileSync(new URL('../../' + f, import.meta.url)));
const works = read('data/works/index.json');
const datas = {};
for (const w of works) {
  const ds = festerStand(w.id, read(w.id === 'sgk' ? 'data/dataset.json' : 'data/works/' + w.dataset));
  datas[w.id] = new Data({ dataset: ds, acts: read(w.id === 'sgk' ? 'data/acts.json' : 'data/works/' + w.acts), work: w });
}
const LANGS = ['de', 'fr', 'en'];
const find = (q, lang = 'de', w = 'sgk') => search(datas[w], q, lang, STAND[w]);
const one = (q, lang, w) => { const r = find(q, lang, w); assert.equal(r.refs.length, 1, q); return `${r.refs[0].unit}#${r.refs[0].key}${r.refs[0].exact ? '' : '~'}`; };

test('Fundstelle: übliche Schreibweisen führen zur selben Bestimmung', () => {
  for (const q of ['Art. 6 Abs. 1 Bst. b', 'art 6 abs 1 bst b', 'Artikel 6 Absatz 1 Buchstabe b)', '6 Abs. 1 lit. b', '6(1)(b)', 'Art. 6(1)(b)', 'Article 6(1)(b)', 'art. 6, par. 1, point b)', 'Article 6, paragraph 1, point (b)']) {
    assert.equal(one(q), 'art_6#p1.b', q);
  }
  assert.equal(one('Art. 8 Abs. 3 Bst. a Ziff. i'), 'art_8#p3.a.i');
  assert.equal(one('8 quinquies'), 'art_8d#null');
  assert.equal(one('Erw. 7', 'de', 'ees'), 'rct#r7');
});

test('Fundstelle: jedes Zitat des Navigators lässt sich in die Suche einfügen (DE, FR, EN, alle Rechtsakte)', () => {
  let n = 0;
  for (const w of works) for (const lang of LANGS) {
    const d = datas[w.id];
    for (const id of d.unitOrder) {
      const meta = d.unitMeta(id), v = d.version(id, lang, STAND[w.id]);
      if (!v || v.repealed || meta.type === 'recitals') continue;
      for (const b of v.blocks) {
        const text = cite(meta, b.k, lang, d.abbr);
        if (parseKey(b.k).some((g) => g.type === 'raw')) continue; // Zusatz wie «p2-a» (VIS): das Zitat lässt ihn weg
        if (text === cite(meta, null, lang, d.abbr)) continue; // Zwischentitel: das Zitat nennt nur die Einheit
        const s = splitWork(text, works);
        assert.equal(s.work, w.id, text);
        const ref = parseRef(s.q);
        assert.ok(ref, text);
        const r = resolvePath(v.blocks, ref.path);
        assert.ok(r.exact, text);
        assert.equal(citeShort(meta, r.key, lang), citeShort(meta, b.k, lang), `${text}: ${b.k} → ${r.key}`);
        n++;
      }
    }
  }
  assert.ok(n > 5000, String(n));
});

test('Fundstelle: fehlende Stelle führt zur nächsthöheren und gilt als ungenau', () => {
  assert.equal(one('Art. 6 Abs. 1 Bst. z'), 'art_6#p1~');
  assert.equal(one('Art. 6 Abs. 99'), 'art_6#null~');
  assert.equal(find('Art. 999').refs.length, 0);
  assert.equal(one('Anhang Ziff. 3', 'de', 'vis'), 'anx#n3');
});

test('Fundstelle: Text und Zahlen gelten nicht als Verweis', () => {
  for (const q of ['Reisegenehmigung', '90 Tage', '2016/399', 'Artikel', 'Art. 6 und Visum']) assert.equal(parseRef(q), null, q);
});

test('Rechtsakt in der Eingabe', () => {
  assert.deepEqual(splitWork('Art. 14 EES-VO', works), { q: 'art. 14', work: 'ees' });
  assert.equal(splitWork('Art. 14 EES', works).work, 'ees');
  assert.equal(splitWork('art. 6, par. 1, CFS', works).work, 'sgk');
  assert.equal(splitWork('Art. 9 der 767/2008', works).work, 'vis');
  // ohne Fundstelle davor bleibt die Eingabe Volltext
  assert.deepEqual(splitWork('Inbetriebnahme EES', works), { q: 'Inbetriebnahme EES', work: null });
  assert.equal(splitWork('EES', works).work, null);
});

test('Wortstämme: gebeugte Formen treffen sich, verschiedene Wörter nicht', () => {
  const same = { de: ['biometrische biometrischen biometrischer', 'System Systeme Systemen Systems', 'Ausweis Ausweise Ausweises', 'Person Personen', 'Kontrolle Kontrollen', 'Behorde Behorden', 'Visum Visa'], fr: ['frontiere frontieres', 'national nationale nationaux nationales', 'biometrique biometriques'], en: ['authority authorities', 'check checks', 'refuse refused refuses', 'process processing processes'] };
  for (const [l, groups] of Object.entries(same)) for (const g of groups) assert.equal(new Set(g.toLowerCase().split(' ').map((w) => stem(w, l))).size, 1, g);
  assert.notEqual(stem('daten', 'de'), stem('datum', 'de'));
});

test('Volltext: Wortformen, mehrere Begriffe, feste Wortfolge', () => {
  const n = (q, l = 'de', w = 'sgk') => searchText(datas[w], q, l, STAND[w]).total;
  assert.ok(n('biometrische Daten') > 0);
  assert.equal(n('biometrische Daten'), n('biometrischen Daten'));
  // Reihenfolge und Abstand der Begriffe sind frei; alle müssen im selben Absatz stehen
  assert.ok(n('Reisedokument gültig') > 0);
  assert.equal(n('Reisedokument gültig'), n('gültig Reisedokument'));
  for (const q of ['Reisedokument gültig', 'gültiges Reisedokument', 'gültige Reisedokumente']) {
    assert.ok(searchText(datas.sgk, q, 'de', STAND.sgk).hits.some((h) => h.unit === 'art_6' && h.key === 'p1.a'), q);
  }
  assert.ok(n('"gültigen Reisedokuments"') > 0);
  assert.ok(n('"gültigen Reisedokuments"') < n('gültigen Reisedokuments'));
  assert.equal(n('"Reisedokument gültig"'), 0);
  assert.ok(n('Reisedokument in der gültig') > 0, 'Funktionswörter zählen nicht');
  assert.equal(n("l'entrée", 'fr'), n('entrée', 'fr'));
  assert.ok(n('authority', 'en') >= n('authorities', 'en'));
  assert.equal(n('xyzzy'), 0);
  assert.equal(n(''), 0);
});

test('Ausschnitt: Treffer markiert, Text maskiert, mehrere Begriffe sichtbar', () => {
  const data = { searchIndex: () => idx };
  const idx = [{ unit: 'u', key: 'p1', text: 'a < b biometrische angaben ' + 'x '.repeat(200) + 'gultige daten', raw: 'A < B Biometrische Angaben ' + 'x '.repeat(200) + 'gültige Daten' }];
  const h = searchText(data, 'biometrischen Daten', 'de', 's').hits[0].html;
  assert.match(h, /^A &lt; B <mark>Biometrische<\/mark> Angaben/);
  assert.match(h, / … .*<mark>Daten<\/mark>$/);
});

test('Begriffe: Anführungszeichen, Zahlen, Funktionswörter', () => {
  assert.deepEqual(parseTerms('«Zurück ins  Land» 90', 'de'), [{ kind: 'phrase', v: 'zuruck ins land' }, { kind: 'exact', v: '90' }]);
  assert.deepEqual(parseTerms('der', 'de').map((x) => x.v), ['der']);
  assert.deepEqual(parseTerms('2016/399', 'de'), [{ kind: 'phrase', v: '2016/399' }]);
});
