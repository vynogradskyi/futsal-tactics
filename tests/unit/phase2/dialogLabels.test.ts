import { describe, expect, it } from 'vitest';
import { config } from '@/core/config';
import { enPhase2 } from '@/i18n/en.phase2';
import { ruPhase2 } from '@/i18n/ru.phase2';
import { ukPhase2 } from '@/i18n/uk.phase2';

/** STORY-156 AC 19: the one word "Save" in the three form dialogs; the three long labels are gone; the frame numbers live in config. */
describe('form dialog labels and numbers', () => {
  const cats = { en: enPhase2, ru: ruPhase2, uk: ukPhase2 } as Record<string, Record<string, string>>;
  it('dialog.save is Save, Сохранить, Зберегти', () => {
    expect([cats['en']!['dialog.save'], cats['ru']!['dialog.save'], cats['uk']!['dialog.save']]).toEqual(['Save', 'Сохранить', 'Зберегти']);
  });
  for (const [lang, cat] of Object.entries(cats)) {
    it(`${lang}: edit.save, admin.rename.save and save.submit are removed`, () => {
      for (const key of ['edit.save', 'admin.rename.save', 'save.submit']) expect(key in cat, `${lang} ${key}`).toBe(false);
    });
  }
  it('the frame numbers are the designer\'s (N9): 16, 160, 56', () => {
    expect([config.layout.dialogMaxGap, config.layout.dialogBodyMin, config.layout.dialogHeaderMin]).toEqual([16, 160, 56]);
  });
});
