import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { buildPackage, packageReport } from '../../scripts/erlasspaket.mjs';

function output(t) {
  const root = mkdtempSync(join(tmpdir(), 'sgk-paket-test-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  return join(root, 'paket');
}

const base = '32030R0001';
const cons = '02030R0001-20310101';
const oj = `<html><body><p class="oj-doc-ti">VERORDNUNG (EU) 2030/1</p>
  <p class="oj-hd-lg">DE</p><p class="oj-hd-date">1.1.2030</p>
  <div id="enc_1"><p class="oj-ti-art">Artikel 1</p><p class="oj-normal">Beispiel.</p></div></body></html>`;
const later = `<html><body><p class="reference">02030R0001 — DE — 01.01.2031 — 001.000</p>
  <p class="title-article-norm">Artikel 1</p><p class="norm">Neuer Text.</p></body></html>`;

function fetch(dir, id, lang) {
  if (lang === 'en') return { status: 'fehlt' };
  const file = join(dir, 'quelle.html');
  writeFileSync(file, id === base ? oj : later);
  return { status: 'geladen', file, src: 'eur-lex' };
}

test('Erlasspaket enthält die Originaldateien und dokumentiert fehlende oder falsch zugeordnete Sprachen', t => {
  const out = output(t);
  const m = buildPackage(' 32030r0001 ', 'DE,fr, en,de', out, { list: () => [cons, cons], fetch });
  assert.deepEqual(m.languages, ['de', 'fr', 'en']);
  assert.deepEqual(m.sources.map(s => [s.celex, s.lang]), [[base, 'de'], [cons, 'de']]);
  assert.deepEqual(m.missing.map(s => [s.celex, s.lang]), [[base, 'fr'], [base, 'en'], [cons, 'fr'], [cons, 'en']]);
  assert.deepEqual(readdirSync(out).sort(), [cons + '_DE.html', base + '_DE.html', 'manifest.json']);
  assert.deepEqual(JSON.parse(readFileSync(join(out, 'manifest.json'), 'utf8')), m);
  for (const source of m.sources) {
    assert.equal(readFileSync(join(out, source.file), 'utf8'), source.celex === base ? oj : later);
    assert.ok(source.check.srcTokens > 0);
    assert.equal(source.check.missing, 0);
    assert.equal(source.check.extra, 0);
  }
});

test('Erlasspaket lehnt unerwartete Eingaben und fremde Fassungen vor dem Download ab', t => {
  const out = output(t);
  const options = { list: () => assert.fail('unerwartete Abfrage') };
  for (const id of ['32030L0001', '../32030R0001', cons, '32030R0001\nfoo']) {
    assert.throws(() => buildPackage(id, 'de', out, options), /CELEX/);
  }
  for (const langs of ['', 'de,', 'de,es', 'fr/../de']) {
    assert.throws(() => buildPackage(base, langs, out, options), /Sprachen/);
  }
  for (const id of ['02030R0002-20310101', '02030R0001-../../x']) {
    assert.throws(() => buildPackage(base, 'de', out, { list: () => [id] }), /Unerwartete CELEX/);
  }
});

test('Erlasspaket verlangt eine lesbare Amtsblattfassung und überschreibt keine vorhandene Ausgabe', t => {
  const out = output(t);
  assert.throws(() => buildPackage(base, 'en', out, { list: () => [cons], fetch }), /Keine lesbare Amtsblattfassung/);
  assert.deepEqual(readdirSync(out), []);
  assert.throws(() => buildPackage(base, 'de', out, { list: () => [], fetch }), { code: 'EEXIST' });
});

test('Bericht: Eine Datei mit Bild gilt nicht als Abweichung im Wortlaut', t => {
  const image = '<p class="oj-normal"><img alt="" src="data:image/png;base64,iVBORw0KGgo="/></p>';
  const withImage = (dir, id) => {
    const file = join(dir, 'quelle.html');
    writeFileSync(file, id === base ? oj.replace('</div>', image + '</div>') : later);
    return { status: 'geladen', file, src: 'eur-lex' };
  };
  const m = buildPackage(base, 'de', output(t), { list: () => [cons], fetch: withImage });
  assert.deepEqual(m.sources.map(s => s.check.images), [true, false]);
  const [text, images] = packageReport(m).split('### Bilder');
  assert.match(text, /2 HTML-Dateien/);
  assert.match(text, /### Wortlaut\n\nKeine Abweichungen/);
  assert.doesNotMatch(text, /Fehlende Fassungen/);
  assert.match(images, new RegExp(`- ${base}: DE\n`));
  assert.doesNotMatch(images, new RegExp(cons));
});

test('Bericht: Ein bloss verlinktes Bild zählt wie ein eingebettetes', t => {
  const linked = '<p class="norm"><img alt="" src="./../../../../resource.html?uri=celex:beispiel.tif.jpg"/></p>';
  const withLink = (dir, id) => {
    const file = join(dir, 'quelle.html');
    writeFileSync(file, id === base ? oj : later.replace('</body>', linked + '</body>'));
    return { status: 'geladen', file, src: 'eur-lex' };
  };
  const m = buildPackage(base, 'de', output(t), { list: () => [cons], fetch: withLink });
  assert.deepEqual(m.sources.map(s => s.check.images), [false, true]);
  assert.match(packageReport(m), new RegExp(`### Bilder\\n[^]*- ${cons}: DE\\n`));
});

test('Bericht: Abweichungen, Bilder und fehlende Fassungen stehen getrennt', () => {
  const source = (celex, lang, check) => ({ celex, lang, check: { srcTokens: 9, missing: 0, extra: 0, images: false, ...check } });
  const report = packageReport({
    celex: base,
    sources: [source(base, 'de', { images: true }), source(base, 'fr', { images: true }), source(cons, 'de', { missing: 2, extra: 1 }), source(cons, 'fr')],
    missing: [{ celex: cons, lang: 'en', reason: 'nicht ladbar' }],
  });
  const [, gaps, text, images] = report.split('### ');
  assert.match(gaps, new RegExp(`^Fehlende Fassungen\n\n- Fehlt im Paket: ${cons} EN\\.\n`));
  assert.match(text, /^Wortlaut\n/);
  assert.match(text, new RegExp(`- ${cons} DE: fehlende Wörter 2, zusätzliche Wörter 1\\.`));
  assert.doesNotMatch(text, new RegExp(`Keine Abweichungen|${base}|${cons} FR`));
  assert.match(images, new RegExp(`^Bilder\n[^]*- ${base}: DE, FR\n$`));
  assert.doesNotMatch(images, new RegExp(cons));

  const clean = packageReport({ celex: base, sources: [source(base, 'de')], missing: [] });
  assert.match(clean, /enthält 1 HTML-Datei\./);
  assert.match(clean, /Keine Abweichungen/);
  assert.doesNotMatch(clean, /### Bilder|### Fehlende/);
});
