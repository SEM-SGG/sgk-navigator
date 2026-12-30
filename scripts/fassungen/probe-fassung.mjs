// Probe mit künstlicher neuer Fassung: prüft, ob der Workflow «Fassungen» eine neue konsolidierte Fassung einbauen kann,
// ohne dass ein Test nur deshalb scheitert, weil er den heutigen Datenstand erwartet (feste Stände, Zahlen, Daten).
// Kopiert das Repository in einen eigenen Ordner, hängt dort jedem Rechtsakt einen erfundenen Stand an (geänderte und neue
// Bestimmungen, erfundener Akt), zieht wie scripts/apply-fassungen.mjs die abgeleiteten Daten, die Version und
// CHANGELOG.md nach und lässt dort dieselben Tests laufen wie der Workflow (scripts/fassungen-pr.mjs, TESTS).
// Das Repository selbst bleibt unverändert. Ohne Netz, ohne raw/. Läuft bei jedem Pull Request (Workflow «CI»).
//
// Aufruf im Wurzelverzeichnis:
//   node scripts/fassungen/probe-fassung.mjs [--out <ordner>] [--test] [--shard 1/4|uebrige] [--works sgk,ees] [--date JJJJ-MM-TT]
//   --test: danach die Tests im Ordner ausführen; ohne --test nur den Ordner anlegen (zum Nachstellen eines Fehlers)
//   --shard: nur ein Teil der Tests, i/n der Oberflächentests oder uebrige (CI, mehrere Maschinen; scripts/fassungen-pr.mjs)
import { readFileSync, writeFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, cpSync, symlinkSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { insertChangelog, changelogEntries, latestVersion, nextVersion, fmtDateDe } from '../release/changelog.mjs';
import { parseVersion } from '../../src/app/lib/updatecheck.js';
import { nextStageId, sgkNote, LANGS, DERIVED_BUILDS } from './einbau-lib.mjs';
import { COMMIT_FILES } from '../fassungen-pr.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../..');

/** Datum der künstlichen Fassung: fest, damit das Ergebnis nicht vom Tag des Laufs abhängt, und jünger als jede echte Fassung. */
export const PROBE_DATE = '2029-12-01';
export const PROBE_ACT = '32029R9001';

const L3 = (de, fr, en) => ({ de, fr, en });
const SENTENCE = L3('Künstlicher Satz für den Test; Artikel 9 bleibt unberührt.', 'Phrase artificielle pour le test; l’article 9 n’est pas affecté.', 'Artificial sentence for the test; Article 9 shall remain unaffected.');
const LABEL = L3('Artikel', 'Article', 'Article');
// SGK: Art. 8 und 30, weil viele Tests Art. 8 verwenden. Weitere Rechtsakte: ein Artikel genügt.
const AMENDED = { sgk: ['art_8', 'art_30'], ees: ['art_6'], etias: ['art_6'], vis: ['art_6'], iop: ['art_6'] };

/**
 * Hängt dem Datensatz (wird verändert) einen erfundenen Stand an: In jeder Bestimmung aus amended erhält der erste Absatz
 * einen Satz und die Bestimmung einen neuen Schlussblock; hinter der letzten davon kommt ein neuer Artikel «…z» hinzu.
 * Ergebnis: { stage, changes } (changes wie in den Akten-Listen: unit, action, keys).
 */
export function addProbeStage(ds, { date = PROBE_DATE, act = PROBE_ACT, amended = [] } = {}) {
  const last = [...ds.stages].sort((a, b) => a.order - b.order).at(-1);
  const id = nextStageId(ds.stages.map((s) => s.id));
  const celex = `0${ds.work.celex.slice(1)}-${date.replaceAll('-', '')}`;
  const sgk = !last.acts;
  const stage = { id, act, ...(sgk ? {} : { acts: [act] }), order: last.order + 1, date, source: { kind: last.source.kind, celex, note: sgkNote(date, sgk) }, langs: [...LANGS] };
  ds.stages.push(stage);
  const changes = [];
  for (const uid of amended) {
    const changed = new Set(), added = new Set();
    for (const l of LANGS) {
      const v = structuredClone(ds.units[uid].versions[l].at(-1));
      const b = v.blocks.find((x) => x.t && !x.ty);
      v.stage = id;
      b.t += ' ' + SENTENCE[l]; b.o = act; changed.add(b.k);
      v.blocks.push({ k: 'p99', d: 0, l: '(99)', t: SENTENCE[l], o: act }); added.add('p99');
      ds.units[uid].versions[l].push(v);
    }
    changes.push({ unit: uid, action: 'amended', keys: [...changed], added: [...added] });
  }
  const at = ds.toc.findIndex((t) => t.id === amended.at(-1));
  const after = ds.toc[at], num = after.num + 'z', uid = after.id + 'z';
  ds.toc.splice(at + 1, 0, { ...structuredClone(after), id: uid, num, from: id, to: null });
  const unit = { id: uid, type: 'article', num, versions: {} };
  for (const l of LANGS) unit.versions[l] = [{ stage: id, label: `${LABEL[l]} ${num}`, title: SENTENCE[l].split(';')[0], blocks: [{ k: 'p1', d: 0, l: '(1)', t: SENTENCE[l], o: act }] }];
  ds.units = Object.fromEntries(Object.entries(ds.units).flatMap((e) => (e[0] === after.id ? [e, [uid, unit]] : [e])));
  changes.push({ unit: uid, action: 'inserted', keys: ['p1'] });
  return { stage, changes };
}

