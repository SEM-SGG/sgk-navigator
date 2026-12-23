// Persönliche Rechtsakte werden getrennt von den eingebetteten Werken gespeichert.
import { buildPersonalDataset } from './lib/personal-dataset.js';
import { kvGet, saveLibrary } from './lib/store.js';
import { setPersonalWorks, workById, workOfCelex } from './library.js';
import { basketStore } from './app.js';
import { problem } from './lib/erlasspaket.js';
import { t, has } from './lib/i18n.js';

let library = { revision: 0, entries: [] };
export const personalWorks = () => library.entries.filter(x => workById(x.work.id)?.personal);

export async function loadPersonal() {
  library = await kvGet('library', library);
  if (library.entries.length) setPersonalWorks(library.entries);
}

async function save(entries) {
  const next = { revision: library.revision + 1, entries };
  try { await saveLibrary(library.revision, next); }
  catch (e) { throw problem(e?.code === 'changed' ? 'changed' : 'storage'); }
  library = next;
  setPersonalWorks(entries);
}

export function personalError(err) {
  const key = has('personal.error.' + err.code) ? err.code : 'invalid';
  return t('personal.error.' + key) + (err.index >= 0 ? ' ' + t('personal.file', { n: err.index + 1 }) : '');
}

function combine({ sources, missing = [], celex }, entries) {
  if (!Array.isArray(sources) || !sources.length || sources.some(s => typeof s?.html !== 'string') || !Array.isArray(missing)) throw problem('invalid');
  const incoming = buildPersonalDataset(sources);
  if (celex && incoming.work.celex !== celex) throw problem('mismatch');
  const id = workOfCelex(incoming.work.celex);
  if (id && !workById(id).personal) throw problem('embedded');
  const previous = entries.find(x => x.work.celex === incoming.work.celex);
  const result = previous ? buildPersonalDataset([...previous.sources, ...incoming.sources], { merge: true }) : incoming;
  const gaps = new Map();
  for (const { celex, lang } of [...(previous?.missing || []), ...missing]) {
    if (typeof celex !== 'string' || !['de','fr','en'].includes(lang)) throw problem('archive');
    gaps.set(celex + lang, { celex, lang });
  }
  for (const s of result.sources) gaps.delete(s.celex + s.lang);
  result.missing = [...gaps.values()];
  if (result.missing.length) result.warnings.push('missing');
  if (previous) entries[entries.indexOf(previous)] = result;
  else entries.push(result);
  return { result, added: result.sources.length - (previous?.sources.length || 0) };
}

// Erst nach Prüfung sämtlicher Werke speichern. Bei einer fehlerhaften Datei bleibt die Bibliothek erhalten.
export async function importPersonal(groups) {
  const entries = [...library.entries];
  const reports = groups.map(group => combine(group, entries));
  if (reports.length) await save(entries);
  return reports;
}

export async function removePersonal(id) {
  if (!workById(id)?.personal) throw problem('embedded');
  if (basketStore.get().some(item => item.w === id)) throw problem('basket');
  await save(library.entries.filter(x => x.work.id !== id));
}
