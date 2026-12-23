// Suche und Bezug der Quelldateien. An den Abfragedienst gehen ausschliesslich normierte CELEX-Nummern.
import { html } from 'htm/preact';
import { useState } from 'preact/hooks';
import { regulationCelex } from '../../lib/regulation.js';
import { t, uiLang } from '../../lib/i18n.js';
import { fmtDate } from '../../lib/format.js';
import { eurlexHtml, searchRegulation } from '../../lib/sparql.js';
import { Icon, Notice } from '../../ui/common.js';
import { workById, workOfCelex } from '../../library.js';
import { toHash } from '../../state.js';

const WORKFLOW = 'https://github.com/SEM-SGG/sgk-navigator/actions/workflows/erlasspaket.yml';
const LANGS = ['de', 'fr', 'en'];

function SourceLinks({ item, languages, info }) {
  const available = languages.filter((lang) => !item.langs || item.langs.includes(lang));
  if (!available.length) return html`<span class="muted">${t('suche.unavailable')}</span>`;
  return html`<span class="links">${available.map((lang) => html`<a href=${eurlexHtml(item.celex, lang)}
    target="_blank" rel="noopener noreferrer"
    aria-label=${t(info ? 'update.openEurlexInfo' : 'update.openEurlex', { lang: t('lang.name.' + lang) }) + ' · ' + item.celex}>
    ${lang.toUpperCase()}<${Icon} name="external" /></a>`)}</span>`;
}

function Result({ result }) {
  const [languages, setLanguages] = useState(LANGS);
  const { base, consolidated, acts } = result;
  const title = base.titles[uiLang()] || base.titles.en || base.titles.de || base.titles.fr;
  const work = workById(workOfCelex(base.celex));
  const embedded = work && !work.personal;
  const toggle = (lang) => setLanguages((selected) => LANGS.filter((l) => l === lang ? !selected.includes(l) : selected.includes(l)));
  return html`<div id="erlass-result">
    <p class="sub-h" role="status">${t('suche.result', { celex: base.celex, versions: consolidated.length, acts: acts.length })}</p>
    <p class="sec-note">${title}</p>
    <div class="row-tools" role="group" aria-labelledby="erlass-langs">
      <span id="erlass-langs">${t('suche.languages')}</span>
      ${LANGS.map((lang) => html`<label class="check"><input type="checkbox" checked=${languages.includes(lang)}
        disabled=${languages.length === 1 && languages.includes(lang)} onChange=${() => toggle(lang)} />${lang.toUpperCase()}</label>`)}
    </div>
    ${embedded ? html`<${Notice}>${t('suche.embedded')} <a href=${toHash({ view: 'aktualisieren', w: work.id })}>${t('nav.aktualisieren')}</a></${Notice}>` : html`<details class="info-notes">
      <summary class="sub-h">${t('suche.package')}</summary>
      <p>${t('suche.rights')}</p>
      <p><code>celex</code> → <b class="mono">${base.celex}</b> · <code>languages</code> → <b class="mono">${languages.join(',')}</b></p>
      <p class="sec-note">${t('suche.download')}</p>
      <a class="btn btn-secondary" href=${WORKFLOW} target="_blank" rel="noopener noreferrer">${t('suche.package')}<${Icon} name="external" /></a>
    </details>`}
    <details class="info-notes" open>
      <summary class="sub-h">${t('suche.manual')}</summary>
      <p class="sec-note">${embedded ? t('suche.saveUpdate') : t('suche.save')}</p>
      ${consolidated.some((c) => !c.langs) && html`<p class="muted">${t('suche.unchecked')}</p>`}
      <div class="tbl-scroll"><table class="tbl-data" aria-label=${t('suche.manual')}>
        <thead><tr><th scope="col">${t('update.col.kind')}</th><th scope="col">CELEX</th><th scope="col">${t('common.date')}</th><th scope="col">${t('update.col.html')}</th></tr></thead>
        <tbody>${[base, ...consolidated].map((item) => html`<tr>
          <td>${t(item === base ? 'kind.base' : 'kind.consolidated')}</td><td class="mono nw">${item.celex}</td>
          <td>${fmtDate(item.date)}</td><td><${SourceLinks} item=${item} languages=${languages} /></td>
        </tr>`)}</tbody>
      </table></div>
    </details>
    ${acts.length > 0 && html`<details class="info-notes">
      <summary class="sub-h">${t('suche.related', { n: acts.length })}</summary>
      <p class="sec-note">${t('suche.info')}</p>
      <div class="tbl-scroll"><table class="tbl-data" aria-label=${t('suche.related', { n: acts.length })}>
        <thead><tr><th scope="col">${t('update.col.kind')}</th><th scope="col">CELEX</th><th scope="col">${t('update.col.title')}</th><th scope="col">${t('update.col.html')}</th></tr></thead>
        <tbody>${acts.map((item) => html`<tr>
          <td>${t('kind.' + item.kind)}</td><td class="mono">${item.celex}</td>
          <td>${(uiLang() === 'fr' && item.titleFr) || item.title || item.titleFr}</td>
          <td><${SourceLinks} item=${item} languages=${languages} info /></td>
        </tr>`)}</tbody>
      </table></div>
    </details>`}
  </div>`;
}

export function ErlassSuche() {
  const [input, setInput] = useState('');
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    const celex = regulationCelex(input);
    if (!celex) { setError(t('suche.invalid')); return; }
    setError(''); setBusy(true); setResult(null);
    try {
      const found = await searchRegulation(celex);
      if (!found) setError(t('suche.unknown', { celex }));
      else setResult(found);
    } catch (e) { setError(e.message); }
    finally { setBusy(false); }
  }
  return html`<div>
    <label for="erlass-query">${t('suche.label')}</label>
    <form class="row-tools" onSubmit=${submit}>
      <input id="erlass-query" type="search" placeholder="810/2009" size="36" aria-describedby="erlass-note" value=${input}
        disabled=${busy} onInput=${(e) => { setInput(e.target.value); setResult(null); setError(''); }} />
      <button class="btn btn-primary" type="submit" id="erlass-search" disabled=${busy}>
        <${Icon} name="search" />${t(busy ? 'suche.busy' : 'suche.submit')}
      </button>
    </form>
    <p class="sec-note" id="erlass-note">${t('suche.note')}</p>
    ${error && html`<${Notice} kind="error">${error}</${Notice}>`}
    ${result && html`<${Result} result=${result} />`}
  </div>`;
}
