import './zodConfig'; // first: before any schema is created (CSP: no eval probe)
import { createElement } from 'react';
import type { ComponentType } from 'react';
import type { Services } from '@/core/ports';
import type { AccountModule, ShellProps } from '@/features/shell/AccountGate';
import { captureInvite } from './inviteVault';
import { Shell } from './Shell';

/**
 * Phase 2 composition root. `import('@/phase2/boot')` happens only inside the account gate (after Log in, after a login on this
 * device, or on an account path), never at start-up for a pure guest. It picks the adapters by the build flag, so the other
 * mode's adapters are removed from the bundle: `fake` builds carry the fake backend and the local test login, `real` builds the
 * real adapters (not configured yet: PP-1, PP-3, PP-6 are open), `off` builds none of this (this file is not even built).
 */
async function createServices(): Promise<Services | null> {
  if (__PHASE2__ === 'fake') return (await import('@/adapters/fake')).createFakeServices();
  const { createRealServices, NotConfiguredError } = await import('@/adapters/firebase');
  try {
    return await createRealServices();
  } catch (e) {
    if (e instanceof NotConfiguredError) return null;
    throw e;
  }
}

export async function loadShell(): Promise<AccountModule> {
  // An invitation link's token leaves the address bar before anything else runs.
  captureInvite();
  const services = await createServices();
  const Bound: ComponentType<ShellProps> = (props) => createElement(Shell, { ...props, services });
  return { Shell: Bound };
}
