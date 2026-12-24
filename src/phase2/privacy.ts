import type { Phase2Key } from '@/i18n/en.phase2';
import type { PrivacyAck } from '@/core/ports';

/**
 * The version of the privacy notice (STORY-079; client config of the account code). Bump it whenever the text of the notice changes (every key
 * `privacy.*` of `src/i18n/en.phase2.ts` except `privacy.ui.*`): everybody then sees the first-login notice again. `tests/unit/phase2/privacy.test.ts`
 * pins the text and fails when it changes without this number being looked at. The server accepts 1 to 1000.
 */
export const PRIVACY_NOTICE_VERSION = 3;

/** True when the person has not acknowledged this version of the notice (nothing acknowledged, or an older version). */
export const needsNotice = (ack: PrivacyAck | null, current: number = PRIVACY_NOTICE_VERSION): boolean => ack === null || ack.version < current;

/** The sections of the notice, in order: a heading, an optional lead and a list or paragraphs. One structure for the page and for the tests. */
export interface PrivacySection {
  readonly id: string;
  readonly heading: Phase2Key;
  readonly lead?: Phase2Key;
  readonly list?: readonly Phase2Key[];
  readonly paragraphs?: readonly Phase2Key[];
}

export const PRIVACY_SECTIONS: readonly PrivacySection[] = [
  { id: 'stored', heading: 'privacy.stored.h', lead: 'privacy.stored.lead', list: ['privacy.stored.id', 'privacy.stored.name', 'privacy.stored.teams', 'privacy.stored.tactics', 'privacy.stored.comments'], paragraphs: ['privacy.stored.telegram'] },
  { id: 'who', heading: 'privacy.who.h', list: ['privacy.who.members', 'privacy.who.drafts', 'privacy.who.admin', 'privacy.who.exception'] },
  { id: 'tracking', heading: 'privacy.tracking.h', paragraphs: ['privacy.tracking.body'] },
  { id: 'delete', heading: 'privacy.delete.h', list: ['privacy.delete.where', 'privacy.delete.now', 'privacy.delete.shared', 'privacy.delete.records', 'privacy.delete.backups', 'privacy.delete.team'] },
  { id: 'questions', heading: 'privacy.questions.h', paragraphs: ['privacy.questions.body'] },
];
