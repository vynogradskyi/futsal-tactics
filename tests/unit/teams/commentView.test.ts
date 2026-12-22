import { describe, expect, it } from 'vitest';
import { COMMENT_PAGE, draftState, lastComments } from '@/core/teams';

describe('draftState (STORY-064)', () => {
  it('empty and whitespace-only text cannot be sent', () => {
    expect(draftState('')).toMatchObject({ used: 0, empty: true, canSend: false });
    expect(draftState('  \n ')).toMatchObject({ used: 0, empty: true, canSend: false });
  });
  it('500 characters can be sent, 501 cannot, and the overshoot is reported', () => {
    expect(draftState('x'.repeat(500))).toMatchObject({ used: 500, over: 0, canSend: true });
    expect(draftState('x'.repeat(501))).toMatchObject({ used: 501, over: 1, canSend: false });
    expect(draftState(`  ${'x'.repeat(500)}  `).canSend).toBe(true); // the server trims too
  });
});

describe('lastComments', () => {
  const list = Array.from({ length: 120 }, (_, i) => i);
  it('shows the newest page and counts the folded earlier ones, keeping oldest first', () => {
    const v = lastComments(list, COMMENT_PAGE);
    expect(v.items).toHaveLength(COMMENT_PAGE);
    expect(v.items[0]).toBe(70);
    expect(v.items[COMMENT_PAGE - 1]).toBe(119);
    expect(v.hidden).toBe(70);
  });
  it('shows everything of a short thread', () => {
    expect(lastComments([1, 2, 3], COMMENT_PAGE)).toEqual({ items: [1, 2, 3], hidden: 0 });
    expect(lastComments([], COMMENT_PAGE)).toEqual({ items: [], hidden: 0 });
  });
});
