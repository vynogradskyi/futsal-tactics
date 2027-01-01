import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Link, useLocation } from 'wouter';
import { config } from '@/core/config';
import { menuCurrent, menuItems, type MenuId } from '@/core/nav';
import type { Session } from '@/core/ports';
import { menuStore } from '@/adapters/menuStore';
import { boardMenuActions } from '@/features/shell/menuBridge';
import { openSettings } from '@/features/shell/settingsBridge';
import { t } from '@/i18n';
import { tp } from '@/i18n/phase2';
import { useAccount } from '../session';
import { useView } from '../view';
import { Icon, type IconName } from '../ui/Icon';
import { FOCUSABLE, expiryControls, holdInert, lockScroll, releaseInert, unlockScroll } from '@/features/shell/pageLock';
import { chipName } from '@/core/teams';
import { pickView } from '../viewPick';
import { drawerState, menuButton, useDrawerOpen } from './drawerState';
import { useMenuLayout } from './useMenuLayout';
import { teamInitials as initials, useViewName } from './ViewParts';
import { viewSheet } from './viewSheet';

/** The id of the panel or the drawer, for `aria-controls` of the collapse control and of the menu button. */
const PANEL_ID = 'p2-menu';
const DRAWER_ID = 'p2-menu-drawer';

interface Entry {
  readonly key: string;
  readonly icon: IconName;
  readonly label: string;
  /** A destination (a plain link) or an action (a button). */
  readonly href?: string;
  readonly current?: boolean;
  /** The address is the one open now: the press replaces the history entry instead of adding a copy (N3). */
  readonly same?: boolean;
  /** Gets the element that was pressed: where focus goes back to when what it opened closes (Safari does not focus a pressed button). */
  readonly onPress?: (el: HTMLElement) => void;
  readonly testId: string;
  /** The accessible name when it is not the label (the view control names the full view and the action; the label is the cut name). */
  readonly ariaLabel?: string;
  /** Two initials in a rounded square instead of an icon: a team in the view control (N2). */
  readonly mark?: string;
  /** The press opens a dialog (the sheet of views). */
  readonly popup?: boolean;
  /** The whole name when the label shows it cut (WCAG 2.5.3: the accessible name holds what is shown; the rest is the description). */
  readonly description?: string;
}

const LABEL: Record<MenuId, () => string> = {
  board: () => tp('side.board'),
  myTactics: () => tp('lib.nav.mine'),
  teamLibrary: () => tp('side.teamLibrary'),
  team: () => tp('side.team'),
  admin: () => tp('side.admin'),
  profile: () => tp('side.profile'),
};
const ICON: Record<MenuId, IconName> = { board: 'board', myTactics: 'mine', teamLibrary: 'library', team: 'team', admin: 'team', profile: 'profile' };

/**
 * The button in the header that opens the drawer (below `menuMinWidth`; from there the panel needs no button). First element of the header (design-rules
 * N3), 44 px, `aria-expanded` and `aria-controls`. Draws nothing for a guest: the caller only mounts it for a signed-in person.
 */
export function MenuButton() {
  const { wide } = useMenuLayout();
  const open = useDrawerOpen();
  const ref = useCallback((el: HTMLButtonElement | null) => menuButton.set(el), []);
  if (wide) return null;
  return (
    <button
      ref={ref} type="button" className="icon-btn p2-menu-btn" aria-label={tp('side.open')} aria-expanded={open} aria-controls={DRAWER_ID}
      data-testid="menu-button" data-account-control onClick={() => drawerState.set(!open)}
    >
      <Icon name="menu" size={24} />
    </button>
  );
}

/** The menu of a signed-in person: a persistent panel (or its strip) from `menuMinWidth`, a modal drawer below. Settings is on every page that has it (STORY-151). */
export function SideMenu() {
  const { state } = useAccount();
  if (state.status !== 'in') return null;
  return <Menu session={state.session} />;
}

