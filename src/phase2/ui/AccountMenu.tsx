import { Fragment, useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'wouter';
import { navItems } from '@/core/nav';
import type { NavId } from '@/core/nav';
import { sessionPendingStore } from '@/adapters/pendingStore';
import { t } from '@/i18n';
import { tp } from '@/i18n/phase2';
import { useAccount } from '../session';
import { ADMIN_LANDING, ADMIN_VIEW } from '@/core/teams';
import { applyView, useView } from '../view';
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
  const insidePress = useRef(false);
  const timers = useRef(new Set<number>());
  const later = (fn: () => void): void => {
    const id = window.setTimeout(() => {
      timers.current.delete(id);
      fn();
    }, 0);
    timers.current.add(id);
  };
  // Nothing is left to fire after the menu is gone.
  useEffect(() => {
    const set = timers.current;
    return () => {
      set.forEach((id) => window.clearTimeout(id));
      set.clear();
    };
  }, []);
  const signedIn = state.status === 'in';
  const { view } = useView(state.status === 'in' ? state.session : null);

  // A press outside closes the menu (BUG-002). It cannot rest on focus leaving: Safari does not focus a button that is clicked, so the menu never
  // had focus to lose. The press is only observed (capture, no preventDefault, no stopPropagation), so it still does what it was meant to do.
  // Escape is heard on the document, wherever focus is, and gives focus back to the avatar.
  useEffect(() => {
    if (!open) return;
    const onPress = (e: PointerEvent): void => {
      if (box.current?.contains(e.target as Node | null)) {
        // A press on the menu's own name line moves focus to the page and would look like "focus left"; the blur handler must not close for it.
        insidePress.current = true;
        later(() => (insidePress.current = false));
        return;
      }
      const hadFocus = box.current?.contains(document.activeElement) ?? false;
      setOpen(false);
      // Focus was in the menu and the press landed on something that cannot take focus: it must not be lost with the removed list (a control that
      // takes the press has focus already, and Safari leaves the page as it is).
      if (hadFocus) {
        later(() => {
          const at = document.activeElement;
          if (!at || at === document.body || !at.isConnected) button.current?.focus();
        });
      }
    };
    const onKey = (e: KeyboardEvent): void => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      // A dialog on top answers to Escape, not the menu: a modal one (Settings, confirmations, the GIF dialog, STORY-143 sheets), and any dialog that holds focus (the piece popover).
      if (document.querySelector('[aria-modal="true"]') || document.activeElement?.closest('[role="dialog"], [role="alertdialog"]')) return;
      e.stopPropagation();
      setOpen(false);
      button.current?.focus();
    };
    document.addEventListener('pointerdown', onPress, true);
    document.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('pointerdown', onPress, true);
      document.removeEventListener('keydown', onKey, true);
    };
  }, [open]);

  if (!signedIn) {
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
  // Only a person with an Admin role and a team has two contexts; for everybody else the list is what it was before STORY-143.
  const twoContexts = session.isAdmin && session.teamIds.length > 0;
  const items = navItems(
    { kind: 'member', teams: session.teamIds.length, admin: session.isAdmin, ...(twoContexts && view ? { view: view.kind } : {}) },
    { accounts: true },
  ).filter((id) => HREF[id]);
  const close = (): void => setOpen(false);
  const backToAdmin = twoContexts && view?.kind === 'team';

  return (
    <>
    <TeamSwitcher session={session} />
    <div
      className="p2-menu"
      ref={box}
      onKeyDown={(e) => {
        if (!open) return;
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
          // Arrow keys walk the list (Safari does not Tab to links by default, so Tab alone is not enough for a keyboard user there).
          e.preventDefault();
          const all = [...(box.current?.querySelectorAll<HTMLElement>('.p2-menu-item') ?? [])];
          const at = all.indexOf(document.activeElement as HTMLElement);
          const next = e.key === 'ArrowDown' ? Math.min(at + 1, all.length - 1) : Math.max(at - 1, 0);
          all[next]?.focus();
        }
      }}
      onBlur={(e) => {
        if (open && !insidePress.current && !box.current?.contains(e.relatedTarget as Node | null)) close();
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
          {backToAdmin ? (
            <li>
              <button
                type="button"
                className="p2-menu-item"
                data-testid="view-back-admin"
                onClick={() => {
                  close();
                  applyView(session.uid, ADMIN_VIEW, true);
                  navigate(ADMIN_LANDING);
                }}
              >
                {tp('view.back')}
              </button>
            </li>
          ) : null}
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
