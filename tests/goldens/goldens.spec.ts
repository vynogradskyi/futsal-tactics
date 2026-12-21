import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';
import { build } from 'vite';

/**
 * Pixel goldens of the GIF frame for the three themes (STORY-089 / project.md "Visual change").
 * Chromium only, one pinned Playwright build (the version in package.json); WebKit is excluded because its
 * canvas anti-aliasing differs. The frame is painted by the real painter path (`renderFrame`) on a canvas.
 * Update after a REVIEWED visual change:  npm run test:goldens -- --update-snapshots
 */
const root = fileURLToPath(new URL('../../', import.meta.url));

let bundle = '';
test.beforeAll(async () => {
  const out = await build({
    configFile: false,
    root,
    logLevel: 'silent',
    publicDir: false,
    resolve: { alias: { '@': `${root}src` } },
    build: {
      write: false,
      target: 'es2020',
      minify: false,
      // Inline the fonts as data: URLs so the page needs no server (the page is about:blank).
      assetsInlineLimit: 1_000_000,
      lib: { entry: `${root}tests/goldens/entry.ts`, formats: ['iife'], name: 'Golden', fileName: 'golden' },
    },
  });
  const outputs = Array.isArray(out) ? out : [out];
  const first = (outputs[0] as { output: { type: string; code?: string }[] }).output.find((o) => o.type === 'chunk');
  bundle = first?.code ?? '';
  expect(bundle.length).toBeGreaterThan(1000);
});

for (const theme of ['wood', 'white', 'blue'] as const) {
  test(`golden: GIF frame, ${theme} theme`, async ({ page }) => {
    await page.goto('about:blank');
    await page.addScriptTag({ content: bundle });
    const url = await page.evaluate((t) => (window as unknown as { Golden: { render(t: string): Promise<string> } }).Golden.render(t), theme);
    const png = Buffer.from(url.replace(/^data:image\/png;base64,/, ''), 'base64');
    // Tolerance: anti-aliasing noise of a few pixels per thousand; a changed colour, line or glyph is far above it.
    expect(png).toMatchSnapshot(`${theme}.png`, { threshold: 0.01, maxDiffPixelRatio: 0.0002 });
  });
}
