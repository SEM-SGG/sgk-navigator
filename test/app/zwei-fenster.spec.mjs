// Zwei offene Fenster (zwei Seiten im selben Kontext, also mit demselben Speicher): Kein Fenster überschreibt unbemerkt, was das
// andere gespeichert hat. Dossiers, Sammelkorb und hochgeladene Fassungen. Geprüft wird der Inhalt der IndexedDB.
import { test, expect } from '@playwright/test';
import { resolve, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
import { settle } from './helpers.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const APP = 'file://' + join(ROOT, 'dist/sgk-navigator.html');
const DOSSIER = readFileSync(join(ROOT, 'test/app/fixtures/neg-dossier.json'), 'utf8');
const ID = JSON.parse(DOSSIER).id;
const [ROW1, ROW2] = ['r000010', 'r000040']; // Zeilen ohne Position
test.use({ actionTimeout: 20000 });

const ready = (page) => page.waitForFunction(() => window.__sgk && window.__sgk.ready, null, { timeout: 30000 });
async function open(ctx, hash = '#/dossiers?ui=de') {
  const page = await ctx.newPage();
  await page.addInitScript(() => localStorage.setItem('sgkn.by', 'TS'));
  await page.goto(APP + hash);
  await ready(page);
  return page;
}
const restart = async (page) => { await page.reload(); await ready(page); };
/** Wert aus der IndexedDB, wie er nach einem Neustart gilt. */
const stored = (page, db, store, key) => page.evaluate(([d, s, k]) => new Promise((res, rej) => {
  const r = indexedDB.open(d);
  r.onerror = () => rej(r.error);
  r.onsuccess = () => { const g = r.result.transaction(s).objectStore(s).get(k); g.onsuccess = () => { r.result.close(); res(g.result); }; };
}), [db, store, key]);
const put = (page, d) => page.evaluate((x) => new Promise((res) => {
  const r = indexedDB.open('sgk-navigator-neg');
  r.onsuccess = () => { const tr = r.result.transaction('dossiers', 'readwrite'); tr.objectStore('dossiers').put(x, x.id); tr.oncomplete = () => { r.result.close(); res(); }; };
}), d);
const storedDossier = (page) => stored(page, 'sgk-navigator-neg', 'dossiers', ID);
const texts = async (page) => { const d = await storedDossier(page); return [ROW1, ROW2].map((r) => (d.positions[r] || {}).text || null); };
const text = (page, row) => page.evaluate((r) => (window.__sgk.neg.dossier().positions[r] || {}).text || null, row);

/** Kleine konsolidierte Fassung des SGK mit einem Datum aus dem Jahr 2099. */
const fassung = (lang, art) => ({ name: lang + '.html', mimeType: 'text/html', buffer: Buffer.from(`<html><body><!-- EUR-Lex --><p class="reference">02016R0399 — ${lang} — 01.01.2099 — 001.000</p>
    <p class="title-article-norm">${art} 1</p><p class="norm">Text 2099.</p></body></html>`) });

async function newDossier(page, title) {
  await page.locator('#btn-new-dossier').click();
  await page.fill('#nd-title-in', title);
  await page.locator('.nnew button[type=submit]').click();
  await expect(page).toHaveURL(/#\/import\?.*ds=/);
}
async function writePosition(page, row, value) {
  await settle(page, `#/synopse?ds=${ID}&r=${row}&ui=de`);
  await page.fill('#pos-text', value);
  await page.locator('#pos-save').click();
}
/** Dossier in A importiert, danach in beiden Fenstern offen. */
async function both(ctx) {
  const a = await open(ctx);
  await a.setInputFiles('#neg-project-file', { name: 'dossier.json', mimeType: 'application/json', buffer: Buffer.from(DOSSIER) });
  await a.waitForSelector('.syn-row:not(.syn-headrow)');
  const b = await open(ctx, `#/synopse?ds=${ID}&ui=de`);
  await b.waitForSelector('.syn-row:not(.syn-headrow)');
  return [a, b];
}
/** Wie both(); A hat gespeichert, B hat danach auf dem alten Stand weitergearbeitet. */
async function conflict(ctx) {
  const [a, b] = await both(ctx);
  await writePosition(a, ROW1, 'Text aus Fenster A');
  await expect(a.locator('.nsave.is-ok')).toContainText('Gespeichert');
  await writePosition(b, ROW2, 'Text aus Fenster B');
  await expect(b.locator('.nsave')).toContainText('in einem anderen Fenster geändert');
  return [a, b];
}

test('Je ein Dossier in zwei Fenstern: Nach dem Neustart stehen beide in der Liste', async ({ context }) => {
  const a = await open(context);
  const b = await open(context);
  await newDossier(b, 'Dossier aus Fenster B');
  await newDossier(a, 'Dossier aus Fenster A');
  await expect.poll(async () => ((await stored(a, 'sgk-navigator-neg', 'kv', 'list')) || []).map((x) => x.title).sort()).toEqual(['Dossier aus Fenster A', 'Dossier aus Fenster B']);
  await restart(a);
  await settle(a, '#/dossiers?ui=de');
  await expect(a.locator('.nlist-title')).toHaveCount(2);
  // Löschen führt die Liste ebenfalls aus dem Speicher nach: Fenster B kennt das Dossier aus A nicht
  await settle(b, '#/dossiers?ui=de');
  await b.locator('.nlist tr', { hasText: 'Dossier aus Fenster B' }).locator('.btn-danger-ghost').click();
  await b.locator('.modal .btn-danger').click();
  await expect.poll(async () => (await stored(b, 'sgk-navigator-neg', 'kv', 'list')).map((x) => x.title)).toEqual(['Dossier aus Fenster A']);
});

test('Dasselbe Dossier in zwei Fenstern: Der veraltete Stand überschreibt nichts, zeigt eine Meldung und lässt sich zusammenführen', async ({ context }) => {
  const [, b] = await conflict(context);
  expect(await texts(b)).toEqual(['Text aus Fenster A', null]);
  await expect(b.locator('#nconflict')).toBeVisible();
  // weitere Änderungen bleiben im Fenster, werden nicht geschrieben, die Meldung bleibt
  await writePosition(b, 'r000050', 'Noch ein Text aus Fenster B');
  await expect(b.locator('.nsave.is-error')).toBeVisible();
  // anderes Dossier und zurück: Der ungespeicherte Stand ist noch da und in der Liste gekennzeichnet
  await settle(b, '#/dossiers?ui=de');
  await expect(b.locator('.nlist .tag-err')).toHaveText('Nicht gespeichert');
  await newDossier(b, 'Anderes Dossier');
  await expect(b.locator('.nsave.is-ok')).toBeVisible();
  await expect(b.locator('#nconflict')).toHaveCount(0);
  await settle(b, `#/synopse?ds=${ID}&ui=de`);
  await expect(b.locator('#nconflict')).toBeVisible();
  expect(await text(b, ROW2)).toBe('Text aus Fenster B');
  // zusammenführen: verschiedene Zeilen, kein Konflikt zu entscheiden
  await b.locator('#nconflict-merge').click();
  await b.locator('#mg-backup').uncheck();
  await expect(b.locator('.nmc')).toHaveCount(0);
  await b.locator('#mg-apply').click();
  await expect(b.locator('.nsave.is-ok')).toContainText('Gespeichert');
  await expect(b.locator('#nconflict')).toHaveCount(0);
  await expect.poll(() => texts(b)).toEqual(['Text aus Fenster A', 'Text aus Fenster B']);
});

test('Neu laden verwirft nach Rückfrage die Änderung dieses Fensters und übernimmt den gespeicherten Stand', async ({ context }) => {
  const [, b] = await conflict(context);
  await b.locator('#nconflict-reload').click();
  await expect(b.locator('.modal')).toContainText('verworfen');
  await b.locator('.modal .btn-danger').click();
  await expect(b.locator('#nconflict')).toHaveCount(0);
  expect([await text(b, ROW1), await text(b, ROW2)]).toEqual(['Text aus Fenster A', null]);
  await writePosition(b, ROW1, 'Neuer Text aus Fenster B');
  await expect.poll(() => texts(b)).toEqual(['Neuer Text aus Fenster B', null]);
});

test('Dieselbe Position in zwei Fenstern: Zusammenführen verlangt einen Entscheid; Rückgängig überschreibt das andere Fenster nicht', async ({ context }) => {
  const [a, b] = await both(context);
  await writePosition(a, ROW1, 'Text aus Fenster A');
  await expect(a.locator('.nsave.is-ok')).toContainText('Gespeichert');
  await writePosition(b, ROW1, 'Text aus Fenster B');
  await b.locator('#nconflict-merge').click();
  await b.locator('#mg-backup').uncheck();
  await expect(b.locator('#mg-apply')).toBeDisabled();
  expect(await texts(b)).toEqual(['Text aus Fenster A', null]);
  await b.locator('#mg-all-mine').click();
  await b.locator('#mg-apply').click();
  await expect.poll(() => texts(b)).toEqual(['Text aus Fenster B', null]);
  const merged = await storedDossier(b);
  await b.locator('#mg-undo').click();
  await expect(b.locator('#nconflict')).toBeVisible();
  expect((await storedDossier(b)).updated).toBe(merged.updated);
});

test('Schliessen mit ungespeichertem Stand: Der Browser fragt nach', async ({ context }) => {
  const [a, b] = await conflict(context);
  const asked = [];
  for (const p of [a, b]) p.on('dialog', async (d) => { asked.push([p === a ? 'a' : 'b', d.type()]); await d.accept(); });
  await restart(a);
  await restart(b);
  expect(asked).toEqual([['b', 'beforeunload']]);
});

test('Schliessen unmittelbar nach einer Änderung, die noch nicht geschrieben ist: Der Browser fragt nach', async ({ context }) => {
  const [a] = await both(context);
  const asked = [];
  a.on('dialog', async (d) => { asked.push(d.type()); await d.accept(); });
  await settle(a, `#/synopse?ds=${ID}&r=${ROW1}&ui=de`);
  await a.fill('#pos-text', 'Noch nicht geschrieben');
  await a.evaluate(() => { document.querySelector('#pos-save').click(); setTimeout(() => location.reload(), 0); });
  await expect.poll(() => asked).toEqual(['beforeunload']);
});

/** Wie both(); A hat das Dossier gelöscht, B hat danach weitergearbeitet. */
async function deleted(ctx) {
  const [a, b] = await both(ctx);
  await settle(a, '#/dossiers?ui=de');
  await a.locator('.nlist .btn-danger-ghost').click();
  await a.locator('.modal .btn-danger').click();
  await expect(a.locator('.nlist')).toHaveCount(0);
  await writePosition(b, ROW1, 'Text aus Fenster B');
  await expect(b.locator('#nconflict')).toContainText('gelöscht');
  expect(await storedDossier(b)).toBeUndefined();
  return b;
}

test('Dossier im anderen Fenster gelöscht: bleibt hier erreichbar und lässt sich wieder speichern', async ({ context }) => {
  const b = await deleted(context);
  await settle(b, '#/dossiers?ui=de');
  await expect(b.locator('.nlist .tag-err')).toHaveText('Nicht gespeichert');
  await settle(b, `#/synopse?ds=${ID}&ui=de`);
  await b.locator('#nconflict-keep').click();
  await expect(b.locator('.nsave.is-ok')).toContainText('Gespeichert');
  expect(await texts(b)).toEqual(['Text aus Fenster B', null]);
});

test('Dossier im anderen Fenster gelöscht: Verwerfen löscht auch angefangene Eingaben, danach keine Rückfrage beim Schliessen', async ({ context }) => {
  const b = await deleted(context);
  await settle(b, `#/synopse?ds=${ID}&r=${ROW1}&ui=de`);
  await b.fill('#pos-text', 'Angefangener Text');
  await b.locator('#nconflict-drop').click();
  await b.locator('.modal .btn-danger').click();
  await expect(b).toHaveURL(/#\/dossiers/);
  await expect(b.locator('#nconflict')).toHaveCount(0);
  const asked = [];
  b.on('dialog', (d) => { asked.push(d.type()); d.accept(); });
  await restart(b);
  expect(asked).toEqual([]);
});

test('Dossier im anderen Fenster gelöscht: Verwerfen entfernt es nach Rückfrage auch hier', async ({ context }) => {
  const b = await deleted(context);
  await b.locator('#nconflict-drop').click();
  await b.locator('.modal .btn-danger').click();
  await expect(b).toHaveURL(/#\/dossiers/);
  await expect(b.locator('.nlist')).toHaveCount(0);
  expect(await storedDossier(b)).toBeUndefined();
});

test('Ein Fenster allein: schnelle Folge, Rückgängig und ein Dossier ohne Änderungsdatum lösen keine Meldung aus', async ({ context }) => {
  const [a, b] = await both(context);
  await b.close();
  await settle(a, '#/dossiers?ui=de');
  const old = JSON.parse(DOSSIER);
  delete old.updated;
  await put(a, old);
  await restart(a);
  for (let i = 1; i <= 4; i++) await writePosition(a, ROW1, 'Text ' + i);
  await expect.poll(() => texts(a)).toEqual(['Text 4', null]);
  const undo = a.locator('.dbar-tools button', { hasText: 'Rückgängig' });
  await undo.click();
  await undo.click();
  await expect.poll(() => texts(a)).toEqual(['Text 2', null]);
  await writePosition(a, ROW2, 'Danach');
  await expect.poll(() => texts(a)).toEqual(['Text 2', 'Danach']);
  await expect(a.locator('.nsave.is-ok')).toContainText('Gespeichert');
  await expect(a.locator('#nconflict')).toHaveCount(0);
  // die Projektdatei enthält kein zusätzliches Feld
  expect(Object.keys(await storedDossier(a)).sort()).toEqual(Object.keys(JSON.parse(DOSSIER)).sort());
});

test('Sammelkorb in zwei Fenstern: Karten beider Fenster bleiben, entfernte tauchen nicht wieder auf', async ({ context }) => {
  const add = async (page, item) => {
    await page.locator('.panel .export-menu > button').click();
    await page.getByRole('menuitem', { name: item }).click();
  };
  const cards = async (page) => ((await stored(page, 'sgk-navigator', 'kv', 'basket')) || []).map((c) => c.format);
  const a = await open(context, '#/lesen?u=art_8&k=p3.a.i&ui=de');
  const b = await open(context, '#/lesen?u=art_8&k=p3.a.i&ui=de');
  await add(a, 'In Sammelkorb (A4)');
  await expect.poll(async () => (await cards(a)).length).toBe(1);
  const [first] = await cards(a);
  await add(b, 'In Sammelkorb (16:9)');
  await expect.poll(async () => (await cards(b)).length).toBe(2);
  const [, second] = await cards(b);
  // B zeigt jetzt beide; verschieben und entfernen wirken auf den gespeicherten Stand
  await b.locator('#btn-basket').click();
  await expect(b.locator('.bk-item')).toHaveCount(2);
  await b.locator('.bk-item').nth(1).locator('.btn-icon').first().click();
  await expect.poll(() => cards(b)).toEqual([second, first]);
  await b.locator('.bk-item').nth(1).locator('.btn-danger-ghost').click();
  await expect.poll(() => cards(b)).toEqual([second]);
  // A kennt die Karte aus B nicht und hält die entfernte noch im Arbeitsspeicher
  await add(a, 'In Sammelkorb (A4)');
  await expect.poll(() => cards(a)).toEqual([second, first]);
  // Leeren in B entfernt nur, was B zeigt
  await b.locator('.drawer .panel-foot .btn-danger-ghost').click();
  await expect.poll(() => cards(b)).toEqual([first]);
});

test('Hochgeladene Fassungen in zwei Fenstern: Die Liste behält beide, Entfernen betrifft nur die gewählte', async ({ context }) => {
  const list = async (page) => ((await stored(page, 'sgk-navigator', 'kv', 'uploads')) || []).map((u) => u.lang);
  const a = await open(context, '#/aktualisieren?w=sgk&ui=de');
  const b = await open(context, '#/aktualisieren?w=sgk&ui=de');
  await a.locator('#file-input').setInputFiles(fassung('DE', 'Artikel'));
  await expect.poll(() => list(a)).toEqual(['de']);
  await b.locator('#file-input').setInputFiles(fassung('FR', 'Article'));
  await expect.poll(() => list(b)).toEqual(['de', 'fr']);
  await a.getByRole('row', { name: /02016R0399-20990101/ }).locator('.btn-danger-ghost').click();
  await expect.poll(() => list(a)).toEqual(['fr']);
});

test('Fassung aus einer importierten Projektdatei bleibt neben der eines anderen Fensters gespeichert', async ({ context, browser }) => {
  const other = await browser.newContext();
  const x = await open(other, '#/aktualisieren?w=sgk&ui=de');
  await x.locator('#file-input').setInputFiles(fassung('DE', 'Artikel'));
  await expect(x.locator('.up-log li.ok')).toHaveCount(1);
  const [dl] = await Promise.all([x.waitForEvent('download'), x.locator('#btn-export-project').click()]);
  const project = readFileSync(await dl.path());
  await other.close();
  const list = async (page) => ((await stored(page, 'sgk-navigator', 'kv', 'uploads')) || []).map((u) => u.lang).sort();
  const a = await open(context, '#/aktualisieren?w=sgk&ui=de');
  const b = await open(context, '#/aktualisieren?w=sgk&ui=de');
  await a.locator('#file-input').setInputFiles(fassung('FR', 'Article'));
  await expect.poll(() => list(a)).toEqual(['fr']);
  await b.locator('#project-input').setInputFiles({ name: 'projekt.json', mimeType: 'application/json', buffer: project });
  await expect(b.locator('.notice-success')).toContainText('1 Fassung');
  expect(await list(b)).toEqual(['de', 'fr']);
});
