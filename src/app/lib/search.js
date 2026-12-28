// Suche: Fundstellen («8», «Art. 8a», «Art. 6 Abs. 1 Bst. b», «6(1)(b)», «annexe V, partie A») und Volltext mit Wortformen.
import { fold, escapeHtml } from './format.js';
import { parseKey } from './cite.js';
import { stem, isStopword } from './stem.js';

const FR = { bis: 'a', ter: 'b', quater: 'c', quinquies: 'd', sexies: 'e', septies: 'f', octies: 'g', nonies: 'h', decies: 'i' };
const SUFFIX = Object.keys(FR).join('|');
const ORDINALS = [
  ['premier', 'premiere', 'first'], ['deuxieme', 'second'], ['troisieme', 'third'], ['quatrieme', 'fourth'], ['cinquieme', 'fifth'],
  ['sixieme', 'sixth'], ['septieme', 'seventh'], ['huitieme', 'eighth'], ['neuvieme', 'ninth'], ['dixieme', 'tenth'],
];
const ORD = `(?:${ORDINALS.flat().join('|')}|\\d+(?:\\.|er|e|eme|ieme|st|nd|rd|th))`;
const ordinal = (s) => { const i = ORDINALS.findIndex((l) => l.includes(s)); return String(i >= 0 ? i + 1 : parseInt(s, 10)); };

/** Wie fold, dazu gerade Apostrophe (EUR-Lex setzt ’, die Tastatur '). */
const norm = (s) => fold(s).replace(/[’ʼ‘]/g, "'");

// ------------------------------------------------------------------ Fundstellen
const NUM = `(\\d{1,3})\\s*([a-z]|${SUFFIX})?(?![a-z0-9])`;
const withSuffix = (n, x) => n + (x ? FR[x] || x : '');
const LETTER = `([a-z]{1,5}?)(?:\\s+(${SUFFIX}))?(?![a-z0-9])`;
const point = (types) => (m) => m[1].split('.').map((v) => ({ types, v: withSuffix(v, m[2]) }));
/** Glieder nach Artikel oder Anhang: [Muster, Übersetzung in { types, v }]. Typen wie in parseKey (lib/cite.js). */
const TAIL = [
  [`(?:absatz|abs|paragraphe|paragraph|para|par)\\.?\\s*${NUM}`, (m) => [{ types: ['par'], v: withSuffix(m[1], m[2]) }]],
  [`(?:unterabsatz|unterabs|uabs|alinea|al|subparagraph)\\.?\\s*(\\d+)(?![a-z0-9])`, (m) => [{ types: ['sub'], v: m[1] }]],
  [`(${ORD})\\s*(?:unterabsatz|unterabs\\.?|alinea|subparagraph)(?![a-z0-9])`, (m) => [{ types: ['sub'], v: ordinal(m[1]) }]],
  [`(?:spiegelstrich|strich|tiret|indent)\\s*(\\d+)(?![a-z0-9])`, (m) => [{ types: ['dash'], v: m[1] }]],
  [`(${ORD})\\s*(?:spiegelstrich|strich|tiret|indent)(?![a-z0-9])`, (m) => [{ types: ['dash'], v: ordinal(m[1]) }]],
  [`(?:buchstabe|bst|lit|lettre|let)\\.?\\s*${LETTER}\\)?`, (m) => [{ types: ['let'], v: withSuffix(m[1], m[2]) }]],
  [`(?:ziffer|ziff|nummer|nr)\\.?\\s*(\\d+[a-z]?(?:\\.\\d+)*|[ivx]+[a-z]?)()(?![a-z0-9])\\)?`, point(['num', 'rom'])],
  [`(?:points?|pt)\\.?\\s*\\(?(\\d+[a-z]?(?:\\.\\d+)*)(?:\\s+(${SUFFIX}))?(?![a-z0-9])\\)?`, point(['num'])],
  [`(?:points?|pt)\\.?\\s*\\(?${LETTER}\\)?`, (m) => [{ types: ['let', 'rom'], v: withSuffix(m[1], m[2]) }]],
  [`(?:teil|partie|part)\\s*([a-z]?\\d*)(?![a-z0-9])`, (m) => (m[1] ? [{ types: ['part'], v: m[1] }] : null)],
  [`(?:tabelle|tableau|table)\\s*(\\d+)(?![a-z0-9])`, (m) => [{ types: ['table'], v: m[1] }]],
  [`(?:abbildung|figure)\\s*(\\d+)(?![a-z0-9])`, (m) => [{ types: ['img'], v: m[1] }]],
  [`\\(\\s*(\\d+[a-z]?(?:\\.\\d+)*|[a-z]{1,5})\\s*\\)`, (m) => m[1].split('.').map((v) => ({ types: ['par', 'num', 'let', 'rom'], v }))],
  [`${LETTER}\\)`, (m) => [{ types: ['let', 'rom'], v: withSuffix(m[1], m[2]) }]],
].map(([re, f]) => [new RegExp('^' + re), f]);

