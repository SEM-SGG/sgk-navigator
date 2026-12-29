// Eingelesene Dateien führen keinen Code aus: Bereinigung (src/app/lib/sanitize.js, src/neg/util.js) und Sicherheitsregel der
// Datei (build.mjs, script-src mit den Hashes der eigenen Skripte). pdf.js läuft unter derselben Regel.
import { test, expect } from '@playwright/test';
import { resolve, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
import { PDFDocument, StandardFonts } from 'pdf-lib';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const APP = 'file://' + join(ROOT, 'dist/sgk-navigator.html');

async function open(page, hash) {
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  await page.goto(APP + hash);
  await page.waitForFunction(() => window.__sgk && window.__sgk.ready, null, { timeout: 30000 });
  return errors;
}
const go = (page, hash) => page.evaluate((h) => { location.hash = h; }, hash);

test('Präpariertes Dossier: Import, Synopse und Zeile im Detail zeigen den Text, ohne Code auszuführen', async ({ page }) => {
  const d = JSON.parse(readFileSync(join(ROOT, 'test/app/fixtures/neg-dossier.json'), 'utf8'));
  for (const byTrack of Object.values(d.cells)) for (const list of Object.values(byTrack)) for (const c of list) if (!c.empty) c.html = '<<x>img src=x onerror="window.__code=1">' + c.html;
  const errors = await open(page, '#/dossiers?ui=de');
  await page.setInputFiles('#neg-project-file', { name: 'dossier.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(d)) });
  await page.waitForSelector('.syn-row:not(.syn-headrow)');
  await go(page, `#/synopse?ds=${d.id}&r=${d.rows[0].id}&ui=de`);
  await page.locator('#ndt-chron').click();
  await expect(page.locator('.nchron .step-text').first()).toContainText('<img src=x');
  expect(await page.locator('img[src="x"]').count()).toBe(0);
  expect(await page.evaluate(() => window.__code)).toBeUndefined();
  // ohne Meldung der Sicherheitsregel: schon die Bereinigung hält den Code auf
  expect(errors).toEqual([]);
});

test('Sicherheitsregel: kein Inline-Code ausser den eigenen Skripten', async ({ page }) => {
  const errors = await open(page, '#/info?ui=de');
  expect(errors).toEqual([]);
  await page.evaluate(() => {
    const e = document.createElement('div');
    e.innerHTML = '<img src="data:," onerror="window.__code=1">';
    const s = document.createElement('script');
    s.textContent = 'window.__code=2';
    document.body.append(e, s);
  });
  await expect.poll(() => errors.filter((x) => /Content Security Policy/.test(x)).length).toBeGreaterThanOrEqual(2);
  expect(await page.evaluate(() => window.__code)).toBeUndefined();
});

for (const worker of [true, false]) {
  test(`PDF-Import: pdf.js läuft unter der Sicherheitsregel (${worker ? 'eigener Worker' : 'ohne Worker, im Hauptthread'})`, async ({ page }) => {
    if (!worker) await page.addInitScript(() => { delete window.Worker; });
    const pdf = await PDFDocument.create();
    const font = await pdf.embedFont(StandardFonts.Helvetica);
    pdf.addPage([842, 595]).drawText('Proposal for a Regulation', { x: 60, y: 500, size: 12, font });
    const errors = await open(page, '#/dossiers?ui=de');
    await page.locator('#btn-new-dossier').click();
    await page.fill('#nd-title-in', 'PDF');
    await page.locator('.nnew button[type=submit]').click();
    await page.setInputFiles('#neg-import-file', { name: 'test.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await pdf.save()) });
    await expect(page.locator('#imp-next, .toast-error, .notice-error').first()).toBeVisible({ timeout: 30000 });
    expect(await page.evaluate(() => typeof window.pdfjsLib)).toBe('object');
    expect(await page.evaluate(() => !!window.pdfjsWorker)).toBe(!worker);
    expect(errors.filter((x) => /Content Security Policy/.test(x))).toEqual([]);
  });
}
