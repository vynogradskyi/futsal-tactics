import type { ComponentProps } from 'react';
import { describe, expect, it } from 'vitest';
import type { ConfirmDialog } from '@/phase2/ui/ConfirmDialog';

type P = ComponentProps<typeof ConfirmDialog>;
const base = { title: 't', testId: 'x', onClose: () => undefined, onConfirm: async () => null };

/** STORY-156 review: form mode has no bottom row, so a label or `danger` passed with it is a type error (checked by `npm run typecheck`, which includes the tests). */
describe('ConfirmDialog props', () => {
  it('a confirmation needs its label; form mode takes none of the bottom-row props', () => {
    const confirmation: P = { ...base, confirmLabel: 'Delete', danger: true, cancelLabel: 'Keep' };
    const form: P = { ...base, form: true };
    // @ts-expect-error form mode ignores the confirm label
    const bad1: P = { ...base, form: true, confirmLabel: 'Save' };
    // @ts-expect-error form mode ignores danger
    const bad2: P = { ...base, form: true, danger: true };
    // @ts-expect-error form mode ignores the cancel label
    const bad3: P = { ...base, form: true, cancelLabel: 'Back' };
    // @ts-expect-error a confirmation without a label
    const bad4: P = { ...base };
    expect([confirmation, form, bad1, bad2, bad3, bad4]).toHaveLength(6);
  });
});
