/** Closed set of error codes every port can answer with (docs/04 6.6 and 6.7). One code per refusal; no free text reaches the user. */
export type ApiErrorCode =
  | 'invitation_required'
  | 'invitation_unavailable'
  | 'forbidden'
  | 'not_found'
  | 'quota'
  | 'rate_limited'
  | 'invalid'
  | 'revoked';

export interface ApiError {
  readonly code: ApiErrorCode;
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

/** Stops a live subscription. Calling it twice is harmless. */
export type Unsubscribe = () => void;

/** Reads are live subscriptions: `watchX(args, onData, onError)` calls back with the current value first, then every change. */
export type OnData<T> = (value: T) => void;
export type OnError = (error: ApiError) => void;
