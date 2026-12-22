import type { Services } from '@/core/ports';
import { createFakeBackend } from './backend';
import type { BackendOptions } from './backend';
import { createFakeClient } from './client';
import type { ClientOptions } from './client';

export { createFakeBackend } from './backend';
export type { FakeBackend } from './backend';
export { createFakeClient } from './client';
export { PERSONAS, TEAM_A_NAME, TEAM_B_NAME } from './personas';

/** The fake world and one client over it, for the composition root of a fake build. */
export async function createFakeServices(opts: BackendOptions & ClientOptions = {}): Promise<Services> {
  return createFakeClient(await createFakeBackend(opts), opts);
}
