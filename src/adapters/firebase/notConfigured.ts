import type { Services } from '@/core/ports';

/**
 * The real adapters (Firebase Auth, Firestore listeners, `platform-api` calls) are slice 9 and wait for the gates PP-1, PP-3 and
 * PP-6. Until then a `real` build has no backend: this throws, and the composition root shows "login is not available".
 */
export class NotConfiguredError extends Error {
  constructor() {
    super('The real backend is not configured (gates PP-1, PP-3, PP-6 are open).');
    this.name = 'NotConfiguredError';
  }
}

export function createRealServices(): Promise<Services> {
  return Promise.reject(new NotConfiguredError());
}
