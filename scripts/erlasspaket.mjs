#!/usr/bin/env node
// node scripts/erlasspaket.mjs 32009R0810 de,fr,en <neuer Ordner>
// Der Workflow verpackt genau diesen Ordner als ZIP. Keine Schreibzugriffe auf die eingebetteten Daten.
import { appendFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DOMParser } from './lib-dom.mjs';
import { consolidatedVersions, fetchDoc } from './lib-fetch.mjs';
import { compareTokens, concatParsed } from './lib-cover.mjs';
import { parseEurLex, sourceText } from '../src/core/parser.js';
import { buildPersonalDataset } from '../src/app/lib/personal-dataset.js';
import { FILE_LIMIT, PACKAGE_LIMIT } from '../src/app/lib/erlasspaket.js';
import { decodeHtml } from '../src/app/lib/decode.js';

function inspect(bytes, celex, lang) {
  const html = decodeHtml(bytes);
  const p = parseEurLex(html, { DOMParser });
  if (p.celex !== celex || p.lang !== lang || !p.date || !p.units.some(u => u.type === 'article' && u.blocks.length)) {
    throw new Error('CELEX-Nummer, Sprache, Datum oder Artikel nicht eindeutig erkannt');
  }
  const text = sourceText(html, { DOMParser, imageText: false });
  const { srcTokens, missing, extra } = compareTokens(text, concatParsed(p), { maxGaps: 0 });
  if (!srcTokens) throw new Error('Wortlaut nicht prüfbar');
  return { srcTokens, missing, extra, images: p.hasFigures };
}

export function buildPackage(base, langs, out, { list = consolidatedVersions, fetch = fetchDoc } = {}) {
  const celex = String(base).trim().toUpperCase();
  if (!/^3\d{4}R\d{4}$/.test(celex)) throw new Error('CELEX-Nummer einer Verordnung erwartet, z. B. 32009R0810.');
  const languages = [...new Set(String(langs).toLowerCase().split(',').map(l => l.trim()))];
  if (!languages.every(l => ['de', 'fr', 'en'].includes(l))) throw new Error('Sprachen mit Komma trennen, z. B. de,fr,en.');
  if (!out) throw new Error('Ausgabeordner fehlt.');
  const versions = [...new Set(list(celex))].sort();
  if (!versions.every(v => /^0\d{4}R\d{4}-\d{8}$/.test(v) && v.slice(1, 10) === celex.slice(1))) {
    throw new Error('Unerwartete CELEX-Nummer in der Liste der Fassungen.');
  }

  // Keine früheren Dateien ins Paket übernehmen. In den Ausgabeordner gelangen nur überprüfte Quellen.
  mkdirSync(out);
  const scratch = mkdtempSync(join(tmpdir(), 'sgk-erlasspaket-'));
  const sources = [], missing = [];
  let size = 0;
  try {
    for (const id of [celex, ...versions]) {
      for (const lang of languages) {
        const result = fetch(scratch, id, lang);
        if (result.status === 'fehlt') {
          missing.push({ celex: id, lang, reason: 'nicht ladbar' });
          continue;
        }
        const bytes = readFileSync(result.file);
        if (bytes.length > FILE_LIMIT || (size += bytes.length) > PACKAGE_LIMIT) {
          throw new Error('Das Paket ist zu gross. Wähle weniger Sprachen oder lade einzelne Fassungen als HTML.');
        }
        let check;
        try {
          check = inspect(bytes, id, lang);
        } catch (e) {
          missing.push({ celex: id, lang, reason: e.message });
          continue;
        }
        const file = `${id}_${lang.toUpperCase()}.html`;
        writeFileSync(join(out, file), bytes);
        sources.push({ celex: id, lang, file, src: result.src, check });
      }
      if (!sources.length) throw new Error(`Keine lesbare Amtsblattfassung für ${celex}. ${missing.map(m => m.lang + ': ' + m.reason).join(', ')}`);
    }
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
  // Dasselbe Modell und dieselbe Wortlautprüfung wie beim späteren Import verwenden.
  try {
    buildPersonalDataset(sources.map(({ celex, lang, file }) => ({
      celex, lang, html: decodeHtml(readFileSync(join(out, file))),
    })), { DOMParser });
  } catch (error) {
    const file = sources[error.index]?.file || celex;
    throw new Error('Importprüfung für ' + file + ' fehlgeschlagen: ' + error.message);
  }
  const manifest = { format: 'sgk-erlasspaket', version: 1, celex, languages, sources, missing };
  writeFileSync(join(out, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
  return manifest;
}

/** Bericht für die Zusammenfassung des Laufs: fehlende Fassungen, Abweichungen im Wortlaut und Bilder getrennt. */
export function packageReport({ celex, sources, missing }) {
  const files = (n) => (n === 1 ? '1 HTML-Datei' : `${n} HTML-Dateien`);
  const report = [
    `## Erlasspaket ${celex}`, '',
    `Das Paket enthält ${files(sources.length)}. Lade das ZIP unter **Artifacts** herunter und öffne es direkt im SGK-Navigator.`, '',
  ];
  if (missing.length) {
    report.push('### Fehlende Fassungen', '');
    for (const m of missing) report.push(`- Fehlt im Paket: ${m.celex} ${m.lang.toUpperCase()}.`);
    report.push('');
  }

  report.push('### Wortlaut', '');
  const deviations = sources.filter(({ check }) => check.missing || check.extra);
  if (!deviations.length) report.push('Keine Abweichungen: Der eingelesene Wortlaut stimmt in allen Dateien des Pakets mit der Quelle überein.');
  else {
    report.push('Vergleiche diese Dateien mit EUR-Lex. Der eingelesene Wortlaut weicht von der Quelle ab:', '');
    for (const { celex: id, lang, check } of deviations) report.push(`- ${id} ${lang.toUpperCase()}: fehlende Wörter ${check.missing}, zusätzliche Wörter ${check.extra}.`);
  }
  report.push('');

  const images = new Map();
  for (const { celex: id, lang, check } of sources) if (check.images) images.set(id, [...(images.get(id) || []), lang.toUpperCase()]);
  if (images.size) {
    report.push('### Bilder', '', 'Diese Dateien enthalten Bilder oder verweisen auf solche. Text in Bildern prüft der Ablauf nicht. Sieh sie bei Bedarf im Original auf EUR-Lex an:', '');
    for (const [id, langs] of images) report.push(`- ${id}: ${langs.join(', ')}`);
    report.push('');
  }
  return report.join('\n');
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const manifest = buildPackage(process.argv[2], process.argv[3], process.argv[4]);
  const summary = packageReport(manifest);
  console.log(summary);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary);
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `celex=${manifest.celex}\n`);
}
