// Playwright-Konfiguration für die UI-Tests (Chrome, file://).
//
// Browser: Umgebungsvariable SGK_CHROME, siehe test/chrome.mjs.
// Netz: über HTTPS_PROXY, falls gesetzt (nur für die Live-Tests gegen den SPARQL-Endpunkt); ohne HTTPS_PROXY direkt.
// Auswahl: Tests mit Tag @netz brauchen Netz, Tests mit Tag @daten Dateien ausserhalb des Repos (raw/, raw-neg/,
// test/app/fixtures-live/), Tests mit Tag @bilder schreiben nur Bildschirmfotos zur Durchsicht. Die CI-Auswahl (npm run
// test:app:ci) lässt alle drei weg; fehlen die Dateien, überspringen sich die Tests auch selbst.
// Reihenfolge: Alle Tests laufen unabhängig voneinander und gleichzeitig, auch innerhalb einer Datei. Wer Dateien schreibt,
// nimmt outDir() aus helpers.mjs (ein Ordner je Worker). Braucht eine Datei einen gemeinsamen Zustand (Server, fester Ordner),
// schaltet sie das mit test.describe.configure({ mode: 'default' }) ab.
import { defineConfig } from '@playwright/test';
import { launchOptions } from '../chrome.mjs';

export default defineConfig({
  testDir: '.',
  testMatch: /.*\.spec\.mjs/,
  timeout: 120000,
  expect: { timeout: 15000 },
  fullyParallel: true,
  workers: 4,
  reporter: process.env.CI ? [['list'], ['github']] : [['list']],
  globalSetup: './global-setup.mjs',
  use: {
    browserName: 'chromium',
    launchOptions,
    viewport: { width: 1440, height: 900 },
    acceptDownloads: true,
    // Netz über den Proxy der Umgebung (Live-Tests gegen den SPARQL-Endpunkt); ohne HTTPS_PROXY direkt
    ...(process.env.HTTPS_PROXY ? { proxy: { server: process.env.HTTPS_PROXY, bypass: '127.0.0.1,localhost' }, ignoreHTTPSErrors: true } : {}),
  },
});
