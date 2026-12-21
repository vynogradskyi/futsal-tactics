import { describe, expect, it } from 'vitest';
import { contrast } from '@/core/color';
import { THEME_KEYS, THEMES, TOKENS } from '@/render/tokens';

/**
 * AC-S084-2: text contrast at least 4.5:1, graphics at least 3:1, on the interface chrome and on all three board themes.
 * The pairs are the colours of `src/styles.css` (kept here by hand; a colour added to the CSS belongs in this list).
 */
const TEXT: ReadonlyArray<[string, string, string]> = [
  ['body text', TOKENS.ink, TOKENS.surface],
  ['body text on the page', TOKENS.ink, TOKENS.appBg],
  ['muted text', TOKENS.inkMuted, TOKENS.surface],
  ['muted text on the page', TOKENS.inkMuted, TOKENS.appBg],
  ['muted text on a step row', TOKENS.inkMuted, '#f5f6f8'],
  ['muted text on a chip', TOKENS.inkMuted, '#f5f6f8'],
  ['primary button', '#ffffff', TOKENS.accent],
  ['accent on the current step', TOKENS.accent, '#e7efff'],
  ['accent on the navigation pill', TOKENS.accent, '#e7efff'],
  ['text on the selected toggle', TOKENS.ink, '#e7efff'],
  ['Record button text', TOKENS.rec, '#ffffff'],
  ['Stop button', '#ffffff', TOKENS.rec],
  ['Discard (danger) button', '#ffffff', '#b3261e'],
  ['warning text', '#8a5a00', '#fff4d6'],
  ['colour advice text', '#8a5a00', '#ffffff'],
  ['toast and snackbar', '#ffffff', '#1a1a1a'],
  ['recording indicator', TOKENS.rec, '#ffffff'],
];

const GRAPHICS: ReadonlyArray<[string, string, string]> = [
  ['focus ring (accent) on white', TOKENS.accent, '#ffffff'],
  ['focus ring (white) on the dark bezel and the accent', '#ffffff', TOKENS.accent],
  ['button outline of Record on white', TOKENS.rec, '#ffffff'],
  ['selected card border', TOKENS.accent, '#ffffff'],
];

describe('AC-S084-2 contrast of the interface', () => {
  it.each(TEXT)('text: %s is at least 4.5:1', (_n, fg, bg) => {
    expect(contrast(fg, bg)).toBeGreaterThanOrEqual(4.5);
  });
  it.each(GRAPHICS)('graphics: %s is at least 3:1', (_n, fg, bg) => {
    expect(contrast(fg, bg)).toBeGreaterThanOrEqual(3);
  });
});

describe('AC-S084-2 contrast on the three board themes', () => {
  it.each(THEME_KEYS)('%s: the markings that carry the court are at least 3:1 against it', (k) => {
    const th = THEMES[k];
    // Wood draws its white lines over a brown keyline so they hold on the beige floor; the other themes draw one line colour.
    const mark = th.keyline ?? th.line;
    expect(contrast(mark, th.court)).toBeGreaterThanOrEqual(3);
  });

  it.each(THEME_KEYS)('%s: the number on a disc is at least 4.5:1 (both sides and the goalkeeper)', (k) => {
    for (const disc of [TOKENS.side1, TOKENS.side2, THEMES[k].gk]) {
      const best = Math.max(contrast('#111111', disc), contrast('#FFFFFF', disc));
      expect(best).toBeGreaterThanOrEqual(4.5);
    }
  });

  it.each(THEME_KEYS)('%s: a ring (white or dark) around every disc is at least 3:1 against the court, so a disc never depends on its fill', (k) => {
    const best = Math.max(contrast(TOKENS.ringWhite, THEMES[k].court), contrast(TOKENS.ringDark, THEMES[k].court));
    expect(best).toBeGreaterThanOrEqual(3);
  });
});
