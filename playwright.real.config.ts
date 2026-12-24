import { defineConfig, devices } from '@playwright/test';

/**
 * Checks of a REAL account build that is already being served (the Hosting emulator on a loopback port, or the live site).
 * No web server is started: `REAL_BASE_URL` is required. Read-only: the specs never log in and create nothing.
 *   REAL_BASE_URL=http://127.0.0.1:5188 npx playwright test -c playwright.real.config.ts
 */
const baseURL = process.env['REAL_BASE_URL'];
if (!baseURL) throw new Error('REAL_BASE_URL is required (for example http://127.0.0.1:5188)');

export default defineConfig({
  testDir: 'tests/e2e-real',
  fullyParallel: false,
  retries: 0,
  reporter: [['list']],
  use: { baseURL, trace: 'retain-on-failure' },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 720 } } }],
});
