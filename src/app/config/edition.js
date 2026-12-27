// Ausgabe des SGK-Navigators: Datei zum Herunterladen (Vorgabe) oder Online-Leseversion auf der Download-Seite
// (node build.mjs --online, erstellt von scripts/build-site.mjs als online.html). Die Leseversion enthält das Modul
// Rechtsakte zum Lesen, Vergleichen und Exportieren. Es fehlen: Modul Verhandlung, Vorschau hängiger Vorschläge,
// eigene Fassungen und Rechtsakte, Abfragen im Netz.
/* global __SGK_ONLINE__ */
export const ONLINE = typeof __SGK_ONLINE__ !== 'undefined' && !!__SGK_ONLINE__;
