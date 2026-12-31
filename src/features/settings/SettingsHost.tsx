import { createPortal } from 'react-dom';
import { closeSettings, useBoardSettings, useSettingsPanel } from '../shell/settingsBridge';
import { SettingsPanel } from './SettingsPanel';

/**
 * The one Settings panel of the app (STORY-151): drawn at shell level, outside `#root`, so the page behind it (the board, a library page, a team page)
 * is inert while it is open and nothing of it is rebuilt. Guest code (the gear opens it with no account code at all). The groups follow the page.
 */
export function SettingsHost() {
  const panel = useSettingsPanel();
  const board = useBoardSettings();
  if (!panel.open) return null;
  return createPortal(<SettingsPanel page={panel.page} board={board} onClose={() => closeSettings()} />, document.body);
}
