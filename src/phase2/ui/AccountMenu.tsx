import { Fragment, useRef, useState } from 'react';
import { Link, useLocation } from 'wouter';
import { navItems } from '@/core/nav';
import type { NavId } from '@/core/nav';
import { sessionPendingStore } from '@/adapters/pendingStore';
import { t } from '@/i18n';
import { tp } from '@/i18n/phase2';
import { useAccount } from '../session';
import { TeamSwitcher } from './TeamSwitcher';

const initials = (name: string): string =>
  Array.from(name.trim().split(/\s+/).slice(0, 2).map((w) => Array.from(w)[0] ?? '').join('')).join('').toUpperCase();

/** The destinations the account code has. "Team tactics" is one more entry right after "My tactics" (same rule: only for a member of a team). */
const HREF: Partial<Record<NavId, { readonly href: string; readonly label: () => string }>> = {
  myTactics: { href: '/tactics', label: () => tp('lib.nav.mine') },
  team: { href: '/teams', label: () => tp('menu.teams') },
  admin: { href: '/admin', label: () => t('nav.admin') },
  profile: { href: '/profile', label: () => t('nav.profile') },
};

/**
 * The account control of the top bar: Log in for a guest; for a signed-in person a button with his initials that opens a short list
 * (Teams, Admin, Profile, Log out). The list follows `navItems()`, the one rule for who sees what (BD-21).
 */
export function AccountMenu({ flush }: { readonly flush: () => void }) {
  const { state, signOut } = useAccount();
  const [, navigate] = useLocation();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);

  if (state.status !== 'in') {
    const loading = state.status === 'loading';
    return (
      <button
        type="button"
        className="btn"
        data-testid="login-button"
        data-account-control
        disabled={loading}
        onClick={() => {
          flush();
          sessionPendingStore().write({ kind: 'login', returnTo: '/' });
          navigate('/login');
        }}
      >
        {loading ? tp('account.loading') : tp('account.login')}
      </button>
    );
  }
  const { session } = state;
  const name = session.profile.displayName;
  const items = navItems({ kind: 'member', teams: session.teamIds.length, admin: session.isAdmin }, { accounts: true }).filter((id) => HREF[id]);
  const close = (): void => setOpen(false);

  return (
    <>
    <TeamSwitcher session={session} />
    <div
      className="p2-menu"
      ref={box}
      onKeyDown={(e) => {
        if (!open) return;
        if (e.key === 'Escape') {
          e.stopPropagation();
          close();
          button.current?.focus();
        } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
          // Arrow keys walk the list (Safari does not Tab to links by default, so Tab alone is not enough for a keyboard user there).
          e.preventDefault();
          const all = [...(box.current?.querySelectorAll<HTMLElement>('.p2-menu-item') ?? [])];
          const at = all.indexOf(document.activeElement as HTMLElement);
          const next = e.key === 'ArrowDown' ? Math.min(at + 1, all.length - 1) : Math.max(at - 1, 0);
          all[next]?.focus();
        }
      }}
      onBlur={(e) => {
        if (open && !box.current?.contains(e.relatedTarget as Node | null)) close();
      }}
    >
      <button ref={button} type="button" className="btn p2-account" aria-expanded={open} aria-controls="account-menu" aria-label={tp('menu.open', { name })} data-testid="account-button" data-account-control onClick={() => setOpen(!open)}>
        <span className="p2-avatar" aria-hidden="true">{initials(name)}</span>
      </button>
      {open ? (
        <ul id="account-menu" className="p2-menu-list" data-testid="account-menu">
          <li className="p2-menu-name">{name}</li>
          {items.map((id) => (
            <Fragment key={id}>
              <li>
                <Link href={HREF[id]!.href} className="p2-menu-item" onClick={close}>{HREF[id]!.label()}</Link>
              </li>
              {id === 'myTactics' ? (
                <li>
                  <Link href="/tactics/team" className="p2-menu-item" onClick={close}>{tp('lib.nav.team')}</Link>
                </li>
              ) : null}
            </Fragment>
          ))}
          <li>
            <button
              type="button"
              className="p2-menu-item"
              data-testid="logout"
              onClick={() => {
                close();
                void signOut().then(() => navigate('/', { replace: true }));
              }}
            >
              {tp('menu.logout')}
            </button>
          </li>
        </ul>
      ) : null}
    </div>
    </>
  );
}
