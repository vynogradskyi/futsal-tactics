import type { Result, Unsubscribe } from './result';
import type { Profile, TeamId, UserId } from './types';

export interface ProfilePatch {
  readonly displayName?: string;
  readonly language?: NonNullable<Profile['language']>;
}

/** What the client knows about the signed-in person. `isAdmin` is the platform Admin level only. */
export interface Session {
  readonly uid: UserId;
  readonly profile: Profile;
  readonly isAdmin: boolean;
  readonly teamIds: readonly TeamId[];
}

/** Telegram login payload as the widget or mini app hands it over; verified on the server only. */
export interface TelegramLoginPayload {
  readonly fields: Readonly<Record<string, string>>;
  /** Invitation token, so a first-time user is created only when it is valid. Never stored on the client past login. */
  readonly inviteToken?: string;
}

/** The privacy notice the person acknowledged (STORY-079): its version and the SERVER time of the acknowledgement. */
export interface PrivacyAck {
  readonly version: number;
  readonly at: number;
}

export interface AuthPort {
  /** Calls back with the session, or null when signed out. The first call tells whether a session was restored. */
  watchSession(onSession: (session: Session | null) => void): Unsubscribe;
  /**
   * STORY-042: calls back with `true` when the session ended unexpectedly (a user call answered `forbidden` or `revoked` AND the follow-up session check
   * said the same, or the token passed its expiry), and with `false` when a session is announced again or the person signs out on purpose. Tells the
   * current state at once when it is `true`. Never raised for a guest, for a plain permission refusal, for a network error, nor during `signOut` or
   * `deleteAccount`. The adapter does NOT sign the person out: the screen stays as it is until he signs in again.
   */
  watchExpiry(onExpired: (expired: boolean) => void): Unsubscribe;
  signInWithTelegram(payload: TelegramLoginPayload): Promise<Result<Session>>;
  signOut(): Promise<Result<void>>;
  /** Own display name (1 to 30 characters) and language; the session is announced again with the new profile. */
  updateProfile(patch: ProfilePatch): Promise<Result<Profile>>;
  /** Neutral check shown before login: the team name for a valid invitation, one refusal for every other case. */
  peekInvitation(token: string): Promise<Result<{ readonly teamName: string }>>;
  /** Accepts an invitation as the signed-in user. */
  /**
   * "Delete my account" (STORY-043, 080, 081): everything of the person is removed at once; with `deleteContent` his shared tactics and comments too.
   * On success the session has ended, exactly as after `signOut` (the guest board is not touched). `invalid` may carry `blockingTeams` or `lastAdmin`
   * (nothing was deleted). `revoked` (the account is already gone) counts as success. A transport failure means: repeat the call, it resumes.
   */
  deleteAccount(opts: { readonly deleteContent: boolean }): Promise<Result<void>>;
  acceptInvitation(token: string): Promise<Result<{ readonly teamId: TeamId }>>;
  /** The person's own privacy-notice acknowledgement (STORY-079): the newest version he accepted, or null when none. Signed in only. */
  getPrivacyAck(): Promise<Result<PrivacyAck | null>>;
  /** "I understand" for a notice version (1..1000). A repeat or a lower version changes nothing and answers with the stored acknowledgement. */
  acknowledgePrivacy(version: number): Promise<Result<PrivacyAck>>;
}
