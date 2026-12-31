import { useSyncExternalStore } from 'react';
import { config } from '@/core/config';
import { menuStore } from '@/adapters/menuStore';
import { useMediaQuery } from '@/features/board/useMediaQuery';
import { useBoardMenu } from '@/features/shell/menuBridge';

const { menuMinWidth, menuOpenMinWidth, railOpenMinWidth } = config.layout;

export interface MenuLayout {
  /** From `menuMinWidth`: a persistent panel beside the content; below it a drawer. */
  readonly wide: boolean;
  /** The panel is expanded (232 px); false is the icon strip. Only meaningful when `wide`. */
  readonly expanded: boolean;
  /** The person's own choice (or the width's default), before the board has its say. */
  readonly choice: boolean;
  /** A recording below `menuOpenMinWidth` keeps the strip (AC 8); the control cannot expand it meanwhile. */
  readonly recordingForced: boolean;
  /** The Positions rail is open below `railOpenMinWidth`: the strip stays beside it (design-rules N4). */
  readonly railForced: boolean;
}

/**
 * Whether the panel is expanded. The stored choice (a boolean, per device) wins over the width's default (expanded from `menuOpenMinWidth`); the board
 * can override it for a moment, never rewrite it: during a recording below `menuOpenMinWidth` (AC 8) and while the Positions rail is open below
 * `railOpenMinWidth` (N4) the strip is shown, and the choice is back when that ends.
 */
export function useMenuLayout(): MenuLayout {
  const wide = useMediaQuery(`(min-width: ${menuMinWidth}px)`);
  const openByDefault = useMediaQuery(`(min-width: ${menuOpenMinWidth}px)`);
  const roomForRail = useMediaQuery(`(min-width: ${railOpenMinWidth}px)`);
  const stored = useSyncExternalStore(menuStore.subscribe, () => menuStore.read(), () => null);
  const board = useBoardMenu();
  const choice = stored ?? openByDefault;
  const recordingForced = board.recording && !openByDefault;
  const railForced = board.railOpen && !roomForRail;
  return { wide, expanded: choice && !recordingForced && !railForced, choice, recordingForced, railForced };
}
