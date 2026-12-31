import { useLocation } from 'wouter';
import { sessionPendingStore } from '@/adapters/pendingStore';
import { tp } from '@/i18n/phase2';
import { useAccount } from '../session';

/**
 * The account control of the top bar: the Log in button for a guest. For a signed-in person the navigation is the side menu (STORY-150, `menu/`) and
 * this draws nothing (STORY-152: the view control is in the menu, the context line under the title, the sheet is the shell's `ViewHost`).
 */
export function AccountMenu({ flush }: { readonly flush: () => void }) {
  const { state } = useAccount();
  const [, navigate] = useLocation();
  if (state.status === 'in') return null;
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
