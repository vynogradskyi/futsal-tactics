import { useEffect, useMemo, useState } from 'react';
import { Link } from 'wouter';
import type { Member, Session, TacticSummary } from '@/core/ports';
import { useServices, useWatch } from '../session';
import { useActiveTeam } from '../data';
import { tp } from '@/i18n/phase2';
import type { ThemeKey } from '@/core/types';
import { PageFrame } from '../ui/PageFrame';
import { NoAccessAdmin } from '../screens/NoAccessAdmin';
import { authorName, fmtDate } from './format';
import { usePrefs } from './prefs';
import { Thumb } from './Thumb';
import { TagChips } from '../ui/TagChips';
import { VisibilityPill } from '../ui/VisibilityPill';

type Scope = 'mine' | 'team';
type Filter = 'all' | 'draft' | 'team';
const PAGE = 12;

/**
 * My tactics (STORY-058: the person's own drafts and shared tactics in the active team, newest first) and Team tactics (STORY-059: what the
 * members shared with it, with the author; other people's drafts are never in the answer, the backend filters them). Thumbnails are the
 * first position drawn by the shared renderer in the viewer's theme. Search is by name and tag, in the browser, over what the person may see.
 */
export function LibraryPage({ session, scope }: { readonly session: Session; readonly scope: Scope }) {
  const { teams, active } = useActiveTeam(session);
  const title = tp(scope === 'mine' ? 'lib.mine.title' : 'lib.team.title');
  if (teams === undefined) {
    return (
      <PageFrame title={title} testId="library-page">
        <p role="status">{tp('page.loading')}</p>
      </PageFrame>
    );
  }
  if (teams.length === 0 || !active) {
    if (session.isAdmin) return <NoAccessAdmin />;
    return (
      <PageFrame title={title} testId="library-page">
        <section data-testid="no-team">
          <h2>{tp('teams.empty.title')}</h2>
          <p>{tp('teams.empty.body')}</p>
          <Link href="/" className="btn primary">{tp('page.back')}</Link>
        </section>
      </PageFrame>
    );
  }
  return <TeamLibrary key={`${scope}:${active.id}`} session={session} scope={scope} teamId={active.id} teamName={active.name} title={title} />;
}

