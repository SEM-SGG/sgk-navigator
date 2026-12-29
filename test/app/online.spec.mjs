// Suche, «Link kopieren», «Zitat kopieren», Online-Leseversion und Leseansicht auf schmalen Bildschirmen.
// Testvarianten mit festem Datenstand (test/fester-stand.mjs, test/app/global-setup.mjs).
import { test, expect } from '@playwright/test';
import { resolve, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
import { FEST, STAND } from '../fester-stand.mjs';
import { PROJECT } from '../../src/app/config/update-source.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const ONLINE_FILE = join(ROOT, 'test/app/out/sgk-navigator-online.html');
const APP = 'file://' + join(ROOT, FEST);
const ONLINE = 'file://' + ONLINE_FILE;

async function open(page, base, hash) {
  const log = { errors: [], requests: [] };
  page.on('console', (m) => { if (m.type() === 'error') log.errors.push(m.text()); });
  page.on('pageerror', (e) => log.errors.push('pageerror: ' + e.message));
  page.on('request', (r) => { if (!/^(file|data|blob):/.test(r.url())) log.requests.push(r.url()); });
  await page.goto(base + hash);
  await page.waitForFunction(() => window.__sgk && window.__sgk.ready, null, { timeout: 30000 });
  return log;
}
const find = async (page, q) => { await page.fill('#toc-q', q); await page.press('#toc-q', 'Enter'); };
const route = (page) => Object.fromEntries(new URLSearchParams(new URL(page.url()).hash.split('?')[1]));
const clip = (page) => page.evaluate(() => window.__sgkLastClip);

test('Suche: Fundstelle führt zur Bestimmung, auch in einem anderen Rechtsakt; fehlende Bestimmung mit Hinweis', async ({ page }) => {
  const log = await open(page, APP, '#/lesen?ui=de');
  await find(page, 'Art. 6 Abs. 1 Bst. b');
  await expect.poll(() => route(page)).toMatchObject({ u: 'art_6', k: 'p1.b' });
  await find(page, 'Art. 6 Abs. 1 Bst. z');
  await expect(page.locator('.toast').last()).toContainText('Art. 6 Abs. 1 Bst. z gibt es im gewählten Stand nicht. Angezeigt wird Art. 6 Abs. 1 SGK.');
  await expect.poll(() => route(page).k).toBe('p1');
  await find(page, 'Art. 14 EES-VO');
  await expect.poll(() => route(page)).toMatchObject({ w: 'ees', u: 'art_14' });
  expect(log.errors).toEqual([]);
});

test('Suche: Wortformen, mehrere Wörter, Treffer in den weiteren Rechtsakten', async ({ page }) => {
  await open(page, APP, '#/lesen?ui=de');
  const count = async (q) => { await find(page, q); await expect.poll(() => route(page).q).toBe(q); return page.locator('.search-sum').first().innerText(); };
  const a = await count('biometrische Daten');
  expect(a).toMatch(/^\d+ Textstellen/);
  expect(await count('biometrischen Daten')).toBe(a);
  await count('Reisedokument gültig');
  await expect(page.locator('.search-res li a').first()).toBeVisible();
  await count('biometrische Daten');
  const ees = page.locator('.search-others details').filter({ hasText: 'EES-VO' });
  await expect(ees.locator('summary')).toContainText('Textstellen');
  await ees.locator('summary').click();
  await ees.locator('li a').first().click();
  await expect.poll(() => route(page).w).toBe('ees');
  await expect(page.locator('.panel')).toBeVisible();
});

test('Suche: Eingabe unmittelbar nach Enter bleibt erhalten', async ({ page }) => {
  await open(page, APP, '#/lesen?ui=de');
  const values = await page.evaluate(async () => {
    const sleep = (ms) => new Promise((r) => { setTimeout(r, ms); });
    const el = () => document.querySelector('#toc-q');
    const type = (v) => { el().value = v; el().dispatchEvent(new Event('input', { bubbles: true })); };
    const out = [];
    for (const [i, delay] of [0, 0, 2, 5].entries()) {
      type(i % 2 ? 'Einreise' : 'Ausreise'); await sleep(100);
      el().form.requestSubmit(); await sleep(delay);
      type('Grenze'); await sleep(100);
      out.push(el().value);
    }
    return out;
  });
  expect(values).toEqual(['Grenze', 'Grenze', 'Grenze', 'Grenze']);
});

test('Link und Zitat: Ziel in der Online-Leseversion mit festem Stand, Wortlaut mit Fundstelle', async ({ page }) => {
  const log = await open(page, APP, '#/lesen?u=art_8&k=p3.a.i&ui=de');
  await page.locator('.panel .btn-share').click();
  await expect(page.locator('.toast').last()).toContainText('Link kopiert: Art. 8 Abs. 3 Bst. a Ziff. i SGK.');
  const link = await clip(page);
  expect(link.text.startsWith(PROJECT.online + '#/lesen?')).toBe(true);
  expect(Object.fromEntries(new URLSearchParams(link.text.split('?')[1]))).toEqual({ u: 'art_8', k: 'p3.a.i', s: STAND.sgk, ui: 'de' });
  expect(link.html).toContain('>Art. 8 Abs. 3 Bst. a Ziff. i SGK</a>');
  await page.locator('.panel .btn-quote').click();
  const text = (await clip(page)).text;
  expect(text).toMatch(/^«Überprüfung der Identität und der Staatsangehörigkeit/);
  expect(text).toMatch(/\(Art\. 8 Abs\. 3 Bst\. a Ziff\. i SGK, .+\)$/);
  // eine Meldung, auch nach mehrmaligem Kopieren
  await expect(page.locator('.toast')).toHaveCount(1);
  await page.evaluate(() => { location.hash = '#/vergleich?u=art_8&a=s00&b=s08'; });
  await page.locator('.btn-share').first().click();
  await expect.poll(async () => (await clip(page)).text).toBe(PROJECT.online + '#/vergleich?u=art_8&a=s00&b=s08&ui=de');
  expect(log.errors).toEqual([]);
  expect(log.requests).toEqual([]);
});

test('Online-Leseversion: kopierter Link öffnet dieselbe Stelle, ohne Modul Verhandlung, ohne Abrufe', async ({ page }) => {
  const log = await open(page, ONLINE, '#/lesen?u=art_8&k=p3.a.i&s=s05&ui=de');
  await expect(page.locator('.panel')).toContainText('Art. 8 Abs. 3 Bst. a Ziff. i SGK');
  await expect(page.locator('.modbar-online')).toContainText('Online-Leseversion');
  await expect(page.locator('#lnk-full')).toHaveAttribute('href', PROJECT.page);
  await expect(page.getByText('Verhandlung', { exact: true })).toHaveCount(0);
  await expect(page.locator('#btn-library')).toHaveCount(0);
  for (const h of ['#/aktualisieren', '#/bibliothek', '#/dossiers', '#/synopse']) {
    await page.evaluate((x) => { location.hash = x + '?ui=de'; }, h);
    await expect(page.locator('h1')).toHaveText('Nur in der Datei zum Herunterladen');
  }
  for (const h of ['#/uebersicht', '#/chronik?u=art_8&k=p3', '#/vergleich?u=art_8&a=s00&b=s08', '#/anleitung', '#/info']) {
    await page.evaluate((x) => { location.hash = x + (x.includes('?') ? '&' : '?') + 'ui=de'; }, h);
    await expect(page.locator('h1').first()).not.toHaveText('Nur in der Datei zum Herunterladen');
  }
  expect(log.errors).toEqual([]);
  expect(log.requests).toEqual([]);
});

test('Online-Leseversion: die Sicherheitsregel der Datei lässt keine fremden Adressen zu', () => {
  const csp = /http-equiv="Content-Security-Policy" content="([^"]+)"/.exec(readFileSync(ONLINE_FILE, 'utf8').slice(0, 5000))[1];
  expect(csp).toContain("default-src 'none'");
  expect(csp).not.toMatch(/https?:/);
  expect(csp).toMatch(/script-src 'sha256-[\w+/]+=';/);
});

