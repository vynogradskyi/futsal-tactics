/** Closed set of error codes every port can answer with (docs/04 6.6 and 6.7). One code per refusal; no free text reaches the user. */
export type ApiErrorCode =
  | 'invitation_required'
  | 'invitation_unavailable'
  | 'forbidden'
  | 'not_found'
  | 'quota'
  | 'rate_limited'
  | 'invalid'
  | 'revoked'
  /**
   * The account is being deleted (STORY-043, PM ruling 24.12.2026): every route but `account.delete` and a login answer it until the deletion is finished.
   * HTTP 409, so the LIVE client (main), which does not know the code, reads it by status as `invalid` (a generic "could not do that") and nothing breaks.
   */
  | 'account_deleting';

export interface ApiError {
  readonly code: ApiErrorCode;
  /**
   * Only the answer `invalid` of `account.delete` (a NEW route, so the live client never sees it): why the account cannot be deleted yet.
   * `blockingTeams` names ONLY teams the caller is the sole team admin of (so nothing about a team he does not administer); `lastAdmin`
   * is true when he is the last platform Admin.
   */
  readonly blockingTeams?: readonly { readonly id: string; readonly name: string }[] | undefined;
  readonly lastAdmin?: boolean | undefined;
}

/**
 * The closed error set of the ports has no "unavailable" code, so a transport failure (503 and other 5xx, no network, a timeout, an
 * answer that is not what the route table promises) is an `invalid` refusal that also says WHY. The UI shows one generic "could not
 * do that" sentence for it, like for the fake transport; tests and logs can tell the cases apart with `instanceof`.
 */
export class TransportFailure implements ApiError {
  readonly code = 'invalid' as const;
  constructor(readonly reason: 'unavailable' | 'network' | 'timeout' | 'malformed') {}
}

export type Result<T, E = ApiError> = { readonly ok: true; readonly value: T } | { readonly ok: false; readonly error: E };

export const ok = <T>(value: T): Result<T, never> => ({ ok: true, value });
export const err = (code: ApiErrorCode): Result<never, ApiError> => ({ ok: false, error: { code } });
export const errWith = (code: ApiErrorCode, detail: Omit<ApiError, 'code'>): Result<never, ApiError> => ({ ok: false, error: { code, ...detail } });

/** Stops a live subscription. Calling it twice is harmless. */
export type Unsubscribe = () => void;

/** Reads are live subscriptions: `watchX(args, onData, onError)` calls back with the current value first, then every change. */
export type OnData<T> = (value: T) => void;
export type OnError = (error: ApiError) => void;

/** The optional detail of an error answer (`account.delete`): only well-formed values pass, anything else is dropped. */
export function errorDetail(json: unknown): Omit<ApiError, 'code'> {
  const o = (json ?? {}) as { blockingTeams?: unknown; lastAdmin?: unknown };
  const out: { blockingTeams?: { id: string; name: string }[]; lastAdmin?: boolean } = {};
  if (Array.isArray(o.blockingTeams) && o.blockingTeams.length <= 100 && o.blockingTeams.every((t) => typeof (t as { id?: unknown })?.id === 'string' && typeof (t as { name?: unknown })?.name === 'string')) {
    out.blockingTeams = o.blockingTeams.map((t: { id: string; name: string }) => ({ id: t.id, name: t.name }));
  }
  if (o.lastAdmin === true) out.lastAdmin = true;
  return out;
}
