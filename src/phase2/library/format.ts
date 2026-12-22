import type { Member, UserId } from '@/core/ports';
import { appLocale } from '@/i18n';
import { tp } from '@/i18n/phase2';

/** Day and month in the interface locale, read at the time of the call. */
export const fmtDate = (ms: number): string => new Intl.DateTimeFormat(appLocale(), { day: 'numeric', month: 'short' }).format(new Date(ms));
/** Date and time of a comment or an audit line, in the interface locale. */
export const fmtDateTime = (ms: number): string => new Intl.DateTimeFormat(appLocale(), { dateStyle: 'medium', timeStyle: 'short' }).format(ms);

/** The name of an author: his display name while he is a member, "Former member" for everybody else (null id included). No id is ever shown. */
export function authorName(uid: UserId | null, members: readonly Member[] | undefined): string {
  if (uid === null) return tp('lib.author.former');
  const m = members?.find((x) => x.uid === uid);
  return m ? m.displayName : tp('lib.author.former');
}