for (const [name, base] of [['Datei', APP], ['Online-Leseversion', ONLINE]]) {
  test(`Telefon (${name}): Wortlaut auf dem ersten Bildschirm, Ansicht eingeklappt, Chronologie unterhalb des Texts`, async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    const page = await ctx.newPage();
    const log = await open(page, base, '#/lesen?u=art_8&ui=de');
    await expect(page.locator('#tools-toggle')).toHaveAttribute('aria-expanded', 'false');
    await expect(page.locator('#reader-tools-body')).toBeHidden();
    const first = page.getByText('Der grenzüberschreitende Verkehr an den').first();
    expect((await first.boundingBox()).y).toBeLessThan(700);
    await page.click('#tools-toggle');
    await expect(page.locator('#reader-tools-body')).toBeVisible();
    await page.click('#tools-toggle');
    await first.click();
    const panel = page.locator('.panel');
    await expect(panel).toBeVisible();
    // angetippte Bestimmung bleibt über dem Bereich sichtbar
    await expect.poll(async () => { const t = await first.boundingBox(), p = await panel.boundingBox(); return t.y >= 0 && t.y < p.y; }).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    // Exportmenü ganz im Bild
    await panel.locator('.export-menu > button').click();
    const m = await panel.locator('.export-menu .menu-pop').boundingBox();
    expect(m.x >= 0 && m.y >= 0 && m.x + m.width <= 390 && m.y + m.height <= 844, JSON.stringify(m)).toBe(true);
    expect(log.errors).toEqual([]);
    await ctx.close();
  });
}
