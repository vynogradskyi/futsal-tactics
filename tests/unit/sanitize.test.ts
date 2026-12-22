import { describe, expect, it } from 'vitest';
import { isPlainText, sanitizeLine, sanitizeMultiline } from '../../backend/src/sanitize';

describe('sanitize (STORY-093)', () => {
  it('lines: NFC, collapsed spaces, trimmed', () => {
    expect(sanitizeLine('  Cafe\u0301   Team ')).toBe('Caf\u00E9 Team');
    expect(sanitizeLine('')).toBe('');
    expect(sanitizeLine(42)).toBeNull();
  });
  it.each([
    ['zero width space', 'a\u200Bb'],
    ['zero width joiner', 'a\u200Db'],
    ['bom', '\uFEFFa'],
    ['soft hyphen', 'a\u00ADb'],
    ['word joiner', 'a\u2060b'],
    ['left-to-right override', 'a\u202Db'],
    ['right-to-left override', 'a\u202Eb'],
    ['bidi isolate', 'a\u2067b'],
    ['line separator', 'a\u2028b'],
    ['null', 'a\u0000b'],
    ['escape', 'a\u001Bb'],
    ['c1 control', 'a\u0085b'],
    ['tab in a line', 'a\tb'],
    ['newline in a line', 'a\nb'],
    ['tag character', 'a\u{E0041}b'],
    ['lone surrogate', 'a\uD800b'],
  ])('refuses %s', (_n, s) => {
    expect(sanitizeLine(s)).toBeNull();
    if (s !== 'a\nb') expect(sanitizeMultiline(s)).toBeNull();
  });
  it('emoji with variation selector and joiners inside a ZWJ family are plain visible text', () => {
    expect(sanitizeLine('Goal \u26BD\uFE0F')).toBe('Goal \u26BD\uFE0F');
    expect(sanitizeLine('Trophy \u{1F3C6}')).toBe('Trophy \u{1F3C6}');
  });
  it('multi-line keeps newlines (CRLF becomes LF) and refuses every other control', () => {
    expect(sanitizeMultiline('one\r\ntwo\nthree')).toBe('one\ntwo\nthree');
    expect(sanitizeMultiline('a\tb')).toBeNull();
    expect(sanitizeMultiline('a\rb')).toBeNull();
    expect(isPlainText('plain')).toBe(true);
    expect(isPlainText('a\nb')).toBe(false);
    expect(isPlainText('a\nb', true)).toBe(true);
  });
});
