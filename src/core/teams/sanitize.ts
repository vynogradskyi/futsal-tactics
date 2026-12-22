/**
 * Input sanitising (STORY-093). Names, labels, tags, titles and comments are plain text: NFC-normalised, trimmed, free of
 * control characters, invisible characters (zero width, soft hyphen, word joiner), bidirectional overrides and isolates,
 * line and paragraph separators, tag characters and lone surrogates. Anything else is REFUSED, not silently cleaned, so a
 * name that looks like another one cannot be built from invisible parts. Lengths are checked by the core validators.
 */

const BAD_COMMON =
  // C0/C1 controls except \n (handled per call), DEL, soft hyphen, combining grapheme joiner, Arabic letter mark, Hangul fillers,
  // Mongolian vowel separator, zero width and bidi marks/overrides/isolates, invisible operators, BOM, interlinear and object marks, tag characters.
  // eslint-disable-next-line no-control-regex, no-misleading-character-class -- the list exists to name invisible and combining characters
  /[\u0000-\u0009\u000B-\u001F\u007F-\u009F\u00AD\u034F\u061C\u115F\u1160\u17B4\u17B5\u180E\u200B-\u200F\u2028-\u202E\u2060-\u206F\u3164\uFEFF\uFFA0\uFFF9-\uFFFC\u{E0000}-\u{E007F}]/u;
const LONE_SURROGATE = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/;

const unsafe = (s: string, allowNewline: boolean): boolean => {
  const t = allowNewline ? s.replace(/\n/g, '') : s;
  return BAD_COMMON.test(t) || LONE_SURROGATE.test(t) || (!allowNewline && /\n/.test(s));
};

/** Single-line text: returns the normalised, whitespace-collapsed value, or null when the input is not plain text. */
export function sanitizeLine(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const s = raw.normalize('NFC');
  if (unsafe(s, false)) return null;
  return s.replace(/\s+/g, ' ').trim();
}

/** Multi-line text (comments, step descriptions): `\r\n` becomes `\n`; control characters other than `\n` are refused. */
export function sanitizeMultiline(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const s = raw.replace(/\r\n/g, '\n').normalize('NFC');
  if (unsafe(s, true)) return null;
  return s;
}

/** True when a text that is stored as it is (step titles and descriptions, tags) holds nothing unsafe. */
export const isPlainText = (raw: unknown, allowNewline = false): boolean => typeof raw === 'string' && !unsafe(raw.normalize('NFC'), allowNewline);

/** Length in code points (what the user sees as characters). */
export const codePoints = (s: string): number => [...s].length;
