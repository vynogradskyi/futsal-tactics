import { describe, expect, it } from 'vitest';
import { enPhase2 } from '@/i18n/en.phase2';
import { ruPhase2 } from '@/i18n/ru.phase2';
import { ukPhase2 } from '@/i18n/uk.phase2';
import { tp } from '@/i18n/phase2';

/** TC-BUG-005-05 (AC5): the row and the Revoke name name the invitation, never "the link" or "its ending" (the four characters are the invitation's id, not the token's). */
describe('BUG-005 invitation row wording', () => {
  const catalogues = { en: enPhase2, ru: ruPhase2, uk: ukPhase2 } as Record<string, Record<string, string>>;
  for (const [lang, cat] of Object.entries(catalogues)) {
    it(`${lang}: team.invite.item and team.invite.revoke carry the tail and the date and no "link ending" phrase`, () => {
      for (const key of ['team.invite.item', 'team.invite.revoke']) {
        const text = cat[key]!;
        expect(text, `${lang} ${key}`).toContain('{tail}');
        expect(text, `${lang} ${key}`).toContain('{date}');
        expect(text, `${lang} ${key}`).not.toMatch(/link ending|ссылк|заканчива|посилан|закінчу/i);
      }
    });
  }
  it('the English row reads as the table of the story', () => {
    expect(tp('team.invite.item', { tail: 'a96k', date: 'Jan 1' })).toBe('Invitation a96k, created Jan 1');
    expect(tp('team.invite.revoke', { tail: 'a96k', date: 'Jan 1' })).toBe('Revoke invitation a96k, created Jan 1');
  });
});
