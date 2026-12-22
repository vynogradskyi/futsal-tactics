import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'node:url';

// Emulator tests: Firestore rules and the Firestore-backed store, against the local emulator only (`npm run test:emu`).
export default defineConfig({
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  define: { __PHASE2__: JSON.stringify('off') },
  test: {
    environment: 'node',
    include: ['tests/rules/**/*.emu.test.ts', 'tests/backend/**/*.emu.test.ts'],
    testTimeout: 20_000,
    hookTimeout: 30_000,
    // one emulator, tests clear it between cases
    fileParallelism: false,
  },
});
