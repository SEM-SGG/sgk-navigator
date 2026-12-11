import { html } from 'htm/preact';
import { useRef, useState } from 'preact/hooks';
import { ErlassSuche } from './erlasssuche.js';
import { Icon, HelpLink, Notice } from '../../ui/common.js';
import { t, uiLang } from '../../lib/i18n.js';
import { fmtDate } from '../../lib/format.js';
import { go } from '../../state.js';
import { workShort } from '../../library.js';
import { readSelection, makePackage } from '../../lib/erlasspaket.js';
import { personalWorks, importPersonal, removePersonal, personalError } from '../../personal.js';

function download(entry) {
  const blob = new Blob([makePackage(entry)], { type: 'application/zip' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'erlasspaket-' + entry.work.celex + '.zip';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}

function openWork({ work, dataset }) {
  go({ view: 'lesen', w: work.id, l: dataset.stages.at(-1).langs[0], u: null, k: null,
    s: null, a: null, b: null, q: null, act: null, d: null, m: 'stand', cm: 'stand', pv: null, pv2: null });
}

function Entry({ entry, remove, busy }) {
  const { work, dataset, warnings, missing } = entry;
  return html`<article class="lib-entry">
    <h3>${workShort(work, uiLang())}</h3>
    <p class="muted small">${work.celex} · ${dataset.langs.join(' / ').toUpperCase()} · ${t('personal.stages', { n: dataset.stages.length })}</p>
    <details>
      <summary>${t(warnings.length ? 'personal.limited' : 'personal.checked')}</summary>
      ${warnings.map(code => html`<p>${t('personal.warn.' + code)}</p>`)}
      ${missing.length ? html`<p>${missing.map(m => m.celex + ' ' + m.lang.toUpperCase()).join(', ')}</p>` : null}
      <ul>${dataset.stages.map(s => html`<li>${fmtDate(s.date)} · ${s.source.celex} · ${s.langs.join(' / ').toUpperCase()}</li>`)}</ul>
    </details>
    <div class="row-tools">
      <button class="btn btn-primary btn-sm" onClick=${() => openWork(entry)}>${t('personal.open')}</button>
      <button class="btn btn-tertiary btn-sm" onClick=${() => download(entry)}><${Icon} name="download" />${t('personal.export')}</button>
      <button class="btn btn-danger-ghost btn-sm" disabled=${busy} onClick=${() => remove(work)}><${Icon} name="trash" />${t('personal.remove')}</button>
    </div>
  </article>`;
}

export function Bibliothek({ route }) {
  const input = useRef(null);
  const [over, setOver] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const entries = personalWorks();
  async function run(files) {
    setOver(false);
    if (!files.length || busy) return;
    setBusy(true); setMsg(null);
    try {
      const group = await readSelection(files);
      const [{ result, added }] = await importPersonal([group]);
      setMsg({ kind: result.warnings.length ? 'warning' : 'success', entry: result,
        text: t('personal.added', { celex: result.work.celex, n: added }) });
    } catch (e) { setMsg({ kind: 'error', text: personalError(e) }); }
    finally { setBusy(false); }
  }
  async function remove(work) {
    if (!confirm(t('personal.confirm', { celex: work.celex }))) return;
    setBusy(true);
    try {
      await removePersonal(work.id);
      if (route.w === work.id) go({ w: 'sgk', u: null, k: null, s: null, a: null, b: null }, { replace: true });
      setMsg({ kind: 'success', text: t('personal.removed', { celex: work.celex }) });
    } catch (e) { setMsg({ kind: 'error', text: personalError(e) }); }
    finally { setBusy(false); }
  }
  return html`<div class="view view-update"><main class="wide narrow lib-view" id="main" tabindex="-1">
    <header class="unit-head page-head"><p class="unit-label">${t('personal.title')}</p>
      <h1 class="unit-title">${t('personal.add')}</h1><${HelpLink} sec="bibliothek" /></header>
    <${ErlassSuche} />
    <section class="up-sec" aria-labelledby="lib-import">
      <div class="sec-head"><h2 id="lib-import">${t('personal.import')}</h2><p class="sec-note">${t('personal.instructions')}</p></div>
      <div class=${'drop' + (over ? ' is-over' : '') + (busy ? ' is-busy' : '')}
        onDragOver=${e => { e.preventDefault(); setOver(true); }} onDragLeave=${() => setOver(false)}
        onDrop=${e => { e.preventDefault(); run([...e.dataTransfer.files]); }}>
        <${Icon} name="upload" />
        <b>${t(busy ? 'update.upload.busy' : 'personal.drop')}</b>
        <button class="btn btn-secondary" disabled=${busy} onClick=${() => input.current.click()}>${t('personal.choose')}</button>
        <input ref=${input} id="library-files" type="file" accept=".html,.htm,.xhtml,.zip" multiple hidden
          onChange=${e => { run([...e.target.files]); e.target.value = ''; }} />
      </div>
      <div aria-live="polite" id="library-result">${msg && html`<${Notice} kind=${msg.kind}>${msg.text}
        ${msg.entry && html`<p>${msg.entry.warnings.length ? msg.entry.warnings.map(c => t('personal.warn.' + c)).join(' ') : t('personal.checked')}</p>
          <button class="btn btn-tertiary btn-sm" onClick=${() => openWork(msg.entry)}>${t('personal.open')}</button>`}
      </${Notice}>`}</div>
    </section>
    <section class="up-sec" aria-labelledby="lib-mine">
      <div class="sec-head"><h2 id="lib-mine">${t('personal.mine')}</h2><p class="sec-note">${t('personal.note')}</p></div>
      ${entries.length ? entries.map(entry => html`<${Entry} key=${entry.work.id} entry=${entry} remove=${remove} busy=${busy} />`) : html`<p class="muted">${t('personal.empty')}</p>`}
    </section>
  </main></div>`;
}
