import { t } from '@/i18n';
import { useOnline } from './useOnline';

/** A small chip in the top bar while the browser is offline: the board works, nothing needs saying more (DS 9.2). */
export function OfflineChip() {
  const online = useOnline();
  return (
    <span className="chip offline" role="status" data-testid="offline-chip" hidden={online}>
      {online ? '' : t('state.offline')}
    </span>
  );
}
