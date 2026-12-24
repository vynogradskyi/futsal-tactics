import { newEntityId } from '@/core/teams';
import type { AuditRecord } from '@/core/ports';
import { toDoc } from './model';
import type { AccountDeleteAuditDoc } from './model';
import type { Env } from './env';
import { paths } from './paths';
import type { Transaction } from './store/Store';

/** The one audit record of an account deletion (ruling 2): written in the same transaction that deletes the user document. */
export async function writeAccountDeleteAudit(tx: Transaction, env: Env, rec: Omit<AccountDeleteAuditDoc, 'op' | 'at'>): Promise<void> {
  await tx.set(paths.audit(newEntityId('aud', env.rand)), toDoc({ op: 'accountDelete', ...rec, at: env.clock.now() } satisfies AccountDeleteAuditDoc));
}

/** One closed audit record per sensitive operation, in the same transaction as the change (docs/04 6.6). Opaque uids and ids only; no names, no content. */
export async function writeAudit(tx: Transaction, env: Env, rec: Omit<AuditRecord, 'at'>): Promise<void> {
  await tx.set(paths.audit(newEntityId('aud', env.rand)), toDoc({ ...rec, at: env.clock.now() }));
}
