import { describe, expect, it, vi } from 'vitest';
import { consumeAuthRedirect, takeAuthRedirect } from '@/features/shell/authRedirect';
import { parseAuthRedirect, widgetAttributes, withoutAuthParams } from '@/phase2/widgetParams';
import { verify } from '../../../backend/src/telegram';
import { SYNTHETIC_BOT_TOKEN, signTelegramPayload } from '../../../backend/src/telegramSign';

/**
 * The Telegram widget in REDIRECT mode (PP-6 is open: nothing is switched on). The page address carries the signed fields; the
 * parser only reads them, the server verifies them with the bot token (T1 to T16 in tests/backend/telegram.test.ts). These tests run
 * the parsed payload through the REAL verifier with the synthetic bot token: no secret, no network.
 */
const NOW = 1_700_000_000_000;
const fields = (over: Record<string, string> = {}): Record<string, string> => ({ id: '123456789', first_name: 'Synthetic', username: 'synthetic_player', auth_date: String(NOW / 1000), ...over });
const query = (p: Record<string, string>): string => `?${new URLSearchParams(p).toString()}`;
const b64url = (o: unknown): string => Buffer.from(JSON.stringify(o)).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

describe('AC-S040-10 / AC-TG redirect callback parser', () => {
  it('query parameters become the payload that the verifier accepts', async () => {
    const signed = await signTelegramPayload(fields(), SYNTHETIC_BOT_TOKEN);
    const r = parseAuthRedirect(query(signed), '');
    expect(r).toEqual({ kind: 'payload', fields: signed });
    if (r.kind !== 'payload') throw new Error('no payload');
    const v = await verify(r.fields, { botToken: SYNTHETIC_BOT_TOKEN, now: NOW });
    expect(v.ok).toBe(true);
  });

  it('the #tgAuthResult fragment (base64 JSON, standard or URL-safe) becomes the same payload', async () => {
    const signed = await signTelegramPayload(fields({ first_name: 'Zoë' }), SYNTHETIC_BOT_TOKEN);
    for (const packed of [b64url({ ...signed, id: Number(signed['id']), auth_date: Number(signed['auth_date']) }), Buffer.from(JSON.stringify(signed)).toString('base64')]) {
      const r = parseAuthRedirect('', `#tgAuthResult=${encodeURIComponent(packed)}`);
      expect(r).toEqual({ kind: 'payload', fields: signed });
      if (r.kind !== 'payload') throw new Error('no payload');
      expect((await verify(r.fields, { botToken: SYNTHETIC_BOT_TOKEN, now: NOW })).ok).toBe(true);
    }
  });

  it('an expired login (old auth_date) and a tampered one parse fine but the verifier refuses them with the one generic error', async () => {
    const old = await signTelegramPayload(fields({ auth_date: String(NOW / 1000 - 3600) }), SYNTHETIC_BOT_TOKEN);
    const r1 = parseAuthRedirect(query(old), '');
    expect(r1.kind).toBe('payload');
    if (r1.kind === 'payload') expect(await verify(r1.fields, { botToken: SYNTHETIC_BOT_TOKEN, now: NOW })).toEqual({ ok: false, error: { code: 'invalid' } });
    const good = await signTelegramPayload(fields(), SYNTHETIC_BOT_TOKEN);
    const r2 = parseAuthRedirect(query({ ...good, first_name: 'Mallory' }), '');
    if (r2.kind === 'payload') expect(await verify(r2.fields, { botToken: SYNTHETIC_BOT_TOKEN, now: NOW })).toEqual({ ok: false, error: { code: 'invalid' } });
    else throw new Error('expected a payload');
  });

  it('nothing in the address is "none"; an unusable answer is "invalid" (shown as a failed login, never a half login)', () => {
    expect(parseAuthRedirect('', '')).toEqual({ kind: 'none' });
    expect(parseAuthRedirect('?utm=1&page=2', '#section')).toEqual({ kind: 'none' });
    // a query without the full required set (id, hash, auth_date) is somebody else's parameter, not a login answer
    for (const s of ['?hash=abc', '?id=1&hash=abc', '?id=1&auth_date=5', '?auth_date=5']) expect(parseAuthRedirect(s, '')).toEqual({ kind: 'none' });
    for (const [s, h] of [
      ['', '#tgAuthResult=%%%not-base64'],
      ['', `#tgAuthResult=${b64url('just a string')}`],
      ['', `#tgAuthResult=${b64url({ first_name: 'A' })}`], // no id and hash
      ['', `#tgAuthResult=${Buffer.from('{broken').toString('base64')}`],
    ] as const) expect(parseAuthRedirect(s, h)).toEqual({ kind: 'invalid' });
  });

  it('only the fields Telegram signs are passed on; other parameters and over-long values are dropped', () => {
    const r = parseAuthRedirect(query({ ...fields(), hash: 'ab', utm_source: 'x', invite: 'secret-token', first_name: 'x'.repeat(600) }), '');
    expect(r).toEqual({ kind: 'payload', fields: { id: '123456789', username: 'synthetic_player', auth_date: String(NOW / 1000), hash: 'ab' } });
  });

  it('the login answer is removed from the address, other parameters stay', () => {
    expect(withoutAuthParams('/login', query({ ...fields(), hash: 'ab', keep: '1' }), '')).toBe('/login?keep=1');
    expect(withoutAuthParams('/login', '', '#tgAuthResult=abc')).toBe('/login');
    expect(withoutAuthParams('/login', '', '#tgAuthResult=abc&x=1')).toBe('/login#x=1');
    expect(withoutAuthParams('/', '', '')).toBe('/');
  });

  it('redirect mode is opt-in: the default widget keeps the pop-up callback; an auth URL must be an absolute https URL', () => {
    expect(widgetAttributes({ botName: 'Example_Bot' })).not.toHaveProperty('data-auth-url');
    const a = widgetAttributes({ botName: 'Example_Bot', authUrl: 'https://app.example.test/login' })!;
    expect(a['data-auth-url']).toBe('https://app.example.test/login');
    expect(a).not.toHaveProperty('data-onauth');
    for (const bad of ['http://app.example.test/login', '/login', 'javascript:alert(1)', 'https://a.test/"x']) expect(widgetAttributes({ botName: 'Example_Bot', authUrl: bad })).toBeNull();
  });
});