function Menu({ session }: { readonly session: Session }) {
  const { signOut } = useAccount();
  const [path, navigate] = useLocation();
  const { view } = useView(session);
  const layout = useMenuLayout();
  const open = useDrawerOpen();
  const later = useRef<number[]>([]);
  useEffect(() => {
    const ids = later.current;
    return () => {
      ids.forEach((id) => window.clearTimeout(id));
      drawerState.set(false);
    };
  }, []);
  // The drawer is for narrow screens: it never stays open when the screen gets wide, and a page change closes it.
  useEffect(() => {
    if (layout.wide) drawerState.set(false);
  }, [layout.wide]);
  useEffect(() => {
    drawerState.set(false);
  }, [path]);

  const ids = menuItems({ kind: 'member', teams: session.teamIds.length, admin: session.isAdmin, ...(view ? { view: view.kind } : {}) });
  const current = menuCurrent(path);
  const hrefOf = (id: MenuId): string =>
    id === 'board' ? '/' : id === 'myTactics' ? '/tactics' : id === 'teamLibrary' ? '/tactics/team' : id === 'admin' ? '/admin' : id === 'profile' ? '/profile' : `/teams/${view?.kind === 'team' ? view.teamId : session.teamIds[0] ?? ''}`;
  const link = (id: MenuId): Entry => ({ key: id, icon: ICON[id], label: LABEL[id](), href: hrefOf(id), current: current === id, same: path === hrefOf(id), testId: `menu-${id}` });
  const dest = ids.filter((id) => id !== 'profile').map(link);
  const profile = ids.filter((id) => id === 'profile').map(link);
  /** Closes the drawer first and acts after it has gone (AC 5): the page behind is live again by then. */
  const act = (fn: () => void): void => {
    drawerState.set(false);
    later.current.push(window.setTimeout(fn, 0));
  };
  // The panel is the shell's, on every page: it opens over the page after the drawer has closed, and focus goes back to the REAL opener: the item, or the menu button when the drawer had closed (STORY-151 AC 5, 13).
  const settings: Entry[] = [{
    key: 'settings', icon: 'settings', label: t('settings.title'), testId: 'menu-settings',
    onPress: (el) => {
      const viaDrawer = !layout.wide;
      act(() => openSettings(viaDrawer ? () => menuButton.get() : () => el));
    },
  }];
  const logout: Entry = {
    key: 'logout', icon: 'logout', label: tp('menu.logout'), testId: 'logout',
    onPress: () => {
      drawerState.set(false);
      void signOut().then(() => navigate('/', { replace: true }));
    },
  };
  // The view control (STORY-152, N1, N2): only a person with two or more views has one. The sheet it opens is the shell's, so it outlives this drawer: the
  // drawer closes first and the sheet comes back to the menu button, or (panel, strip) to this control.
  const named = useViewName(session);
  const viewEntry: Entry | null = named
    ? {
        key: 'view', icon: named.kind === 'admin' ? 'shield' : 'team', ...(named.kind === 'team' ? { mark: initials(named.name) } : {}),
        label: chipName(named.name), ariaLabel: tp('view.control', { name: chipName(named.name) }), ...(chipName(named.name) !== named.name ? { description: named.name } : {}), popup: true, testId: 'view-control',
        onPress: (el) => {
          if (layout.wide) viewSheet.open('panel', el);
          else act(() => viewSheet.open('drawer'));
        },
      }
    : null;
  // An Admin in a team view has the way back to the Admin view before Log out; the sheet keeps its own entry (STORY-143 AC 3).
  const back: Entry | null = session.isAdmin && view?.kind === 'team'
    ? {
        key: 'back', icon: 'shield', label: tp('view.back'), testId: 'view-back-admin',
        onPress: () => act(() => void pickView(session, 'admin', { inAdmin: false, activeId: undefined }, navigate)),
      }
    : null;
  const groups: readonly (readonly Entry[])[] = [dest, [...profile, ...settings]].filter((g) => g.length > 0);

  const close = (returnFocus: boolean): void => {
    drawerState.set(false);
    if (returnFocus) focusMenuButton();
  };
  const body = (strip: boolean): ReactNode => (
    <MenuBody
      session={session} groups={groups} view={viewEntry} bottom={back ? [back, logout] : [logout]} strip={strip} layout={layout}
      onNavigate={(same) => { if (!layout.wide) close(same); }}
    />
  );

  if (layout.wide) return <>{body(!layout.expanded)}</>;
  if (!open) return null;
  return <Drawer onClose={close}>{body(false)}</Drawer>;
}

/** Focus goes back to the menu button after a close that leaves the page as it is (AC 5, TC-03). A page change is different: the new page puts focus on its heading, as every page does on arrival. The button is looked for for a few frames in case the header is being rebuilt. */
function focusMenuButton(): void {
  let tries = 0;
  const go = (): void => {
    const b = menuButton.get();
    if (b?.isConnected) b.focus();
    else if (tries++ < 20) requestAnimationFrame(go);
  };
  requestAnimationFrame(go);
}

