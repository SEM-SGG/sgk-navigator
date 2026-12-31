// Einheitstests (node --test): Hooks der globalen Speicher und der Adresse (src/app/state.js). Eine Komponente meldet sich erst
// nach dem Zeichnen als Zuhörer an; was dazwischen eintrifft, muss sie trotzdem zeigen. Der Zeitpunkt ist hier fest:
// useLayoutEffect läuft nach dem Rendern und vor useEffect, act() führt danach alle Effekte und Renderrunden aus.
// Im Browser: test/app/app.spec.mjs, «Sammelkorb nach dem Neustart».
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseHTML } from 'linkedom';

const { document, window } = parseHTML('<!doctype html><html><body></body></html>');
globalThis.document = document;
globalThis.window = window;
// state.js liest beim Laden die Adresse und schreibt sie beim Navigieren über den Verlauf
globalThis.location = { hash: '', href: 'file:///sgk-navigator.html' };
const write = (_state, _title, hash) => { globalThis.location.hash = hash; };
globalThis.history = { pushState: write, replaceState: write };
const { html } = await import('htm/preact');
const { render } = await import('preact');
const { useLayoutEffect } = await import('preact/hooks');
const { act } = await import('preact/test-utils');
const { createStore, useRoute, go, getState } = await import('../../src/app/state.js');

/** Rendert eine Komponente, die use() aufruft; between läuft einmal zwischen Rendern und Anmelden. Liefert die gerenderten Werte. */
async function mount(use, between = () => {}) {
  const root = document.createElement('div');
  const seen = [];
  const C = () => {
    seen.push(use());
    useLayoutEffect(between, []);
    return null;
  };
  await act(() => { render(html`<${C} />`, root); });
  return { seen, unmount: () => act(() => { render(null, root); }) };
}

test('createStore: ein Wert, der zwischen Rendern und Anmelden eintrifft, erscheint', async () => {
  const store = createStore([]);
  const { seen, unmount } = await mount(store.use, () => { store.set(['Karte']); });
  assert.deepEqual(seen, [[], ['Karte']]);
  await act(() => { store.set((l) => [...l, 'zweite']); });
  assert.deepEqual(seen.at(-1), ['Karte', 'zweite']);
  await unmount();
});

test('createStore: eine Funktion als Wert wird übernommen, nicht aufgerufen', async () => {
  const store = createStore(null);
  const value = () => assert.fail('Wert aufgerufen');
  const { seen, unmount } = await mount(store.use, () => { store.set(() => value); });
  assert.equal(seen.length, 2);
  assert.equal(seen[1], value);
  await unmount();
});

test('createStore: ohne neuen Wert keine zusätzliche Renderrunde, nach dem Entfernen kein Zuhörer', async () => {
  const store = createStore({ a: 1 });
  const { seen, unmount } = await mount(store.use);
  assert.equal(seen.length, 1);
  await act(() => { store.set((v) => v); });
  assert.equal(seen.length, 1);
  await unmount();
  await act(() => { store.set({ a: 2 }); });
  assert.equal(seen.length, 1);
});

test('useRoute: ein Wechsel der Ansicht zwischen Rendern und Anmelden erscheint', async () => {
  go({ view: 'uebersicht' });
  const { seen, unmount } = await mount(useRoute, () => { go({ view: 'lesen', u: 'art_8' }); });
  assert.deepEqual(seen.map((r) => [r.view, r.u]), [['uebersicht', null], ['lesen', 'art_8']]);
  assert.equal(seen[1], getState());
  await unmount();
});

test('useRoute: ohne Wechsel keine zusätzliche Renderrunde', async () => {
  const { seen, unmount } = await mount(useRoute);
  assert.equal(seen.length, 1);
  await unmount();
});