/**
 * Zerlegt eine Fundstelle: { type: 'article'|'annex'|'recitals', num, path: [{ types, v }] } oder null (kein Verweis).
 * num und v sind klein geschrieben, bei Anhängen gross.
 */
export function parseRef(q) {
  const s = norm(q).replace(/,/g, ' ').replace(/\s+/g, ' ').trim();
  let m = /^(?:erwagungsgrund|erw\.?|considerant|consid\.?|recital)\s*(\d+)$/.exec(s);
  if (m) return { type: 'recitals', num: null, key: 'r' + m[1], path: [] };
  let head = null, rest = '';
  m = new RegExp(`^(?:art(?:ikel|icle|\\.)?\\s*)?${NUM}`).exec(s);
  if (m) { head = { type: 'article', num: withSuffix(m[1], m[2]) }; rest = s.slice(m[0].length); }
  else {
    // Rechtsakte mit einem einzigen Anhang (ETIAS, VIS) führen ihn ohne Nummer als «anx»
    m = /^(?:anhang|annexe?|anx\.?)(?:\s*([ivxlc]+|\d+|anx))?(?![a-z0-9])/.exec(s);
    if (!m) return null;
    head = { type: 'annex', num: (m[1] || 'anx').toUpperCase() };
    rest = s.slice(m[0].length);
  }
  const path = [];
  for (rest = rest.trim(); rest; rest = rest.trim()) {
    let hit = null;
    for (const [re, f] of TAIL) {
      const x = re.exec(rest);
      hit = x && f(x);
      if (hit) { rest = rest.slice(x[0].length); break; }
    }
    if (!hit) return null;
    path.push(...hit);
  }
  return { ...head, path };
}

/**
 * Trennt am Ende der Eingabe das Kürzel oder die Nummer eines Rechtsakts ab: «Art. 14 EES-VO», «art. 6, CFS».
 * works: [{ id, abbr, number }]. Gibt { q, work } zurück; work ist null, wenn kein Rechtsakt genannt ist.
 */
export function splitWork(q, works) {
  const s = norm(q).replace(/\s+/g, ' ').trim();
  const names = [];
  for (const w of works || []) {
    const num = /\d{1,4}\/\d{1,4}/.exec(w.number || '');
    for (const a of [...Object.values(w.abbr || {}), num && num[0]]) {
      if (!a) continue;
      const n = norm(a);
      names.push([n, w.id], [n.replace(/-vo$|^reglement |^vo | regulation$/, ''), w.id]);
    }
  }
  names.sort((a, b) => b[0].length - a[0].length);
  for (const [n, id] of names) {
    if (!s.endsWith(n) || s.length === n.length || !/[\s,)]$/.test(s.slice(0, -n.length))) continue;
    const rest = s.slice(0, -n.length).replace(/[\s,]+$/, '').replace(/\s(?:der|des|du|de la|of the)$/, '');
    if (parseRef(rest)) return { q: rest, work: id };
  }
  return { q, work: null };
}

