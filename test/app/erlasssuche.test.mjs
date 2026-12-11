import test from 'node:test';
import assert from 'node:assert/strict';
import { regulationCelex } from '../../src/app/lib/regulation.js';
import { searchRegulation } from '../../src/app/lib/sparql.js';
import de from '../../src/app/i18n/de-suche.js';
import fr from '../../src/app/i18n/fr-suche.js';

test('Verordnungssuche hat in beiden Oberflächensprachen dieselben Texte und Platzhalter', () => {
  const schema = (dict) => Object.fromEntries(Object.entries(dict).map(([key, text]) => [key, (text.match(/\{\w+\}/g) || []).sort()]));
  assert.deepEqual(schema(de), schema(fr));
});

test('Verordnungsnummer mit Jahr am Anfang oder Ende, CELEX und EUR-Lex führen zum Basisakt', () => {
  for (const input of [
    '810/2009', 'Verordnung (EG) Nr. 810/2009', 'Règlement (CE) n° 810/2009', ' 32009r0810 ', 'CELEX:32009R0810R(01)',
    '02009R0810-20240202', 'https://eur-lex.europa.eu/legal-content/DE/TXT/HTML/?uri=CELEX%3A02009R0810-20240202&from=EN',
    'https://eur-lex.europa.eu/eli/reg/2009/810/oj/fra', 'https://eur-lex.europa.eu/legal-content/FR/ALL/?uri=CELEX:32009R0810',
    'https://eur-lex.europa.eu/legal-content/DE/TXT/?uri=eli:reg:2009:810:oj', '02009R0810',
  ]) assert.equal(regulationCelex(input), '32009R0810', input);
  assert.equal(regulationCelex('2016/399'), '32016R0399');
  assert.equal(regulationCelex('2017 / 2226'), '32017R2226');
  assert.equal(regulationCelex('https://eur-lex.europa.eu/eli/reg_impl/2016/399/oj'), '32016R0399');
  assert.equal(regulationCelex('Nr. 2020/2010'), '32010R2020');
});

test('Mehrdeutige Nummern, andere Erlasstypen, fremde Hosts und Zusätze verwerfen', () => {
  for (const input of [
    '2020/2010', '123/45', '810/2009 Text', '32009L0810', '32009R0000', '', '32009R0810" ?a ?b ?c',
    'https://eur-lex.europa.eu.example.org/?uri=CELEX:32009R0810', 'javascript:32009R0810',
    'https://eur-lex.europa.eu/eli/dir/2009/810/oj', 'https://eur-lex.europa.eu/?uri=CELEX:32009R0810%22',
  ]) assert.equal(regulationCelex(input), null, input);
});

const binding = (values) => Object.fromEntries(Object.entries(values).map(([key, value]) => [key, { value }]));

test('Unbekannte Basisakte von Verordnungen ohne konsolidierte Fassung unterscheiden', async () => {
  let calls = 0;
  const query = async () => { calls++; return []; };
  await assert.rejects(searchRegulation('32009R0810" ?a ?b ?c', { query }));
  assert.equal(calls, 0);
  assert.equal(await searchRegulation('32009R0810', { query }), null);
  assert.equal(calls, 1);
  const found = await searchRegulation('32009R0810', {
    query: async (q) => q.includes('?lang ?title') ? [binding({ lang: 'FRA', title: 'Exemple' })] : [],
  });
  assert.deepEqual(found.base.langs, ['fr']);
  assert.deepEqual(found.consolidated, []);
});

test('Suche ermittelt Sprachfassungen, amtliche Titel und Berichtigungen', async () => {
  const celex = '32009R0810';
  const version = '02009R0810-20240202';
  const correction = celex + 'R(01)';
  const found = await searchRegulation(celex, { query: async (q) => {
    if (q.includes('?lang ?title')) return [binding({ lang: 'DEU', date: '2009-07-13', title: 'Beispiel' }), binding({ lang: 'FRA', title: 'Exemple' })];
    if (q.includes('act_consolidated_based_on_resource_legal')) return [binding({ celex: version, date: '2024-02-02' })];
    if (q.includes('VALUES ?celex')) return [binding({ celex: version, langs: 'DEU,ENG' })];
    if (q.includes('?titleFr')) return [binding({ celex: correction, rel: 'http://publications.europa.eu/ontology/cdm#resource_legal_corrects_resource_legal' })];
    return [binding({ celex: correction, langs: 'FRA' })];
  } });
  assert.deepEqual(found.base, { celex, date: '2009-07-13', titles: { de: 'Beispiel', fr: 'Exemple' }, langs: ['de', 'fr'] });
  assert.deepEqual(found.consolidated[0].langs, ['de', 'en']);
  assert.equal(found.acts[0].kind, 'corrigendum');
  assert.deepEqual(found.acts[0].langs, ['fr']);
});
