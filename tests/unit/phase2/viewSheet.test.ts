import { afterEach, describe, expect, it } from 'vitest';
import { viewSheet } from '@/phase2/menu/viewSheet';

describe('the sheet of views store (STORY-152, review item 1)', () => {
  afterEach(() => viewSheet.setReady(false));
  it('refuses a press while the host cannot show the sheet, and does not keep it for later', () => {
    viewSheet.open('drawer');
    expect(viewSheet.get().open).toBe(false);
    viewSheet.setReady(true); // the list arrives afterwards: nothing pops up
    expect(viewSheet.get().open).toBe(false);
  });
  it('opens when ready, and drops an open sheet when the host stops being ready', () => {
    viewSheet.setReady(true);
    viewSheet.open('panel');
    expect(viewSheet.get()).toMatchObject({ open: true, from: 'panel' });
    viewSheet.setReady(false);
    expect(viewSheet.get().open).toBe(false);
    viewSheet.setReady(true);
    expect(viewSheet.get().open).toBe(false);
  });
});
