import { tp } from '@/i18n/phase2';

/** Read-only tags (DS 8.4): on a card at most `limit` and "+N more"; on the tactic detail all of them. Nothing here is a control. */
export function TagChips({ tags, limit, label, testId = 'tag-chips' }: {
  readonly tags: readonly string[];
  readonly limit?: number;
  readonly label?: string;
  readonly testId?: string;
}) {
  if (tags.length === 0) return null;
  const shown = limit === undefined ? tags : tags.slice(0, limit);
  const more = tags.length - shown.length;
  return (
    <ul className="p2-tagchips p2-tagchips-ro" {...(label ? { 'aria-label': label } : {})} data-testid={testId}>
      {shown.map((t) => <li key={t} className="p2-tagchip" dir="auto" data-testid={`${testId}-item`}>{t}</li>)}
      {more > 0 ? <li className="p2-tagchip p2-tagmore" data-testid={`${testId}-more`}>{tp('lib.card.tags.more', { count: more })}</li> : null}
    </ul>
  );
}
