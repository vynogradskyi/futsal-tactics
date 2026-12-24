import { describe, expect, it, vi } from 'vitest';
import { loadTelegramScript, popupLogin, type TelegramLoginApi } from '@/phase2/telegramLogin';

const OPTS = { bot_id: 1234567890, lang: 'en' } as const;
const USER = { id: 4242, first_name: 'Test', auth_date: 1, hash: 'abc' };

/** A host whose `open` records calls; `popup` is what the browser returns (a window object, or null when blocked). */
const host = (popup: unknown) => ({ open: vi.fn(() => popup) as unknown as (...a: never[]) => unknown });

describe('popupLogin (Telegram.Login.auth mocked)', () => {
  it('passes the options and resolves the signed user as flat string fields', async () => {
    const h = host({});
    const original = h.open;
    const api: TelegramLoginApi = { auth: vi.fn((_o, cb) => { h.open(); cb(USER); }) };
    const r = await popupLogin(api, h, OPTS);
    expect(api.auth).toHaveBeenCalledWith(OPTS, expect.any(Function));
    expect(r).toEqual({ kind: 'user', fields: { id: '4242', first_name: 'Test', auth_date: '1', hash: 'abc' } });
    expect(h.open).toBe(original); // the watch on `open` is removed again
  });

  it('a closed window (callback false) is a neutral result, not an error', async () => {
    const api: TelegramLoginApi = { auth: (_o, cb) => { host({}).open(); cb(false); } };
    expect(await popupLogin(api, host({}), OPTS)).toEqual({ kind: 'closed' });
  });

  it('a blocked pop-up (window.open returned null, no callback ever) is reported as blocked', async () => {
    const h = host(null);
    const api: TelegramLoginApi = { auth: () => { h.open(); } };
    expect(await popupLogin(api, h, OPTS)).toEqual({ kind: 'blocked' });
  });

  it('a throwing script and an unusable answer are errors', async () => {
    const h = host({});
    expect(await popupLogin({ auth: () => { throw new Error('Bot id required'); } }, h, OPTS)).toEqual({ kind: 'error' });
    expect(await popupLogin({ auth: (_o, cb) => cb({ first_name: 'no hash' }) }, h, OPTS)).toEqual({ kind: 'error' });
  });
});

/** A document double: appending the script runs `behaviour` (load or error) on the next tick. */
function fakeDoc(behaviour: 'load' | 'error' | 'loadNoApi', win: { Telegram?: { Login?: TelegramLoginApi } }, api: TelegramLoginApi) {
  const scripts: Array<{ src: string; async: boolean; onload: (() => void) | null; onerror: (() => void) | null; remove: () => void }> = [];
  const doc = {
    defaultView: win,
    createElement: () => {
      const s = { src: '', async: false, onload: null as (() => void) | null, onerror: null as (() => void) | null, remove: vi.fn() };
      scripts.push(s);
      return s;
    },
    head: {
      appendChild: (s: (typeof scripts)[number]) =>
        queueMicrotask(() => {
          if (behaviour === 'load') win.Telegram = { Login: api };
          if (behaviour === 'error') s.onerror?.();
          else s.onload?.();
        }),
    },
  } as unknown as Document;
  return { doc, scripts };
}

describe('loadTelegramScript', () => {
  const api: TelegramLoginApi = { auth: () => undefined };
  it('adds a plain script tag with the URL and nothing else, and resolves with the login API', async () => {
    const win = {};
    const { doc, scripts } = fakeDoc('load', win, api);
    await expect(loadTelegramScript(doc, 'https://example.test/w.js')).resolves.toBe(api);
    expect(scripts).toHaveLength(1);
    expect(Object.keys(scripts[0]!).sort()).toEqual(['async', 'onerror', 'onload', 'remove', 'src']); // no data-* attributes, no inline text
  });
  it('rejects when the script cannot be loaded, and can be tried again', async () => {
    const win = {};
    const bad = fakeDoc('error', win, api);
    await expect(loadTelegramScript(bad.doc, 'https://example.test/w.js')).rejects.toThrow();
    expect(bad.scripts[0]!.remove).toHaveBeenCalled();
    await expect(loadTelegramScript(fakeDoc('load', win, api).doc, 'https://example.test/w.js')).resolves.toBe(api);
  });
  it('rejects when the script loads but offers no Login', async () => {
    await expect(loadTelegramScript(fakeDoc('loadNoApi', {}, api).doc, 'https://example.test/w.js')).rejects.toThrow();
  });
  it('does not add a second script when the API is already there', async () => {
    const { doc, scripts } = fakeDoc('load', { Telegram: { Login: api } }, api);
    await expect(loadTelegramScript(doc, 'https://example.test/w.js')).resolves.toBe(api);
    expect(scripts).toHaveLength(0);
  });
});
