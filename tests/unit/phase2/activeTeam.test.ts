import { describe, expect, it } from 'vitest';
import { chipName, daysLeft, idTail, resolveActiveTeam } from '@/core/teams';
import { activeTeamKey, activeTeamStore } from '@/adapters/activeTeamStore';

const mem = (): Pick<Storage, 'getItem' | 'setItem'> => {
  const m = new Map<string, string>();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v) };
};

describe('active team (STORY-053)', () => {
  it('uses the remembered team while the person still belongs to it, else the first one', () => {
    expect(resolveActiveTeam(['a', 'b', 'c'], 'b')).toBe('b');
    expect(resolveActiveTeam(['a', 'b'], 'gone')).toBe('a');
    expect(resolveActiveTeam(['a', 'b'], null)).toBe('a');
    expect(resolveActiveTeam([], 'a')).toBeNull();
  });
  it('is remembered per account and announced to followers', () => {
    const s = mem();
    const seen: number[] = [];
    const off = activeTeamStore.subscribe(() => seen.push(1));
    activeTeamStore.write('u_one', 't1', s);
    activeTeamStore.write('u_two', 't2', s);
    expect(activeTeamStore.read('u_one', s)).toBe('t1');
    expect(activeTeamStore.read('u_two', s)).toBe('t2');
    expect(activeTeamKey('u_one')).not.toBe(activeTeamKey('u_two'));
    expect(seen).toHaveLength(2);
    off();
  });
  it('treats blocked storage as nothing remembered and keeps the choice in memory', () => {
    const blocked = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); } };
    expect(activeTeamStore.read('u_x', blocked)).toBeNull();
    activeTeamStore.write('u_x', 't9', blocked);
    expect(activeTeamStore.read('u_x', blocked)).toBe('t9');
  });
});

describe('invitation and chip text helpers', () => {
  const day = 24 * 3600 * 1000;
  it('counts days left, rounding up, never negative', () => {
    expect(daysLeft(7 * day, 0)).toBe(7);
    expect(daysLeft(7 * day - 60_000, 0)).toBe(7);
    expect(daysLeft(60_000, 0)).toBe(1);
    expect(daysLeft(7 * day + 5_000, 0)).toBe(7);
    expect(daysLeft(5 * day, 5 * day)).toBe(0);
    expect(daysLeft(1, 5)).toBe(0);
  });
  it('shortens long names by characters, not bytes', () => {
    expect(chipName('Short')).toBe('Short');
    expect(chipName('x'.repeat(40))).toHaveLength(24);
    expect(chipName('x'.repeat(40)).endsWith('…')).toBe(true);
    expect(Array.from(chipName('Ж'.repeat(30)))).toHaveLength(24);
  });
  it('tail of an id', () => expect(idTail('abcdef123456')).toBe('3456'));
});
