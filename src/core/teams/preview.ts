import type { TacticContent, TacticPreview } from '@/core/ports';

/** The compact first-position preview of a list card (docs/08 15.5), derived from the stored content; nothing new is stored. Server and client share it. */
export const previewOf = (c: TacticContent): TacticPreview => ({ courtType: c.courtType, sideColors: c.sideColors, pieces: c.pieces, initial: c.initial });
