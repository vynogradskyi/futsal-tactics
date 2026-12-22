import type { OnData, OnError, Result, Unsubscribe } from './result';
import type { Tactic, TacticContent, TacticId, TacticSummary, TacticVisibility, TeamId } from './types';

export interface TacticInput {
  readonly title: string;
  readonly tags: readonly string[];
  readonly visibility: TacticVisibility;
  readonly content: TacticContent;
}

export interface TacticListFilter {
  /** Drafts are the caller's own and private; `team` lists shared tactics. */
  readonly visibility?: TacticVisibility;
  readonly tag?: string;
}

export interface TacticsRepo {
  watchTactics(teamId: TeamId, filter: TacticListFilter, onData: OnData<readonly TacticSummary[]>, onError: OnError): Unsubscribe;
  getTactic(teamId: TeamId, id: TacticId): Promise<Result<Tactic>>;
  saveTactic(teamId: TeamId, input: TacticInput): Promise<Result<Tactic>>;
  /** `expectedVersion` guards against overwriting a newer save; a mismatch is `invalid`. */
  updateTactic(teamId: TeamId, id: TacticId, input: TacticInput, expectedVersion: number): Promise<Result<Tactic>>;
  deleteTactic(teamId: TeamId, id: TacticId): Promise<Result<void>>;
}
