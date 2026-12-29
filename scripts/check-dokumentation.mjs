// Prüft die Quelle der Produktdokumentation (docs/sgk-navigator-dokumentation.html): Version als Platzhalter, keine
// eingebetteten Dateien, alle Bilder vorhanden und verwendet. Läuft in «CI» und beim Einbau neuer Fassungen.
// Aufruf im Wurzelverzeichnis: node scripts/check-dokumentation.mjs
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { DOC_FILE, checkDoc } from './release/dokumentation.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const r = checkDoc(readFileSync(root + DOC_FILE, 'utf8'), root);
if (r.errors.length) {
  console.error(`${DOC_FILE}:\n${r.errors.map((e) => '  ' + e).join('\n')}`);
  process.exit(1);
}
console.log(`${DOC_FILE}: in Ordnung (Version an ${r.placeholders} Stellen als Platzhalter, ${r.images} Bilder).`);
