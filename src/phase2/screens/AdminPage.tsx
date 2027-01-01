import { useId, useRef, useState } from 'react';
import { useLocation } from 'wouter';
import type { ApiError, Member, Session, Team } from '@/core/ports';
import { TransportFailure } from '@/core/ports';
import { teamsConfig } from '@/core/teams/config';
import { TEAM_LANDING, cleanLine, createRequestKey, teamView, validateTeamName } from '@/core/teams';
import { useOnline } from '@/features/shell/useOnline';
import { tp } from '@/i18n/phase2';
import { errorKey, useMyTeams } from '../data';
import { webRand } from '../requestKey';
import { boardAfterSavedGone } from '../library/boardState';
import { useServices, useWatch } from '../session';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { Icon } from '../ui/Icon';
import { InvitePanel } from '../ui/InvitePanel';
import { MemberList } from '../ui/Members';
import { applyView } from '../view';
import { PageFrame } from '../ui/PageFrame';
import { NotFound } from './pages';

const codePoints = (s: string): number => Array.from(s).length;

/**
 * The Admin console (DS 8.14, STORY-046, 047, 048, 055): teams by name, their team admins and member lists, nothing of any team's content,
 * not even a count. It is a separate context from the team screens. Anyone who is not the Admin gets "not found" and no menu entry.
 */
export function AdminPage({ session }: { readonly session: Session }) {
  const { all, error } = useMyTeams(session);
  const online = useOnline();
  const [note, setNote] = useState('');
  if (!session.isAdmin) return <NotFound />;
  return (
    <PageFrame title={tp('admin.title')} testId="admin-page">
      <section className="p2-lock" aria-labelledby="p2-admin-lock" data-testid="admin-banner">
        <h2 id="p2-admin-lock"><Icon name="lock" /> {tp('admin.banner.title')}</h2>
        <p>{tp('admin.banner.body')}</p>
      </section>

      <CreateTeam online={online} onDone={setNote} />
      <p role="status" data-testid="admin-note">{note}</p>

      <section aria-labelledby="p2-admin-teams" className="p2-section">
        {error ? (
          <p role="alert">{tp('admin.error')}</p>
        ) : !all ? (
          <p role="status">{tp('admin.loading')}</p>
        ) : all.length === 0 ? (
          <div data-testid="admin-empty">
            <h2 id="p2-admin-teams">{tp('admin.empty.title')}</h2>
            <p>{tp('admin.empty.body')}</p>
          </div>
        ) : (
          <>
            <h2 id="p2-admin-teams">{tp('admin.teams', { count: all.length })}</h2>
            <ul className="p2-list" data-testid="admin-teams">
              {all.map((team) => (
                <TeamCard key={team.id} team={team} session={session} online={online} onNote={setNote} />
              ))}
            </ul>
          </>
        )}
      </section>
      <p className="note" data-testid="admin-by-design">{tp('admin.byDesign')}</p>
    </PageFrame>
  );
}

/** Why a create or rename was refused: `invalid` is the duplicate name only when the server said so; a dropped connection or a server fault (`TransportFailure`) is "not saved, try again". */
const teamErrorText = (e: ApiError): string => (e instanceof TransportFailure ? tp('admin.create.notSaved') : e.code === 'invalid' ? tp('admin.create.duplicate') : tp(errorKey(e.code)));

/** A name field with a counter, checked the way the server checks it (3 to 40 characters after trimming); a duplicate is the server's answer. */
function NameField({ value, onChange, label, help, kind }: { readonly kind: 'create' | 'rename'; readonly value: string; readonly onChange: (v: string) => void; readonly label: string; readonly help: string }) {
  const ids = { f: useId(), h: useId() };
  const used = codePoints(cleanLine(value));
  return (
    <div className="p2-field">
      <label htmlFor={ids.f}>{label}</label>
      <input id={ids.f} value={value} onChange={(e) => onChange(e.target.value)} aria-describedby={ids.h} autoComplete="off" maxLength={teamsConfig.teamNameMax * 2} data-testid={`${kind}-name-input`} {...(kind === 'rename' ? { 'data-autofocus': true } : {})} />
      <small id={ids.h}>
        {help} <span data-testid={`${kind}-name-counter`}>{tp('admin.create.counter', { used, max: teamsConfig.teamNameMax })}</span>
      </small>
    </div>
  );
}

