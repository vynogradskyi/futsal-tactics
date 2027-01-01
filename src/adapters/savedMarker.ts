const KEY = 'futsal.saved';
const REF_KEY = 'futsal.saved.tactic';

type Storage3 = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

/** Which tactic (and team) the marked recording was saved as: the person's own ids, kept in this tab only, and only once a signed-in person has saved (BUG-006). */
export interface SavedRef {
  readonly tactic: string;
  readonly team: string;
}

/**
 * Which recording was saved to a team: its fingerprint (`recFingerprint`), in `sessionStorage` (this tab only, gone when it closes), plus the
 * ids of the tactic it was saved as, so that deleting that tactic (or its team) can clear the board (BUG-006). The marker always points at
 * the LAST saved copy. It survives a reload, so the board does not warn again about a recording that is already in the library. Cleared when
 * a new recording starts or the board is reset. Storage that throws is treated as empty.
 */
export const savedMarker = {
  read(storage?: Storage3): string | null {
    try {
      return (storage ?? window.sessionStorage).getItem(KEY);
    } catch {
      return null;
    }
  },
  /** The tactic and team the marked recording was saved as; null when unknown (a marker written without ids, or nothing saved). */
  readRef(storage?: Storage3): SavedRef | null {
    try {
      const raw = (storage ?? window.sessionStorage).getItem(REF_KEY);
      if (raw === null) return null;
      const v: unknown = JSON.parse(raw);
      if (typeof v === 'object' && v !== null && typeof (v as SavedRef).tactic === 'string' && typeof (v as SavedRef).team === 'string') return { tactic: (v as SavedRef).tactic, team: (v as SavedRef).team };
      return null;
    } catch {
      return null;
    }
  },
  write(fingerprint: string, storage?: Storage3, ref?: SavedRef): void {
    try {
      const s = storage ?? window.sessionStorage;
      s.setItem(KEY, fingerprint);
      if (ref) s.setItem(REF_KEY, JSON.stringify({ tactic: ref.tactic, team: ref.team }));
      else s.removeItem(REF_KEY);
    } catch {
      /* the board simply warns again after a reload */
    }
  },
  /** Ends only the ids (the person is gone: logout, a session that ended, a deleted account); the fingerprint of the recording stays, it names no person. */
  clearRef(storage?: Storage3): void {
    try {
      (storage ?? window.sessionStorage).removeItem(REF_KEY);
    } catch {
      /* nothing to clear */
    }
  },
  clear(storage?: Storage3): void {
    try {
      const s = storage ?? window.sessionStorage;
      s.removeItem(KEY);
      s.removeItem(REF_KEY);
    } catch {
      /* nothing to clear */
    }
  },
};
