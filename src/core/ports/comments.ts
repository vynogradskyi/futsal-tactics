import type { OnData, OnError, Result, Unsubscribe } from './result';
import type { CommentId, TacticComment, TacticId, TeamId } from './types';

export interface CommentsApi {
  /** One flat thread per tactic. */
  watchComments(teamId: TeamId, tacticId: TacticId, onData: OnData<readonly TacticComment[]>, onError: OnError): Unsubscribe;
  addComment(teamId: TeamId, tacticId: TacticId, body: string): Promise<Result<TacticComment>>;
  /** The author or a team admin of that team. */
  deleteComment(teamId: TeamId, tacticId: TacticId, commentId: CommentId): Promise<Result<void>>;
}
