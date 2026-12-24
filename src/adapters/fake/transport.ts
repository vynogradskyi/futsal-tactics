import { errorDetail, TransportFailure } from '@/core/ports';
import type { ApiErrorCode, ApiError, OnData, OnError, Result, Unsubscribe } from '@/core/ports';
import { BASE } from './backend';
import type { FakeBackend } from './backend';

const ORIGIN = 'http://fake.invalid';
const CODES: readonly ApiErrorCode[] = ['invitation_required', 'invitation_unavailable', 'forbidden', 'not_found', 'quota', 'rate_limited', 'invalid', 'revoked', 'account_deleting'];

export interface Call {
  readonly method: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  readonly path: string;
  readonly body?: unknown;
  /** GET parameters; undefined values are left out. */
  readonly query?: Readonly<Record<string, string | undefined>>;
}

/**
 * The fake transport: builds a real `Request`, hands it to the real router and turns the `Response` into a `Result`. It knows no
 * rights; the handlers decide. A transport failure (a 503, a body that is not JSON) is reported as `invalid`: the closed error set of
 * the ports has no "unavailable" code and the UI shows one generic "could not do that" message for it. A lost answer is the real
 * transport's `TransportFailure('network')`.
 */
export class FakeTransport {
  constructor(
    private readonly backend: FakeBackend,
    private readonly token: () => string | null,
  ) {}

  /** Calls whose NEXT answer is to be lost (test aid, fake builds only): the server runs the call, the client sees a transport failure. */
  private readonly lost: Array<{ readonly method: Call['method']; readonly path: RegExp; readonly reason: 'network' | 'unavailable' }> = [];

  /** The next call with this method whose path matches runs on the server, but its answer never reaches the caller (a dropped connection); with `unavailable` it is not run and answers like a 503. Used once. */
  loseNextAnswer(method: Call['method'], path: RegExp, reason: 'network' | 'unavailable' = 'network'): void {
    this.lost.push({ method, path, reason });
  }

  /** Requests made so far (test aid: the guest board and the privacy page make none). */
  count = 0;

  /** Every answer is shown to this observer (the session-end watch, STORY-042); it must not throw. */
  onResult: ((r: Result<unknown>) => void) | null = null;

  async call<T>(c: Call): Promise<Result<T>> {
    const r = await this.run<T>(c);
    this.onResult?.(r);
    return r;
  }

  private async run<T>(c: Call): Promise<Result<T>> {
    this.count += 1;
    const q = Object.entries(c.query ?? {}).filter((e): e is [string, string] => e[1] !== undefined);
    const url = `${ORIGIN}${BASE}${c.path}${q.length > 0 ? `?${new URLSearchParams(q).toString()}` : ''}`;
    const headers: Record<string, string> = {};
    const token = this.token();
    if (token) headers['authorization'] = `Bearer ${token}`;
    if (c.body !== undefined) headers['content-type'] = 'application/json';
    // A 503 (`unavailable`) is answered BEFORE the server finishes: the call is not run here, so the data stays as it was and a repeat can finish it.
    const busy = this.lost.findIndex((l) => l.reason === 'unavailable' && l.method === c.method && l.path.test(c.path));
    if (busy >= 0) {
      this.lost.splice(busy, 1);
      return { ok: false, error: new TransportFailure('unavailable') };
    }
    try {
      const res = await this.backend.fetch(new Request(url, { method: c.method, headers, ...(c.body !== undefined ? { body: JSON.stringify(c.body) } : {}) }));
      const json = (await res.json()) as unknown;
      const at = this.lost.findIndex((l) => l.reason === 'network' && l.method === c.method && l.path.test(c.path));
      if (at >= 0) {
        const [gone] = this.lost.splice(at, 1);
        return { ok: false, error: new TransportFailure(gone!.reason) }; // what the real transport reports for a dropped connection (`network`) or a 503 (`unavailable`)
      }
      if (res.ok) return { ok: true, value: json as T };
      const code = (json as { code?: unknown } | null)?.code;
      return { ok: false, error: { code: CODES.includes(code as ApiErrorCode) ? (code as ApiErrorCode) : 'invalid', ...errorDetail(json) } };
    } catch {
      return { ok: false, error: { code: 'invalid' } };
    }
  }
}

/**
 * A live read, like a Firestore `onSnapshot`: calls back with the current value, then again after every write anywhere in the
 * fake world whenever the answer changed. The answer is whatever the real read handler returns for THIS person, so it is filtered
 * exactly like the rules would filter it (member, team admin, Admin blindness, drafts). An error ends the subscription, like a
 * Firestore listener that lost permission; `not_found` is reported as `forbidden` because rules cannot tell "no such thing" from
 * "not yours" (docs/08 12a). Removing a member therefore errors his listeners within one tick.
 */
export function watchRead<T>(backend: FakeBackend, read: () => Promise<Result<T>>, onData: OnData<T>, onError: OnError): Unsubscribe {
  let active = true;
  let running = false;
  let again = false;
  let last: string | null = null;
  let off: () => void = () => undefined;
  const stop = (): void => {
    active = false;
    off();
  };
  const tick = async (): Promise<void> => {
    if (!active) return;
    if (running) {
      again = true;
      return;
    }
    running = true;
    try {
      const r = await read();
      if (!active) return;
      if (r.ok) {
        const j = JSON.stringify(r.value);
        if (j !== last) {
          last = j;
          onData(r.value);
        }
      } else {
        stop();
        const error: ApiError = r.error.code === 'not_found' ? { code: 'forbidden' } : r.error;
        onError(error);
      }
    } finally {
      running = false;
      if (again && active) {
        again = false;
        void tick();
      }
    }
  };
  off = backend.subscribe(() => void tick());
  void tick();
  return stop;
}
