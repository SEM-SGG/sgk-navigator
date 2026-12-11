import { test, expect } from '@playwright/test';
import { fulfillSparql, sparqlBinding } from './helpers.mjs';

const app = new URL('../../dist/sgk-navigator.html', import.meta.url).href;

test('Bibliothek sucht nur auf Knopfdruck und zeigt passende HTML-Links und Paketangaben', async ({ page }) => {
  const queries = [];
  await page.route('https://publications.europa.eu/webapi/rdf/sparql**', (route) => {
    const q = new URL(route.request().url()).searchParams.get('query');
    queries.push(q);
    const version = '02009R0810-20240202';
    let rows = [];
    if (q.includes('?lang ?title')) rows = [{ lang: 'DEU', title: 'Visakodex' }, { lang: 'FRA', title: 'Code des visas' }];
    if (q.includes('act_consolidated_based_on_resource_legal')) rows = [{ celex: version, date: '2024-02-02' }];
    if (q.includes('VALUES ?celex')) rows = [{ celex: version, langs: 'DEU,ENG' }];
    if (q.includes('?titleFr')) rows = [{ celex: '32009R0810R(01)', rel: 'http://publications.europa.eu/ontology/cdm#resource_legal_corrects_resource_legal' }];
    return fulfillSparql(route, rows.map(sparqlBinding));
  });
  await page.goto(app + '#/bibliothek?ui=de');
  const field = page.locator('#erlass-query');
  await field.fill('https://example.org/?uri=CELEX:32009R0810');
  await page.locator('#erlass-search').click();
  await expect(page.getByText(/Gib eine EU-Verordnung an/)).toBeVisible();
  await field.fill('https://eur-lex.europa.eu/legal-content/DE/TXT/?uri=CELEX:32009R0810&extra=verwerfen');
  expect(queries).toHaveLength(0);
  await field.press('Enter');
  const result = page.locator('#erlass-result');
  await expect(result).toContainText('Visakodex');
  expect(queries.some((q) => q.includes('32009R0810'))).toBeTruthy();
  expect(queries.some((q) => q.includes('verwerfen'))).toBeFalsy();
  const html = result.locator('a[href*="02009R0810-20240202"]');
  await expect(html).toHaveCount(2);
  await result.getByLabel('EN', { exact: true }).uncheck();
  await expect(html).toHaveCount(1);
  await expect(html).toHaveAttribute('href', 'https://eur-lex.europa.eu/legal-content/DE/TXT/HTML/?uri=CELEX:02009R0810-20240202');
  await result.locator('summary').filter({ hasText: 'Paket auf GitHub erstellen' }).click();
  await expect(result.getByText('de,fr', { exact: true })).toBeVisible();
  await expect(result.getByRole('link', { name: 'Paket auf GitHub erstellen' })).toHaveAttribute('href', /workflows\/erlasspaket\.yml$/);
  await result.locator('summary').filter({ hasText: 'Zugehörige Akte' }).click();
  await expect(result.getByText('Berichtigung', { exact: true })).toBeVisible();
  await field.fill('2016/399');
  await expect(result).toHaveCount(0);
  await field.press('Enter');
  await expect(result.getByRole('link', { name: 'Aktualisieren' })).toHaveAttribute('href', /^#\/aktualisieren/);
  await expect(result.locator('a[href*="erlasspaket.yml"]')).toHaveCount(0);
});
