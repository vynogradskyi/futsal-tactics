import type { Invitation } from '@/core/ports';
import { daysLeft, idTail } from '@/core/teams';
import { tp } from '@/i18n/phase2';
import { fmtDate } from '../library/format';

/** Pending invitations, named by the last four characters of their id and the day they were made (the secret is never listed again, and no part of it is the name): expiry and a Revoke button each. */
export function InvitationList({ items, now, onRevoke, testId, busy }: { readonly items: readonly Invitation[]; readonly now: number; readonly onRevoke: (i: Invitation) => void; readonly testId: string; readonly busy: boolean }) {
  return (
    <ul className="p2-list" data-testid={testId}>
      {items.map((i) => (
        <li key={i.id} className="p2-member" data-testid="invitation-row">
          <span className="p2-member-name">
            <strong>{tp('team.invite.item', { tail: idTail(i.id), date: fmtDate(i.createdAt) })}</strong>
            <br />
            <span className="p2-sub">{tp('team.invite.expires', { days: daysLeft(i.expiresAt, now) })}</span>
          </span>
          <span className="p2-member-actions">
            <button type="button" className="btn danger-outline" disabled={busy} onClick={() => onRevoke(i)} data-testid="invitation-revoke" aria-label={tp('team.invite.revoke', { tail: idTail(i.id), date: fmtDate(i.createdAt) })}>
              {tp('team.invite.revokeShort')}
            </button>
          </span>
        </li>
      ))}
    </ul>
  );
}
