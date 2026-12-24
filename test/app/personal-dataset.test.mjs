// Synthetische EUR-Lex-Strukturen ohne amtlichen Wortlaut.
import './equiv/env.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildPersonalDataset } from '../../src/app/lib/personal-dataset.js';
const { Data } = await import('../../src/app/data.js');
const { defaultPair } = await import('../../src/app/modules/sgk/compareview.js');
const { currentStage, readMode } = await import('../../src/app/modules/sgk/read.js');

const base = (lang = 'de', body = '') => ({ html: `<html><body>
  <p class="oj-hd-lg">${lang.toUpperCase()}</p><p class="oj-hd-date">1.2.2009</p>
  <p class="oj-doc-ti">VERORDNUNG (EG) Nr. 900/2009</p>
  <div id="rct_1"><table><tr><td>(1)</td><td><p>Testgrund</p></td></tr></table></div>
  <div id="enc_1"><p class="oj-ti-art">Artikel 1</p><p class="oj-normal">Erste Version</p>${body}</div>
</body></html>` });
const consolidated = (date, lang = 'de', text = 'Geänderte Version') => ({ html: `<html><body>
  <p class="reference">02009R0900 — ${lang.toUpperCase()} — ${date} — 001.001</p>
  <p class="title-doc-first">VERORDNUNG (EG) Nr. 900/2009</p>
  <table><tr><td><p class="arrow"><a title="32010R0042">►M1</a></p></td><td>Änderung</td></tr></table>
  <div class="eli-subdivision"><p class="title-article-norm">Artikel 1</p>
  <p class="modref"><a title="32010R0042: REPLACED">▼M1</a></p>
  <p class="norm">${text}</p></div></body></html>` });

test('Persönliche Bibliothek ordnet Stände, Sprachfassungen, Erwägungsgründe und Marker zu', () => {
  const b = buildPersonalDataset([consolidated('04.05.2010', 'fr'), base(), base('fr'), consolidated('04.05.2010')]);
  const d = new Data(b);
  assert.equal(d.workId, 'eu32009R0900');
  assert.equal(d.full, false);
  assert.equal(d.work.number, '900/2009');
  assert.deepEqual(b.warnings, []);
  assert.deepEqual(d.stages.map((s) => s.id), ['s00', 's20100504']);
  assert.deepEqual(d.langs, ['de', 'fr']);
  assert.equal(d.version('rct', 'de', d.latest.id).blocks[0].t, 'Testgrund');
  assert.equal(d.version('art_1', 'fr', 's00').blocks[0].t, 'Erste Version');
  assert.equal(d.version('art_1', 'de', d.latest.id).blocks[0].o, '32010R0042');
  assert.deepEqual(d.stageActs(d.latest.id), ['32010R0042']);
  assert.equal(d.act('32010R0042').changes[0].unit, 'art_1');
  assert.equal(d.status('32010R0042').kind, 'unknown');
  assert.equal(d.act('32010R0042').published, null);
  assert.equal(d.act('32009R0900').published, '2009-02-01');
  assert.deepEqual(b.sources[0], { ...consolidated('04.05.2010', 'fr'), celex: '02009R0900-20100504', lang: 'fr' });
});

test('Ergänzen behält die gespeicherte Quelle und die ID des Stands bei', () => {
  const b = buildPersonalDataset([consolidated('02.01.2014')]);
  assert.deepEqual(b.warnings, ['base']);
  const more = buildPersonalDataset([...b.sources, consolidated('02.01.2014', 'de', 'Abweichender Text'), base(), consolidated('03.02.2012', 'fr')], { merge: true });
  const d = new Data(more);
  assert.deepEqual(more.warnings, ['languages']);
  assert.equal(more.sources.length, 3);
  assert.equal(d.latest.id, b.dataset.stages[0].id);
  assert.equal(d.version('art_1', 'de', d.latest.id).blocks[0].t, 'Geänderte Version');
  assert.equal(d.version('art_1', 'de', 's20120203'), null);
  assert.equal(d.version('art_1', 'fr', d.latest.id), null);
  assert.equal(currentStage(d, { l: 'fr' }), 's20120203');
  assert.equal(readMode(d, { m: 'vorschau' }), 'stand');
  assert.deepEqual(defaultPair(d, 'art_1', 'de'), { a: 's00', b: d.latest.id });
  assert.deepEqual(defaultPair(d, 'art_1', 'fr'), { a: 's20120203', b: 's20120203' });
});

test('Eingebettete und bloss verlinkte Bilder ergeben den Hinweis auf Bilder, auch in Tabellen', () => {
  const linked = '<img alt="" src="./../../../../resource.html?uri=celex:beispiel.tif.jpg"/>';
  for (const body of [
    '<p class="oj-normal"><img alt="" src="data:image/png;base64,iVBORw0KGgo="/></p>',
    `<p class="oj-normal">${linked}</p>`,
    `<table><tr><td><p>Zelle</p></td><td><p>${linked}</p></td></tr></table>`,
    `<table><tr><td><p>Zelle</p></td><td>${linked}</td></tr></table>`,
    `<table><tr><td><p>Zelle</p></td><td><p>Text</p>${linked}</td></tr></table>`,
  ]) assert.deepEqual(buildPersonalDataset([base('de', body)]).warnings, ['images'], body);
  assert.deepEqual(buildPersonalDataset([base()]).warnings, []);
});

test('Unpassende, unlesbare, doppelte und widersprüchliche Dateien stoppen den Import', () => {
  const c = consolidated('04.05.2010');
  for (const [source, code] of [
    [base(), 'duplicate'], [base('it'), 'language'], [{ html: '<p>Fehler</p>' }, 'invalid'],
    [{ html: c.html.replace('02009R0900', '02009R0901') }, 'mixed'],
    [{ html: c.html.replace('02009R0900', '02009L0900') }, 'unsupported'],
    [consolidated('31.02.2010'), 'date'], [{ ...c, lang: 'fr' }, 'mismatch'], [{ ...c, celex: '32009R0900' }, 'mismatch'],
    [base('fr', '<p class="oj-ti-art">Artikel 1</p><p>Gleiche Nummer</p>'), 'coverage'],
    [base('fr', '<aside>Ein Teil des Artikels fehlt in der Ausgabe.</aside>'), 'coverage'],
  ]) assert.throws(() => buildPersonalDataset([base(), source]), { code, index: 1 });
});
