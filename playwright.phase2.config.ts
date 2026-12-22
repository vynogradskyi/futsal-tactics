import { defineConfig, devices } from '@playwright/test';

/**
 * E2E of the account code (login, session, profile) against the FAKE build: the real backend handlers over an in-memory store in the
 * browser, no network. Separate from `playwright.config.ts`, which keeps testing the production (`off`) build and its zero-request guard.
 * Own port (`PW_PORT2`) and own output folder (`dist-fake`), so both suites can run side by side.
 */
const PORT = Number(process.env['PW_PORT2'] ?? 4392);

export default defineConfig({
  testDir: 'tests/e2e-p2',
  fullyParallel: true,
  retries: 0,
  reporter: [['list']],
  use: { baseURL: `http://localhost:${PORT}`, trace: 'retain-on-failure' },
  webServer: {
    command: `npm run build:fake && npx vite preview --outDir dist-fake --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !process.env['CI'],
    timeout: 120_000,
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 720 } } },
    { name: 'webkit', use: { ...devices['Desktop Safari'], viewport: { width: 1280, height: 720 } } },
  ],
});