/** Up, Down, Home and End walk the items of `root` (Safari does not Tab to links by default, so Tab alone is not enough for a keyboard user there). */
function walkItems(root: HTMLElement | null, e: KeyboardEvent<HTMLElement>): void {
  if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return;
  const all = [...(root?.querySelectorAll<HTMLElement>('[data-menu-item]') ?? [])];
  if (all.length === 0) return;
  e.preventDefault();
  const at = all.indexOf(document.activeElement as HTMLElement);
  const next = e.key === 'Home' ? 0 : e.key === 'End' ? all.length - 1 : e.key === 'ArrowDown' ? Math.min(at + 1, all.length - 1) : Math.max(at - 1, 0);
  all[next]?.focus();
}

function MenuBody({ session, groups, view, bottom, strip, layout, onNavigate }: {
  readonly session: Session;
  readonly groups: readonly (readonly Entry[])[];
  readonly view: Entry | null;
  readonly bottom: readonly Entry[];
  readonly strip: boolean;
  readonly layout: ReturnType<typeof useMenuLayout>;
  readonly onNavigate: (same: boolean) => void;
}) {
  const nav = useRef<HTMLElement>(null);
  const name = session.profile.displayName;
  const hint = useId();
  const toggle = (): void => {
    if (layout.recordingForced) return;
    if (layout.expanded) menuStore.write(false);
    else {
      // The strip beside an open Positions panel below `railOpenMinWidth`: the last action wins, so the panel gives way (design-rules N7).
      if (layout.positionsForced) boardMenuActions.closePositions?.();
      menuStore.write(true);
    }
  };
  const { menuWidth, menuStripWidth } = config.layout;
  // The page-level styles that depend on the panel's width (the save message starts after it) read this flag on <html>: no `:has()`, which Safari 15 lacks.
  const panel = layout.wide ? (strip ? 'strip' : 'expanded') : null;
  useEffect(() => {
    if (!panel) return undefined;
    document.documentElement.dataset.menuPanel = panel;
    return () => {
      delete document.documentElement.dataset.menuPanel;
    };
  }, [panel]);
  return (
    <nav
      ref={nav} id={layout.wide ? PANEL_ID : undefined} className="p2-menu-panel" data-state={strip ? 'strip' : 'expanded'} data-wide={layout.wide ? '' : undefined}
      aria-label={t('nav.label')} data-testid="side-menu" style={{ '--menu-w': `${menuWidth}px`, '--menu-strip-w': `${menuStripWidth}px` } as React.CSSProperties}
      onKeyDown={layout.wide ? (e) => walkItems(nav.current, e) : undefined}
    >
      <div className="p2-menu-top">
        {layout.wide ? (
          <button
            type="button" className="p2-menu-item p2-menu-collapse" data-testid="menu-collapse" data-account-control
            aria-label={strip ? tp('side.expand') : tp('side.collapse')} aria-expanded={!strip} aria-controls={PANEL_ID}
            aria-disabled={layout.recordingForced ? true : undefined} aria-describedby={layout.recordingForced ? hint : undefined}
            onClick={toggle}
          >
            <Icon name={strip ? 'chevronRight' : 'chevronLeft'} size={20} />
          </button>
        ) : null}
        {layout.wide && layout.recordingForced ? <span id={hint} className="sr-only">{tp('side.recordingHint')}</span> : null}
        <div className="p2-menu-user" data-testid="menu-user" title={strip ? name : undefined}>
          <span className="p2-avatar" aria-hidden="true">{initials(name)}</span>
          <span className={strip ? 'sr-only' : 'p2-menu-person'}>{name}</span>
        </div>
      </div>
      {view ? (
        <ul className="p2-menu-group p2-menu-viewgroup">
          <li><Item entry={view} strip={strip} onNavigate={onNavigate} /></li>
        </ul>
      ) : null}
      <div className="p2-menu-scroll">
        {groups.map((g, i) => (
          <ul key={i} className="p2-menu-group">
            {g.map((e) => (
              <li key={e.key}><Item entry={e} strip={strip} onNavigate={onNavigate} /></li>
            ))}
          </ul>
        ))}
      </div>
      <ul className="p2-menu-group p2-menu-bottom">
        {bottom.map((e) => (
          <li key={e.key}><Item entry={e} strip={strip} onNavigate={onNavigate} /></li>
        ))}
      </ul>
    </nav>
  );
}

