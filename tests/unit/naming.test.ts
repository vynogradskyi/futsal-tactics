import { describe, expect, it } from 'vitest';
import { en } from '@/i18n/en';

/** QA, AC-S002-4: the two groups of pieces are "Side 1" and "Side 2"; "Team" only ever means the user group (decision 1). */
describe('naming of the two groups of pieces (AC-S002-4)', () => {
  it('no message calls a group of pieces a team', () => {
    const offenders = Object.entries(en).filter(([, v]) => /\bteams?\s*[12]\b|\b(home|away)\b/i.test(v) || /\bteam\b.*\b(piece|player|disc|colour)\b|\b(piece|player|disc|colour)s?\b.*\bteam\b/i.test(v));
    expect(offenders).toEqual([]);
  });

  it('"Team" appears only in navigation for the future user group', () => {
    const withTeam = Object.entries(en).filter(([, v]) => /\bteam/i.test(v)).map(([k]) => k);
    expect(withTeam.every((k) => k.startsWith('nav.') || k.startsWith('shell.') || k.startsWith('guest.'))).toBe(true);
  });

  it('the side names exist in the catalogue', () => {
    const joined = Object.values(en).join('\n');
    expect(joined).toMatch(/Side 1/);
    expect(joined).toMatch(/Side 2/);
  });
});
