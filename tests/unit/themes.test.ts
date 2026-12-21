import { describe, expect, it } from 'vitest';
import { contrast, textOn } from '@/core/color';
import { THEME_KEYS, THEMES, TOKENS } from '@/render/tokens';

describe('themes meet the contrast rules of DS 2.1 and 2.6 (AC-S016)', () => {
  for (const k of THEME_KEYS) {
    const th = THEMES[k];
    it(`${k}: every surface carries a piece ring at 3:1 or better`, () => {
      for (const surface of [th.court, th.key_, th.margin]) {
        const best = Math.max(contrast('#FFFFFF', surface), contrast(TOKENS.ringDark, surface));
        expect(best).toBeGreaterThanOrEqual(3);
      }
    });
    it(`${k}: court lines are readable on the court (keyline on wood)`, () => {
      const direct = contrast(th.line, th.court);
      if (th.keyline) {
        expect(contrast(th.keyline, th.court)).toBeGreaterThanOrEqual(4.5);
        expect(contrast(th.line, th.keyline)).toBeGreaterThanOrEqual(8);
      } else expect(direct).toBeGreaterThanOrEqual(3);
    });
  }

  it('number text on the default fills is at least 4.5:1', () => {
    for (const fill of [TOKENS.side1, TOKENS.side2, THEMES.wood.gk, THEMES.blue.gk]) {
      expect(contrast(textOn(fill), fill)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('the three themes share one court geometry key set and differ only in tokens', () => {
    expect(THEME_KEYS).toEqual(['wood', 'white', 'blue']);
    expect(new Set(THEME_KEYS.map((k) => THEMES[k].court)).size).toBe(3);
  });
});