/**
 * Eintrag des erfundenen Akts für data/acts.json (SGK) bzw. data/works/<werk>.acts.json; acts: die bisherigen Einträge.
 * Veröffentlicht mit der künstlichen Fassung: So zählt ein Eintrag in einem Test nur dann als «neu», wenn sein Datum noch
 * weiter in der Zukunft liegt. Angenommen und anwendbar am Tag nach dem jüngsten erfassten Akt, weil Akte im Navigator
 * nie in der Zukunft angenommen sind (Zeitstrahl).
 */
export function probeAct(stage, changes, acts, { sgk }) {
  const latest = acts.map((a) => a.published || a.adopted || '').sort().at(-1);
  const adopted = new Date(Date.parse(latest + 'T12:00:00Z') + 86400000).toISOString().slice(0, 10);
  const none = L3('Künstlicher Akt für den Test.', 'Acte artificiel pour le test.', 'Artificial act for the test.');
  const number = `(EU) ${stage.act.slice(1, 5)}/${Number(stage.act.slice(6))}`;
  return {
    celex: stage.act, kind: 'amendment', number, topic: L3('Probe', 'essai', 'probe'),
    title: L3(`Verordnung ${number} (künstlicher Akt für den Test)`, `Règlement ${number} (acte artificiel pour le test)`, `Regulation ${number} (artificial act for the test)`),
    adopted, published: stage.date, oj: L3(`ABl. L, ${stage.act}`, `JO L, ${stage.act}`, `OJ L, ${stage.act}`), inForce: adopted,
    application: sgk ? { status: 'applicable', date: adopted, basis: none, note: none, details: [] } : { status: 'unknown', date: null, basis: null, note: none },
    ...(sgk ? { amendingProvision: L3('Art. 1', 'art. 1er', 'Article 1') } : {}),
    changes: sgk
      ? changes.flatMap((c) => (c.action === 'inserted' ? [{ unit: c.unit, key: '', action: 'inserted', applicableFrom: null }]
        : [...c.keys.map((key) => ({ unit: c.unit, key, action: 'replaced', applicableFrom: null })), ...c.added.map((key) => ({ unit: c.unit, key, action: 'inserted', applicableFrom: null }))]))
      : changes.map((c) => ({ unit: c.unit, key: null, action: c.action, keys: [...c.keys, ...(c.added || [])], stage: stage.id, applicableFrom: null })),
    langs: null, eurlex: `https://eur-lex.europa.eu/legal-content/DE/TXT/?uri=CELEX:${stage.act}`, ...(sgk ? { sources: [] } : { stage: stage.id }),
    confidence: 'check', checkNote: sgk ? none : none.de,
  };
}

function copyRepo(out) {
  if (existsSync(out) && readdirSync(out).length) throw new Error(`${out} ist nicht leer.`);
  mkdirSync(out, { recursive: true });
  const r = spawnSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (r.status !== 0) throw new Error(`git ls-files: ${r.stderr}`);
  const files = r.stdout.split('\0').filter((f) => f && existsSync(join(ROOT, f)));
  for (const f of files) cpSync(join(ROOT, f), join(out, f));
  symlinkSync(join(ROOT, 'node_modules'), join(out, 'node_modules'), 'dir');
  return files;
}

