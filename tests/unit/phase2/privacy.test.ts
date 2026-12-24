import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { enPhase2 } from '@/i18n/en.phase2';
import { needsNotice, PRIVACY_NOTICE_VERSION, PRIVACY_SECTIONS } from '@/phase2/privacy';

/** The notice text: every `privacy.*` key except the interface labels `privacy.ui.*`. */
const noticeKeys = Object.keys(enPhase2).filter((k) => k.startsWith('privacy.') && !k.startsWith('privacy.ui.')).sort();
const noticeText = noticeKeys.map((k) => `${k}=${enPhase2[k as keyof typeof enPhase2]}`).join('\n');

describe('privacy notice version (STORY-079)', () => {
  it('the text is pinned: if this fails, the notice text changed. BUMP PRIVACY_NOTICE_VERSION in src/phase2/privacy.ts (everybody then sees the notice again), then update the hash below', () => {
    const hash = createHash('sha256').update(noticeText).digest('hex').slice(0, 16);
    expect({ version: PRIVACY_NOTICE_VERSION, hash }).toEqual({ version: 3, hash: '473f2cf5153f685d' });
  });

  it('the version is an integer the server accepts (1 to 1000)', () => {
    expect(Number.isInteger(PRIVACY_NOTICE_VERSION)).toBe(true);
    expect(PRIVACY_NOTICE_VERSION).toBeGreaterThanOrEqual(1);
    expect(PRIVACY_NOTICE_VERSION).toBeLessThanOrEqual(1000);
  });

  it('the notice shows when nothing was acknowledged or an older version was, and not for the same or a newer one', () => {
    expect(needsNotice(null)).toBe(true);
    expect(needsNotice({ version: PRIVACY_NOTICE_VERSION, at: 1 })).toBe(false);
    expect(needsNotice({ version: PRIVACY_NOTICE_VERSION + 1, at: 1 })).toBe(false);
    expect(needsNotice({ version: 1, at: 1 }, 2)).toBe(true);
    expect(needsNotice({ version: 2, at: 1 }, 2)).toBe(false);
    expect(needsNotice({ version: 3, at: 1 }, 2)).toBe(false);
  });

  it('every notice key is shown by the page (a section) and there is no mention of photos (phase 4, OQ-9)', () => {
    const shown = new Set<string>(['privacy.title', 'privacy.draft', 'privacy.intro', 'privacy.notice.title', 'privacy.notice.body']);
    for (const s of PRIVACY_SECTIONS) for (const k of [s.heading, s.lead, ...(s.list ?? []), ...(s.paragraphs ?? [])]) if (k) shown.add(k);
    expect(noticeKeys.filter((k) => !shown.has(k))).toEqual([]);
    expect(noticeText.toLowerCase()).not.toMatch(/photo|picture|image|sticker/);
  });

  it('the statements the notice must make are there', () => {
    const t = noticeText;
    expect(enPhase2['privacy.draft']).toBe('Draft, pending legal review.');
    expect(t).toMatch(/Telegram ID is kept on the server only[^=]*never shown to anyone/);
    expect(t).toMatch(/Admin sees team names and member lists only[^=]*never sees tactics, drafts or comments, nor how many/);
    expect(t).toMatch(/Admin who is also a player of a team can make themselves team admin[^=]*recorded[^=]*team admins of that team can see/);
    expect(t).toMatch(/There is no analytics/);
    expect(t).toMatch(/within 56 days at the latest/);
    expect(t).toMatch(/Former member/);
    expect(t).toMatch(/team is deleted, everything in it is removed\. This cannot be undone/);
    expect(t).toMatch(/Ask your team admin/);
    // PM ruling 24.12.2026 (version 2): what team records keep after the deletion
    expect(enPhase2['privacy.delete.records']).toBe(
      'Team records such as invitations, joins, role changes and the deletion itself keep only your random account id, for up to 12 months. A marker of a former member may stay in a team until that team is deleted. After your account is deleted, that id cannot be linked to your name or your Telegram account.',
    );
  });
});
