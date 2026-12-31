// Barrierefreiheit der Hauptansichten: axe-core (WCAG 2.1 A und AA) ohne Verstösse der Stufen «serious» und «critical», der Wortlaut
// steht ausserhalb jeder Schaltfläche, Datei-Felder sind nur über ihre Schaltfläche erreichbar.
import { test, expect } from '@playwright/test';
import { resolve, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { FEST } from '../fester-stand.mjs';
import { loadAxe, settle } from './helpers.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const APP = 'file://' + join(ROOT, 'dist/sgk-navigator.html');
const APP_FEST = 'file://' + join(ROOT, FEST); // fester Datenstand für Erwartungen an einzelne Bestimmungen
const WIDTHS = [1440, 375];
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];
/**
 * Bewusst belassen, je Regel nur für die genannten Elemente. label-content-name-mismatch (in axe-core als experimentell geführt) verlangt
 * die sichtbare Beschriftung im Namen; hier ist sie eine Abkürzung und der Name nennt sie ausgeschrieben:
 *  - Oberflächensprache «DE», «FR»: Name «Deutsch», «Français»
 *  - Standleiste, Kurzname und Jahr («EES 2017*»): Name «Stand nach VO (EU) 2017/2225, veröffentlicht am …, rekonstruiert»
 *  - unter 672 px «3 Verweise hierauf»: Name mit dem ganzen Text «3 Bestimmungen verweisen hierauf (mitbetroffen)»
 */
const EXCEPT = { 'label-content-name-mismatch': '.app-head .seg button[lang], .modbar .seg button[lang], .stagebar .stg, .affected-btn' };

