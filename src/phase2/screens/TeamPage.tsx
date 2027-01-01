import { useEffect, useId, useState } from 'react';
import { Link, useLocation } from 'wouter';
import type { AuditRecord, Member, Session, Team } from '@/core/ports';
import { roleIn } from '@/core/teams';
import { useOnline } from '@/features/shell/useOnline';
import { appLocale } from '@/i18n';
import { tp } from '@/i18n/phase2';
import { errorKey, useMyTeams } from '../data';
import { boardAfterSavedGone } from '../library/boardState';
import { useServices, useWatch } from '../session';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { InvitePanel } from '../ui/InvitePanel';
import { Icon } from '../ui/Icon';
import { MemberList } from '../ui/Members';
import { PageFrame } from '../ui/PageFrame';
import { NoAccessAdmin } from './NoAccessAdmin';
import { NotFound } from './pages';

/**
 * The team screen (DS 8.11, STORY-051): the team name, a role pill with one sentence, the members, and, by role, the actions. A player
 * sees a read-only view with Leave; a team admin also creates player links, removes players and reads the promotion history.
 * The Admin who is not a member never gets here: he gets the no-access page. Everyone else who is not a member gets "not found".
 */
export function TeamPage({ session, id }: { readonly session: Session; readonly id: string }) {
  const { all, error } = useMyTeams(session);
  const member = session.teamIds.includes(id);
  const team = all?.find((x) => x.id === id);
  if (!member && session.isAdmin && all) return <NoAccessAdmin />;
  if (error) {
    return (
      <PageFrame title={tp('page.noAccess.title')} testId="team-page">
        <p role="alert">{tp('page.noAccess.body')}</p>
        <Link href="/teams" className="btn primary">{tp('page.noAccess.action')}</Link>
      </PageFrame>
    );
  }
  if (all && (!team || !member)) return <NotFound />;
  if (!team) {
    return (
      <PageFrame title={tp('page.loading')} testId="team-page-loading">
        <p role="status">{tp('page.loading')}</p>
      </PageFrame>
    );
  }
  return <TeamView session={session} team={team} />;
}

function TeamView({ session, team }: { readonly session: Session; readonly team: Team }) {
  const { teams } = useServices();
  const online = useOnline();
  const [, navigate] = useLocation();
  const role = roleIn(session, team) ?? 'player';
  const isAdmin = role === 'teamAdmin';
  const members = useWatch<readonly Member[]>(`members:${team.id}`, (d, e) => teams.watchMembers(team.id, d, e));
  const [removing, setRemoving] = useState<Member | null>(null);
  const [leaving, setLeaving] = useState(false);
  const [note, setNote] = useState('');
  const soleAdmin = isAdmin && team.teamAdmins.length <= 1;
  const membersId = useId();
  const leaveNote = useId();
  const offlineNote = useId();

  return (
    <PageFrame title={team.name} testId="team-page">
      <section className="p2-card-static" aria-label={team.name}>
        <p>
          <span className="p2-badge you" data-testid="my-role">{role === 'teamAdmin' ? tp('team.you.admin') : tp('team.you.player')}</span>
        </p>
        <p>{isAdmin ? tp('team.lead.admin') : tp('team.lead.player')}</p>
      </section>

      {isAdmin ? <InvitePanel teamId={team.id} role="player" online={online} /> : null}

      <section aria-labelledby={membersId} className="p2-section">
        <h2 id={membersId}>{tp('team.members.title', { count: members.data?.length ?? team.memberCount })}</h2>
        {!isAdmin ? <p className="note" data-testid="read-only"><Icon name="lock" /> {tp('team.readOnly')}</p> : null}
        {members.error ? (
          <p role="alert">{tp('team.members.error')}</p>
        ) : !members.data ? (
          <p role="status">{tp('team.members.loading')}</p>
        ) : (
          <MemberList
            members={members.data}
            me={session.uid}
            testId="members"
            actions={(m) =>
              isAdmin && m.role === 'player' && m.uid !== session.uid ? (
                <button type="button" className="btn danger-outline" disabled={!online} onClick={() => setRemoving(m)} aria-label={tp('team.member.remove', { name: m.displayName })} data-testid="member-remove">
                  {tp('team.member.removeConfirm')}
                </button>
              ) : null
            }
          />
        )}
        <p role="status" data-testid="team-note">{note}</p>
      </section>

      {isAdmin ? <PromotionHistory team={team} members={members.data} /> : null}

      <section className="p2-section">
        <button
          type="button"
          className="btn danger-outline"
          aria-disabled={soleAdmin || !online}
          aria-describedby={soleAdmin ? leaveNote : !online ? offlineNote : undefined}
          data-testid="leave-team"
          onClick={() => {
            if (soleAdmin) setNote(tp('team.lastAdmin.refused'));
            else if (online) setLeaving(true);
          }}
        >
          {tp('team.leave')}
        </button>
        {soleAdmin ? <p className="note" id={leaveNote} data-testid="last-admin-note"><Icon name="lock" /> {tp('team.lastAdmin')}</p> : null}
        {!online ? <p className="note" id={offlineNote}>{tp('err.offline')}</p> : null}
      </section>

      {removing ? (
        <ConfirmDialog
          testId="remove-dialog"
          title={tp('team.member.removeTitle', { name: removing.displayName, team: team.name })}
          confirmLabel={tp('team.member.removeConfirm')}
          danger
          onClose={() => setRemoving(null)}
          onConfirm={async () => {
            const r = await teams.removeMember(team.id, removing.uid);
            if (!r.ok) return r.error.code === 'invalid' ? tp('team.lastAdmin.refused') : tp(errorKey(r.error.code));
            setNote(tp('team.member.removed', { name: removing.displayName }));
            setRemoving(null);
            return null;
          }}
        >
          <p>{tp('team.member.removeBody')}</p>
        </ConfirmDialog>
      ) : null}
      {leaving ? (
        <ConfirmDialog
          testId="leave-dialog"
          title={tp('team.leave.title', { team: team.name })}
          confirmLabel={tp('team.leave.confirm')}
          danger
          onClose={() => setLeaving(false)}
          onConfirm={async () => {
            const r = await teams.leaveTeam(team.id);
            if (!r.ok) return r.error.code === 'invalid' ? tp('team.lastAdmin.refused') : tp(errorKey(r.error.code));
            boardAfterSavedGone({ team: team.id });
            navigate('/teams', { replace: true });
            return null;
          }}
        >
          <p data-testid="leave-body">{tp('team.leave.body')}</p>
          {isAdmin ? <p>{tp('team.leave.links')}</p> : null}
        </ConfirmDialog>
      ) : null}
    </PageFrame>
  );
}

