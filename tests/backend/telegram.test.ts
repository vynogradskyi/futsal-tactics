import { createHash, createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import { err } from '@/core/ports';
import { loginVerifyConfig } from '@/core/teams/config';
import { constantTimeEqualHex, dataCheckString, verify } from '../../backend/src/telegram';
import { SYNTHETIC_BOT_TOKEN, signTelegramPayload } from '../../backend/src/telegramSign';

const NOW = 1_700_000_000_000; // ms
const sec = NOW / 1000;
const TOKEN = SYNTHETIC_BOT_TOKEN;
const STAGING_TOKEN = '000001:SYNTHETIC_STAGING_TOKEN';
const GENERIC = err('invalid');

const base = (over: Record<string, string> = {}): Record<string, string> => ({
  id: '123456789',
  first_name: 'Synthetic',
  last_name: 'Player',
  username: 'synthetic_player',
  photo_url: 'https://example.invalid/p.jpg',
  auth_date: String(sec),
  ...over,
});
const signed = (over: Record<string, string> = {}, token = TOKEN) => signTelegramPayload(base(over), token);
const check = (payload: unknown, now = NOW, token = TOKEN) => verify(payload, { botToken: token, now });

describe('Telegram verifier (T1 to T16, N49)', () => {
  it('T1 a valid payload is accepted and yields the fields', async () => {
    const r = await check(await signed());
    expect(r).toEqual({ ok: true, value: { id: 123456789, firstName: 'Synthetic', lastName: 'Player', username: 'synthetic_player', photoUrl: 'https://example.invalid/p.jpg', authDate: sec } });
  });

  it('the signature matches an independent HMAC (Node crypto): key = SHA-256(token), sorted data-check string', async () => {
    const p = await signed();
    const fields = Object.entries(p).filter(([k]) => k !== 'hash');
    const dcs = dataCheckString(fields);
    expect(dcs.split('\n')[0]).toBe('auth_date=' + sec);
    expect(dcs.split('\n').map((l) => l.split('=')[0])).toEqual(['auth_date', 'first_name', 'id', 'last_name', 'photo_url', 'username']);
    const key = createHash('sha256').update(TOKEN).digest();
    expect(p['hash']).toBe(createHmac('sha256', key).update(dcs).digest('hex'));
  });

  it('T2 a wrong hash is refused', async () => {
    const p = await signed();
    const wrong = { ...p, hash: p['hash']!.replace(/.$/, (c) => (c === '0' ? '1' : '0')) };
    expect(await check(wrong)).toEqual(GENERIC);
    expect(await check({ ...p, hash: '0'.repeat(64) })).toEqual(GENERIC);
  });

  it('T3 a missing, empty, short, long, non-hex or upper-case hash is refused', async () => {
    const p = await signed();
    const { hash, ...noHash } = p;
    expect(await check(noHash)).toEqual(GENERIC);
    for (const h of ['', hash!.slice(1), hash + 'a', 'z'.repeat(64), hash!.toUpperCase()]) expect(await check({ ...p, hash: h })).toEqual(GENERIC);
  });

  it('T4 a tampered field is refused (each field)', async () => {
    const p = await signed();
    for (const [k, v] of Object.entries({ id: '123456780', first_name: 'Other', last_name: 'X', username: 'someone_else', photo_url: 'https://example.invalid/q.jpg', auth_date: String(sec - 1) })) {
      expect(await check({ ...p, [k]: v })).toEqual(GENERIC);
    }
    // a field removed after signing
    const { username, ...noUser } = p;
    void username;
    expect(await check(noUser)).toEqual(GENERIC);
  });

  it('T5 an extra or unknown field is refused, even if it is signed', async () => {
    expect(await check(await signed({ extra: '1' }))).toEqual(GENERIC);
    expect(await check({ ...(await signed()), is_admin: 'true' })).toEqual(GENERIC);
    expect(await check(await signed({ language_code: 'en' }))).toEqual(GENERIC);
  });

  it('T6 a duplicated field is refused (pairs form)', async () => {
    const p = await signed();
    const pairs: Array<[string, string]> = [...Object.entries(p), ['first_name', 'Synthetic']];
    expect(await check(pairs)).toEqual(GENERIC);
    // the same payload without the duplicate is accepted in pairs form
    expect((await check(Object.entries(p))).ok).toBe(true);
  });

  it('T7 an auth_date older than 5 minutes is refused: 300 s accepted, 301 s refused', async () => {
    const at = async (ageSec: number) => check(await signed({ auth_date: String(sec - ageSec) }));
    expect((await at(299)).ok).toBe(true);
    expect((await at(300)).ok).toBe(true);
    expect(await at(301)).toEqual(GENERIC);
    expect(await at(86_400)).toEqual(GENERIC);
  });

  it('T8 an auth_date in the future beyond the skew is refused: 30 s accepted, 31 s refused', async () => {
    const at = async (ahead: number) => check(await signed({ auth_date: String(sec + ahead) }));
    expect((await at(0)).ok).toBe(true);
    expect((await at(30)).ok).toBe(true);
    expect(await at(31)).toEqual(GENERIC);
    expect(await at(3600)).toEqual(GENERIC);
  });

  it('T9 a payload signed with another bot token is refused (staging vs production, N49), both ways', async () => {
    const staging = await signed({}, STAGING_TOKEN);
    const production = await signed({}, TOKEN);
    expect(await check(staging, NOW, TOKEN)).toEqual(GENERIC);
    expect(await check(production, NOW, STAGING_TOKEN)).toEqual(GENERIC);
    expect((await check(staging, NOW, STAGING_TOKEN)).ok).toBe(true);
    expect((await check(production, NOW, TOKEN)).ok).toBe(true);
  });

  it('T10 a replay inside the window verifies again the same way and creates nothing (verification is stateless)', async () => {
    const p = await signed();
    const a = await check(p);
    const b = await check(p, NOW + 60_000);
    expect(a).toEqual(b);
    expect(await check(p, NOW + 301_000)).toEqual(GENERIC); // and expires with the window
  });

  it('T11 a non-numeric id is refused', async () => {
    for (const id of ['abc', '12a', '1.5', '1e9', ' 12', '12 ', '+12', '0x10', '١٢٣']) expect(await check(await signed({ id }))).toEqual(GENERIC);
  });

  it('T12 an id of 0, negative or with leading zeros is refused', async () => {
    for (const id of ['0', '-1', '-123456789', '007', '00']) expect(await check(await signed({ id }))).toEqual(GENERIC);
  });

  it('T13 a huge id is refused: the maximum is accepted, one more is not', async () => {
    const max = loginVerifyConfig.maxUserId;
    expect((await check(await signed({ id: String(max) }))).ok).toBe(true);
    for (const id of [String(max + 1), '9007199254740993', '99999999999999999', '1'.repeat(40)]) expect(await check(await signed({ id }))).toEqual(GENERIC);
  });

  it('T14 a user without a username (or last name or photo) is accepted and the fields are absent, never the text "undefined"', async () => {
    const { username, last_name, photo_url, ...rest } = base();
    void username;
    void last_name;
    void photo_url;
    const r = await check(await signTelegramPayload(rest, TOKEN));
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.value.username).toBeUndefined();
      expect(JSON.stringify(r.value)).not.toContain('undefined');
    }
  });

  it('T15 unicode, emoji and very long names: accepted within the limit and returned unchanged, refused beyond it', async () => {
    const name = 'Ёжик 🦔 Zoë 名前';
    const r = await check(await signed({ first_name: name }));
    expect(r.ok && r.value.firstName).toBe(name);
    expect((await check(await signed({ first_name: 'x'.repeat(loginVerifyConfig.maxFieldChars) }))).ok).toBe(true);
    expect(await check(await signed({ first_name: 'x'.repeat(loginVerifyConfig.maxFieldChars + 1) }))).toEqual(GENERIC);
  });

  it('T16 malformed payloads of any shape are refused, never thrown', async () => {
    const p = await signed();
    for (const bad of [null, undefined, 5, 'id=1', [], {}, [['id']], [[1, 2]], { ...p, id: 123 }, { ...p, ID: '1' }, { ...p, Hash: p['hash'] }, { ...p, id: ['1'] }, Object.create(null)]) {
      expect(await check(bad)).toEqual(GENERIC);
    }
    expect(await verify(p, { botToken: '', now: NOW })).toEqual(GENERIC);
    expect(await verify(p, { botToken: TOKEN, now: Number.NaN })).toEqual(GENERIC);
  });

  it('one generic error: every refusal is exactly the same value and carries no detail or secret', async () => {
    const refusals = [
      await check({}),
      await check({ ...(await signed()), hash: '0'.repeat(64) }),
      await check(await signed({ auth_date: '1' })),
      await check(await signed({ id: '0' })),
      await check(await signed({}, STAGING_TOKEN)),
    ];
    for (const r of refusals) {
      expect(r).toEqual({ ok: false, error: { code: 'invalid' } });
      expect(JSON.stringify(r)).not.toContain(TOKEN);
    }
  });

  it('a signature check failure and a stale date answer identically (no oracle for which check failed)', async () => {
    const stale = await check(await signed({ auth_date: String(sec - 1000) }));
    const badSig = await check({ ...(await signed()), hash: 'f'.repeat(64) });
    expect(stale).toEqual(badSig);
  });

  it('the injected limits override the defaults', async () => {
    const p = await signed({ auth_date: String(sec - 100) });
    expect((await verify(p, { botToken: TOKEN, now: NOW, maxAgeSec: 100 })).ok).toBe(true);
    expect((await verify(p, { botToken: TOKEN, now: NOW, maxAgeSec: 99 })).ok).toBe(false);
  });

  it('property: changing any one character of any field of a signed payload is refused', async () => {
    const p = await signed();
    const keys = Object.keys(p);
    await fc.assert(
      fc.asyncProperty(fc.nat(keys.length - 1), fc.nat(200), fc.string({ minLength: 1, maxLength: 1 }), async (ki, pos, ch) => {
        const k = keys[ki]!;
        const v = p[k]!;
        const i = pos % v.length;
        if (v[i] === ch) return true;
        const mutated = { ...p, [k]: v.slice(0, i) + ch + v.slice(i + 1) };
        return !(await check(mutated)).ok;
      }),
      { numRuns: 150 },
    );
  });

  it('the constant-time comparison is exact for equal-length strings and false for different lengths', () => {
    expect(constantTimeEqualHex('ab12', 'ab12')).toBe(true);
    expect(constantTimeEqualHex('ab12', 'ab13')).toBe(false);
    expect(constantTimeEqualHex('ab12', 'ab1')).toBe(false);
    expect(constantTimeEqualHex('', '')).toBe(true);
  });
});