const fits = (seg, p) => p.types.includes(seg.type) && String(seg.v).toLowerCase() === p.v;
const sameKey = (segs, path) => segs.length === path.length && segs.every((s, i) => fits(s, path[i]));
/** Unterabsätze darf man beim Zitieren weglassen: «Abs. 4 Bst. a» findet Abs. 4 Unterabs. 2 Bst. a. */
const withoutSubs = (segs, path) => { const named = path.some((p) => p.types.includes('sub')); return !named && sameKey(segs.filter((s) => s.type !== 'sub'), path); };
const startsKey = (segs, path) => segs.length > path.length && sameKey(segs.slice(0, path.length), path);

/** Blockschlüssel zur Fundstelle: { key, exact }. Fehlt die Stelle, gilt die nächsthöhere vorhandene (exact: false). */
export function resolvePath(blocks, path) {
  if (!path.length) return { key: null, exact: true };
  const list = (blocks || []).map((b) => ({ k: b.k, segs: parseKey(b.k) }));
  for (let n = path.length; n > 0; n--) {
    const p = path.slice(0, n);
    const hit = list.find((x) => sameKey(x.segs, p)) || list.find((x) => withoutSubs(x.segs, p)) || list.find((x) => startsKey(x.segs, p));
    if (hit) return { key: hit.k, exact: n === path.length };
  }
  return { key: null, exact: false };
}

// ------------------------------------------------------------------ Volltext
const WORDS = /[\p{L}\p{N}]+/gu;
const ELISION = /(^|[^\p{L}\p{N}])(?:[cdjlmnst]|qu)'(?=\p{L})/gu;

/** Zerlegt die Eingabe in Suchbegriffe. Text in Anführungszeichen gilt als feste Wortfolge. */
export function parseTerms(q, lang) {
  const terms = [];
  const rest = String(q || '').replace(/"([^"]+)"|«\s*([^»]+?)\s*»|“([^”]+)”|„([^“”]+)[“”]/g, (_, a, b, c, d) => {
    terms.push({ kind: 'phrase', v: norm(a || b || c || d).replace(/\s+/g, ' ').trim() });
    return ' ';
  });
  const words = norm(rest).replace(ELISION, '$1').split(/\s+/).map((w) => w.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '')).filter(Boolean);
  const content = words.filter((w) => !isStopword(w, lang));
  for (const w of content.length || terms.length ? content : words) {
    if (/[^\p{L}\p{N}]/u.test(w)) terms.push({ kind: 'phrase', v: w });
    else if (/^\d+$/.test(w) || w.length < 3) terms.push({ kind: 'exact', v: w });
    else terms.push({ kind: 'word', v: w, stem: stem(w, lang) });
  }
  return terms.filter((x) => x.v);
}

/** Wort trifft zu: enthält den Begriff, oder gleicher Stamm; bei längeren Stämmen auch als letzter Teil («Aussengrenze»). */
function wordHit(word, wordStem, term) {
  if (term.kind === 'exact') return word === term.v;
  if (term.kind !== 'word') return false;
  return word.includes(term.v) || wordStem === term.stem || (term.stem.length >= 5 && wordStem.endsWith(term.stem));
}

function prepared(e, lang) {
  if (!e.words) {
    e.norm = norm(e.text).replace(/\s+/g, ' ');
    e.words = [...new Set(e.norm.match(WORDS) || [])].map((w) => [w, stem(w, lang)]);
  }
  return e;
}
const termHit = (e, x) => (x.kind === 'phrase' ? e.norm.includes(x.v) : e.words.some(([w, s]) => wordHit(w, s, x)));

