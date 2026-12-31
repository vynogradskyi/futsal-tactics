import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { config } from '@/core/config';
import { closeSettings, openSettings, setSettingsPeek, setSettingsScope, settingsPanel } from '@/features/shell/settingsBridge';

/** STORY-153: the numbers of the short Settings sheet (N6), the CSS that cannot read config, and the peek flag of the bridge. Synthetic data only. */
const css = readFileSync('src/styles.css', 'utf8');

describe('the sheet numbers (design-rules N6, PD-37)', () => {
  it('are the agreed config values', () => {
    expect(config.layout.settingsSheetMaxVh).toBe(45);
    expect(config.layout.settingsSheetMaxVhLow).toBe(40);
    expect(config.layout.settingsSheetPeek).toBe(56);
    expect(config.layout.settingsSheetLowHeight).toBe(600);
  });
  it('the low-height cap is below the normal one and the peek is a 44 px target plus a margin', () => {
    expect(config.layout.settingsSheetMaxVhLow).toBeLessThan(config.layout.settingsSheetMaxVh);
    expect(config.layout.settingsSheetPeek).toBeGreaterThanOrEqual(44);
  });
  it('the sheet rules sit under the portrait media query of styles.css, and the low-height block inside it', () => {
    const open = `@media (max-width: ${config.layout.menuMinWidth - 1}px) and (orientation: portrait) {`;
    const start = css.indexOf(open);
    expect(start).toBeGreaterThan(-1);
    // the block of that media query, by brace counting
    let depth = 0;
    let end = -1;
    for (let i = start + open.length - 1; i < css.length; i += 1) {
      if (css[i] === '{') depth += 1;
      if (css[i] === '}' && --depth === 0) { end = i; break; }
    }
    const block = css.slice(start, end);
    expect(block).toContain(".settings-panel[data-sheet='peek']");
    expect(block).toContain('.settings-collapse');
    expect(block).toContain(`@media (max-height: ${config.layout.settingsSheetLowHeight}px)`);
    // and nowhere outside it
    const outside = css.slice(0, start) + css.slice(end);
    expect(outside).not.toContain(".settings-panel[data-sheet='peek']");
    expect(outside).not.toContain('.settings-collapse');
    expect(outside).not.toContain(`max-height: ${config.layout.settingsSheetLowHeight}px`);
  });
});

describe('the peek flag of the bridge', () => {
  it('is false at every opening, set only while open, and cleared at close and when the page changes', () => {
    setSettingsScope('board', '/');
    setSettingsPeek(true);
    expect(settingsPanel.get().peek).toBe(false); // closed: ignored
    openSettings(() => null);
    expect(settingsPanel.get().peek).toBe(false);
    setSettingsPeek(true);
    expect(settingsPanel.get().peek).toBe(true);
    closeSettings();
    expect(settingsPanel.get().peek).toBe(false);
    openSettings(() => null);
    expect(settingsPanel.get().peek).toBe(false); // every opening starts expanded
    setSettingsPeek(true);
    setSettingsScope('library', '/tactics');
    expect(settingsPanel.get()).toMatchObject({ open: false, peek: false });
  });

  it('peek survives a change of address inside the same scope (the board and /login) and is cleared when the page changes', () => {
    setSettingsScope('board', '/');
    openSettings(() => null);
    setSettingsPeek(true);
    setSettingsScope('board', '/login');
    expect(settingsPanel.get()).toMatchObject({ open: true, peek: true });
    setSettingsScope('board', '/');
    expect(settingsPanel.get()).toMatchObject({ open: true, peek: true });
    setSettingsScope('library', '/tactics');
    expect(settingsPanel.get()).toMatchObject({ open: false, peek: false });
  });
});
