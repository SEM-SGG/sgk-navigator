// Ein Paket enthält ausschliesslich die Quelldateien eines Rechtsakts und deren Verzeichnis.
// Beim Import werden die Texte erneut ausgewertet. Ein fremder Datensatz wird nie direkt aktiviert.
import { unzipSync, zipSync, strToU8, strFromU8 } from 'fflate';
import { decodeHtml, readHtmlFile } from './decode.js';

const MB = 1024 * 1024;
export const FILE_LIMIT = 40 * MB;
export const PACKAGE_LIMIT = 200 * MB;
export function problem(code) { return Object.assign(new Error(code), { code }); }

export function makePackage({ work, sources, missing = [] }) {
  const files = {};
  const list = sources.map(({ celex, lang, html }) => {
    const file = celex + '_' + lang.toUpperCase() + '.html';
    files[file] = strToU8(html);
    return { celex, lang, file };
  });
  files['manifest.json'] = strToU8(JSON.stringify({
    format: 'sgk-erlasspaket', version: 1, celex: work.celex,
    languages: [...new Set(list.map(s => s.lang))], sources: list, missing,
  }));
  return zipSync(files, { level: 3 });
}

export function unpack(bytes) {
  let size = 0;
  const names = new Set();
  try {
    const files = unzipSync(bytes, { filter({ name, originalSize }) {
      if (originalSize > FILE_LIMIT || (size += originalSize) > PACKAGE_LIMIT) throw problem('size');
      if (names.has(name) || (name !== 'manifest.json' && !/^[03]\d{4}R\d{4}(-\d{8})?_(DE|FR|EN)\.html$/.test(name))) throw problem('archive');
      names.add(name);
      return true;
    } });
    const m = JSON.parse(strFromU8(files['manifest.json']));
    if (m.format !== 'sgk-erlasspaket' || m.version !== 1 || !/^3\d{4}R\d{4}$/.test(m.celex) ||
        !Array.isArray(m.sources) || !m.sources.length || m.sources.length !== names.size - 1) throw problem('archive');
    const sources = m.sources.map(({ celex, lang, file }) => {
      if (!names.delete(file) || file !== celex + '_' + lang.toUpperCase() + '.html' ||
          (celex !== m.celex && celex.slice(0, 10) !== '0' + m.celex.slice(1))) throw problem('archive');
      return { html: decodeHtml(files[file]), celex, lang };
    });
    return { sources, missing: m.missing || [], celex: m.celex };
  } catch (e) { throw problem(e.code === 'size' ? 'size' : 'archive'); }
}

export async function readSelection(files) {
  if (files.reduce((sum, f) => sum + f.size, 0) > PACKAGE_LIMIT) throw problem('size');
  if (files.length === 1 && /\.zip$/i.test(files[0].name))
    return unpack(new Uint8Array(await files[0].arrayBuffer()));
  const sources = [];
  for (const file of files) {
    if (file.size > FILE_LIMIT) throw problem('size');
    if (!/\.x?html?$/i.test(file.name)) throw problem('archive');
    sources.push({ html: await readHtmlFile(file) });
  }
  return { sources };
}
