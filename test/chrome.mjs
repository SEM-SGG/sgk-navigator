// Browser der Tests, an einer Stelle: SGK_CHROME=<Pfad> (eigenes Chrome), SGK_CHROME=bundled (Chromium von «npx playwright
// install chromium»); ohne Angabe /usr/bin/google-chrome, falls vorhanden, sonst ebenfalls das Chromium von Playwright.
import { existsSync } from 'node:fs';
import { chromium } from '@playwright/test';

const SYSTEM = '/usr/bin/google-chrome';
const wanted = process.env.SGK_CHROME;
/** Pfad des Browsers oder undefined für das Chromium von Playwright. */
export const executablePath = wanted === 'bundled' ? undefined : wanted || (existsSync(SYSTEM) ? SYSTEM : undefined);
export const launchOptions = executablePath ? { executablePath } : {};
/** Grund zum Überspringen, falls kein Browser da ist, sonst false. Im CI fehlt er nie unbemerkt: Dort scheitert der Start. */
export const noBrowser = !process.env.CI && !existsSync(executablePath || chromium.executablePath()) && 'kein Browser (siehe test/chrome.mjs)';
export { chromium };
