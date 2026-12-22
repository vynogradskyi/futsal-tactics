import { deleteApp, initializeApp } from 'firebase-admin/app';
import type { App } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { FirestoreStore } from './firestore';
import type { FirestoreStoreOptions } from './firestore';

/**
 * `FirestoreStore` for the LOCAL EMULATOR ONLY (tests, docs/08). It cannot be pointed at a live project by accident:
 * - the project id must start with `demo-` (the emulator's convention for projects that never exist in the cloud);
 * - `FIRESTORE_EMULATOR_HOST` must be set and name a loopback host (`127.0.0.1`, `localhost`, `[::1]`);
 * - no credentials are read or passed (the Admin SDK talks plain gRPC/REST to the emulator when the variable is set).
 */
export interface EmulatorStoreOptions extends FirestoreStoreOptions {
  /** Must start with `demo-`. */
  readonly projectId: string;
  /** `host:port`; default `process.env.FIRESTORE_EMULATOR_HOST`. */
  readonly emulatorHost?: string;
}

const LOOPBACK = /^(127\.0\.0\.1|localhost|\[::1\]):\d{1,5}$/;
let appCounter = 0;

export class EmulatorStore extends FirestoreStore {
  readonly emulatorHost: string;
  readonly projectId: string;
  private readonly app: App;

  private constructor(app: App, projectId: string, host: string, opts: FirestoreStoreOptions) {
    super(getFirestore(app), opts);
    this.app = app;
    this.projectId = projectId;
    this.emulatorHost = host;
  }

  static create(opts: EmulatorStoreOptions): EmulatorStore {
    const host = opts.emulatorHost ?? process.env['FIRESTORE_EMULATOR_HOST'];
    if (!opts.projectId.startsWith('demo-')) throw new Error(`EmulatorStore works on the emulator only: the project id must start with "demo-" (got "${opts.projectId}")`);
    if (host === undefined || !LOOPBACK.test(host)) throw new Error('EmulatorStore works on the emulator only: set FIRESTORE_EMULATOR_HOST to a loopback host:port');
    // The SDK reads the variable itself; setting it here guarantees the emulator even if the caller passed the host as an option.
    process.env['FIRESTORE_EMULATOR_HOST'] = host;
    const app = initializeApp({ projectId: opts.projectId }, `futsal-store-${++appCounter}`);
    return new EmulatorStore(app, opts.projectId, host, opts);
  }

  /** Releases the connection. */
  async close(): Promise<void> {
    await this.db.terminate();
    await deleteApp(this.app);
  }

  /** Deletes every document of the emulator project (the emulator's own REST call; refused for a non-loopback host by `create`). */
  async clearAll(): Promise<void> {
    const res = await fetch(`http://${this.emulatorHost}/emulator/v1/projects/${this.projectId}/databases/(default)/documents`, { method: 'DELETE' });
    if (!res.ok) throw new Error(`emulator clear failed: ${res.status}`);
  }
}