function CreateTeam({ online, onDone }: { readonly online: boolean; readonly onDone: (note: string) => void }) {
  const { teams } = useServices();
  const head = useId();
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);
  // One idempotency key per create action (STORY-141): the same for retries of the same name, new for another name, forgotten on success.
  const [reqKey] = useState(() => createRequestKey(webRand));
  const valid = validateTeamName(name).ok;
  return (
    <form
      className="p2-form p2-section"
      aria-labelledby={head}
      data-testid="create-team"
      onSubmit={(e) => {
        e.preventDefault();
        // A second press before the first answer (a double click) must not send a second request: it would be refused as a duplicate name.
        if (inFlight.current) return;
        const v = validateTeamName(name);
        if (!v.ok) return setError(tp('admin.create.invalid'));
        inFlight.current = true;
        setBusy(true);
        setError('');
        void teams.createTeam(v.value, reqKey.forContent(v.value)).then((r) => {
          inFlight.current = false;
          setBusy(false);
          if (r.ok) {
            reqKey.clear();
            setName('');
            onDone(tp('admin.create.done', { name: r.value.name }));
          } else {
            if (r.error.code === 'not_found') reqKey.clear(); // a replay whose team is gone: the next press is a new action
            setError(teamErrorText(r.error));
          }
        });
      }}
    >
      <h2 id={head}>{tp('admin.create.title')}</h2>
      <NameField kind="create" value={name} onChange={(v) => (setName(v), setError(''))} label={tp('admin.create.name')} help={tp('admin.create.help')} />
      <p role="alert" data-testid="create-team-error">{error}</p>
      <button type="submit" className="btn primary" disabled={!valid || busy || !online} data-testid="create-team-submit">{tp('admin.create.submit')}</button>
    </form>
  );
}

