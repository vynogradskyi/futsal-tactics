import js from '@eslint/js';
import globals from 'globals';
import tseslint from 'typescript-eslint';
import reactHooks from 'eslint-plugin-react-hooks';

/**
 * Module boundaries (docs/06 section 4, sdlc/project.md "Stack and layout").
 * Imports use the "@/" alias for src/ so that patterns stay readable; relative
 * imports that climb out of a folder are forbidden by the same patterns.
 */
const layers = ['core', 'render', 'gif', 'adapters', 'features', 'i18n', 'contract', 'phase2'];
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
// Libraries that exist only in phase 2 chunks, the backend and tests: never in the main entry path, core, render or gif.
const phase2Libs = [
  { group: ['zod', 'zod/*'], message: 'zod lives in src/contract, the backend and phase 2 chunks only (never the main bundle).' },
  { group: ['wouter', 'wouter/*'], message: 'wouter lives in phase 2 chunks only (the guest board has no router).' },
  { group: ['firebase', 'firebase/*', '@firebase/*', 'firebase-admin', 'firebase-admin/*'], message: 'Firebase only behind ports, in src/adapters/firebase, via dynamic import.' },
];
const noUi = [{ group: ['react', 'react-dom', 'react-dom/*', 'react/*'], message: 'No UI library here.' }, ...phase2Libs];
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
  { ignores: ['dist', 'dist-fake', 'dist-real', 'public', 'node_modules', 'test-results', 'playwright-report', 'tools', 'docs', 'coverage', '.kit'] },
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
    rules: { ...forbid(['core', 'render'], phase2Libs), ...noAmbient },
  },
  // gif: pure core/render only (worker entry and painters are the only DOM-facing files)
  {
    files: ['src/gif/**/*.ts'],
    rules: { ...forbid(['core', 'render', 'gif'], noUi), ...noAmbient },
  },
  // adapters may not import features
  {
    files: ['src/adapters/**/*.ts'],
    rules: forbid(['core', 'render', 'gif', 'adapters', 'i18n'], phase2Libs),
  },
  // phase 2 adapters (loaded lazily): fake and real adapters may use the contract (and zod); only the real ones know Firebase
  {
    files: ['src/adapters/fake/**/*.ts'],
    rules: forbid(['core', 'contract', 'adapters', 'i18n'], phase2Libs.filter((l) => !l.group.includes('zod'))),
  },
  {
    files: ['src/adapters/firebase/**/*.ts'],
    rules: {
      // no-restricted-imports also sees `import('firebase/...')`, so Firebase is not listed here; the syntax rule below forbids the static form.
      ...forbid(['core', 'contract', 'adapters', 'i18n'], phase2Libs.filter((l) => !l.group.includes('zod') && !l.group.includes('firebase'))),
      // Firebase is reachable only through dynamic `import('firebase/...')`; a static value import would put it in the chunk's entry path.
      'no-restricted-syntax': [
        'error',
        {
          selector: "ImportDeclaration[importKind!='type'][source.value=/^(firebase|@firebase)(\\/|$)/]",
          message: "Import Firebase dynamically: `await import('firebase/...')` (type-only imports are fine).",
        },
        {
          selector: "ExportNamedDeclaration[exportKind!='type'][source.value=/^(firebase|@firebase)(\\/|$)/]",
          message: 'Do not re-export Firebase; import it dynamically.',
        },
      ],
    },
  },
  // contract: schemas and the route table; imports only core and zod
  {
    files: ['src/contract/**/*.ts'],
    rules: {
      ...forbid(['core', 'contract'], [
        { group: ['react', 'react-dom', 'react-dom/*', 'react/*', 'wouter', 'firebase', 'firebase/*', '@firebase/*', 'firebase-admin', 'firebase-admin/*'], message: 'The contract imports only core and zod.' },
        { group: ['node:*'], message: 'The contract is pure: no Node modules.' },
      ]),
      ...noDomGlobals,
      ...noAmbient,
    },
  },
  // backend (framework-free platform-api logic): imports only core and contract; time, randomness and ids come from ctx
  {
    files: ['backend/src/**/*.ts'],
    rules: {
      ...forbid(['core', 'contract'], [
        { group: ['react', 'react-dom', 'react-dom/*', 'react/*', 'wouter', 'firebase', 'firebase/*', '@firebase/*', 'firebase-admin', 'firebase-admin/*'], message: 'The backend imports only core and contract (firebase-admin only in store/firestore.ts and store/emulator.ts).' },
      ]),
      ...noAmbient,
    },
  },
  {
    files: ['backend/src/store/firestore.ts', 'backend/src/store/emulator.ts'],
    rules: forbid(['core', 'contract'], [{ group: ['react', 'react-dom', 'react-dom/*', 'react/*', 'wouter', 'firebase', 'firebase/*', '@firebase/*'], message: 'Only firebase-admin here.' }]),
  },
  // features may import core, render, gif (public entry), adapters (ports), i18n
  {
    files: ['src/features/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            ...phase2Libs,
            { group: ['@/gif/*', '**/gif/*'], message: 'Import the gif public entry only (@/gif).' },
            { group: ['@/phase2', '@/phase2/**', '@/contract', '@/contract/**'], message: 'Phase 2 code is reached only by the dynamic import in main.tsx.' },
          ],
        },
      ],
    },
  },
  // the main entry path: may load phase 2 only dynamically (no static import of it), and never the phase 2 libraries
  {
    files: ['src/main.tsx', 'src/i18n/**/*.ts'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [...phase2Libs, { group: ['@/contract', '@/contract/**'], message: 'The contract is a phase 2 chunk.' }] }],
    },
  },
  // phase 2 chunks (composition root, later the auth/teams/library UI): free to use zod and wouter; Firebase only through the adapters
  {
    files: ['src/phase2/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [{ group: ['firebase', 'firebase/*', '@firebase/*', 'firebase-admin', 'firebase-admin/*'], message: 'Firebase only in src/adapters/firebase.' }] }],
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
    files: ['tests/**/*.ts', 'vite.config.ts', 'vitest.emu.config.ts', 'playwright.config.ts'],
    rules: { '@typescript-eslint/no-non-null-assertion': 'off' },
  },
);
