import type { TacticVisibility } from '@/core/ports';
import { tp } from '@/i18n/phase2';
import { Icon } from './Icon';

/** The visibility of a tactic as an icon and a word ("Draft", "Shared": the words of the library filter), never colour alone. */
export function VisibilityPill({ visibility, testId }: { readonly visibility: TacticVisibility; readonly testId: string }) {
  return (
    <span className="p2-badge p2-vis" data-testid={testId}>
      <Icon name={visibility === 'private' ? 'draft' : 'shared'} size={14} />
      {tp(visibility === 'private' ? 'lib.vis.private' : 'lib.vis.team')}
    </span>
  );
}
