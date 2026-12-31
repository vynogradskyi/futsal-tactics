import { useEffect, useRef, type ReactNode, type RefObject } from 'react';
import { Link } from 'wouter';
import { useOnline } from '@/features/shell/useOnline';
import { tp } from '@/i18n/phase2';
import { MenuButton, SideMenu } from '../menu/SideMenu';
import { useMenuLayout } from '../menu/useMenuLayout';
import { ContextLine } from '../menu/ViewParts';
import { useAccount } from '../session';
import { AccountMenu } from './AccountMenu';

interface Props {
  readonly title: string;
  readonly children: ReactNode;
  readonly testId?: string;
  readonly wide?: boolean;
  /** False only where there is no session code at all (the stand-alone privacy page, which has no provider either) or while a guest must not be offered the header's Log in. */
  readonly account?: boolean;
  readonly footer?: boolean;
  /** False where a signed-in person has no side menu (the invitation page, STORY-150 AC 1). */
  readonly menu?: boolean;
}

/** The frame of a full page of the account code: a way back to the board, the heading (focused on arrival), the account control and a footer with the privacy link (STORY-079). A signed-in person also has the side menu (STORY-150). */
export function PageFrame({ account = true, menu = true, ...props }: Props) {
  return account && menu ? <MenuFrame {...props} /> : <Frame {...props} account={account} />;
}

function useHeading(): RefObject<HTMLHeadingElement> {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);
  return heading;
}

/**
 * The page title cell: the heading is the first line and, for a signed-in person with two or more views, the context line (his view) the second (STORY-152,
 * N2). The cell is there while the session is still loading too, so the heading is not rebuilt (and does not lose the focus it took on arrival) when it arrives.
 */
function Title({ heading, title }: { readonly heading: RefObject<HTMLHeadingElement>; readonly title: string }) {
  return (
    <div className="p2-title-cell">
      <h1 ref={heading} tabIndex={-1} title={title}>{title}</h1>
      <ContextLine />
    </div>
  );
}

function Back() {
  return (
    <Link href="/" className="btn p2-back" aria-label={tp('page.back')} data-testid="back-to-board">
      <span aria-hidden="true">←</span>
      <span className="p2-back-text" aria-hidden="true">{tp('page.back')}</span>
    </Link>
  );
}

function Offline() {
  const online = useOnline();
  return online ? null : <p className="p2-offline" role="status" data-testid="page-offline">{tp('page.offline')}</p>;
}

function Foot({ footer }: { readonly footer: boolean }) {
  return footer ? (
    <footer className="p2-foot">
      <Link href="/privacy" className="p2-link" data-testid="privacy-footer">{tp('privacy.ui.link')}</Link>
    </footer>
  ) : null;
}

function Frame({ title, children, testId, wide, account = true, footer = true }: Props) {
  const heading = useHeading();
  return (
    <div className="p2-page" data-testid={testId}>
      <header className="p2-head">
        <Back />
        {account ? <Title heading={heading} title={title} /> : <h1 ref={heading} tabIndex={-1} title={title}>{title}</h1>}
        {account ? <AccountMenu flush={() => undefined} /> : null}
      </header>
      <Offline />
      <main className={wide ? 'p2-main wide' : 'p2-main'}>{children}</main>
      <Foot footer={footer} />
    </div>
  );
}

/** A page with the side menu: the menu button first in the header (below `menuMinWidth`), the panel beside the page column (from it). A guest sees none of it. */
function MenuFrame({ title, children, testId, wide, footer = true }: Props) {
  const heading = useHeading();
  const { state } = useAccount();
  const layout = useMenuLayout();
  const signedIn = state.status === 'in';
  return (
    <div className="p2-page" data-testid={testId} data-panel={signedIn && layout.wide ? '' : undefined}>
      <header className="p2-head">
        {signedIn ? <MenuButton /> : null}
        <Back />
        <Title heading={heading} title={title} />
        <AccountMenu flush={() => undefined} />
      </header>
      <Offline />
      <div className="p2-body">
        {signedIn ? <SideMenu /> : null}
        <div className="p2-col">
          <main className={wide ? 'p2-main wide' : 'p2-main'}>{children}</main>
          <Foot footer={footer} />
        </div>
      </div>
    </div>
  );
}
