import { describe, expect, it } from 'vitest';
import { addTags } from '@/phase2/ui/tagInput';

/** STORY-062: what the tag field does with typed and pasted text (the pure part of the chip editor). */
describe('addTags', () => {
  it('one piece becomes one normalised chip and the field is empty', () => {
    expect(addTags([], '  Corner  ')).toEqual({ tags: ['corner'], rest: '', error: null, added: ['corner'] });
  });
  it('commas separate pieces; empty pieces are skipped; a duplicate is dropped silently (also against the chips already there)', () => {
    expect(addTags(['corner'], 'Attack, ,CORNER,pressing,')).toEqual({ tags: ['corner', 'attack', 'pressing'], rest: '', error: null, added: ['attack', 'pressing'] });
  });
  it('an invalid piece is refused, not cleaned: it and everything after it stay in the field, what came before is added', () => {
    expect(addTags([], 'good, bad#tag, later')).toEqual({ tags: ['good'], rest: ' bad#tag, later', error: 'invalid', added: ['good'], refusal: { reason: 'char', char: '#' } });
    expect(addTags([], 'x'.repeat(21))).toMatchObject({ tags: [], rest: 'x'.repeat(21), error: 'invalid', refusal: { reason: 'long' } });
  });
  it('a sixth tag does not fit: the field keeps it with the max error; a duplicate of an existing chip still goes silently when full', () => {
    const five = ['1', '2', '3', '4', '5'];
    expect(addTags(five, 'six')).toEqual({ tags: five, rest: 'six', error: 'max', added: [] });
    expect(addTags(five, '3')).toEqual({ tags: five, rest: '', error: null, added: [] });
  });
  it('does not change the list it was given', () => {
    const cur = ['a'];
    addTags(cur, 'b');
    expect(cur).toEqual(['a']);
  });
});
