import { teamsConfig } from './config';

/** What the comment field says about its text (STORY-064): the length the server will count, and whether the text may be sent. */
export interface DraftState {
  /** Length of the text after trimming, in the unit the server counts (UTF-16 code units, the contract's `max(500)`). */
  readonly used: number;
  readonly max: number;
  readonly over: number;
  readonly empty: boolean;
  readonly canSend: boolean;
}

export function draftState(text: string): DraftState {
  const used = text.trim().length;
  const max = teamsConfig.commentMax;
  return { used, max, over: Math.max(0, used - max), empty: used === 0, canSend: used >= 1 && used <= max };
}

/** How many comments one screen shows at first and per "Show earlier" press (a long thread stays responsive, AC-S064-6). */
export const COMMENT_PAGE = 50;

/** The newest `limit` comments of an oldest-first list, and how many earlier ones are folded away. */
export function lastComments<T>(list: readonly T[], limit: number): { readonly items: readonly T[]; readonly hidden: number } {
  const hidden = Math.max(0, list.length - limit);
  return { items: hidden === 0 ? list : list.slice(hidden), hidden };
}
