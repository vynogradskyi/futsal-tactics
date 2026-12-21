import js from '@eslint/js';
import globals from 'globals';
import tseslint from 'typescript-eslint';
import reactHooks from 'eslint-plugin-react-hooks';

/**
 * Module boundaries (docs/06 section 4, sdlc/project.md "Stack and layout").
 * Imports use the "@/" alias for src/ so that patterns stay readable; relative
 * imports that climb out of a folder are forbidden by the same patterns.
 */
const layers = ['core', 'render', 'gif', 'adapters', 'features', 'i18n'];
const forbid = (allowed, extra = []) => ({
  'no-restricted-imports': [
    'error',
    {
      patterns: [
        ...layers
          .filter((l) => !allowed.includes(l))
          .map((l) => ({
            group: [`@/${l}`, `@/${l}/**`, `**/${l}`, `**/${l}/**`],
            message: `This folder may not import from ${l} (module boundaries, docs/06 section 4).`,
          })),
        ...extra,
      ],
    },
  ],
});
const noUi = [
  { group: ['react', 'react-dom', 'react-dom/*', 'react/*'], message: 'No UI library here.' },
  { group: ['firebase', 'firebase/*', '@firebase/*'], message: 'Firebase only behind ports, via dynamic import.' },
];
const noDomGlobals = {
  'no-restricted-globals': [
    'error',
    ...['window', 'document', 'localStorage', 'sessionStorage', 'navigator', 'location', 'requestAnimationFrame', 'performance', 'self', 'fetch'].map(
      (name) => ({ name, message: 'Pure module: no DOM or browser globals (inject a port).' }),
    ),
  ],
};
// Clock and ids are ports (docs/06 section 6).
const noAmbient = {
  'no-restricted-properties': [
    'error',
    { object: 'Date', property: 'now', message: 'Inject a Clock port.' },
    { object: 'Math', property: 'random', message: 'Inject an IdGenerator port.' },
    { object: 'crypto', property: 'randomUUID', message: 'Inject an IdGenerator port.' },
    { object: 'performance', property: 'now', message: 'Inject a Clock port.' },
  ],
  'no-restricted-syntax': [
    'error',
    { selector: "NewExpression[callee.name='Date'][arguments.length=0]", message: 'Inject a Clock port.' },
  ],
};

export default tseslint.config(
  { ignores: ['dist', 'public', 'node_modules', 'test-results', 'playwright-report', 'tools', 'docs', 'coverage', '.kit'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    languageOptions: { globals: { ...globals.browser, ...globals.node } },
    rules: { '@typescript-eslint/consistent-type-imports': 'error' },
  },
  // core: pure, imports nothing outside core, no DOM, no UI, no Firebase
  {
    files: ['src/core/**/*.ts'],
    rules: { ...forbid(['core'], noUi), ...noDomGlobals, ...noAmbient },
  },
  // render: pure scene + tokens import only core; painters may touch DOM/canvas
  {
    files: ['src/render/**/*.{ts,tsx}'],
    rules: { ...forbid(['core', 'render'], noUi), ...noAmbient },
  },
  {
    files: ['src/render/scene/**/*.ts', 'src/render/tokens.ts'],
    rules: { ...forbid(['core', 'render'], noUi), ...noDomGlobals, ...noAmbient },
  },
  // the SVG painter is the one render folder that may use React
  {
    files: ['src/render/svg/**/*.{ts,tsx}'],
    rules: { ...forbid(['core', 'render'], [{ group: ['firebase', 'firebase/*', '@firebase/*'], message: 'No Firebase here.' }]), ...noAmbient },
  },
  // gif: pure core/render only (worker entry and painters are the only DOM-facing files)
  {
    files: ['src/gif/**/*.ts'],
    rules: { ...forbid(['core', 'render', 'gif'], noUi), ...noAmbient },
  },
  // adapters may not import features
  {
    files: ['src/adapters/**/*.ts'],
    rules: forbid(['core', 'render', 'gif', 'adapters', 'i18n'], [
      { group: ['firebase', 'firebase/*'], message: 'Firebase is added in phase 2 through dynamic import only.' },
    ]),
  },
  // features may import core, render, gif (public entry), adapters (ports), i18n
  {
    files: ['src/features/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            { group: ['firebase', 'firebase/*', '@firebase/*'], message: 'Firebase only behind ports, via dynamic import.' },
            { group: ['@/gif/*', '**/gif/*'], message: 'Import the gif public entry only (@/gif).' },
          ],
        },
      ],
    },
  },
  {
    files: ['src/**/*.{ts,tsx}'],
    plugins: { 'react-hooks': reactHooks },
    rules: {
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'error',
    },
  },
  {
    files: ['tests/**/*.ts', 'vite.config.ts', 'playwright.config.ts'],
    rules: { '@typescript-eslint/no-non-null-assertion': 'off' },
  },
);