async function open(page, hash, app = APP) {
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  await page.goto(app + hash);
  await page.waitForFunction(() => window.__sgk && window.__sgk.ready, null, { timeout: 30000 });
  await settle(page);
  return errors;
}
/** Verstösse der Stufen serious und critical als Text «Regel (Stufe): Elemente». */
async function axeSevere(page) {
  await loadAxe(page);
  return page.evaluate(async ([tags, except]) => {
    await Promise.all(document.getAnimations().map((a) => a.finished.catch(() => {}))); // Farbübergänge abwarten
    const r = await window.axe.run(document, { resultTypes: ['violations'], runOnly: { type: 'tag', values: tags } });
    return r.violations.filter((v) => ['serious', 'critical'].includes(v.impact))
      .map((v) => ({ ...v, nodes: v.nodes.filter((n) => !(except[v.id] && document.querySelector(n.target[0]).matches(except[v.id]))) }))
      .filter((v) => v.nodes.length)
      .map((v) => `${v.id} (${v.impact}), ${v.nodes.length}x: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
  }, [TAGS, EXCEPT]);
}
/** Prüft jede Adresse in jeder Breite; prep stellt je Adresse einen Zustand her. */
async function check(page, hashes) {
  const all = [];
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 900 });
    for (const h of hashes) {
      await settle(page, h);
      for (const v of await axeSevere(page)) all.push(`${width} ${h}: ${v}`);
    }
  }
  expect(all, all.join('\n')).toEqual([]);
}
async function loadDemo(page) {
  const errors = await open(page, '#/dossiers?ui=de');
  await page.locator('#btn-demo').click();
  await page.locator('#demo-load-demo').click();
  await expect(page).toHaveURL(/#\/synopse\?.*ds=/);
  await page.waitForSelector('.syn-row:not(.syn-headrow)');
  return { errors, id: await page.evaluate(() => window.__sgk.neg.dossier().id) };
}

// ------------------------------------------------------------------ axe-core je Ansicht
const VIEWS = {
  Lesen: ['#/lesen?u=art_8&l=de&ui=de', '#/lesen?u=art_8&k=p2&l=de&ui=de'],
  'Lesen, Anhang mit Bildern und Tabellen': ['#/lesen?u=anx_V&l=de&ui=de', '#/lesen?u=anx_I&l=fr&ui=fr'],
  'Lesen, Änderungen gegenüber Vorstand': ['#/lesen?u=art_8&red=1&l=de&ui=de'],
  Chronik: ['#/chronik?u=art_8&l=de&ui=de', '#/chronik?u=art_8&k=p2&l=de&ui=de'],
  Vergleich: ['#/vergleich?u=art_8&l=de&ui=de'],
  Aktualisieren: ['#/aktualisieren?ui=de'],
  Info: ['#/info?ui=de'],
};
for (const [name, hashes] of Object.entries(VIEWS)) {
  test(`axe: ${name}`, async ({ page }) => {
    const errors = await open(page, hashes[0]);
    await check(page, hashes);
    expect(errors).toEqual([]);
  });
}
test('axe: Dossiers', async ({ page }) => {
  const { errors } = await loadDemo(page);
  await check(page, ['#/dossiers?ui=de']);
  expect(errors).toEqual([]);
});
for (const [name, hash] of Object.entries({
  Synopse: (id) => `#/synopse?ds=${id}&ui=de`,
  'Synopse ohne Treffer': (id) => `#/synopse?ds=${id}&nq=qqqqqq&ui=de`,
  Import: (id) => `#/import?ds=${id}&ui=de`,
  Konsultation: (id) => `#/konsultation?ds=${id}&ui=de`,
  Zusammenführen: (id) => `#/zusammenfuehren?ds=${id}&ui=de`,
})) {
  test(`axe: ${name}`, async ({ page }) => {
    const { errors, id } = await loadDemo(page);
    await check(page, [hash(id)]);
    expect(errors).toEqual([]);
  });
}

// ------------------------------------------------------------------ Rechtstext: Wortlaut und Schaltfläche «Chronologie anzeigen»
const legal = (page) => page.locator('.legal-read');
const chronButton = (page, k) => page.locator(`.legal-read .blk[data-k="${k}"] button[aria-pressed]:not(.form-switch button)`);

for (const [ui, u, name] of [['de', 'art_8', /\sSGK: Chronologie anzeigen$/], ['fr', 'anx_V', /\sCFS\s: afficher la chronologie$/]]) {
  test(`Rechtstext (${ui}, ${u}): Wortlaut ausserhalb jeder Schaltfläche, je Absatz genau eine Schaltfläche`, async ({ page }) => {
    const errors = await open(page, `#/lesen?u=${u}&l=de&ui=${ui}`);
    const r = await legal(page).evaluate((root) => {
      const out = { blocks: 0, inButton: [], names: [], other: [], langs: [] };
      for (const b of root.querySelectorAll('.blk')) {
        out.blocks++;
        if (b.closest('button, [role="button"], a, [tabindex]:not([tabindex="-1"])')) out.inButton.push(b.dataset.k);
        const own = [...b.querySelectorAll('button')].filter((x) => !x.closest('.form-fig'));
        if (own.length !== 1) out.other.push(`${b.dataset.k}: ${own.length}`);
        for (const x of own) { out.names.push(x.getAttribute('aria-label')); out.langs.push(x.lang); if (x.textContent.trim()) out.other.push(`${b.dataset.k}: Text in der Schaltfläche`); }
        if (b.getAttribute('aria-label')) out.other.push(`${b.dataset.k}: aria-label am Absatz`);
      }
      return out;
    });
    expect(r.blocks).toBeGreaterThan(10);
    expect(r.inButton).toEqual([]);
    expect(r.other).toEqual([]);
    expect(r.names.length).toBe(r.blocks);
    for (const n of r.names) expect(n).toMatch(name);
    // Name in der Oberflächensprache, der Rechtstext behält seine Sprache
    expect([...new Set(r.langs)]).toEqual([ui]);
    // Zugänglichkeitsbaum von Chromium: Schaltflächen mit diesem Namen, der Wortlaut als eigener Text
    await expect(legal(page).getByRole('button', { name })).toHaveCount(r.blocks);
    expect(errors).toEqual([]);
  });
}

test('Rechtstext: Tastatur, Mausklick auf Absatz und Schaltfläche öffnen die Chronologie, Links bleiben einzeln erreichbar', async ({ page }) => {
  const errors = await open(page, '#/lesen?u=art_8&l=de&ui=de', APP_FEST);
  const panel = page.locator('aside.panel');
  const btn = chronButton(page, 'p2');
  await expect(btn).toHaveAttribute('aria-pressed', 'false');
  // Mit der Tabulatortaste: sichtbar, mit Fokusring
  await chronButton(page, 'p1').focus();
  let stops = 0;
  while (!(await btn.evaluate((e) => e === document.activeElement))) { await page.keyboard.press('Tab'); expect(++stops).toBeLessThan(12); }
  await expect(btn).toHaveCSS('opacity', '1');
  await expect(btn).toHaveCSS('outline-style', 'solid');
  for (const key of ['Enter', 'Space']) {
    await page.keyboard.press(key);
    await expect(panel).toBeVisible();
    await expect(page).toHaveURL(/k=p2(&|$)/);
    await expect(btn).toHaveAttribute('aria-pressed', 'true');
    await expect(btn).toBeFocused();
    await page.keyboard.press(key); // zweites Mal schliesst
    await expect(panel).toHaveCount(0);
  }
  // Maus: Ein Klick löst genau einmal aus (zweimal würde wieder schliessen), auf dem Absatz und auf der Schaltfläche
  for (const target of [page.locator('.legal-read .blk[data-k="p2"] .txt'), btn]) {
    await target.click({ position: { x: 5, y: 5 } });
    await expect(btn).toHaveAttribute('aria-pressed', 'true');
    await expect(panel).toBeVisible();
    await target.click({ position: { x: 5, y: 5 } });
    await expect(panel).toHaveCount(0);
  }
  // Link im Text: eigener Halt der Tabulatortaste vor der Schaltfläche seines Absatzes, Enter folgt dem Verweis
  const link = page.locator('.legal-read .blk a.ref:not(.ref-ext)').first();
  const last = page.locator('.legal-read .blk', { has: page.locator('a.ref:not(.ref-ext)') }).first().locator('.blk-go');
  await last.focus();
  stops = 0;
  while (!(await link.evaluate((e) => e === document.activeElement))) { await page.keyboard.press('Shift+Tab'); expect(++stops).toBeLessThan(12); }
  const to = new URLSearchParams((await link.getAttribute('href')).split('?')[1]).get('u');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(new RegExp(`u=${to}(&|$)`));
  expect(errors).toEqual([]);
});

test('Rechtstext bei 375 px: Schaltfläche neben dem Wortlaut, Fingertipp öffnet die Chronologie', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 375, height: 800 }, hasTouch: true });
  const page = await ctx.newPage();
  const errors = await open(page, '#/lesen?u=art_8&l=de&ui=de', APP_FEST);
  const over = await legal(page).evaluate((root) => [...root.querySelectorAll('.blk')].filter((b) => {
    const x = b.querySelector('.blk-go').getBoundingClientRect();
    const range = document.createRange(); range.selectNodeContents(b.querySelector('.bt'));
    return x.width < 24 || x.right > innerWidth || [...range.getClientRects()].some((r) => r.right > x.left + 0.5 && r.left < x.right && r.bottom > x.top && r.top < x.bottom);
  }).map((b) => b.dataset.k));
  expect(over).toEqual([]);
  await page.locator('.legal-read .blk[data-k="p2"] .txt').tap();
  await expect(page.locator('aside.panel')).toBeVisible();
  await page.locator('aside.panel button[aria-label="Chronologie schliessen"]').tap();
  await expect(page.locator('aside.panel')).toHaveCount(0);
  await chronButton(page, 'p2').tap();
  await expect(page.locator('aside.panel')).toBeVisible();
  expect(errors).toEqual([]);
  await ctx.close();
});

