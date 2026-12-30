// Seitenbilder direkt in die PDF-Datei (src/app/lib/pngpdf.js): deckende PNG unverändert, alle anderen über jsPDF.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { inflateSync } from 'node:zlib';
import sharp from 'sharp';
import { jsPDF } from 'jspdf';
import { rgbPng, embedPngDirectly } from '../../src/app/lib/pngpdf.js';

const W = 40, H = 30;
const image = (channels) => sharp(Buffer.from(Array.from({ length: W * H * channels }, (_, i) => (i * 7) % 251)), { raw: { width: W, height: H, channels } });
const png = async (channels, options = {}) => new Uint8Array(await image(channels).png(options).toBuffer());
const pdfWith = async (bytes) => {
  const pdf = embedPngDirectly(new jsPDF({ compress: true }));
  pdf.addImage(bytes, 'PNG', 10, 10, 40, 30, undefined, 'FAST');
  return Buffer.from(pdf.output('arraybuffer')).toString('latin1');
};

test('rgbPng: Masse und Bilddaten eines deckenden PNG, auch bei mehreren IDAT-Blöcken', async () => {
  const p = rgbPng(await png(3));
  assert.deepEqual([p.width, p.height], [W, H]);
  assert.equal(inflateSync(p.data).length, H * (W * 3 + 1));
  // denselben Datenstrom in zwei IDAT-Blöcke teilen
  const chunk = (type, body) => { const b = Buffer.alloc(12 + body.length); b.writeUInt32BE(body.length); b.write(type, 4, 'latin1'); Buffer.from(body).copy(b, 8); return b; };
  const head = Buffer.alloc(13); head.writeUInt32BE(W); head.writeUInt32BE(H, 4); head[8] = 8; head[9] = 2;
  const parts = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', head), chunk('IDAT', p.data.subarray(0, 50)), chunk('IDAT', p.data.subarray(50)), chunk('IEND', [])]);
  assert.deepEqual(rgbPng(new Uint8Array(parts)).data, p.data);
});

test('rgbPng: Alphakanal, Palette, Interlace, abgeschnittene und fremde Dateien nicht direkt', async () => {
  const ok = await png(3);
  for (const b of [await png(4), await png(3, { palette: true }), await png(3, { progressive: true }), ok.subarray(0, 60), new Uint8Array([0xff, 0xd8, 0xff]), new Uint8Array()]) assert.equal(rgbPng(b), null);
});

test('PDF: deckendes PNG steht unverändert in der Datei, PNG mit Alphakanal geht weiter über jsPDF', async () => {
  const bytes = await png(3), direct = await pdfWith(bytes);
  assert.match(direct, /\/Predictor 15 \/Colors 3 \/BitsPerComponent 8 \/Columns 40/);
  assert.ok(direct.includes(Buffer.from(rgbPng(bytes).data).toString('latin1')));
  const alpha = await pdfWith(await png(4));
  assert.match(alpha, /\/Predictor 11 /);
  assert.match(alpha, /\/SMask/);
});
