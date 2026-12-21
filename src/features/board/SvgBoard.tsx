import { useCallback, useEffect, useMemo, useRef, type KeyboardEvent, type PointerEvent } from 'react';
import { config } from '@/core/config';
import { classifyDrag, type PointerKind } from '@/core/gesture';
import { boundsOf, pieceInfo } from '@/core/pieces';
import type { Layout, PieceId, Point, ThemeKey } from '@/core/types';
import type { Viewport } from '@/core/viewport';
import { t } from '@/i18n';
import { buildScene } from '@/render/scene/buildScene';
import { CourtSvg, PieceBody, pieceTransform } from '@/render/svg/SceneSvg';

export interface SvgBoardProps {
  readonly viewport: Viewport;
  readonly theme: ThemeKey;
  readonly layout: Layout;
  readonly order: readonly PieceId[];
  readonly selected: PieceId | null;
  readonly onSelect: (id: PieceId | null) => void;
  /** A drag that counts as a move; `to` is a float court position, the caller commits (rounds) it. */
  readonly onMove: (id: PieceId, to: Point) => void;
  readonly disabled?: boolean;
  readonly sideColors?: { readonly s1?: string; readonly s2?: string };
}

interface DragState {
  readonly id: PieceId;
  readonly pointerId: number;
  readonly kind: PointerKind;
  readonly startX: number;
  readonly startY: number;
  /** Pointer minus piece centre at the start, screen px. */
  readonly offX: number;
  readonly offY: number;
  readonly el: SVGGElement;
  readonly home: string;
  readonly scale: number;
  last: Point;
  /** Pointer distance from the start, px. */
  dist: number;
  moved: boolean;
}