describe('boot step: the answer leaves the address before anything else, for any account build', () => {
  const loc = (search: string, hash = '') => ({ pathname: '/teams', search, hash });
  it('strips the signed fields, keeps other parameters, holds the answer in memory once', () => {
    const replaceState = vi.fn();
    takeAuthRedirect(loc(query({ ...fields(), hash: 'ab', keep: '1' })), { replaceState });
    expect(replaceState).toHaveBeenCalledWith(null, '', '/teams?keep=1');
    expect(consumeAuthRedirect()).toMatchObject({ kind: 'payload', fields: { id: '123456789', hash: 'ab' } });
    expect(consumeAuthRedirect()).toEqual({ kind: 'none' });
  });
  it('strips #tgAuthResult too, and an unusable one is held as invalid', () => {
    const replaceState = vi.fn();
    takeAuthRedirect(loc('', '#tgAuthResult=%%%'), { replaceState });
    expect(replaceState).toHaveBeenCalledWith(null, '', '/teams');
    expect(consumeAuthRedirect()).toEqual({ kind: 'invalid' });
  });
  it('a bare unrelated ?hash=x is left alone: no replaceState, no failed-login message', () => {
    const replaceState = vi.fn();
    takeAuthRedirect(loc('?hash=x'), { replaceState });
    expect(replaceState).not.toHaveBeenCalled();
    expect(consumeAuthRedirect()).toEqual({ kind: 'none' });
  });
});
