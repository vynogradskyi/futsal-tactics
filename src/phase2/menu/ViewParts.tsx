import { chipName } from '@/core/teams';
import type { Session, UserId } from '@/core/ports';
import { tp } from '@/i18n/phase2';
import { Icon } from '../ui/Icon';
import { useKnownTeams } from '../knownTeams';
import { useAccount } from '../session';
import { useView } from '../view';

/**
 * What the person's current view is called, for the context line and the view control (STORY-152). Only a person with two or more views has one
 * (STORY-143 AC 4). The team's name is the one remembered from the live list that `ViewHost` holds open, so this opens no listener of its own; until
 * that list has arrived there is no name, and so nothing is drawn (as the chip was not).
 */
export function useViewName(session: Session | null): { readonly kind: 'admin' | 'team'; readonly name: string } | null {
  const { view, switcher } = useView(session);
  const known = useKnownTeams((session?.uid ?? '') as UserId);
  // Not before the live list of teams has arrived: the control and the line are drawn only when the sheet behind them can open (the host is ready then).
  if (!session || !switcher || !view || known === undefined) return null;
  if (view.kind === 'admin') return { kind: 'admin', name: tp('view.admin') };
  const name = known?.find((t) => t.id === view.teamId)?.name;
  return name === undefined ? null : { kind: 'team', name };
}

/** The two initials of a team name inside a rounded square: the strip's stand-in for the name (N2). */
export const teamInitials = (name: string): string =>
  Array.from(name.trim().split(/\s+/).slice(0, 2).map((w) => Array.from(w)[0] ?? '').join('')).join('').toUpperCase();

/**
 * The context line (design-rules N2, D3): plain text directly under the page title, never a control. A 14 px icon (shield for Admin, team for a team,
 * so the two differ by shape and not by colour alone), then the name cut after 24 characters; the full name is the `title` and assistive technology reads
 * "View: <name>" once (the visible text is hidden from it). Nothing for a person with one view.
 */
export function ContextLine() {
  const { state } = useAccount();
  const v = useViewName(state.status === 'in' ? state.session : null);
  if (!v) return null;
  return (
    <p className="p2-context" data-testid="view-context" data-view-kind={v.kind}>
      <Icon name={v.kind === 'admin' ? 'shield' : 'team'} size={14} />
      <span className="sr-only">{tp('view.context', { name: v.name })}</span>
      <span className="p2-context-name" aria-hidden="true" title={v.name}>{chipName(v.name)}</span>
    </p>
  );
}
