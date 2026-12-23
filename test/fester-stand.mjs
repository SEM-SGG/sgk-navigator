// Fester Datenstand für Tests mit festen Erwartungen (Anzahl Verweise, Anzahl Einheiten, jüngster Stand).
// Der Workflow «Fassungen» hängt neue Stände an. Tests, die mit genauen Zahlen rechnen, verwenden darum nicht den jüngsten
// Stand, sondern die Stände aus STAND: im Datensatz über festerStand(), in der Oberfläche über die Testvariante FEST
// (test/app/global-setup.mjs) oder über die Adresse (&s=s08).
// Bestehende Stände ändern sich nie; die Erwartungen bleiben also gültig. Die Werte hier brauchen keine Nachführung.
import { dropLaterStages } from '../scripts/lib-variant.mjs';

/** Jüngster Stand je Rechtsakt am 28. November 2026. */
export const STAND = { sgk: 's08', ees: 's04', etias: 's05', vis: 's10', iop: 's05' };

/** Datensatz ohne die Stände nach STAND[werk] (verändert den übergebenen Datensatz und gibt ihn zurück; acts: siehe dropLaterStages). */
export const festerStand = (werk, ds, acts = null) => dropLaterStages(ds, STAND[werk], acts);

/** Testvariante des Navigators mit diesem Datenstand (Pfad im Repository) und ihre Angabe für build.mjs. */
export const FEST = 'test/app/out/sgk-navigator-fester-stand.html';
export const UNTIL_STAGE = Object.entries(STAND).map(([w, s]) => `${w}:${s}`).join(',');
