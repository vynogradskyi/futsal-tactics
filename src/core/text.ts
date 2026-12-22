/** Text limits count grapheme clusters, not UTF-16 units (sdlc/project.md reviewer checklist). */
type SegmenterCtor = new (locale?: string, o?: { granularity: 'grapheme' }) => { segment(s: string): Iterable<{ segment: string }> };

function graphemes(s: string): string[] {
  const Seg = (Intl as unknown as { Segmenter?: SegmenterCtor }).Segmenter;
  if (Seg) return Array.from(new Seg(undefined, { granularity: 'grapheme' }).segment(s), (x) => x.segment);
  return Array.from(s); // code points: a safe approximation where Intl.Segmenter is missing
}

export const graphemeCount = (s: string): number => graphemes(s).length;

/** Cut to at most `max` grapheme clusters. */
export function truncateGraphemes(s: string, max: number): string {
  const g = graphemes(s);
  return g.length <= max ? s : g.slice(0, max).join('');
}

/** Strip control characters (the text is only ever rendered as text, never as HTML). */
export function cleanText(s: string): string {
  // eslint-disable-next-line no-control-regex
  return s.replace(/[\u0000-\u001f\u007f]/g, '');
}

/**
 * Like `cleanText` but keeps line breaks (the step description, STORY-028 / AC-S028-4): CRLF and CR become LF, every other
 * control character is stripped. It is still only ever rendered as text (`pre-wrap`), never as HTML.
 */
export function cleanMultiline(s: string): string {
  // eslint-disable-next-line no-control-regex
  return s.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, '');
}
