import type { OnData, OnError, Result, Unsubscribe } from './result';
import type { CommentId, TacticComment, TacticId, TeamId } from './types';

export interface CommentsApi {
  /** One flat thread per tactic. */
  watchComments(teamId: TeamId, tacticId: TacticId, onData: OnData<readonly TacticComment[]>, onError: OnError): Unsubscribe;
  addComment(teamId: TeamId, tacticId: TacticId, body: string): Promise<Result<TacticComment>>;
  /** Edits the body (STORY-066): the AUTHOR only, 1 to 500 characters; `expectedVersion` is the version the person saw (a conflict is `invalid`, text already checked). */
  updateComment(teamId: TeamId, tacticId: TacticId, commentId: CommentId, body: string, expectedVersion: number): Promise<Result<TacticComment>>;
  /** The author or a team admin of that team. */
  deleteComment(teamId: TeamId, tacticId: TacticId, commentId: CommentId): Promise<Result<void>>;
}
