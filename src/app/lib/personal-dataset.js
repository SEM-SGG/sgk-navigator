// Persönliche Bibliothek: Der Datensatz entsteht bei jeder Ergänzung aus den Originaldateien.
// Damit lassen sich auch ältere Stände und weitere Sprachen nachträglich einordnen.
import { parseEurLex, parseRecitals, recitalsSourceText, sourceText } from '../../core/parser.js';
import { buildDataset, getVersion, changesOfStage } from '../../core/model.js';
import { tokens } from '../../core/text.js';
import { withLabelInText, labelsOutOfText, alignKeysToMajority, keepOriginWithoutTextChange } from './uploadnorm.js';
import { isMhtml } from './decode.js';

const LANGS = ['de', 'fr', 'en'];
const RECITALS = { de: 'Erwägungsgründe', fr: 'Considérants', en: 'Recitals' };
const isCorrection = (c) => /R\(\d+\)$/.test(c);

function fail(code, index = -1) {
  throw Object.assign(new Error(code), { code, index });
}

function parse(source, index, DOMParser) {
  if (typeof source?.html !== 'string' || isMhtml(source.html)) fail('invalid', index);
  let p;
  try { p = parseEurLex(source.html, { DOMParser }); }
  catch { fail('invalid', index); }
  if (!p.celex || !p.units.some((u) => u.type === 'article' && u.blocks.length)) fail('invalid', index);
  if (!/^3(?:19|20)\d{2}R\d{4}$/.test(p.baseCelex)) fail('unsupported', index);
  if (!LANGS.includes(p.lang)) fail('language', index);
  if (!p.date || !Number.isFinite(Date.parse(p.date)) || new Date(p.date).toISOString().slice(0, 10) !== p.date) fail('date', index);
  if ((source.celex != null && source.celex !== p.celex) || (source.lang != null && source.lang !== p.lang)) fail('mismatch', index);
  if (new Set(p.units.map((u) => u.id)).size !== p.units.length) fail('coverage', index);
  return p;
}

// Gleiche Wortfolge wie bei scripts/validate-works.mjs. Im Browser genügt der direkte
// Vergleich der normalisierten Wörter, auch für grosse Anhänge ohne aufwendigen Diff.
function checkText(source, output, index) {
  const a = tokens(source), b = tokens(output);
  if (a.length !== b.length || a.some((word, i) => word !== b[i])) fail('coverage', index);
}

function blockText(blocks) {
  return blocks.filter((b) => b.ty !== 'img').map((b) => [b.l, b.t].join(' ')).join(' ');
}

function verify(dataset, stage, lang, html, index, DOMParser) {
  const order = new Map(dataset.stages.map((s) => [s.id, s.order]));
  const text = [];
  for (const entry of dataset.toc) {
    if (entry.type === 'recitals') continue;
    if (entry.heading) {
      const heading = entry.heading[lang]?.findLast((h) => order.get(h.from) <= stage.order);
      if (heading) text.push(heading.label, heading.text);
    } else {
      const v = getVersion(dataset, entry.id, lang, stage.id);
      if (v && !v.repealed) text.push(v.label, v.title, blockText(v.blocks));
    }
  }
  const src = sourceText(html, { DOMParser, imageText: false });
  if (!src) fail('coverage', index);
  checkText(src, text.join(' '), index);
}

function addRecitals(dataset, files, DOMParser) {
  const versions = {};
  for (const [lang, { html, index }] of files) {
    const { recitals } = parseRecitals(html, { DOMParser });
    const blocks = recitals.flatMap(({ sub, ...head }) => [head, ...sub]).map(({ k, d = 0, l = '', t, fn }) =>
      ({ k, d, l, t, o: dataset.work.celex, ...(fn ? { fn } : {}) }));
    checkText(recitalsSourceText(html, { DOMParser }), blockText(blocks), index);
    if (blocks.length) versions[lang] = [{ stage: 's00', label: RECITALS[lang], title: '', blocks }];
  }
  if (!Object.keys(versions).length) return;
  const meta = { id: 'rct', type: 'recitals', num: null };
  dataset.units.rct = { ...meta, versions };
  dataset.toc.unshift({ ...meta, parent: null, from: 's00', to: null });
}

function numberOf(celex) {
  const year = celex.slice(1, 5), number = Number(celex.slice(6, 10));
  return year < '2015' ? `${number}/${year}` : `${year}/${number}`;
}

function makeAct(celex, kind, stage) {
  return {
    celex, kind, number: numberOf(celex), title: {}, stage: stage?.id || null,
    published: kind === 'base' && stage ? stage.date : null, changes: [],
    application: { status: 'unknown', date: null }, confidence: 'check',
    eurlex: `https://eur-lex.europa.eu/legal-content/DE/TXT/?uri=CELEX:${celex}`,
    ...(kind === 'corrigendum' ? { corrects: celex.replace(/R\(\d+\)$/, '') } : {}),
  };
}

