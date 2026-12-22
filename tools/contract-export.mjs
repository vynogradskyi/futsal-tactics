// Writes docs/contract/contract.json (JSON Schema of the phase 2 contract). `--check` compares instead of writing.
import { createServer } from 'vite';
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const out = `${root}docs/contract/contract.json`;
const server = await createServer({ root, appType: 'custom', server: { middlewareMode: true }, logLevel: 'error' });
try {
  const { contractJsonText } = await server.ssrLoadModule('/src/contract/export.ts');
  const text = contractJsonText();
  if (process.argv.includes('--check')) {
    if (!existsSync(out) || readFileSync(out, 'utf8') !== text) {
      console.error('docs/contract/contract.json is out of date: run `npm run contract:export`.');
      process.exitCode = 1;
    }
  } else {
    mkdirSync(`${root}docs/contract`, { recursive: true });
    writeFileSync(out, text);
    console.log(`wrote docs/contract/contract.json (${text.length} bytes)`);
  }
} finally {
  await server.close();
}
