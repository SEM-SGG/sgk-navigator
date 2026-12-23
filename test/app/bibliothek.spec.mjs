import { test, expect } from '@playwright/test';

const app = process.env.SGK_TEST_URL || new URL('../../dist/sgk-navigator.html', import.meta.url).href;
const file = (name, text) => ({ name, mimeType: 'text/html', buffer: Buffer.from(text) });
const base = file('basis.html', `<html><body><p class="oj-doc-ti">VERORDNUNG (EU) 2030/1</p>
  <p class="oj-hd-lg">DE</p><p class="oj-hd-date">1.1.2030</p>
  <div id="enc_1"><p class="oj-ti-art">Artikel 1</p><p class="oj-normal">Beispiel.</p></div></body></html>`);
const later = file('neu.html', `<html><body><p class="reference">02030R0001 — DE — 01.01.2031 — 001.000</p>
  <p class="title-article-norm">Artikel 1</p><p class="norm">Neuer Text.</p></body></html>`);
const download = async (page, locator) => {
  const [d] = await Promise.all([page.waitForEvent('download'), locator.click()]);
  return { name: d.suggestedFilename(), buffer: await (await import('node:fs/promises')).readFile(await d.path()), mimeType: 'application/octet-stream' };
};

test('Eigene Verordnung ergänzen, vergleichen, speichern, entfernen und erneut einlesen', async ({ page }) => {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(app);
  const bar = page.locator('#btn-library');
  const input = page.locator('#library-files');
  const tab = page.locator('[role=tab][data-work="eu32030R0001"]');
  const result = page.locator('#library-result');
  await bar.click();
  await input.setInputFiles([later, base]);
  await expect(result).toContainText('Neu eingelesene Dateien: 2');
  await expect(tab).toHaveCount(1);
  await input.setInputFiles(base);
  await expect(result).toContainText('Neu eingelesene Dateien: 0');
  const pkg = await download(page, page.getByRole('button', { name: 'Paket speichern' }));
  await result.getByRole('button').click();
  await expect(page.locator('#main')).toContainText('Neuer Text');
  await page.reload();
  await expect(tab).toHaveAttribute('aria-selected', 'true');
  await page.locator('nav.views a[href="#/vergleich"]').click();
  await expect(page.locator('#main')).toContainText('Beispiel');
  await expect(page.locator('#main')).toContainText('Neuer Text');
  await page.locator('nav.views a[href="#/aktualisieren"]').click();
  const project = await download(page, page.locator('#btn-export-project'));
  page.on('dialog', dialog => dialog.accept());
  for (const item of [pkg, project]) {
    await bar.click();
    await page.locator('.lib-entry .btn-danger-ghost').click();
    await expect(tab).toHaveCount(0);
    if (item === pkg) await input.setInputFiles(pkg);
    else {
      await page.locator('nav.views a[href="#/aktualisieren"]').click();
      await page.locator('#project-input').setInputFiles(project);
    }
    await expect(tab).toHaveCount(1);
    expect(await page.evaluate(() => window.__sgk.work('eu32030R0001').stages.length)).toBe(2);
  }
  expect(errors).toEqual([]);
});

test('Fehlerhafte Auswahl ändert die Bibliothek nicht, auch mit französischer Oberfläche', async ({ page }) => {
  await page.goto(app + '#/bibliothek?ui=fr');
  await page.locator('#library-files').setInputFiles([base, file('leer.html', '<p>Erreur</p>')]);
  await expect(page.locator('#library-result')).toContainText('Fichier nº 2');
  await expect(page.locator('.workbar-tab')).toHaveCount(5);
  await expect(page.locator('#main')).not.toContainText('⟦');
});

test('Erlasspaket mit Originaldateien lokal durch die Ansichten prüfen @daten', async ({ page }) => {
  test.skip(!process.env.SGK_PAKET);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(app + '#/bibliothek');
  await page.locator('#library-files').setInputFiles(process.env.SGK_PAKET);
  await expect(page.locator('#library-result')).toContainText('Neu eingelesene Dateien', { timeout: 60000 });
  await page.locator('#library-result button').click();
  for (const id of ['lesen','uebersicht','vergleich','aktualisieren','info']) {
    await page.locator('nav.views a[href="#/' + id + '"]').click();
    const content = page.locator(id === 'uebersicht' ? '.view-overview' : '#main');
    await expect(content).toBeVisible();
    await expect(content).not.toContainText('⟦');
  }
  expect(errors).toEqual([]);
});

test('Link auf ein fehlendes persönliches Werk zeigt keinen fremden Wortlaut', async ({ page }) => {
  await page.goto(app + '#/lesen?w=eu32030R0001&u=art_1');
  await expect(page.getByRole('alert')).toContainText('32030R0001');
  await expect(page.locator('.reader')).toHaveCount(0);
  await page.locator('.workbar-tab[data-work="sgk"]').click();
  await expect(page.locator('.reader')).toBeVisible();
});
