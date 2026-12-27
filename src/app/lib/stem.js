// Wortstämme für die Suche (DE, FR, EN): Beugungsendungen weglassen, damit «biometrische» auch «biometrischen» findet.
// Kein vollständiger Stemmer. Die Regeln laufen, bis keine mehr greift; Grundform und gebeugte Form enden so beim selben
// Stamm. Der Stamm dient nur zum Vergleichen und wird nie angezeigt. Eingabe: Wort nach fold() (klein, ohne Akzente).
const MIN = 3;
const cut = (w, n, min = MIN) => (w.length - n >= min ? w.slice(0, -n) : w);

const RULES = {
  de: (w) => {
    const m = /(?:ern|em|en|er|es|e|s|(?<=[lr])n)$/.exec(w);
    return m ? cut(w, m[0].length) : w;
  },
  fr: (w) => {
    if (/aux$/.test(w) && w.length > 5) return w.slice(0, -3) + 'al';
    return /[esx]$/.test(w) ? cut(w, 1) : w;
  },
  en: (w) => {
    if (/ies$/.test(w) && w.length > 5) return w.slice(0, -3) + 'y';
    if (/ing$/.test(w)) return cut(w, 3, 4);
    if (/ed$/.test(w)) return cut(w, 2, 4);
    return /[es]$/.test(w) ? cut(w, 1) : w;
  },
};
// Unregelmässige Formen, die im Fachgebiet häufig sind
const IRREGULAR = { de: { visa: 'visum', visums: 'visum' }, fr: {}, en: {} };

export function stem(word, lang) {
  const irr = IRREGULAR[lang] && IRREGULAR[lang][word];
  if (irr) return stem(irr, lang);
  const rule = RULES[lang] || ((w) => w);
  let w = word;
  for (let i = 0; i < 6; i++) {
    const n = rule(w);
    if (n === w) break;
    w = n;
  }
  return w;
}

// Funktionswörter: zählen in einer Suche mit mehreren Wörtern nicht mit
const STOP = {
  de: 'der die das den dem des ein eine einer eines einem einen und oder in im ins am an auf zu zum zur von vom fur mit bei',
  fr: 'le la les de du des un une et ou a au aux en dans par pour sur l d',
  en: 'the a an of and or in on at to for by with',
};
const stopSets = Object.fromEntries(Object.entries(STOP).map(([l, s]) => [l, new Set(s.split(' '))]));
export const isStopword = (word, lang) => !!(stopSets[lang] && stopSets[lang].has(word));
