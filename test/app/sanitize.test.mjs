// Bereinigung von Text aus Datensatz, Uploads und Dossiers (src/app/lib/sanitize.js, src/neg/util.js): kein Tag ausser den
// erlaubten übersteht sie, auch keines, das erst durch das Entfernen eines anderen entsteht oder kein «>» hat.
// Aufruf: node --test test/app/sanitize.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseHTML } from 'linkedom';
import { safeInline, safeTable, titleInline } from '../../src/app/lib/sanitize.js';
import { sanitizeInline } from '../../src/neg/util.js';
import { importDossier } from '../../src/neg/model.js';

const ALLOWED = /^(i|b|u|s|em|strong|sup|sub|br|table|thead|tbody|tfoot|tr|th|td|p|colgroup|col|ins)$/i;
const HOSTILE = [
  '<img src=x onerror=alert(1)>',
  '<<x>img src=x onerror=alert(1)>',
  '<<<x>x>img src=x onerror=alert(1)>',
  '<scr<x>ipt>alert(1)</script>',
  '<scr<script></script>ipt>alert(1)</script>',
  '<<!-- -->img src=x onerror=alert(1)>',
  '<img src=x onerror=alert(1) ',
  '<b onclick=alert(1)>fett</b>',
  '<td colspan="2" onclick=alert(1)>Zelle</td>',
  '<svg/onload=alert(1)>',
  '<a href="javascript:alert(1)">Link</a>',
];

for (const [name, fn] of Object.entries({ safeInline, safeTable, titleInline, sanitizeInline })) {
  test(`${name}: nur erlaubte Tags, keine Ereignisattribute, auch eingebettet in anderes HTML`, () => {
    for (const s of HOSTILE) {
      const { document } = parseHTML(`<html><body><div id="r"><ins>${fn(s)}</ins></div></body></html>`);
      for (const e of document.querySelectorAll('#r *')) {
        assert.match(e.tagName, ALLOWED, `${s} -> ${fn(s)}`);
        for (const a of e.attributes) assert.match(a.name, /^(colspan|rowspan)$/, `${s} -> ${fn(s)}`);
      }
      assert.equal(fn(fn(s)), fn(s), 'zweimal bereinigt = einmal bereinigt');
    }
  });
}

test('Bereinigung lässt gültigen Text unverändert', () => {
  for (const s of ['Art. 8 <i>bis</i>, m<sup>2</sup>', 'a &lt; b &amp; c', 'Zeile<br>Zeile']) {
    assert.equal(safeInline(s), s);
    assert.equal(sanitizeInline(s), s);
  }
  assert.equal(safeTable('<table><tr><td colspan="2">x</td></tr></table>'), '<table><tr><td colspan="2">x</td></tr></table>');
  assert.equal(safeInline('a < b'), 'a &lt; b');
});

test('Dossier-Datei: Zellen werden beim Einlesen bereinigt, ausführlich und kompakt gespeichert', () => {
  const base = JSON.parse(readFileSync(new URL('fixtures/neg-dossier.json', import.meta.url), 'utf8'));
  for (const format of [undefined, 'compact-1']) {
    const d = structuredClone(base);
    if (format) d.cellFormat = format;
    const cells = (x) => Object.values(x.cells).flatMap((t) => Object.values(t)).flat();
    for (const c of cells(d)) if (!c.empty) c.html = HOSTILE[1] + c.html;
    const { dossier, errors } = importDossier(d);
    assert.deepEqual(errors, []);
    const html = cells(dossier).filter((c) => !c.empty).map((c) => c.html);
    assert.ok(html.length > 50);
    for (const h of html) assert.ok(h.startsWith('&lt;img'), h.slice(0, 60));
  }
});
