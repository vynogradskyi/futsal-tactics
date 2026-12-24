import { checkTag, type TagRefusal } from '@/core/teams';
import { teamsConfig } from '@/core/teams/config';

/** What the tag field does with typed text (pure, so every edge is tested): the tags after it, the text left in the field and why it stopped. */
export interface TagAdd {
  readonly tags: readonly string[];
  /** The text that was NOT turned into a tag (an invalid piece and everything after it, or what did not fit). Empty when all went in. */
  readonly rest: string;
  readonly error: 'invalid' | 'max' | null;
  /** Why the piece was refused (with `error` = 'invalid'). */
  readonly refusal?: TagRefusal | undefined;
  /** The tags that were really added (not the duplicates). */
  readonly added: readonly string[];
}

/**
 * Turns typed or pasted text into tags (PM ruling 5, STORY-062). Commas separate pieces; an empty piece is skipped; a piece is normalised
 * by `parseTag` (NFC, trimmed, collapsed, lower-cased) and a duplicate is dropped silently; an INVALID piece is refused, not cleaned: the
 * text from that piece on stays in the field. A sixth tag does not fit: `max`.
 */
export function addTags(current: readonly string[], text: string): TagAdd {
  const pieces = text.split(',');
  const tags = [...current];
  const added: string[] = [];
  for (let i = 0; i < pieces.length; i++) {
    const piece = pieces[i]!;
    if (piece.trim() === '') continue;
    const checked = checkTag(piece);
    const stop = (error: 'invalid' | 'max', refusal?: TagRefusal): TagAdd => ({ tags, rest: pieces.slice(i).join(','), error, added, refusal });
    if (!checked.ok) return stop('invalid', checked.refusal);
    const tag = checked.tag;
    if (tags.includes(tag)) continue;
    if (tags.length >= teamsConfig.tagsMax) return stop('max');
    tags.push(tag);
    added.push(tag);
  }
  return { tags, rest: '', error: null, added };
}
