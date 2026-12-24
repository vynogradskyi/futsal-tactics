import { useId, useRef, useState } from 'react';
import type { Invitation, TeamId, TeamRole } from '@/core/ports';
import { tp } from '@/i18n/phase2';
import { errorKey, useNow } from '../data';
import { useServices, useWatch } from '../session';
import { InvitationList } from './InvitationList';
import { LinkBlock } from './LinkBlock';

/** How long Create link stays unavailable after an answer, so a double press cannot make two links. */
const CREATE_COOLDOWN_MS = 700;

interface Fresh {
  readonly id: string;
  readonly url: string;
}

/**
 * Invitation links of one role for one team: create (a single-use link, 7 days), the freshly made link with Copy (shown only now),
 * and the open links with Revoke. `role` decides the wording and who may use it: player links on the team screen (a team admin),
 * team-admin links in the Admin console (the Admin). The server refuses everybody else; this panel is only drawn for those who may.
 */
export function InvitePanel({ teamId, role, online }: { readonly teamId: TeamId; readonly role: TeamRole; readonly online: boolean }) {
  const { teams } = useServices();
  const head = useId();
  const list = useWatch<readonly Invitation[]>(`inv:${teamId}:${role}`, (d, e) => teams.watchInvitations(teamId, d, e));
  const [fresh, setFresh] = useState<Fresh | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);
  const cooling = useRef(false);
  const [cool, setCool] = useState(false);
  const admin = role === 'teamAdmin';
  const open = list.data?.filter((i) => i.role === role);
  const now = useNow();

  const create = async (): Promise<void> => {
    // A double press must make one link: the state is only read on the next render, the ref at once.
    if (inFlight.current || cooling.current) return;
    inFlight.current = true;
    setBusy(true);
    setNote('');
    const r = await teams.createInvitation(teamId, { role });
    if (r.ok) setFresh({ id: r.value.invitation.id, url: `${window.location.origin}/join#${r.value.token}` });
    else setNote(r.error.code === 'quota' ? tp('team.invite.limit') : tp(errorKey(r.error.code)));
    inFlight.current = false;
    setBusy(false);
    // The second press of a double press can arrive AFTER the first answer (a fast backend answers within the gap between two clicks, and WebKit's
    // gap is the longest): Create link stays shut for a moment after the answer, so one gesture makes one link (QA-D8). It is not an idempotency
    // key: the create route has no requestId, and the live server rejects fields it does not know. Revoke is not held back by it.
    cooling.current = true;
    setCool(true);
    window.setTimeout(() => {
      cooling.current = false;
      setCool(false);
    }, CREATE_COOLDOWN_MS);
  };
  const revoke = async (i: Invitation): Promise<void> => {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setNote('');
    const r = await teams.revokeInvitation(teamId, i.id);
    inFlight.current = false;
    setBusy(false);
    if (r.ok) {
      if (fresh?.id === i.id) setFresh(null);
      setNote(tp('team.invite.revoked'));
    } else setNote(tp(errorKey(r.error.code)));
  };

  return (
    <section aria-labelledby={head} className="p2-section" data-testid={admin ? 'admin-invite-panel' : 'invite-panel'}>
      <h2 id={head}>{admin ? tp('admin.link.title') : tp('team.invite.title')}</h2>
      <p>{admin ? tp('admin.link.help') : tp('team.invite.lead')}</p>
      <button type="button" className="btn primary" disabled={busy || cool || !online} onClick={() => void create()} data-testid="invite-create">
        {admin ? tp('admin.link.create') : tp('team.invite.create')}
      </button>
      <p role="status" data-testid="invite-note">{note}</p>
      {fresh ? <LinkBlock url={fresh.url} heading={admin ? tp('admin.link.fresh') : tp('team.invite.fresh')} help={tp('team.invite.freshHelp')} testId="fresh-link" /> : null}
      {list.error ? (
        <p role="alert">{tp('team.invite.error')}</p>
      ) : !open ? (
        <p role="status">{tp('team.invite.loading')}</p>
      ) : (
        <>
          <h3>{admin ? tp('admin.link.open', { count: open.length }) : tp('team.invite.open', { count: open.length })}</h3>
          {open.length === 0 ? <p className="note">{admin ? tp('admin.link.none') : tp('team.invite.none')}</p> : <InvitationList items={open} now={now} onRevoke={(i) => void revoke(i)} testId="invitations" busy={busy || !online} />}
        </>
      )}
    </section>
  );
}
