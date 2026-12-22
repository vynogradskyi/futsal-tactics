import type { ReactNode } from 'react';
import type { Member, UserId } from '@/core/ports';
import { tp } from '@/i18n/phase2';

const initials = (name: string): string => Array.from(name.trim().split(/\s+/).slice(0, 2).map((w) => Array.from(w)[0] ?? '').join('')).join('').toUpperCase();

export const RoleBadge = ({ role }: { readonly role: Member['role'] }) => (
  <span className={`p2-badge ${role}`} data-testid={`role-${role}`}>{role === 'teamAdmin' ? tp('team.member.role.teamAdmin') : tp('team.member.role.player')}</span>
);

/**
 * Names and role words only (DS 8.14, STORY-051): never an id of any kind. `actions` adds the buttons of the screen that shows the list.
 * The row text is the display name; "(you)" marks the viewer's own row.
 */
/** Team admins first, then players; the order the server gave is kept inside each group. */
const adminsFirst = (members: readonly Member[]): Member[] => [...members.filter((m) => m.role === 'teamAdmin'), ...members.filter((m) => m.role !== 'teamAdmin')];

export function MemberList({ members, me, actions, testId }: { readonly members: readonly Member[]; readonly me: UserId; readonly actions?: (m: Member) => ReactNode; readonly testId: string }) {
  return (
    <ul className="p2-list" data-testid={testId}>
      {adminsFirst(members).map((m) => (
        <li key={m.uid} className="p2-member" data-testid="member-row">
          <span className="p2-avatar" aria-hidden="true">{initials(m.displayName)}</span>
          <span className="p2-member-name">
            {m.displayName}
            {m.uid === me ? <span className="p2-you"> {tp('team.member.you')}</span> : null}
          </span>
          <RoleBadge role={m.role} />
          {actions ? <span className="p2-member-actions">{actions(m)}</span> : null}
        </li>
      ))}
    </ul>
  );
}
