import { useEffect, useRef, type ReactNode } from 'react';
import { Link } from 'wouter';
import { useOnline } from '@/features/shell/useOnline';
import { tp } from '@/i18n/phase2';
import { AccountMenu } from './AccountMenu';

/** The frame of a full page of the account code: a way back to the board, the heading (focused on arrival), the account control and a footer with the privacy link (STORY-079). */
export function PageFrame({ title, children, testId, wide, account = true, footer = true }: { readonly title: string; readonly children: ReactNode; readonly testId?: string; readonly wide?: boolean; readonly account?: boolean; readonly footer?: boolean }) {
  const heading = useRef<HTMLHeadingElement>(null);
  const online = useOnline();
  useEffect(() => heading.current?.focus(), []);
  return (
    <div className="p2-page" data-testid={testId}>
      <header className="p2-head">
        <Link href="/" className="btn p2-back" aria-label={tp('page.back')} data-testid="back-to-board">
          <span aria-hidden="true">←</span>
          <span className="p2-back-text" aria-hidden="true">{tp('page.back')}</span>
        </Link>
        <h1 ref={heading} tabIndex={-1} title={title}>{title}</h1>
        {account ? <AccountMenu flush={() => undefined} /> : null}
      </header>
      {online ? null : <p className="p2-offline" role="status" data-testid="page-offline">{tp('page.offline')}</p>}
      <main className={wide ? 'p2-main wide' : 'p2-main'}>{children}</main>
      {footer ? (
        <footer className="p2-foot">
          <Link href="/privacy" className="p2-link" data-testid="privacy-footer">{tp('privacy.ui.link')}</Link>
        </footer>
      ) : null}
    </div>
  );
}
