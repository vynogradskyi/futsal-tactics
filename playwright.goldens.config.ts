import { defineConfig, devices } from '@playwright/test';

/** Pixel goldens: Chromium only, no web server (the page is built in memory by the spec). See sdlc/project.md. */
export default defineConfig({
  testDir: 'tests/goldens',
  snapshotPathTemplate: '{testDir}/png/{arg}{ext}',
  retries: 0,
  reporter: [['list']],
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
});
