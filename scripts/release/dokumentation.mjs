// Produktdokumentation: Quelle docs/sgk-navigator-dokumentation.html, veröffentlicht als eine einzelne Datei
// (dokumentation.html auf der Download-Seite, scripts/build-site.mjs). In der Quelle steht statt der Version der Platzhalter
// {{VERSION}}; Bilder und Schriften sind relative Pfade (docs/dokumentation/bilder/, node_modules/@fontsource/, src/app/assets/).
// buildDoc() setzt die Version ein und bettet die Dateien ein. scripts/check-dokumentation.mjs prüft die Quelle.
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, dirname, extname } from 'node:path';

export const DOC_FILE = 'docs/sgk-navigator-dokumentation.html';
export const IMAGE_DIR = 'docs/dokumentation/bilder';
export const PLACEHOLDER = '{{VERSION}}';

const TYPES = { '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
// relativer Pfad in Anführungszeichen oder url(…)
const FILE = /(?<=["'(])(?:\.\.\/|dokumentation\/)[\w@./-]+\.(?:webp|png|svg|woff2)(?=["')])/g;
// fest eingetragene Version: «Version 2026.12.02», «Versione …», «(v…)», «Tag v…»
const FIXED = /(\b[Vv]ersione? |\(v|\b[Tt]ag v)(\d{4}\.\d{2}\.\d{2}(?:-\d+)?)(?![\d.])/g;

/** Alle eingebundenen Dateien, relativ zum Ordner docs/. */
export const docFiles = (html) => [...new Set(String(html).match(FILE) || [])];

/** Prüft die Quelle. Ergebnis: { errors: [Meldung], placeholders, images }. root: Wurzelverzeichnis des Repositorys. */
export function checkDoc(html, root) {
  const errors = [];
  const placeholders = html.split(PLACEHOLDER).length - 1;
  html.split(/\r?\n/).forEach((line, i) => {
    for (const m of line.matchAll(FIXED)) errors.push(`Zeile ${i + 1}: «${m[0]}» ist fest eingetragen. Schreibe «${m[1]}${PLACEHOLDER}»; der Bau setzt die Version aus CHANGELOG.md ein.`);
    if (/data:[\w/+.-]+;base64,/.test(line)) errors.push(`Zeile ${i + 1}: Eingebettete Datei (data:…). Lege sie unter ${IMAGE_DIR}/ ab und trage den Pfad «dokumentation/bilder/…» ein; der Bau bettet sie ein.`);
  });
  if (!placeholders) errors.push(`Kein Platzhalter ${PLACEHOLDER} gefunden. Erwartet ist er im Titel, in der Kopfzeile und im Seitenkopf.`);
  const files = docFiles(html);
  for (const f of files) if (!existsSync(join(root, dirname(DOC_FILE), f))) errors.push(`Datei fehlt: ${f} (relativ zu docs/).`);
  const images = readdirSync(join(root, IMAGE_DIR));
  for (const f of images) if (!files.includes(`dokumentation/bilder/${f}`)) errors.push(`${IMAGE_DIR}/${f} wird nirgends verwendet. Lösche die Datei oder binde sie ein.`);
  return { errors, placeholders, images: images.length };
}

/** Fertige Datei: Version eingesetzt, alle Dateien eingebettet. */
export function buildDoc(html, version, root) {
  if (!/^\d{4}\.\d{2}\.\d{2}(-\d+)?$/.test(version || '')) throw new Error(`Version «${version}» hat nicht die Form JJJJ.MM.TT.`);
  return html.replaceAll(PLACEHOLDER, version)
    .replace(FILE, (f) => `data:${TYPES[extname(f)]};base64,${readFileSync(join(root, dirname(DOC_FILE), f)).toString('base64')}`);
}