test('Rechtstext markieren und kopieren: nur der Wortlaut', async ({ page }) => {
  await open(page, '#/lesen?u=art_8&l=de&ui=de', APP_FEST);
  const sel = await legal(page).evaluate((root) => { getSelection().selectAllChildren(root); return getSelection().toString(); });
  expect(sel).toContain('Personen');
  expect(sel).not.toContain('Chronologie');
  // Mit Formatierung einfügen (wie in Word): keine Schaltfläche im kopierten HTML
  await page.keyboard.press('ControlOrMeta+c');
  await page.evaluate(() => { const d = document.createElement('div'); d.id = 'paste'; d.contentEditable = 'true'; document.body.append(d); d.focus(); });
  await page.keyboard.press('ControlOrMeta+v');
  const pasted = page.locator('#paste');
  await expect(pasted).toContainText('Personen');
  await expect(pasted.locator('button, [aria-label*="Chronologie"]')).toHaveCount(0);
});

// ------------------------------------------------------------------ Datei-Felder
/** Sammelt die geöffneten Dateiauswahlen. Vor dem Laden der Seite aufrufen: Erst danach fängt Playwright sie sicher ab. */
function choosers(page) {
  const ids = [];
  page.on('filechooser', async (c) => { ids.push(await c.element().getAttribute('id')); });
  return ids;
}
/** Feld nicht in der Tabulatorfolge; seine Schaltfläche öffnet mit Enter die Dateiauswahl, genau einmal. */
async function fileField(page, ids, id, button) {
  const input = page.locator('#' + id);
  await expect(input).toHaveCount(1);
  await expect(input).toBeHidden();
  await button.focus();
  await expect(button).toBeFocused();
  await page.keyboard.press('Enter');
  await expect.poll(() => ids).toEqual([id]);
  ids.length = 0;
}
test('Datei-Felder in «Aktualisieren»: ohne eigenen Halt, Schaltfläche öffnet die Dateiauswahl mit der Tastatur', async ({ page }) => {
  const ids = choosers(page);
  await open(page, '#/aktualisieren?ui=de');
  await fileField(page, ids, 'file-input-all', page.locator('#dropzone-all button'));
  await fileField(page, ids, 'file-input', page.locator('#dropzone button'));
  await fileField(page, ids, 'project-input', page.locator('.row-tools', { has: page.locator('#project-input') }).locator('button').last());
});
test('Datei-Felder im Modul Verhandlung: ohne eigenen Halt, Schaltfläche öffnet die Dateiauswahl mit der Tastatur', async ({ page }) => {
  const ids = choosers(page);
  const { id } = await loadDemo(page);
  await settle(page, '#/dossiers?ui=de');
  await fileField(page, ids, 'neg-project-file', page.locator('.nd-toolbar button:has(+ #neg-project-file)'));
  await settle(page, `#/import?ds=${id}&ui=de`);
  await fileField(page, ids, 'neg-import-file', page.locator('.drop', { has: page.locator('#neg-import-file') }).locator('button'));
  await settle(page, `#/konsultation?ds=${id}&ui=de`);
  await fileField(page, ids, 'cons-response-files', page.locator('.drop', { has: page.locator('#cons-response-files') }).locator('button'));
  await settle(page, `#/zusammenfuehren?ds=${id}&ui=de`);
  await fileField(page, ids, 'merge-theirs', page.locator('#merge-theirs-btn'));
  await fileField(page, ids, 'merge-base', page.locator('#merge-base-btn'));
});
