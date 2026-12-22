import type { Member, UserId } from '@/core/ports';
import { tp } from '@/i18n/phase2';

const DATE = new Intl.DateTimeFormat('en', { day: 'numeric', month: 'short' });
export const fmtDate = (ms: number): string => DATE.format(new Date(ms));

/** The name of an author: his display name while he is a member, "Former member" for everybody else (null id included). No id is ever shown. */
export function authorName(uid: UserId | null, members: readonly Member[] | undefined): string {
  if (uid === null) return tp('lib.author.former');
  const m = members?.find((x) => x.uid === uid);
  return m ? m.displayName : tp('lib.author.former');
}
