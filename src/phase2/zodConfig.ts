import { z } from 'zod';

/**
 * Zod probes `new Function('')` to decide whether it may compile fast parsers. Under our CSP (no `unsafe-eval`) the probe is caught,
 * but the browser still reports a CSP violation in the console. `jitless` skips the probe. It must be set before any schema is
 * created, so `boot.ts` imports this file first. Parsing behaviour is identical; only the compile step is skipped.
 */
z.config({ jitless: true });
