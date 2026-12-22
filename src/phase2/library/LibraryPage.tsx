import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'wouter';
import type { Member, Session, Tactic, TacticSummary } from '@/core/ports';
import { useServices, useWatch } from '../session';
import { useActiveTeam } from '../data';
import { tp } from '@/i18n/phase2';
import type { ThemeKey } from '@/core/types';
import { PageFrame } from '../ui/PageFrame';
import { NoAccessAdmin } from '../screens/NoAccessAdmin';
import { authorName, fmtDate } from './format';
import { usePrefs } from './prefs';
import { Thumb } from './Thumb';

type Scope = 'mine' | 'team';
type Filter = 'all' | 'draft' | 'team';
const PAGE = 12;

/** The content of the tactics the cards draw, fetched once per version and dropped with the page (nothing is kept after logout). */
type Cache = Map<string, Promise<Tactic | null>>;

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
  const cache = useRef<Cache>(new Map());
  const [filter, setFilter] = useState<Filter>('all');
  const [query, setQuery] = useState('');
  const [shown, setShown] = useState(PAGE);

  const rows = useMemo(() => {
    const all = (list.data ?? []).filter((t) => (scope === 'team' ? t.visibility === 'team' : t.authorUid === session.uid));
    const q = query.trim().toLowerCase();
    return [...all]
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .filter((t) => scope === 'team' || filter === 'all' || (filter === 'draft' ? t.visibility === 'private' : t.visibility === 'team'))
      .filter((t) => q === '' || t.title.toLowerCase().includes(q) || t.tags.some((g) => g.includes(q)));
  }, [list.data, scope, session.uid, filter, query]);
  const none = (list.data ?? []).filter((t) => (scope === 'team' ? true : t.authorUid === session.uid)).length === 0;

  return (
    <PageFrame title={title} testId="library-page">
      <nav className="p2-tabs" aria-label={tp('lib.tabs.label')}>
        <Link href="/tactics" className="btn" aria-current={scope === 'mine' ? 'page' : undefined} data-testid="tab-mine">{tp('lib.nav.mine')}</Link>
        <Link href="/tactics/team" className="btn" aria-current={scope === 'team' ? 'page' : undefined} data-testid="tab-team">{tp('lib.nav.team')}</Link>
      </nav>
      <p className="p2-sub" data-testid="library-team">{tp('lib.team.in', { team: teamName })}</p>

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
          <p role="status" className="p2-sub" data-testid="library-count">{tp('lib.count', { count: rows.length })}</p>
          {rows.length === 0 ? (
            <p data-testid="library-nomatch">{tp('lib.empty.filter')}</p>
          ) : (
            <ul className="p2-grid" data-testid="library-list">
              {rows.slice(0, shown).map((t) => (
                <li key={t.id}>
                  <Card summary={t} scope={scope} teamId={teamId} theme={settings.theme} cache={cache} members={people.data} />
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

function useContent(teamId: string, summary: TacticSummary, cache: { readonly current: Cache }): Tactic | null | undefined {
  const { tactics } = useServices();
  const [got, setGot] = useState<{ key: string; value: Tactic | null } | undefined>();
  const key = `${summary.id}:${summary.version}`;
  useEffect(() => {
    let alive = true;
    const hit = cache.current.get(key) ?? tactics.getTactic(teamId, summary.id).then((r) => (r.ok ? r.value : null));
    cache.current.set(key, hit);
    void hit.then((value) => alive && setGot({ key, value }));
    return () => {
      alive = false;
    };
  }, [tactics, teamId, summary.id, key, cache]);
  return got?.key === key ? got.value : undefined;
}

function Card({ summary, scope, teamId, theme, cache, members }: {
  readonly summary: TacticSummary;
  readonly scope: Scope;
  readonly teamId: string;
  readonly theme: ThemeKey;
  readonly cache: { readonly current: Cache };
  readonly members: readonly Member[] | undefined;
}) {
  const full = useContent(teamId, summary, cache);
  return (
    <Link href={`/tactics/${summary.id}`} className="p2-tile" data-testid={`tactic-${summary.id}`} data-visibility={summary.visibility}>
      <span className="p2-thumb-box">
        {full ? <Thumb content={full.content} theme={theme} label={tp('lib.thumb.alt', { title: summary.title })} /> : <span className="p2-thumb-wait" aria-hidden="true" />}
      </span>
      <strong className="p2-tile-title">{summary.title}</strong>
      <span className="p2-sub">
        <span className="p2-badge" data-testid="tile-visibility">{tp(summary.visibility === 'private' ? 'lib.vis.private' : 'lib.vis.team')}</span>{' '}
        {tp('lib.card.steps', { count: summary.stepCount })}
        {full ? ` · ${tp(full.content.courtType === 'half' ? 'lib.card.court.half' : 'lib.card.court.full')}` : ''}
      </span>
      {scope === 'team' ? <span className="p2-sub" data-testid="tile-author">{tp('lib.card.by', { name: authorName(summary.authorUid, members) })}</span> : null}
      <span className="p2-sub">{tp('lib.card.updated', { date: fmtDate(summary.updatedAt) })}</span>
    </Link>
  );
}