const kindOf = (e: PointerEvent): PointerKind => (e.pointerType === 'touch' ? 'touch' : e.pointerType === 'pen' ? 'pen' : 'mouse');
const prefersReducedMotion = (): boolean =>
  typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function SvgBoard(p: SvgBoardProps) {
  const { viewport: vp } = p;
  const svgRef = useRef<SVGSVGElement>(null);
  const drag = useRef<DragState | null>(null);

  const scene = useMemo(
    () =>
      buildScene({
        viewport: vp, theme: p.theme, layout: p.layout, order: p.order, selected: p.selected,
        ...(p.sideColors?.s1 ? { side1Color: p.sideColors.s1 } : {}),
        ...(p.sideColors?.s2 ? { side2Color: p.sideColors.s2 } : {}),
      }),
    [vp, p.theme, p.layout, p.order, p.selected, p.sideColors],
  );
  // The court layer only depends on viewport and theme, so dragging never re-renders it.
  const courtScene = useMemo(
    () => buildScene({ viewport: vp, theme: p.theme, layout: p.layout, order: p.order }).court,
    // eslint-disable-next-line react-hooks/exhaustive-deps -- layout does not change the court items
    [vp, p.theme],
  );

  const finish = useCallback(
    (cancelled: boolean) => {
      const d = drag.current;
      if (!d) return;
      drag.current = null;
      try {
        d.el.releasePointerCapture(d.pointerId);
      } catch {
        /* already released */
      }
      const home = d.home;
      const outcome = classifyDrag({ pointer: d.kind, distance: d.dist, moveThreshold: vp.moveThreshold(), cancelled });
      if (outcome.kind === 'move') {
        p.onMove(d.id, d.last);
        return;
      }
      // Not a move: the piece returns to where it started, in every mode (STORY-003).
      if (!prefersReducedMotion() && d.moved) {
        d.el.style.transition = `transform ${config.drag.returnMs}ms ease-out`;
        window.setTimeout(() => {
          d.el.style.transition = '';
        }, config.drag.returnMs);
      }
      d.el.style.transform = home;
      if (outcome.kind === 'tap') p.onSelect(p.selected === d.id ? null : d.id);
    },
    [vp, p],
  );

  // Cancel on Esc, blur, rotation/resize (viewport change), unmount.
  useEffect(() => {
    const cancel = () => finish(true);
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') cancel();
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('blur', cancel);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('blur', cancel);
      cancel();
    };
  }, [finish]);

  const onDown = (e: PointerEvent<SVGGElement>, id: PieceId) => {
    if (p.disabled) return;
    if (drag.current) {
      // A second pointer (multi-touch) cancels the drag and never makes a piece jump.
      finish(true);
      return;
    }
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const c = p.layout[id];
    const centre = vp.toScreen(c);
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;
    const el = e.currentTarget;
    el.setPointerCapture(e.pointerId);
    drag.current = {
      id, pointerId: e.pointerId, kind: kindOf(e), startX: e.clientX, startY: e.clientY,
      offX: px - centre.x, offY: py - centre.y, el, home: el.style.transform || '', scale: scaleOf(vp, c, el), last: { ...c }, dist: 0, moved: false,
    };
  };

  const onMovePtr = (e: PointerEvent<SVGGElement>) => {
    const d = drag.current;
    if (!d || e.pointerId !== d.pointerId || !svgRef.current) return;
    const rect = svgRef.current.getBoundingClientRect();
    const sx = e.clientX - rect.left - d.offX;
    const sy = e.clientY - rect.top - d.offY;
    d.dist = Math.hypot(e.clientX - d.startX, e.clientY - d.startY);
    if (!d.moved) {
      if (d.dist < (d.kind === 'touch' ? config.drag.startThresholdTouch : config.drag.startThresholdMouse)) return;
      d.moved = true;
    }
    // Follow the pointer inside the court plus margin; at the edge the piece slides, it does not snap back.
    const b = boundsOf(vp.view);
    const raw = vp.toCourt(sx, sy);
    const clamped = { x: Math.min(b.xMax, Math.max(b.xMin, raw.x)), y: Math.min(b.yMax, Math.max(b.yMin, raw.y)) };
    d.last = clamped;
    const s = vp.toScreen(clamped);
    d.el.style.transform = `translate(${s.x}px, ${s.y}px) scale(${d.scale * 1.12})`;
  };

  const onUp = (e: PointerEvent<SVGGElement>) => {
    const d = drag.current;
    if (d && e.pointerId === d.pointerId) {
      d.dist = Math.hypot(e.clientX - d.startX, e.clientY - d.startY);
      finish(false);
    }
  };

  const onKeyDown = (e: KeyboardEvent<SVGGElement>, id: PieceId) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      p.onSelect(p.selected === id ? null : id);
    }
  };

  return (
    <svg
      ref={svgRef}
      className="board-svg"
      width={scene.width}
      height={scene.height}
      viewBox={`0 0 ${scene.width} ${scene.height}`}
      role="group"
      aria-label={t('board.label', { view: vp.view })}
      data-testid="board"
      data-view={vp.view}
      onPointerDown={(e) => {
        if (e.target === e.currentTarget || (e.target as Element).closest('[data-piece]') === null) p.onSelect(null);
      }}
    >
      <rect width={scene.width} height={scene.height} fill={scene.background} />
      <CourtSvg items={courtScene} />
      {scene.pieces.map((node) => {
        const info = pieceInfo(node.id);
        const label =
          info.kind === 'ball'
            ? t('piece.ball')
            : t(info.gk ? 'piece.goalkeeper' : 'piece.player', { side: info.side ?? 1, number: info.number });
        return (
          <g
            key={node.id}
            className="piece"
            data-piece={node.id}
            role="button"
            tabIndex={p.disabled ? -1 : 0}
            aria-label={label}
            aria-pressed={node.selected}
            style={{ transform: transformCss(node) }}
            onPointerDown={(e) => onDown(e, node.id)}
            onPointerMove={onMovePtr}
            onPointerUp={onUp}
            onPointerCancel={() => finish(true)}
            onLostPointerCapture={() => undefined}
            onKeyDown={(e) => onKeyDown(e, node.id)}
          >
            <circle r={Math.max(node.hitRadius / node.scale, 0)} fill="transparent" />
            <circle className="focus-ring" r={node.hitRadius / node.scale - 4} fill="none" stroke="#fff" strokeWidth={5} />
            <circle className="focus-ring" r={node.hitRadius / node.scale - 4} fill="none" stroke="#1456c8" strokeWidth={2.5} />
            <PieceBody items={node.items} />
          </g>
        );
      })}
    </svg>
  );
}

function transformCss(n: { x: number; y: number; scale: number }): string {
  return pieceTransform(n).replace(/translate\(([^ ]+) ([^)]+)\)/, 'translate($1px, $2px)');
}

/** The design-space scale a piece is currently drawn at (from its own transform). */
function scaleOf(_vp: Viewport, _c: Point, el: SVGGElement): number {
  const m = /scale\(([-\d.]+)\)/.exec(el.style.transform);
  return Number(m?.[1] ?? 1);
}
