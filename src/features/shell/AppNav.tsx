import { navItems, type Access, type NavId } from '@/core/nav';
import { t } from '@/i18n';

const LABEL = {
  board: 'nav.board', myTactics: 'nav.myTactics', team: 'nav.team', admin: 'nav.admin', profile: 'nav.profile',
} as const satisfies Record<NavId, string>;

/**
 * The main navigation of the shell (STORY-101). Phase 1 has one destination, the board, so it is a current-page marker, not a link (a
 * link to the page you are on would reload it). It is a landmark with a name so assistive technology can find it; it is shown as text from
 * 600 px and is read-only text below. Destinations that need a login are not rendered for a guest at all.
 */
export function AppNav({ access }: { readonly access: Access }) {
  return (
    <nav className="app-nav" aria-label={t('nav.label')} data-testid="app-nav">
      <ul>
        {navItems(access).map((id) => (
          <li key={id}>
            <span aria-current={id === 'board' ? 'page' : undefined} data-nav={id}>{t(LABEL[id])}</span>
          </li>
        ))}
      </ul>
    </nav>
  );
}
