const KEY = 'futsal.saved';

type Storage3 = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

/**
 * Which recording was saved to a team: its fingerprint (`recFingerprint`), in `sessionStorage` (this tab only, gone when it closes).
 * It survives a reload, so the board does not warn again about a recording that is already in the library. Cleared when a new recording
 * starts or the board is reset. Storage that throws is treated as empty.
 */
export const savedMarker = {
  read(storage?: Storage3): string | null {
    try {
      return (storage ?? window.sessionStorage).getItem(KEY);
    } catch {
      return null;
    }
  },
  write(fingerprint: string, storage?: Storage3): void {
    try {
      (storage ?? window.sessionStorage).setItem(KEY, fingerprint);
    } catch {
      /* the board simply warns again after a reload */
    }
  },
  clear(storage?: Storage3): void {
    try {
      (storage ?? window.sessionStorage).removeItem(KEY);
    } catch {
      /* nothing to clear */
    }
  },
};
