import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import { REQUEST_ID_RE, createRequestKey, newRequestId } from '@/core/teams';
import { requestId } from '@/contract/schemas';
import { seededRand } from '../../support/rand';

describe('idempotency key (STORY-141)', () => {
  it('a new key always has the contract shape, and different draws differ', () => {
    const rand = seededRand(11);
    const seen = new Set<string>();
    for (let i = 0; i < 500; i++) {
      const k = newRequestId(rand);
      expect(k).toMatch(REQUEST_ID_RE);
      expect(requestId.safeParse(k).success).toBe(true);
      seen.add(k);
    }
    expect(seen.size).toBe(500);
  });

  it('the contract pattern and the core pattern agree on any string', () => {
    fc.assert(fc.property(fc.string({ maxLength: 80 }), (s) => requestId.safeParse(s).success === REQUEST_ID_RE.test(s)));
    for (const bad of ['', 'a'.repeat(15), 'a'.repeat(65), `${'a'.repeat(16)}.`, `${'a'.repeat(16)} `]) expect(REQUEST_ID_RE.test(bad), bad).toBe(false);
    for (const good of ['a'.repeat(16), 'a'.repeat(64), `A-${'_'.repeat(14)}`]) expect(REQUEST_ID_RE.test(good), good).toBe(true);
  });

  it('the key comes only from the injected source (no DOM global): the same bytes give the same key', () => {
    expect(newRequestId(seededRand(5))).toBe(newRequestId(seededRand(5)));
    expect(newRequestId(seededRand(5))).not.toBe(newRequestId(seededRand(6)));
  });

  describe('the key of one user action', () => {
    it('is kept for retries of the same content, including after a failure (nothing clears it but success, cancel or a change)', () => {
      const key = createRequestKey(seededRand(1));
      const first = key.forContent('A');
      for (let i = 0; i < 5; i++) expect(key.forContent('A')).toBe(first);
    });

    it('changes when the content changes, and a return to the old content is a new action too', () => {
      const key = createRequestKey(seededRand(2));
      const a = key.forContent('A');
      const b = key.forContent('B');
      expect(b).not.toBe(a);
      expect(key.forContent('B')).toBe(b);
      expect(key.forContent('A')).not.toBe(a);
    });

    it('is forgotten on success or cancel: the next action gets a new key', () => {
      const key = createRequestKey(seededRand(3));
      const a = key.forContent('A');
      key.clear();
      const again = key.forContent('A');
      expect(again).not.toBe(a);
      expect(again).toMatch(REQUEST_ID_RE);
    });

    it('two actions held at once do not share a key', () => {
      const rand = seededRand(4);
      expect(createRequestKey(rand).forContent('A')).not.toBe(createRequestKey(rand).forContent('A'));
    });
  });
});
