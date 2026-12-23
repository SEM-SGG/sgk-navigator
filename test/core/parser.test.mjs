import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DOMParser } from '../../scripts/lib-dom.mjs';
import { parseEurLex, classifyLabel, sourceText } from '../../src/core/parser.js';
import { existsSync } from 'node:fs';
import { parseRaw, LANGS, rawPath } from '../../scripts/build-data.mjs';

// Tests mit den Quelldateien in raw/ (Datenpflege, nicht im Repo); ohne raw/ übersprungen.
const needRaw = (...celex) => ({ skip: !celex.every((c) => LANGS.every((l) => existsSync(rawPath(c, l)))) && 'raw/ fehlt (Datenpflege, siehe MAINTAINING.md)' });

test('classifyLabel', () => {
  assert.equal(classifyLabel('(3)').seg, 'n3');
  assert.equal(classifyLabel('b bis)').seg, 'ba');
  assert.equal(classifyLabel('iiia)').fam, 'R');
  assert.equal(classifyLabel('—').fam, 'D');
  assert.equal(classifyLabel('1.1.2.').seg, 'n1.n1.n2');
});

test('ABl.-Fassung: Struktur Art. 8 und Anzahl Einheiten', needRaw('32016R0399'), () => {
  for (const lang of LANGS) {
    const p = parseRaw('32016R0399', lang);
    assert.equal(p.kind, 'oj');
    assert.equal(p.units.filter((u) => u.type === 'article').length, 45, lang);
    assert.equal(p.units.filter((u) => u.type === 'annex').length, 10, lang);
    const keys = p.units.find((u) => u.id === 'art_8').blocks.map((b) => b.k);
    for (const k of ['p1', 'p1.s2', 'p2.s4', 'p3.a.i', 'p3.a.vi', 'p3.c.s3', 'p3.h.iii', 'p3.i', 'p8']) assert.ok(keys.includes(k), `${lang} ${k}`);
  }
});

test('Marker: Herkunft ueber CELEX, nicht ueber M-Nummer', needRaw('02016R0399-20240710'), () => {
  const a = parseRaw('02016R0399-20240710', 'de');
  const b = parseRaw('02016R0399-20251012', 'de');
  const m817a = a.modifiers.find((m) => m.celex === '32019R0817').marker;
  const m817b = b.modifiers.find((m) => m.celex === '32019R0817').marker;
  assert.notEqual(m817a, m817b, 'M-Nummern unterscheiden sich zwischen den Fassungen');
  for (const p of [a, b]) assert.equal(p.units.find((u) => u.id === 'art_8').blocks.find((x) => x.k === 'p4a').o, '32019R0817');
});

test('Inline-HTML: keine Marker, keine Links, nur erlaubte Tags', needRaw('02016R0399-20240710'), () => {
  const p = parseRaw('02016R0399-20240710', 'fr');
  for (const u of p.units) for (const b of u.blocks) {
    if (b.ty === 'table') continue;
    assert.ok(!/[▼►◄]/.test(b.t), `${u.id} ${b.k} Marker im Text`);
    const tags = (b.t.match(/<\/?([a-z0-9]+)/g) || []).map((x) => x.replace(/[<\/]/g, ''));
    for (const t of tags) assert.ok(['i', 'b', 'sup', 'sub', 'br'].includes(t), `${u.id} ${b.k} Tag ${t}`);
  }
});

test('Minimal-HTML im neuen konsolidierten Format', () => {
  const html = `<html><body><p class="reference">02016R0399 — DE — 01.01.2030 — 099.001</p>
  <div class="eli-subdivision" id="art_9"><p class="title-article-norm">Artikel 9</p><div class="eli-title"><p class="stitle-article-norm">Test</p></div>
  <p class="modref"><a title="32099R0001: REPLACED" href="x">▼M9</a></p>
  <div class="norm"><span class="no-parag">(1)  </span><div class="norm inline-element"><p class="norm inline-element">Einleitung:</p>
  <div class="grid-container grid-list"><div class="list grid-list-column-1"><span>a) </span></div><div class="grid-list-column-2"><p class="norm">erster Punkt;</p></div></div>
  <div class="grid-container grid-list"><div class="list grid-list-column-1"><span>b) </span></div><div class="grid-list-column-2"><p class="norm">zweiter Punkt.</p></div></div></div></div>
  <p class="norm">Unterabsatz.</p></div></body></html>`;
  const p = parseEurLex(html, { DOMParser });
  assert.equal(p.celex, '02016R0399-20300101');
  const u = p.units[0];
  assert.equal(u.id, 'art_9');
  assert.deepEqual(u.blocks.map((b) => [b.k, b.o]), [['p1', '32099R0001'], ['p1.a', '32099R0001'], ['p1.b', '32099R0001'], ['p1.s2', '32099R0001']]);
});

