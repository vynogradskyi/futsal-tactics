import { newEntityId } from '@/core/teams';
import type { AuditRecord } from '@/core/ports';
import { toDoc } from './model';
import type { Env } from './env';
import { paths } from './paths';
import type { Transaction } from './store/Store';

/** One closed audit record per sensitive operation, in the same transaction as the change (docs/04 6.6). Opaque uids and ids only; no names, no content. */
export async function writeAudit(tx: Transaction, env: Env, rec: Omit<AuditRecord, 'at'>): Promise<void> {
  await tx.set(paths.audit(newEntityId('aud', env.rand)), toDoc({ ...rec, at: env.clock.now() }));
}
