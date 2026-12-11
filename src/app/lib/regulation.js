import { celexOf } from '../../core/refs.js';

/** Verordnungsnummer, CELEX oder EUR-Lex-Link (auch ELI) auf den Basisakt zurückführen. */
export function regulationCelex(input) {
  let value = input.trim();
  if (/^https?:\/\//i.test(value)) {
    let url;
    try { url = new URL(value); } catch { return null; }
    if (url.hostname !== 'eur-lex.europa.eu') return null;
    const uri = url.searchParams.get('uri') || '';
    const eli = url.pathname.match(/^\/eli\/reg(?:_del|_impl)?\/(\d{4})\/(\d{1,4})(?:\/|$)/i)
      || uri.match(/^eli:reg(?:_del|_impl)?:(\d{4}):(\d{1,4})(?::|$)/i);
    if (eli) return celexOf('R', eli[1], eli[2], false);
    value = uri || url.pathname.match(/\/CELEX:([^/]+)/i)?.[1] || '';
  }
  const celex = value.toUpperCase().replace(/^CELEX\s*:\s*/, '');
  const parts = celex.match(/^3(\d{4})R(\d{4})(?:R\(\d+\))?$/) || celex.match(/^0(\d{4})R(\d{4})(?:-\d{8})?$/);
  if (parts) return celexOf('R', parts[1], parts[2], false);

  const m = value.match(/^(?:(?:Verordnung|Règlement|Regulation)\s*)?(?:\((?:EU|UE|EG|CE|EC)\)\s*)?(?:(Nr\.?|N[°ºo]\.?)\s*)?(\d{1,4})\s*\/\s*(\d{1,4})$/i);
  if (!m) return null;
  // Bis 2014 stand das Jahr am Ende, seit 2015 steht es am Anfang.
  const [, nr, a, b] = m;
  const old = b.length === 4 && +b < 2015 && celexOf('R', a, b, true);
  const current = !nr && a.length === 4 && +a >= 2015 && celexOf('R', a, b, false);
  if (old && current) return null;
  return old || current || null;
}