/** Legt den Ordner mit der künstlichen Fassung an. Ergebnis: { version, stages: { sgk: 's09', … } }. */
export function makeProbe(out, { works = null, date = PROBE_DATE } = {}) {
  const files = copyRepo(out);
  const P = (f) => join(out, f);
  const read = (f) => JSON.parse(readFileSync(P(f), 'utf8'));
  const stages = {};
  for (const w of read('data/works/index.json')) {
    if (works && !works.includes(w.id)) continue;
    const sgk = w.id === 'sgk';
    const dsFile = sgk ? 'data/dataset.json' : `data/works/${w.dataset}`, actsFile = sgk ? 'data/acts.json' : `data/works/${w.acts}`;
    const ds = read(dsFile), acts = read(actsFile);
    const { stage, changes } = addProbeStage(ds, { date, amended: AMENDED[w.id] });
    acts.push(probeAct(stage, changes, acts, { sgk }));
    writeFileSync(P(dsFile), JSON.stringify(ds));
    writeFileSync(P(actsFile), JSON.stringify(acts, null, 1) + '\n');
    if (sgk) {
      const f = read('data/sgk-fassungen.json');
      f.stages.push({ id: stage.id, celex: stage.source.celex, date, act: stage.act, note: stage.source.note });
      writeFileSync(P('data/sgk-fassungen.json'), JSON.stringify(f, null, 1) + '\n');
    }
    stages[w.id] = stage.id;
    console.log(`${w.abbr.de}: künstlicher Stand ${stage.id} vom ${fmtDateDe(date)} (${stage.source.celex}), geändert ${changes.map((c) => c.unit).join(', ')}`);
  }
  for (const [cmd, args] of DERIVED_BUILDS) {
    const r = spawnSync(cmd, args, { cwd: out, stdio: 'inherit' });
    if (r.status !== 0) throw new Error(`${cmd} ${args.join(' ')} endete mit Code ${r.status ?? r.signal}`);
  }
  const md = readFileSync(P('CHANGELOG.md'), 'utf8');
  const version = nextVersion(parseVersion(latestVersion(md)).date, changelogEntries(md).map((x) => x.version));
  writeFileSync(P('CHANGELOG.md'), insertChangelog(md, version, fmtDateDe(parseVersion(version).date), ['Künstliche Fassung für den Test.']));
  // Alles, was der Einbau ändert, muss auch in den Pull Request gelangen. data/acts.json ergänzt eine Fachperson (Fachangaben).
  const inCommit = (f) => f === 'data/acts.json' || COMMIT_FILES.some((c) => f === c || f.startsWith(c + '/'));
  const lost = files.filter((f) => !inCommit(f) && !readFileSync(join(ROOT, f)).equals(readFileSync(P(f))));
  if (lost.length) throw new Error(`Der Einbau ändert Dateien, die im Pull Request fehlen würden (COMMIT_FILES in scripts/fassungen-pr.mjs): ${lost.join(', ')}`);
  return { version, stages };
}

function main(argv) {
  const o = {};
  for (let i = 0; i < argv.length; i++) {
    if (['--out', '--works', '--date', '--shard'].includes(argv[i])) o[argv[i].slice(2)] = argv[++i];
    else if (argv[i] === '--test') o.test = true;
    else throw new Error(`Unbekannte Option ${argv[i]}`);
  }
  const base = o.out ? resolve(o.out) : mkdtempSync(join(tmpdir(), 'sgk-probe-'));
  const repo = join(base, 'repo');
  const { version } = makeProbe(repo, { works: o.works ? o.works.split(',') : null, date: o.date });
  console.log(`Künstliche Fassung angelegt: ${repo} (Version ${version}).`);
  if (!o.test) return 0;
  const r = spawnSync('node', ['scripts/fassungen-pr.mjs', 'tests', '--out', join(base, 'ergebnis'), ...(o.shard ? ['--shard', o.shard] : [])], { cwd: repo, stdio: 'inherit' });
  if (r.status !== 0) {
    console.error('\nMit einer künstlichen neuen Fassung schlagen Tests fehl. Laufen dieselben Tests ohne sie durch, erwarten sie den heutigen Datenstand (zum Beispiel den jüngsten Stand, eine Anzahl Stände oder ein Datum). Binde die Erwartung an einen festen Stand (test/fester-stand.mjs) oder leite sie aus den Daten ab; sonst scheitert der nächste automatische Einbau. Anleitung: AGENTS.md, Abschnitt «Prüfbefehle».');
    return 1;
  }
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try { process.exit(main(process.argv.slice(2))); } catch (e) { console.error(e.message); process.exit(1); }
}
