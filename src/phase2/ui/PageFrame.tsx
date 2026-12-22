import { useEffect, useRef, type ReactNode } from 'react';
import { Link } from 'wouter';
import { useOnline } from '@/features/shell/useOnline';
import { tp } from '@/i18n/phase2';
import { AccountMenu } from './AccountMenu';

/** The frame of a full page of the account code: a way back to the board, the heading (focused on arrival) and the account control. */
export function PageFrame({ title, children, testId, wide }: { readonly title: string; readonly children: ReactNode; readonly testId?: string; readonly wide?: boolean }) {
  const heading = useRef<HTMLHeadingElement>(null);
  const online = useOnline();
  useEffect(() => heading.current?.focus(), []);
  return (
    <div className="p2-page" data-testid={testId}>
      <header className="p2-head">
        <Link href="/" className="btn" data-testid="back-to-board">
          <span aria-hidden="true">←</span> {tp('page.back')}
        </Link>
        <h1 ref={heading} tabIndex={-1}>{title}</h1>
        <AccountMenu flush={() => undefined} />
      </header>
      {online ? null : <p className="p2-offline" role="status" data-testid="page-offline">{tp('page.offline')}</p>}
      <main className={wide ? 'p2-main wide' : 'p2-main'}>{children}</main>
    </div>
  );
}