function TeamLibrary({ session, scope, teamId, teamName, title }: {
  readonly session: Session;
  readonly scope: Scope;
  readonly teamId: string;
  readonly teamName: string;
  readonly title: string;
}) {
  const { tactics, teams } = useServices();
  const { settings } = usePrefs();
  const list = useWatch<readonly TacticSummary[]>(`tactics:${teamId}:${scope}`, (d, e) => tactics.watchTactics(teamId, scope === 'team' ? { visibility: 'team' } : {}, d, e));
  const people = useWatch<readonly Member[]>(`members:${teamId}`, (d, e) => teams.watchMembers(teamId, d, e));
  const [filter, setFilter] = useState<Filter>('all');
  const [query, setQuery] = useState('');
  const [tag, setTag] = useState<string | null>(null);
  const [shown, setShown] = useState(PAGE);

  // The tactics this person may see in this view (scope and status); the tag choices come from THESE only (never from a tactic the person cannot see).
  const visible = useMemo(() => {
    const all = (list.data ?? []).filter((t) => (scope === 'team' ? t.visibility === 'team' : t.authorUid === session.uid));
    return [...all]
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .filter((t) => scope === 'team' || filter === 'all' || (filter === 'draft' ? t.visibility === 'private' : t.visibility === 'team'));
  }, [list.data, scope, session.uid, filter]);
  const tagChoices = useMemo(() => [...new Set(visible.flatMap((t) => t.tags))].sort((a, b) => a.localeCompare(b)), [visible]);
  // A chosen tag that no visible tactic carries any more (the status filter changed, a tactic was edited) filters nothing.
  const activeTag = tag !== null && tagChoices.includes(tag) ? tag : null;
  // ...and the choice is forgotten then, so the same tag coming back later (another status filter, another edit) does not silently filter again.
  useEffect(() => {
    if (tag !== null && activeTag === null && list.data !== undefined) setTag(null);
  }, [tag, activeTag, list.data]);
  const rows = useMemo(() => {
    const q = query.trim().normalize('NFC').toLowerCase();
    return visible
      .filter((t) => activeTag === null || t.tags.includes(activeTag))
      .filter((t) => q === '' || t.title.toLowerCase().includes(q) || t.tags.some((g) => g.includes(q)));
  }, [visible, query, activeTag]);
  const none = (list.data ?? []).filter((t) => (scope === 'team' ? true : t.authorUid === session.uid)).length === 0;

  return (
    <PageFrame title={title} testId="library-page">
      <nav className="p2-tabs" aria-label={tp('lib.tabs.label')}>
        <Link href="/tactics" className="btn" aria-current={scope === 'mine' ? 'page' : undefined} data-testid="tab-mine">{tp('lib.nav.mine')}</Link>
        <Link href="/tactics/team" className="btn" aria-current={scope === 'team' ? 'page' : undefined} data-testid="tab-team">{tp('lib.nav.team')}</Link>
      </nav>
      <p className="p2-sub" data-testid="library-team">{tp('lib.team.in', { team: teamName })}</p>
      {/* The team page is one step from here (STORY-143, AC 2): its members and, for a team admin, its controls. */}
      <Link href={`/teams/${teamId}`} className="btn p2-team-link" data-testid="library-team-page">{tp('teams.switch.manage')}</Link>

      {list.error ? (
        <div role="alert" data-testid="library-error">
          <p>{tp('lib.error')}</p>
          <button type="button" className="btn" onClick={() => window.location.reload()}>{tp('page.retry')}</button>
        </div>
      ) : list.data === undefined ? (
        <p role="status">{tp('page.loading')}</p>
      ) : none ? (
        <section data-testid="library-empty">
          <h2>{tp(scope === 'mine' ? 'lib.empty.mine.title' : 'lib.empty.team.title', { team: teamName })}</h2>
          <p>{tp(scope === 'mine' ? 'lib.empty.mine.body' : 'lib.empty.team.body')}</p>
          <Link href={scope === 'mine' ? '/' : '/tactics'} className="btn primary">{tp(scope === 'mine' ? 'lib.empty.board' : 'lib.empty.mineLink')}</Link>
        </section>
      ) : (
        <>
          <div className="p2-filters">
            <div className="p2-field">
              <label htmlFor="lib-search">{tp('lib.search.label')}</label>
              <input id="lib-search" type="search" value={query} onChange={(e) => (setQuery(e.target.value), setShown(PAGE))} autoComplete="off" data-testid="library-search" />
            </div>
            {scope === 'mine' ? (
              <div role="group" aria-label={tp('lib.filter.label')} className="p2-segment">
                {(['all', 'draft', 'team'] as const).map((f) => (
                  <button key={f} type="button" className="btn" aria-pressed={filter === f} onClick={() => (setFilter(f), setShown(PAGE))} data-testid={`filter-${f}`}>
                    {tp(`lib.filter.${f}`)}
                  </button>
                ))}
              </div>
            ) : null}
          </div>
          {tagChoices.length > 0 ? (
            <div className="p2-tagfilter" role="group" aria-label={tp('lib.tags.label')} data-testid="tag-filter">
              <div className="p2-segment">
                {tagChoices.map((g) => (
                  <button key={g} type="button" className="btn" aria-pressed={activeTag === g} onClick={() => (setTag(activeTag === g ? null : g), setShown(PAGE))} data-testid="tag-filter-option">
                    {g}
                  </button>
                ))}
              </div>
              <small className="p2-sub">{tp('lib.tags.hint')}</small>
            </div>
          ) : null}
          <p role="status" className="p2-sub" data-testid="library-count">{tp('lib.count', { count: rows.length })}</p>
          {rows.length === 0 ? (
            <p data-testid="library-nomatch">{tp('lib.empty.filter')}</p>
          ) : (
            <ul className="p2-grid" data-testid="library-list">
              {rows.slice(0, shown).map((t) => (
                <li key={t.id}>
                  <Card summary={t} scope={scope} theme={settings.theme} members={people.data} />
                </li>
              ))}
            </ul>
          )}
          {rows.length > shown ? <button type="button" className="btn" onClick={() => setShown((n) => n + PAGE)} data-testid="library-more">{tp('lib.loadMore')}</button> : null}
        </>
      )}
    </PageFrame>
  );
}

function Card({ summary, scope, theme, members }: {
  readonly summary: TacticSummary;
  readonly scope: Scope;
  readonly theme: ThemeKey;
  readonly members: readonly Member[] | undefined;
}) {
  return (
    <Link href={`/tactics/${summary.id}`} className="p2-tile" title={summary.title} data-testid={`tactic-${summary.id}`} data-visibility={summary.visibility}>
      <span className="p2-thumb-box">
        <Thumb content={summary.preview} theme={theme} />
      </span>
      <strong className="p2-tile-title">{summary.title}</strong>
      <span className="p2-sub">
        <VisibilityPill visibility={summary.visibility} testId="tile-visibility" />{' '}
        {tp('lib.card.steps', { count: summary.stepCount })}
        {` · ${tp(summary.preview.courtType === 'half' ? 'lib.card.court.half' : 'lib.card.court.full')}`}
      </span>
      {scope === 'team' ? <span className="p2-sub" data-testid="tile-author">{tp('lib.card.by', { name: authorName(summary.authorUid, members) })}</span> : null}
      <TagChips tags={summary.tags} limit={2} testId="tile-tags" />
      <span className="p2-sub">{tp('lib.card.updated', { date: fmtDate(summary.updatedAt) })}</span>
    </Link>
  );
}