const when = (at: number): string => new Intl.DateTimeFormat(appLocale(), { dateStyle: 'medium', timeStyle: 'short' }).format(at);

/** Who made whom a team admin, and when (STORY-047, STORY-055): drawn for the team's own team admins only; the server refuses everyone else. */
function PromotionHistory({ team, members }: { readonly team: Team; readonly members: readonly Member[] | undefined }) {
  const { teams } = useServices();
  const head = useId();
  const [rows, setRows] = useState<readonly AuditRecord[] | null>(null);
  const [failed, setFailed] = useState(false);
  // A promotion changes the member list, so the history is read again whenever the roles of the team change.
  const signature = members ? members.map((m) => `${m.uid}:${m.role}`).join(',') : '';
  useEffect(() => {
    let live = true;
    void teams.listAudit(team.id).then((r) => {
      if (!live) return;
      setFailed(!r.ok);
      if (r.ok) setRows(r.value.filter((a) => a.op === 'promote' || a.op === 'demote'));
    });
    return () => {
      live = false;
    };
  }, [teams, team.id, signature]);
  const name = (uid: string | undefined): string => members?.find((m) => m.uid === uid)?.displayName ?? tp('team.audit.former');
  return (
    <section aria-labelledby={head} className="p2-section" data-testid="promotion-history">
      <h2 id={head}>{tp('team.audit.title')}</h2>
      <p className="note">{tp('team.audit.lead')}</p>
      {failed ? (
        <p role="alert">{tp('team.audit.error')}</p>
      ) : rows === null ? (
        <p role="status">{tp('page.loading')}</p>
      ) : rows.length === 0 ? (
        <p>{tp('team.audit.none')}</p>
      ) : (
        <ul className="p2-list">
          {[...rows].reverse().map((a, i) => (
            <li key={`${a.at}-${i}`} className="p2-card-static" data-testid="audit-row">
              {a.op === 'demote'
                ? tp('team.audit.demote', { who: name(a.targetUid) })
                : a.selfPromotion
                  ? tp('team.audit.promoteSelf', { who: name(a.targetUid) })
                  : tp('team.audit.promote', { who: name(a.targetUid) })}
              <br />
              <span className="p2-sub">{when(a.at)}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
