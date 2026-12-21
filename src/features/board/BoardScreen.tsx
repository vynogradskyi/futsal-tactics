import { useCallback, useMemo, useRef, useState } from 'react';
import { commitMove, currentLayout, initialBoard } from '@/core/board';
import type { PieceId, Point, ThemeKey } from '@/core/types';
import { createViewport } from '@/core/viewport';
import { localSettingsStore } from '@/adapters/settingsStore';
import { t } from '@/i18n';
import { THEMES, themeCssVars } from '@/render/tokens';
import { SettingsPanel } from '../settings/SettingsPanel';
import { SvgBoard } from './SvgBoard';
import { useElementSize } from './useElementSize';

const FRAME_PAD = 8;
const FRAME_BORDER = 1;
const AREA_PAD = 6; // keep in sync with .board-area padding in styles.css
const settingsStore = localSettingsStore();

export function BoardScreen() {
  const [board, setBoard] = useState(initialBoard);
  const [selected, setSelected] = useState<PieceId | null>(null);
  const [theme, setThemeState] = useState<ThemeKey>(() => settingsStore.load().theme);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const areaRef = useRef<HTMLDivElement>(null);
  const size = useElementSize(areaRef);

  const inner = FRAME_PAD * 2 + FRAME_BORDER * 2 + AREA_PAD * 2;
  const viewport = useMemo(
    () => createViewport({ view: board.view, areaWidth: Math.max(0, size.width - inner), areaHeight: Math.max(0, size.height - inner) }),
    [board.view, size.width, size.height, inner],
  );

  const onMove = useCallback((id: PieceId, to: Point) => setBoard((b) => commitMove(b, id, to)), []);
  const setTheme = (k: ThemeKey) => {
    setThemeState(k);
    settingsStore.save({ theme: k });
  };

  const th = THEMES[theme];
  const style = themeCssVars(th) as React.CSSProperties;
  const ready = size.width > inner && size.height > inner;

  return (
    <div className="app" style={style} data-theme={theme}>
      <header className="topbar">
        <h1>{t('app.title')}</h1>
        <button type="button" className="icon-btn" aria-label={t('settings.open')} onClick={() => setSettingsOpen(true)} data-testid="open-settings">
          <span aria-hidden="true">⚙</span>
        </button>
      </header>
      <main className="board-area" ref={areaRef}>
        {ready ? (
          <div className="frame" style={{ padding: FRAME_PAD }}>
            <SvgBoard
              viewport={viewport} theme={theme} layout={currentLayout(board)} order={board.order}
              selected={selected} onSelect={setSelected} onMove={onMove} disabled={settingsOpen}
            />
          </div>
        ) : null}
      </main>
      {settingsOpen ? <SettingsPanel theme={theme} onTheme={setTheme} onClose={() => setSettingsOpen(false)} /> : null}
    </div>
  );
}
