import type { Item, PieceNode, Scene } from '../scene/types';
import { FONT_STACK } from '../tokens';

/** Either a page canvas or an OffscreenCanvas in a Worker. */
export type Ctx2D = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

function applyStyle(ctx: Ctx2D, it: { fill?: string; stroke?: string; width?: number; dash?: readonly number[]; opacity?: number }): void {
  ctx.globalAlpha = it.opacity ?? 1;
  if (it.fill !== undefined) {
    ctx.fillStyle = it.fill;
    ctx.fill();
  }
  if (it.stroke !== undefined) {
    ctx.strokeStyle = it.stroke;
    ctx.lineWidth = it.width ?? 1;
    ctx.setLineDash(it.dash ? [...it.dash] : []);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.stroke();
  }
}

/** The same display list as the SVG painter, drawn with Canvas2D (thumbnails and GIF frames). */
export function paintItems(ctx: Ctx2D, items: readonly Item[]): void {
  for (const it of items) {
    ctx.save();
    ctx.beginPath();
    switch (it.t) {
      case 'rect': {
        const r = 3; // same corner radius as the SVG painter; roundRect is not in Safari 15
        ctx.moveTo(it.x + r, it.y);
        ctx.arcTo(it.x + it.w, it.y, it.x + it.w, it.y + it.h, r);
        ctx.arcTo(it.x + it.w, it.y + it.h, it.x, it.y + it.h, r);
        ctx.arcTo(it.x, it.y + it.h, it.x, it.y, r);
        ctx.arcTo(it.x, it.y, it.x + it.w, it.y, r);
        ctx.closePath();
        applyStyle(ctx, it);
        break;
      }
      case 'circle':
        ctx.arc(it.cx, it.cy, it.r, 0, Math.PI * 2);
        applyStyle(ctx, it);
        break;
      case 'poly': {
        for (let i = 0; i < it.pts.length; i += 2) {
          if (i === 0) ctx.moveTo(it.pts[0]!, it.pts[1]!);
          else ctx.lineTo(it.pts[i]!, it.pts[i + 1]!);
        }
        if (it.closed) ctx.closePath();
        applyStyle(ctx, it);
        break;
      }
      case 'text':
        ctx.globalAlpha = 1;
        ctx.fillStyle = it.fill;
        ctx.font = `${it.weight} ${it.size}px ${FONT_STACK}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        if (it.maxWidth !== undefined) ctx.fillText(it.text, it.x, it.y, it.maxWidth);
        else ctx.fillText(it.text, it.x, it.y);
        break;
    }
    ctx.restore();
  }
}

function paintPiece(ctx: Ctx2D, p: PieceNode): void {
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.scale(p.scale, p.scale);
  paintItems(ctx, p.items);
  ctx.restore();
}

/** Paint a scene with its top-left corner at (ox, oy). */
export function paintScene(ctx: Ctx2D, scene: Scene, ox = 0, oy = 0): void {
  ctx.save();
  ctx.translate(ox, oy);
  ctx.fillStyle = scene.background;
  ctx.fillRect(0, 0, scene.width, scene.height);
  paintItems(ctx, scene.court);
  for (const p of scene.pieces) paintPiece(ctx, p);
  ctx.restore();
}