function TeamCard({ team, session, online, onNote }: { readonly team: Team; readonly session: Session; readonly online: boolean; readonly onNote: (n: string) => void }) {
  const { teams } = useServices();
  const [open, setOpen] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const panel = useId();
  const [, navigate] = useLocation();
  const closing = team.status === 'deleting';
  // Only a team he belongs to can be entered (STORY-143, AC 1, 8); entering shows only what his member role allows.
  const member = session.teamIds.includes(team.id);
  return (
    <li className="p2-card-static" data-testid={`admin-team-${team.id}`} data-team-name={team.name}>
      <div className="p2-card-head">
        <strong className="p2-card-title">{team.name}</strong>
        <span className="p2-sub">{tp('team.members', { count: team.memberCount })}</span>
      </div>
      <p className="p2-admins" data-testid="team-admins">
        <span>{tp('admin.team.admins')}: </span>
        {team.teamAdmins.length === 0 ? (
          <span className="p2-warn" data-testid="no-team-admin"><Icon name="warn" /> {tp('admin.team.noAdmin')}</span>
        ) : (
          team.teamAdmins.map((a) => a.displayName).join(', ')
        )}
      </p>
      {team.teamAdmins.length === 0 ? <p className="note">{tp('admin.team.noAdminHelp')}</p> : null}
      {closing ? <p className="p2-warn" role="status"><Icon name="warn" /> {tp('admin.team.deleting')}</p> : null}
      <div className="p2-actions">
        {member ? (
          <button
            type="button"
            className="btn primary"
            aria-label={tp('view.enter.aria', { name: team.name })}
            disabled={closing}
            onClick={() => {
              applyView(session.uid, teamView(team.id), true);
              navigate(TEAM_LANDING);
            }}
            data-testid="team-enter"
          >
            {tp('view.enter')}
          </button>
        ) : null}
        <button type="button" className="btn" aria-expanded={open} aria-controls={panel} aria-label={open ? tp('admin.team.hide', { name: team.name }) : tp('admin.team.manage', { name: team.name })} onClick={() => setOpen(!open)} data-testid="team-manage">
          {open ? '▾' : '▸'} {tp('admin.members.title')}
        </button>
        <button type="button" className="btn" aria-label={tp('admin.team.rename', { name: team.name })} disabled={closing || !online} onClick={() => setRenaming(true)} data-testid="team-rename">{tp('admin.team.renameShort')}</button>
        <button type="button" className="btn danger-outline" aria-label={tp('admin.team.delete', { name: team.name })} disabled={closing || !online} onClick={() => setDeleting(true)} data-testid="team-delete">{tp('admin.delete.short')}</button>
      </div>
      <div id={panel} hidden={!open}>
        {open ? <TeamPanel team={team} session={session} online={online} onNote={onNote} /> : null}
      </div>
      {renaming ? (
        <RenameDialog
          team={team}
          onClose={() => setRenaming(false)}
          onRename={async (name) => {
            const r = await teams.renameTeam(team.id, name);
            if (r.ok) onNote(tp('admin.rename.done'));
            return r.ok ? null : teamErrorText(r.error);
          }}
        />
      ) : null}
      {deleting ? (
        <DeleteDialog
          team={team}
          onClose={() => setDeleting(false)}
          onDelete={async (typed) => {
            const r = await teams.deleteTeam(team.id, typed);
            if (r.ok) {
              boardAfterSavedGone({ team: team.id });
              onNote(tp('admin.delete.done'));
            }
            // A 503: the delete runs in rounds and this call ran out of time; a repeat finishes it (docs/04 6.6). Say that, not a generic failure.
            return r.ok ? null : r.error instanceof TransportFailure && r.error.reason === 'unavailable' ? tp('admin.delete.stillDeleting') : tp(errorKey(r.error.code));
          }}
        />
      ) : null}
    </li>
  );
}

function RenameDialog({ team, onClose, onRename }: { readonly team: Team; readonly onClose: () => void; readonly onRename: (name: string) => Promise<string | null> }) {
  const [name, setName] = useState(team.name);
  const v = validateTeamName(name);
  return (
    <ConfirmDialog
      testId="rename-dialog"
      form
      title={tp('admin.rename.title', { name: team.name })}
      confirmLabel={tp('dialog.save')}
      disabled={!v.ok}
      onClose={onClose}
      onConfirm={async () => {
        if (!v.ok) return tp('admin.create.invalid');
        const e = await onRename(v.value);
        if (e === null) onClose();
        return e;
      }}
    >
      <NameField kind="rename" value={name} onChange={setName} label={tp('admin.create.name')} help={tp('admin.create.help')} />
    </ConfirmDialog>
  );
}

/** Delete (DS 8.14, STORY-048): the name to type and the irreversibility warning, no counts of anything (the Admin must not learn them). */
function DeleteDialog({ team, onClose, onDelete }: { readonly team: Team; readonly onClose: () => void; readonly onDelete: (typed: string) => Promise<string | null> }) {
  const id = useId();
  const [typed, setTyped] = useState('');
  return (
    <ConfirmDialog
      testId="delete-dialog"
      title={tp('admin.delete.title', { name: team.name })}
      confirmLabel={tp('admin.delete.confirm')}
      danger
      disabled={typed.trim() !== team.name}
      onClose={onClose}
      onConfirm={async () => {
        const e = await onDelete(typed.trim());
        if (e === null) onClose();
        return e;
      }}
    >
      <p className="p2-warn" data-testid="delete-warning"><Icon name="warn" /> {tp('admin.delete.warning')}</p>
      <div className="p2-field">
        <label htmlFor={id}>{tp('admin.delete.type')}</label>
        <input id={id} value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" data-testid="delete-confirm-name" />
        <small data-testid="delete-name-to-type">{team.name}</small>
      </div>
    </ConfirmDialog>
  );
}