// Nur Änderungen mit einem eindeutigen Herkunftsmarker einem Akt zuschreiben.
// Die Zuordnung der Fassung zu einem Datum sagt nichts über die Anwendbarkeit aus.
function recordChanges(dataset, stage, byLang, acts) {
  const byAct = new Map();
  for (const lang of stage.langs) {
    const units = new Map(byLang[lang].units.map((u) => [u.id, u]));
    for (const { unit, key, change } of changesOfStage(dataset, stage.id, lang)) {
      const v = getVersion(dataset, unit, lang, stage.id);
      const block = v?.blocks.find((b) => b.k === key);
      const celex = key === '_title' ? units.get(unit)?.titleOrigin : block?.o;
      if (!celex || celex === dataset.work.celex || block?.x || !acts.has(celex)) continue;
      if (!stage.acts.includes(celex)) stage.acts.push(celex);
      if (!byAct.has(celex)) byAct.set(celex, new Map());
      const changes = byAct.get(celex);
      if (!changes.has(unit)) {
        const prev = getVersion(dataset, unit, lang, dataset.stages[stage.order - 1].id);
        const action = change === 'inserted' && (!prev || prev.repealed) ? 'inserted' : 'amended';
        changes.set(unit, { unit, key: null, action, keys: [], stage: stage.id, applicableFrom: null });
      }
      const keys = changes.get(unit).keys;
      if (key !== '_title' && !keys.includes(key)) keys.push(key);
    }
  }
  for (const [celex, changes] of byAct) acts.get(celex).changes.push(...changes.values());
  if (stage.acts.length) stage.act = stage.acts[0];
}

/** Liest ein Werk ein. Bei merge stehen die schon gespeicherten Quellen zuerst und haben Vorrang. */
export function buildPersonalDataset(sources, { DOMParser = globalThis.DOMParser, merge = false } = {}) {
  if (!Array.isArray(sources) || !sources.length) fail('invalid');
  const groups = new Map(), accepted = [], warnings = new Set();
  let base;
  for (const [index, source] of sources.entries()) {
    const p = parse(source, index, DOMParser);
    base ||= p.baseCelex;
    if (base !== p.baseCelex) fail('mixed', index);
    const { celex, date, kind, lang } = p;
    if (!groups.has(celex)) groups.set(celex, { celex, date, kind, files: new Map() });
    const group = groups.get(celex);
    if (group.date !== date) fail('date', index);
    if (group.files.has(lang)) {
      if (merge) continue;
      fail('duplicate', index);
    }
    if (p.hasFigures) warnings.add('images');
    group.files.set(lang, { p, index, html: source.html });
    accepted.push({ html: source.html, celex, lang });
  }
  if (!groups.has(base)) warnings.add('base');
  const langs = LANGS.filter((l) => accepted.some((s) => s.lang === l));
  const number = numberOf(base);
  const abbr = { de: 'VO ' + number, fr: 'Règl. ' + number, en: 'Reg. ' + number };
  const work = { id: 'eu' + base, celex: base, full: false, personal: true, number, abbr, title: {}, short: {} };
  const acts = new Map([[base, makeAct(base, 'base', null)]]);
  const sorted = [...groups.values()].sort((a, b) => a.date.localeCompare(b.date) || b.celex.localeCompare(a.celex));
  if (groups.has(base) && sorted[0].celex !== base) fail('date', sorted[0].files.values().next().value.index);
  const input = sorted.map(({ celex, date, kind, files }, order) => {
    const stage = {
      id: kind === 'oj' ? 's00' : 's' + celex.slice(-8), order, date, source: { kind, celex },
      langs: langs.filter((l) => files.has(l)), acts: [],
    };
    if (stage.langs.length < langs.length) warnings.add('languages');
    if (kind === 'oj') {
      stage.acts.push(base);
      acts.set(base, makeAct(base, 'base', stage));
    }
    const byLang = {};
    for (const lang of stage.langs) {
      const { p } = files.get(lang);
      if (p.workTitle) work.title[lang] ||= p.workTitle;
      byLang[lang] = withLabelInText(p);
      for (const mod of p.modifiers) {
        if (!/^3\d{4}[A-Z]\d{4}(?:R\(\d+\))?$/.test(mod.celex) || mod.celex === base) continue;
        if (!acts.has(mod.celex)) {
          acts.set(mod.celex, makeAct(mod.celex, isCorrection(mod.celex) ? 'corrigendum' : 'amendment', stage));
          stage.acts.push(mod.celex);
        }
        if (mod.published) acts.get(mod.celex).published ||= mod.published;
        if (mod.title) acts.get(mod.celex).title[lang] ||= mod.title;
      }
    }
    stage.acts.sort((a, b) => isCorrection(a) - isCorrection(b));
    stage.act = stage.acts[0] || celex;
    return { stage, byLang };
  });
  acts.get(base).title = work.title;
  for (const l of LANGS) work.short[l] = work.title[l] || Object.values(work.title)[0] || abbr[l];
  const dataset = buildDataset(input, null, { work, langs });
  labelsOutOfText(dataset);
  for (const unit of Object.values(dataset.units)) for (const versions of Object.values(unit.versions)) {
    for (const v of versions) for (const b of v.blocks) if (b.ty === 'img') b.asset = null;
  }
  for (const stage of dataset.stages) {
    if (stage.langs.length === 3) alignKeysToMajority(dataset, stage.id);
    keepOriginWithoutTextChange(dataset, stage.id);
    const { files } = sorted[stage.order];
    for (const [lang, { html, index }] of files) verify(dataset, stage, lang, html, index, DOMParser);
    if (stage.order) recordChanges(dataset, stage, input[stage.order].byLang, acts);
  }
  if (groups.has(base)) addRecitals(dataset, groups.get(base).files, DOMParser);
  return { work, dataset, acts: [...acts.values()], warnings: [...warnings], sources: accepted };
}
