/** Variants of a secret string as it could leak: plain, URL-encoded, base64, hex, upper case. */
export function variants(s: string): string[] {
  const b64 = Buffer.from(s).toString('base64');
  return [s, encodeURIComponent(s), b64, b64.replace(/=+$/, ''), Buffer.from(s).toString('hex'), s.toUpperCase()];
}

/** The text of every answer, to scan for secrets. */
export const textOf = (answers: readonly unknown[]): string => answers.map((a) => JSON.stringify(a)).join('\n');