function Item({ entry, strip, onNavigate }: { readonly entry: Entry; readonly strip: boolean; readonly onNavigate: (same: boolean) => void }) {
  const [shown, setShown] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const tip = useRef<HTMLSpanElement>(null);
  const el = useRef<HTMLElement | null>(null);
  // The strip's label shows on hover and on focus; Escape hides it without moving the pointer or the focus (WCAG 1.4.13). It is drawn `fixed` next to its item, so a strip that scrolls never clips it.
  useEffect(() => {
    if (!shown) return undefined;
    const onKey = (e: globalThis.KeyboardEvent): void => {
      if (e.key === 'Escape') setDismissed(true);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [shown]);
  const show = (): void => {
    const r = el.current?.getBoundingClientRect();
    if (r && tip.current) {
      tip.current.style.left = `${r.right + 8}px`;
      tip.current.style.top = `${r.top + r.height / 2}px`;
    }
    setDismissed(false);
    setShown(true);
  };
  const hide = (): void => {
    setShown(false);
    setDismissed(false);
  };
  const tipProps = strip ? { onMouseEnter: show, onMouseLeave: hide, onFocus: show, onBlur: hide, 'data-tip-off': dismissed ? '' : undefined } : {};
  const inner = (
    <>
      {entry.mark !== undefined ? <span className="p2-view-mark" aria-hidden="true">{entry.mark}</span> : <Icon name={entry.icon} size={20} />}
      <span className={strip ? 'sr-only' : 'p2-menu-label'}>{entry.label}</span>
      {entry.popup && !strip ? <span className="p2-menu-caret" aria-hidden="true">▾</span> : null}
      {strip ? <span ref={tip} className="p2-menu-tip" aria-hidden="true">{entry.label}</span> : null}
    </>
  );
  if (entry.href !== undefined) {
    return (
      <Link
        href={entry.href} {...(entry.same ? { replace: true } : {})} className="p2-menu-item" aria-current={entry.current ? 'page' : undefined} data-menu-item data-testid={entry.testId} onClick={() => onNavigate(entry.same === true)}
        ref={(n: HTMLAnchorElement | null) => { el.current = n; }}
        {...tipProps}
        // A link activates on Enter only; the menu's items also answer to Space (AC 9), as its buttons do.
        onKeyDown={(e) => {
          if (e.key !== ' ') return;
          e.preventDefault();
          e.currentTarget.click();
        }}
      >
        {inner}
      </Link>
    );
  }
  return (
    <button
      type="button" className="p2-menu-item" data-menu-item data-testid={entry.testId} aria-label={entry.ariaLabel} aria-description={entry.description} aria-haspopup={entry.popup ? 'dialog' : undefined}
      data-view-control={entry.popup ? '' : undefined} onClick={(e) => entry.onPress?.(e.currentTarget)} ref={(n) => { el.current = n; }} {...tipProps}>
      {inner}
    </button>
  );
}

/** The modal drawer below `menuMinWidth` (AC 5): a scrim, the page behind inert, focus inside, Escape, the scrim and the close button close it. */
function Drawer({ children, onClose }: { readonly children: ReactNode; readonly onClose: (returnFocus: boolean) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  useEffect(() => {
    holdInert(); // counted with the dialogs (pageLock): a dialog opened over the drawer (the expiry banner's Sign in) keeps the page inert after the drawer has gone
    lockScroll();
    const el = box.current;
    (el?.querySelector<HTMLElement>('[data-autofocus]') ?? el)?.focus();
    const onKey = (e: globalThis.KeyboardEvent): void => {
      if (e.key === 'Escape' && !e.defaultPrevented) {
        e.preventDefault();
        onCloseRef.current(true);
      } else if (e.key === 'Tab' && el) {
        // The expiry banner sits outside the page that is held inert and above the scrim: its controls are part of the ring, as in Modal.
        const list = [...expiryControls(), ...el.querySelectorAll<HTMLElement>(FOCUSABLE)];
        const first = list[0];
        const last = list[list.length - 1];
        if (!first || !last) return;
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      releaseInert();
      unlockScroll();
    };
  }, []);
  return createPortal(
    <>
      <div className="scrim p2-drawer-scrim" data-testid="menu-scrim" onClick={() => onClose(true)} />
      <div
        ref={box} id={DRAWER_ID} className="p2-drawer" role="dialog" aria-modal="true" aria-label={tp('side.title')} tabIndex={-1} data-testid="menu-drawer"
        onKeyDown={(e) => walkItems(box.current, e)}
      >
        <div className="p2-drawer-head">
          <button type="button" className="icon-btn" data-autofocus aria-label={tp('side.close')} onClick={() => onClose(true)} data-testid="menu-close">
            <Icon name="close" size={22} />
          </button>
        </div>
        {children}
      </div>
    </>,
    document.body,
  );
}
