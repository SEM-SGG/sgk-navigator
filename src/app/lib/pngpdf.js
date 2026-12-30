// Seitenbilder ohne Umweg in die PDF-Datei: Ein deckendes PNG (8 Bit, RGB, ohne Interlace) ist im PDF-Format direkt lesbar
// (FlateDecode mit PNG-Prädiktor, ISO 32000 Abschnitt 7.4.4.4). jsPDF packt jedes PNG aus, filtert und komprimiert es in JavaScript
// neu; das dauert je Seite rund 0,3 s. Der Bildinhalt ist in beiden Fällen gleich (verlustfrei).

const SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

/** Zerlegt ein PNG in { width, height, data } (komprimierte Bilddaten); null, wenn es nicht direkt in eine PDF-Datei passt. */
export function rgbPng(bytes) {
  if (!SIGNATURE.every((b, i) => bytes[i] === b)) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const parts = [];
  let head = null;
  for (let at = 8; at + 12 <= bytes.length;) {
    const size = view.getUint32(at), type = String.fromCharCode(...bytes.subarray(at + 4, at + 8)), body = at + 8;
    if (body + size + 4 > bytes.length) return null;
    if (type === 'IHDR') {
      const [depth, color, , , interlace] = bytes.subarray(body + 8, body + 13);
      if (depth !== 8 || color !== 2 || interlace !== 0) return null;
      head = { width: view.getUint32(body), height: view.getUint32(body + 4) };
    } else if (type === 'tRNS') return null;
    else if (type === 'IDAT') parts.push(bytes.subarray(body, body + size));
    else if (type === 'IEND') break;
    at = body + size + 4;
  }
  if (!head || !parts.length) return null;
  const data = new Uint8Array(parts.reduce((n, x) => n + x.length, 0));
  let n = 0;
  for (const x of parts) { data.set(x, n); n += x.length; }
  return { ...head, data };
}

/** Lässt dieses jsPDF-Dokument deckende PNG unverändert übernehmen; alle anderen verarbeitet jsPDF wie bisher. */
export function embedPngDirectly(pdf) {
  const viaJsPdf = pdf.processPNG;
  pdf.processPNG = function (bytes, index, alias, compression) {
    const png = rgbPng(bytes);
    if (!png) return viaJsPdf.call(this, bytes, index, alias, compression);
    return {
      alias, index, width: png.width, height: png.height, bitsPerComponent: 8, colorSpace: 'DeviceRGB', predictor: 15,
      filter: this.decode.FLATE_DECODE, decodeParameters: `/Predictor 15 /Colors 3 /BitsPerComponent 8 /Columns ${png.width}`,
      data: this.__addimage__.arrayBufferToBinaryString(png.data),
    };
  };
  return pdf;
}
