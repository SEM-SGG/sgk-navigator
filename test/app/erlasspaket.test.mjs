import test from 'node:test';
import assert from 'node:assert/strict';
import { strToU8, zipSync } from 'fflate';
import { makePackage, unpack, readSelection, FILE_LIMIT } from '../../src/app/lib/erlasspaket.js';

const celex = '32030R0001';
const sources = [{ celex, lang: 'de', html: '<p>Änderung</p>' }];
test('ZIP enthält die Quellen eines Werks, ohne Begleitdaten des Projekts', () => {
  const bytes = makePackage({ work: { celex }, sources, basket: ['intern'] });
  assert.deepEqual(unpack(bytes), { celex, sources, missing: [] });
});
test('Keine leeren, fremden oder gemischten Archive und keine zu grossen HTML-Dateien', async () => {
  const bad = { format: 'sgk-erlasspaket', version: 1, celex, sources: [{ celex: '32021R0002', lang: 'de', file: '32021R0002_DE.html' }] };
  for (const files of [{}, { '../test': strToU8('a') }, { 'manifest.json': strToU8(JSON.stringify(bad)), '32021R0002_DE.html': strToU8('a') }]) {
    assert.throws(() => unpack(zipSync(files)), { code: 'archive' });
  }
  await assert.rejects(readSelection([{ size: FILE_LIMIT + 1, name: 'abc.html' }]), { code: 'size' });
});
