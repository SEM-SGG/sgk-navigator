// Prüft den Code auf Fehler, nicht auf Stil: unbekannte und ungenutzte Namen, doppelte Schlüssel, falsch verwendete Hooks.
// Aufruf: npm run lint (läuft in der CI).
import js from '@eslint/js';
import globals from 'globals';
import hooks from 'eslint-plugin-react-hooks';

const browser = { ...globals.browser, __SGK_ONLINE__: 'readonly', __SGK_UPDATE_SOURCE__: 'readonly', __LOGO_SRC__: 'readonly' };

export default [
  { ignores: ['dist/', 'raw/', 'raw-neg/', 'test-results/', 'playwright-report/', '**/out/', '**/tmp/', 'design/', 'test/app/fixtures-live/', 'scripts/neg/dev/'] },
  js.configs.recommended,
  {
    files: ['**/*.{js,mjs}'],
    languageOptions: { ecmaVersion: 2024, sourceType: 'module' },
    rules: {
      'no-unused-vars': ['error', { args: 'none', caughtErrors: 'none', ignoreRestSiblings: true, varsIgnorePattern: '^_' }],
      'no-empty': ['error', { allowEmptyCatch: true }],
      'no-redeclare': ['error', { builtinGlobals: false }],
      // im Umgang mit Rechtstext gewollt: geschützte Leerzeichen und Steuerzeichen als Marken in regulären Ausdrücken
      'no-irregular-whitespace': 'off',
      'no-control-regex': 'off',
      // Stil, kein Fehler
      'no-useless-escape': 'off',
      'no-useless-assignment': 'off',
      'preserve-caught-error': 'off',
    },
  },
  { files: ['src/**'], languageOptions: { globals: browser } },
  { files: ['src/app/**'], plugins: { 'react-hooks': hooks }, rules: { 'react-hooks/rules-of-hooks': 'error' } },
  { files: ['site/**'], languageOptions: { globals: globals.browser, sourceType: 'script' } },
  { files: ['*.mjs', 'scripts/**'], languageOptions: { globals: globals.node } },
  // Tests enthalten Funktionen, die im Browser laufen (page.evaluate)
  { files: ['test/**'], languageOptions: { globals: { ...globals.node, ...globals.browser } } },
];