/** Members and team-admin links of one team, drawn when the card is opened. Names and role words only. */
function TeamPanel({ team, session, online, onNote }: { readonly team: Team; readonly session: Session; readonly online: boolean; readonly onNote: (n: string) => void }) {
  const { teams } = useServices();
  const members = useWatch<readonly Member[]>(`admin-members:${team.id}`, (d, e) => teams.watchMembers(team.id, d, e));
  const lastNote = useId();
  const [selfPromote, setSelfPromote] = useState(false);
  const [note, setNote] = useState('');
  const soleAdmin = team.teamAdmins.length <= 1;
  const closing = team.status === 'deleting';

  const change = async (m: Member, to: 'promote' | 'demote'): Promise<string | null> => {
    const r = to === 'promote' ? await teams.promote(team.id, m.uid) : await teams.demote(team.id, m.uid);
    if (!r.ok) return r.error.code === 'invalid' ? tp('admin.lastAdmin') : tp(errorKey(r.error.code));
    onNote(tp(to === 'promote' ? 'admin.member.done.promote' : 'admin.member.done.demote', { name: m.displayName }));
    return null;
  };

  return (
    <div className="p2-panel" data-testid="team-panel">
      <h3>{tp('admin.members.title')}</h3>
      {members.error ? (
        <p role="alert">{tp('admin.members.error')}</p>
      ) : !members.data ? (
        <p role="status">{tp('admin.members.loading')}</p>
      ) : members.data.length === 0 ? (
        <p>{tp('admin.members.empty')}</p>
      ) : (
        <MemberList
          members={members.data}
          me={session.uid}
          testId="admin-members"
          actions={(m) =>
            m.role === 'player' ? (
              <button
                type="button"
                className="btn"
                disabled={!online || closing}
                data-testid="member-promote"
                aria-label={m.uid === session.uid ? tp('admin.member.promoteSelf') : tp('admin.member.promote', { name: m.displayName })}
                onClick={() => (m.uid === session.uid ? setSelfPromote(true) : void change(m, 'promote').then((e) => setNote(e ?? '')))}
              >
                {m.uid === session.uid ? tp('admin.member.promoteSelf') : tp('admin.member.promoteShort')}
              </button>
            ) : (
              <button
                type="button"
                className="btn"
                aria-disabled={soleAdmin || !online}
                aria-describedby={soleAdmin && team.teamAdmins.length === 1 ? lastNote : undefined}
                data-testid="member-demote"
                aria-label={tp('admin.member.demote', { name: m.displayName })}
                onClick={() => {
                  if (soleAdmin) setNote(tp('admin.lastAdmin'));
                  else if (online) void change(m, 'demote').then((e) => setNote(e ?? ''));
                }}
              >
                {tp('admin.member.demoteShort')}
              </button>
            )
          }
        />
      )}
      {soleAdmin && team.teamAdmins.length === 1 ? <p className="note" id={lastNote} data-testid="last-admin-note"><Icon name="lock" /> {tp('admin.lastAdmin')}</p> : null}
      <p role="alert" data-testid="panel-note">{note}</p>
      {closing ? null : <InvitePanel teamId={team.id} role="teamAdmin" online={online} />}
      {selfPromote ? (
        <ConfirmDialog
          testId="self-promote-dialog"
          title={tp('admin.promoteSelf.title', { team: team.name })}
          confirmLabel={tp('admin.promoteSelf.confirm')}
          onClose={() => setSelfPromote(false)}
          onConfirm={async () => {
            const me = members.data?.find((m) => m.uid === session.uid);
            if (!me) return tp('err.gone');
            const e = await change(me, 'promote');
            if (e === null) setSelfPromote(false);
            return e;
          }}
        >
          <p data-testid="self-promote-notice">{tp('admin.promoteSelf.body')}</p>
        </ConfirmDialog>
      ) : null}
    </div>
  );
}

