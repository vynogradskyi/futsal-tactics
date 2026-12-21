import { deriveBall, type LookColors } from '@/core/palette';
import { pieceInfo } from '@/core/pieces';
import type { ThemeKey } from '@/core/types';
import { t, type MessageKey } from '@/i18n';
import { pieceItems } from '@/render/scene/pieces';
import { PieceBody } from '@/render/svg/SceneSvg';
import { THEME_KEYS, THEMES } from '@/render/tokens';

const STRIP_IDS = ['s1-1', 's2-1', 'ball', 's1-gk', 's2-gk'] as const;
const SCALE = 0.62;
const CELL = 38;

/**
 * "Ball check" (DS 2.5, 8.13): Side 1, Side 2, the ball and both goalkeepers on a Wood, a White and a Blue board, drawn
 * with the real piece renderer, so the derived ball colour can be judged on every surface at once. Read-only.
 */
export function BallCheck({ colors }: { colors: LookColors }) {
  const ball = deriveBall(colors).hex;
  return (
    <div className="ball-check" data-testid="ball-check">
      {THEME_KEYS.map((k: ThemeKey) => {
        const theme = THEMES[k];
        const fills = { side1: colors.side1, side2: colors.side2, gk: colors.gk ?? theme.gk, ball };
        return (
          <svg
            key={k} role="img" aria-label={t('settings.ballCheck.row', { theme: t(`theme.${k}` as MessageKey) })} data-ball-check={k}
            width={CELL * STRIP_IDS.length} height={CELL} viewBox={`0 0 ${CELL * STRIP_IDS.length} ${CELL}`}
          >
            <rect width={CELL * STRIP_IDS.length} height={CELL} rx={6} fill={theme.court} />
            {STRIP_IDS.map((id, i) => (
              <g key={id} transform={`translate(${CELL * i + CELL / 2} ${CELL / 2}) scale(${SCALE})`}>
                <PieceBody items={pieceItems(pieceInfo(id), fills, false, t('piece.badge.gk'))} />
              </g>
            ))}
          </svg>
        );
      })}
    </div>
  );
}
