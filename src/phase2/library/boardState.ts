import { localBoardStore, type BoardStore } from '@/adapters/boardStore';
import { savedMarker } from '@/adapters/savedMarker';
import { recFingerprint } from '@/core/recording';
import { initialBoard, resetView } from '@/core/board';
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

/** The saved tactic is gone: the one deleted, or every tactic of the team that was deleted or left. */
export type SavedGone = { readonly tactic: string } | { readonly team: string };

/**
 * BUG-006. The saved recording's tactic no longer exists (deleted, or its team deleted or left, in this tab): when the marker points at it, the
 * marker ends, and when the stored board still holds exactly the recording that was saved (the same fingerprint that reads "Saved"), the board goes
 * back to a fresh start with no question, because its only saved copy was deleted on purpose. A board that changed since the save (no matching
 * fingerprint) is never touched: unsaved work is not thrown away by deleting an older tactic. No request is made. Runs while the board is not
 * on screen (the delete is on another page), so the next time it opens it reads the cleared store. Returns what happened.
 */
export function boardAfterSavedGone(gone: SavedGone, store: BoardStore = localBoardStore(), storage?: Parameters<typeof savedMarker.read>[0]): 'cleared' | 'forgot' | 'none' {
  const ref = savedMarker.readRef(storage);
  if (!ref) return 'none';
  if ('tactic' in gone ? ref.tactic !== gone.tactic : ref.team !== gone.team) return 'none';
  const fingerprint = savedMarker.read(storage);
  const cur = store.load();
  savedMarker.clear(storage);
  if (cur?.rec && fingerprint !== null && recFingerprint(cur.rec) === fingerprint) {
    // Discard recording plus Reset: no recording, both views and the stacking order back at the start; the look (numbers, names, goalkeeper, colours) and the
    // court view stay, as they do after those two buttons.
    if (store.save(initialSession(resetView({ ...initialBoard(), view: cur.board.view, look: cur.board.look }))) !== 'ok') store.clear();
    return 'cleared';
  }
  return 'forgot';
}