/** Fundstellen im Originaltext: [von, bis, Begriff] */
function ranges(raw, terms, lang) {
  const out = [];
  for (const m of raw.matchAll(WORDS)) {
    const w = norm(m[0]);
    const i = terms.findIndex((x) => wordHit(w, stem(w, lang), x));
    if (i >= 0) out.push([m.index, m.index + m[0].length, i]);
  }
  if (terms.some((x) => x.kind === 'phrase')) {
    // Zeichenweise normieren und Leerraum zusammenfassen, damit die Positionen zum Original passen
    let text = '';
    const map = [];
    for (let i = 0; i < raw.length; i++) {
      for (const c of norm(raw[i])) {
        const ch = /\s/.test(c) ? ' ' : c;
        if (ch === ' ' && text.endsWith(' ')) continue;
        text += ch; map.push(i);
      }
    }
    terms.forEach((x, i) => {
      if (x.kind !== 'phrase') return;
      for (let at = text.indexOf(x.v); at >= 0; at = text.indexOf(x.v, at + x.v.length)) out.push([map[at], map[at + x.v.length - 1] + 1, i]);
    });
  }
  return out.sort((a, b) => a[0] - b[0]);
}

/** Textausschnitt um den ersten Treffer jedes Begriffs, Treffer mit <mark>. */
function snippet(raw, terms, lang) {
  const all = ranges(raw, terms, lang);
  if (!all.length) return escapeHtml(raw.slice(0, 140)) + (raw.length > 140 ? ' …' : '');
  const first = terms.map((_, i) => all.find((r) => r[2] === i)).filter(Boolean).sort((a, b) => a[0] - b[0]);
  const parts = [];
  for (const [s, e] of first) {
    const from = Math.max(0, s - 60), to = Math.min(raw.length, e + 80);
    const last = parts[parts.length - 1];
    if (last && from <= last[1]) last[1] = Math.max(last[1], to); else parts.push([from, to]);
  }
  let out = parts[0][0] > 0 ? '… ' : '';
  parts.forEach(([from, to], i) => {
    let at = from;
    if (i) out += ' … ';
    for (const [s, e] of all) {
      if (s < at || e > to) continue;
      out += `${escapeHtml(raw.slice(at, s))}<mark>${escapeHtml(raw.slice(s, e))}</mark>`;
      at = e;
    }
    out += escapeHtml(raw.slice(at, to));
  });
  return out + (parts[parts.length - 1][1] < raw.length ? ' …' : '');
}

/** Volltext in einem Stand: { hits: [{ unit, key, html }], total }. Ein Absatz trifft zu, wenn er alle Begriffe enthält. */
export function searchText(data, q, lang, stageId, limit = 150) {
  const out = { hits: [], total: 0 };
  const terms = parseTerms(q, lang);
  if (!terms.length || norm(q).trim().length < 2) return out;
  const index = data.searchIndex(lang, stageId);
  for (const x of index) {
    const e = prepared(x, lang);
    if (!terms.every((term) => termHit(e, term))) continue;
    out.total++;
    if (out.hits.length < limit) out.hits.push({ unit: e.unit, key: e.key, html: snippet(e.raw, terms, lang) });
  }
  return out;
}

/** Suche in einem Rechtsakt: refs (Fundstellen, exact: Stelle genau gefunden), hits (Volltext), total. */
export function search(data, q, lang, stageId, limit = 150) {
  const query = (q || '').trim();
  if (!query) return { refs: [], hits: [], total: 0 };
  const ref = parseRef(query);
  if (!ref) return { refs: [], ...searchText(data, query, lang, stageId, limit) };
  const refs = [];
  for (const id of data.unitOrder) {
    const m = data.unitMeta(id);
    if (m.type !== ref.type) continue;
    const v = data.version(id, lang, stageId);
    if (ref.type === 'recitals') { const exact = !!v && v.blocks.some((b) => b.k === ref.key); refs.push({ unit: id, key: exact ? ref.key : null, exact }); continue; }
    if (String(m.num).toLowerCase() !== ref.num.toLowerCase()) continue;
    refs.push({ unit: id, ...(v && !v.repealed ? resolvePath(v.blocks, ref.path) : { key: null, exact: true }) });
  }
  // Eine Fundstelle ist eindeutig; Volltexttreffer nur, wenn der Rechtsakt die Einheit nicht enthält
  if (refs.length || /^\d+[a-z]?$/i.test(query)) return { refs, hits: [], total: 0 };
  return { refs, ...searchText(data, `"${query.replace(/"/g, '')}"`, lang, stageId, limit) };
}