test('Kapitel und Artikel in einem Anhang bleiben beim Anhang, auch bei gleicher Nummer wie im Haupttext', () => {
  const oj = `<div id="enc_1"><p class="oj-ti-art">Artikel 1</p><p class="oj-normal">Haupttext.</p></div>
    <div class="eli-container" id="anx_XI"><p class="oj-doc-ti">ANHANG XI</p>
    <p class="oj-ti-section-1">KAPITEL I</p><p class="oj-ti-section-2">Beispiel</p>
    <p class="oj-ti-art">Artikel 1</p><p class="oj-sti-art">Überschrift</p><p class="oj-normal">Anhangtext.</p></div>`;
  const cons = `<p class="title-article-norm">Artikel 1</p><p class="norm">Haupttext.</p>
    <p class="title-annex-1">ANHANG XI</p>
    <p class="title-division-1">KAPITEL I</p><p class="title-division-2">Beispiel</p>
    <p class="title-article-norm">Artikel 1</p><p class="stitle-article-norm">Überschrift</p><p class="norm">Anhangtext.</p>`;
  for (const body of [oj, cons]) {
    const p = parseEurLex(`<html><body>${body}</body></html>`, { DOMParser });
    assert.deepEqual(p.toc.map(x => x.id), ['art_1', 'anx_XI']);
    assert.equal(p.units[0].blocks[0].t, 'Haupttext.');
    assert.deepEqual([p.units[1].title, ...p.units[1].blocks.map(b => b.t)], ['KAPITEL I', 'Beispiel', 'Artikel 1', 'Überschrift', 'Anhangtext.']);
  }
});

test('Inline-Marker vor der Absatznummer kennzeichnet die Herkunft und gehört nicht zum Wortlaut', () => {
  const html = `<html><body><p class="reference">02030R0001 — DE — 01.01.2031</p><p class="title-article-norm">Artikel 1</p>
    <div class="norm"><span class="no-parag"><a title="32030R0002: REPLACED">►M5</a> (1)</span>
    <div class="norm inline-element">Beispiel.<span class="boldface"> ◄ </span></div></div></body></html>`;
  const [block] = parseEurLex(html, { DOMParser }).units[0].blocks;
  assert.deepEqual([block.k, block.l, block.o, block.t], ['p1', '(1)', '32030R0002', 'Beispiel.']);
});

test('Tabellen in Anhängen behalten mehrteilige Bezeichnungen und enthalten verschachtelte Zellen genau einmal', () => {
  const row = '<table><tr><td>A</td><td>:</td><td><p>Beispiel</p></td></tr></table>';
  const oj = `<div class="eli-container" id="anx_I"><p class="oj-doc-ti">ANHANG I</p>${row}
    <table class="oj-table"><tr><td><p>Text</p><table><tr><td>Wert</td></tr></table></td></tr></table></div>`;
  const cons = `<p class="title-annex-1">ANHANG I</p>${row}
    <table><tr><td>1.</td><td>Text<p class="norm">Folge</p><div>
    <table><tr><td><p class="tbl-norm">Wert</p></td></tr></table></div></td></tr></table>`;
  for (const body of [oj, cons]) {
    const [u] = parseEurLex(`<html><body>${body}</body></html>`, { DOMParser }).units;
    const text = u.blocks.flatMap(b => [b.l, b.t]).join(' ').replace(/\s+/g, ' ').trim();
    assert.equal(text, body === oj ? 'A : Beispiel Text Wert' : 'A : Beispiel 1. Text Folge Wert');
    assert.match(u.blocks.at(-1).html, /Wert/);
  }
});

test('Fortsetzung der Entsprechungstabelle unter dem Pluraltitel bleibt im selben Anhang', () => {
  for (const [id, title] of [['anx_ES', 'ANNEXES'], ['anx_S', 'ANNEXES'], ['', 'ANHÄNGE']]) {
    const html = `<html><body>
      <div class="eli-container" id="anx_XIII"><p class="oj-doc-ti">ANNEX XIII</p>
        <table class="oj-table"><tr><td>Artikel</td></tr></table></div>
      <div class="eli-container" ${id ? `id="${id}"` : ''}><p class="oj-doc-ti">${title}</p>
        <table class="oj-table"><tr><td>Beispiel</td></tr></table></div>
      <div class="eli-container" id="anx_XIV"><p class="oj-doc-ti">ANNEX XIV</p></div>
      </body></html>`;
    const { units } = parseEurLex(html, { DOMParser });
    assert.deepEqual(units.map(u => u.id), ['anx_XIII', 'anx_XIV']);
    assert.deepEqual(units[0].blocks.map(b => b.t), ['Artikel', title, 'Beispiel']);
    assert.equal(sourceText(html, { DOMParser }), `ANNEX XIII Artikel ${title} Beispiel ANNEX XIV`);
  }
});
