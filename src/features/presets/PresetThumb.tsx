import { memo, useMemo } from 'react';
import { config } from '@/core/config';
import type { LookColors } from '@/core/palette';
import { presetLayout, type Preset } from '@/core/presets';
import type { ThemeKey } from '@/core/types';
import { createViewport } from '@/core/viewport';
import { t } from '@/i18n';
import { buildCourt, buildPieces } from '@/render/scene/buildScene';
import { CourtSvg, PieceBody, pieceTransform } from '@/render/svg/SceneSvg';
import { THEMES } from '@/render/tokens';

/**
 * A preset drawn with the board's own court and piece renderer in the viewer's theme, so the card looks like what
 * will appear (DS 8.17). Drawn at phone-board size and scaled down by the card. Decorative: the card carries the name.
 */
export const PresetThumb = memo(function PresetThumb({ preset, mirrored, theme, colors }: { preset: Preset; mirrored: boolean; theme: ThemeKey; colors: LookColors }) {
  const { thumbWidth, thumbFullHeight, thumbHalfHeight } = config.presets;
  const vp = useMemo(
    () => createViewport({ view: preset.view, areaWidth: thumbWidth, areaHeight: preset.view === 'full' ? thumbFullHeight : thumbHalfHeight }),
    [preset.view, thumbWidth, thumbFullHeight, thumbHalfHeight],
  );
  const court = useMemo(() => buildCourt(vp, theme), [vp, theme]);
  const pieces = useMemo(
    () => buildPieces({ viewport: vp, theme, layout: presetLayout(preset, mirrored), colors, gkBadge: t('piece.badge.gk') }),
    [vp, theme, preset, mirrored, colors],
  );
  return (
    <svg className="preset-thumb" viewBox={`0 0 ${vp.width} ${vp.height}`} aria-hidden="true" focusable="false">
      <rect width={vp.width} height={vp.height} fill={THEMES[theme].margin} />
      <CourtSvg items={court} />
      {pieces.map((n) => (
        <g key={n.id} transform={pieceTransform(n)}>
          <PieceBody items={n.items} />
        </g>
      ))}
    </svg>
  );
});
