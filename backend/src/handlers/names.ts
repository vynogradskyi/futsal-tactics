import type { Hasher } from '@/core/ports';

/** Key of the unique-name entry: SHA-256 of the case-folded NFKC name (case-insensitive uniqueness, AC-S046). */
export const teamNameKey = (hasher: Hasher, name: string): Promise<string> => hasher.sha256Hex(name.normalize('NFKC').toLowerCase());
