import { telegramHash } from './telegram';

/**
 * TEST SUPPORT: signs a payload like Telegram does, with a token the caller passes in. Used by tests and by the fake
 * backend's DevLogin (fake builds only), so the REAL verifier runs in every automated flow (docs/04 5.3: CI never talks
 * to Telegram). Nothing in `src/` outside `src/phase2` and `src/adapters/fake` may import this file, and the off build
 * never reaches it (tests/unit/offBuild.test.ts); the only token used with it is the synthetic one below.
 */
export const SYNTHETIC_BOT_TOKEN = '000000:SYNTHETIC_TEST_TOKEN';

export async function signTelegramPayload(fields: Readonly<Record<string, string>>, botToken: string): Promise<Record<string, string>> {
  const pairs = Object.entries(fields).filter(([k]) => k !== 'hash');
  return { ...Object.fromEntries(pairs), hash: await telegramHash(pairs, botToken) };
}
