import { recFingerprint } from '@/core/recording';
import { initialSession, stepsOf, type SessionState } from '@/core/session';
import { serialize } from '@/core/persist';

/** What "Edit a copy" would replace on the guest board. */
export type BoardContent =
  /** Nothing of the person's own: the board as it starts (or nothing stored). */
  | { readonly kind: 'empty' }
  /** A recording with steps; `saved` when it is the one that was saved to a team (the saved tactic stays). */
  | { readonly kind: 'recording'; readonly steps: number; readonly saved: boolean }
  /** Any other change: a moved piece, a label, a colour, the court, a recording that has no step yet. */
  | { readonly kind: 'custom' };

/** Same value whatever the key order (a stored board is rebuilt key by key and may list them differently). */
function canon(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(canon).join(',')}]`;
  if (v !== null && typeof v === 'object') {
    return `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${canon((v as Record<string, unknown>)[k])}`).join(',')}}`;
  }
  return JSON.stringify(v) ?? 'null';
}

const PRISTINE = canon(serialize(initialSession()));

/** Whether the persisted board differs from a fresh one, and how (decides the question before a copy replaces it). */
export function boardContent(cur: SessionState | null, savedFingerprint: string | null): BoardContent {
  if (!cur) return { kind: 'empty' };
  const steps = stepsOf(cur).length;
  if (cur.rec && steps > 0) return { kind: 'recording', steps, saved: savedFingerprint !== null && savedFingerprint === recFingerprint(cur.rec) };
  return canon(serialize(cur)) === PRISTINE ? { kind: 'empty' } : { kind: 'custom' };
}
