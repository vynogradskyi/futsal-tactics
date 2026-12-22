import type { AuthPort } from './auth';
import type { CommentsApi } from './comments';
import type { DevTools } from './dev';
import type { TacticsRepo } from './tactics';
import type { TeamsApi } from './teams';

/** Everything the phase 2 UI talks to. Built once by the composition root (`src/phase2/boot.ts`). */
export interface Services {
  readonly auth: AuthPort;
  readonly teams: TeamsApi;
  readonly tactics: TacticsRepo;
  readonly comments: CommentsApi;
  /** Present in fake builds only. */
  readonly dev?: DevTools;
}
