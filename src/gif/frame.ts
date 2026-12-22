import { config } from '@/core/config';
import type { LookColors } from '@/core/palette';
import type { Step } from '@/core/recording';
import { positionsAt, stepIndexAt } from '@/core/timeline';
import type { LabelMode, Layout, PieceInfo, ThemeKey, ViewKind } from '@/core/types';
import { createViewport } from '@/core/viewport';
import { paintScene, type Ctx2D } from '@/render/canvas/paintScene';
import { buildScene } from '@/render/scene/buildScene';
import { drawnLayout } from '@/render/scene/possession';
import { GIF_FONT_STACK, THEMES, TOKENS } from '@/render/tokens';

/** Everything a GIF frame depends on. Plain data: it crosses into the Worker by structured clone. */
export interface GifJob {
  readonly view: ViewKind;
  readonly theme: ThemeKey;
  readonly initial: Layout;
  readonly steps: readonly Step[];
  /** Side and goalkeeper colours as on the board; the ball is derived from them. */
  readonly colors?: LookColors;
  /** Numbers, names and goalkeepers as on the board, and what to show on the pieces. */
  readonly pieces?: readonly PieceInfo[];
  readonly labels?: LabelMode;
  /** Text of the goalkeeper badge (from the catalogue). */
  readonly gkBadge: string;
}

export const frameHeight = (): number => config.gif.courtHeight + config.gif.captionHeight;

/** Caption `i/n Title`; no title means an empty strip for that step (AC-S035-6). The description is never drawn. */
export function captionFor(steps: readonly Step[], t: number): string {
  const i = stepIndexAt(t, steps.length);
  const title = i >= 0 ? steps[i]!.title : '';
  return title === '' ? '' : `${i + 1}/${steps.length} ${title}`;
}

function fit(ctx: Ctx2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  const chars = Array.from(text);
  while (chars.length > 1 && ctx.measureText(`${chars.join('')}\u2026`).width > maxWidth) chars.pop();
  return `${chars.join('')}\u2026`;
}

/** One frame: the court area (the same scene as the board) plus the caption strip. */
export function renderFrame(ctx: Ctx2D, job: GifJob, t: number): void {
  const { width, courtHeight, captionHeight, captionPad, captionFontPx, creditFontPx } = config.gif;
  const theme = THEMES[job.theme];
  const vp = createViewport({ view: job.view, areaWidth: width, areaHeight: courtHeight });
  const scene = buildScene({
    viewport: vp, theme: job.theme, layout: positionsAt(job.initial, job.steps, t, (l) => drawnLayout(vp, l, job.pieces)), gkBadge: job.gkBadge,
    ...(job.colors ? { colors: job.colors } : {}),
    ...(job.pieces ? { pieces: job.pieces } : {}), ...(job.labels ? { labels: job.labels } : {}),
  });
  // Court area: the margin colour fills the 640 x 320 box, the scene is centred in it.
  ctx.fillStyle = theme.margin;
  ctx.fillRect(0, 0, width, courtHeight);
  paintScene(ctx, scene, Math.floor((width - vp.width) / 2), Math.floor((courtHeight - vp.height) / 2));

  // Caption strip.
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, courtHeight, width, captionHeight);
  ctx.fillStyle = TOKENS.ink;
  ctx.fillRect(0, courtHeight, width, config.gif.captionRuleHeight);
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  const caption = captionFor(job.steps, t);
  if (caption !== '') {
    ctx.font = `700 ${captionFontPx}px ${GIF_FONT_STACK}`;
    ctx.fillStyle = TOKENS.ink;
    ctx.fillText(fit(ctx, caption, width - captionPad * 2), captionPad, courtHeight + config.gif.captionBaseline);
  }
  ctx.font = `500 ${creditFontPx}px ${GIF_FONT_STACK}`;
  ctx.fillStyle = TOKENS.inkMuted;
  ctx.textAlign = 'right';
  ctx.fillText(config.gif.credit, width - captionPad, courtHeight + captionHeight - config.gif.creditBottomOffset);
}
