import { useEffect, useLayoutEffect, useMemo, useRef, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { config } from '@/core/config';
import { classifyDrag, grabOffset, startThreshold, type DragOutcome, type PointerKind } from '@/core/gesture';
import type { LookColors } from '@/core/palette';
import { boundsOf, PIECES } from '@/core/pieces';
import type { LabelMode, Layout, PieceId, PieceInfo, Point, Spot, ThemeKey } from '@/core/types';
import { keyboardStepPx, type Viewport } from '@/core/viewport';
import { t } from '@/i18n';
import { buildCourt, buildPieces } from '@/render/scene/buildScene';
import { drawnLayout, keyBall, playerRadius, snapBall } from '@/render/scene/possession';
import type { PieceNode } from '@/render/scene/types';
import { CourtSvg, PieceBody, pieceTransform } from '@/render/svg/SceneSvg';
import { THEMES, TOKENS } from '@/render/tokens';
import { pieceLabel } from './pieceLabel';
import { StepTrail, type Trail } from './StepTrail';

export interface SvgBoardProps {
  readonly viewport: Viewport;
  readonly theme: ThemeKey;
  readonly layout: Layout;
  /** Back to front; the caller puts the piece being dragged last. */
  readonly order: readonly PieceId[];
  readonly selected: PieceId | null;
  /** `key` when the selection came from the keyboard (Enter, Space or F2), so the editor can take focus. */
  readonly onSelect: (id: PieceId | null, via?: 'key') => void;
  /** Piece identities (numbers, names, goalkeepers) and what to show on them. */
  readonly pieces?: readonly PieceInfo[];
  readonly labels?: LabelMode;
  /** A drag that counts as a move; `to` is a float court position and the caller commits (rounds) it. */
  readonly onMove: (id: PieceId, to: Spot) => void;
  /** A drag past the start threshold but under the move threshold: the piece returned, nothing recorded. */
  readonly onTooShort?: () => void;
  /** The drag really began (past the start threshold) or ended: used to raise the piece. */
  readonly onDragStart?: (id: PieceId) => void;
  readonly onDragEnd?: () => void;
  /** An arrow-key move of the focused piece to a float court position; the caller commits (rounds) it (STORY-004). `at` is the key event time, ms. */
  readonly onKeyMove?: (id: PieceId, to: Spot, at: number) => void;
  readonly disabled?: boolean;
  readonly colors?: LookColors;
  /** The active step: its ghosts, dashed paths and arrows (STORY-032). */
  readonly trail?: Trail | null;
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
  readonly startCourt: Spot;
  readonly scale: number;
  readonly el: SVGGElement;
  last: Spot;
  /** Dragging the ball: who it is stuck to now. */
  holder: PieceId | null;
  /** Dragging the holder: the ball element that travels along. */
  readonly carried: SVGGElement | null;
  /** Pointer distance from the start, px. */
  dist: number;
  moved: boolean;
}

/** Arrow keys move along the SCREEN axes, so they follow the rotated and stretched views as the eye does. */
const ARROWS: Readonly<Record<string, { x: number; y: number }>> = {
  ArrowLeft: { x: -1, y: 0 }, ArrowRight: { x: 1, y: 0 }, ArrowUp: { x: 0, y: -1 }, ArrowDown: { x: 0, y: 1 },
};
const kindOf = (pointerType: string): PointerKind => (pointerType === 'touch' ? 'touch' : pointerType === 'pen' ? 'pen' : 'mouse');
const prefersReducedMotion = (): boolean =>
  typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const css = (n: { x: number; y: number }, scale: number): string => `translate(${n.x}px, ${n.y}px) scale(${scale})`;
const nodeCss = (n: PieceNode): string => pieceTransform(n).replace(/translate\(([^ ]+) ([^)]+)\)/, 'translate($1px, $2px)');

export function SvgBoard(p: SvgBoardProps) {
  const { viewport: vp } = p;
  const svgRef = useRef<SVGSVGElement>(null);
  const drag = useRef<DragState | null>(null);
  /** Pointers that are down, by id and type: the second finger cancels a drag, a palm resting while a Pencil draws is ignored. */
  const pointers = useRef(new Map<number, string>());
  const snapTimer = useRef(0);
  /** The ring around the player the dragged ball would stick to. */
  const candidate = useRef<SVGGElement>(null);
  /** A drop was handed to the parent: once it has rendered, every piece is put where the scene says (a refused move changes nothing, so React writes nothing). */
  const syncAfterDrop = useRef(false);
  // Handlers read the latest props through a ref, so they never act on stale closures.
  const props = useRef(p);
  props.current = p;

  const court = useMemo(() => buildCourt(vp, p.theme), [vp, p.theme]);
  const pieces = useMemo(
    () =>
      buildPieces({
        viewport: vp, theme: p.theme, layout: p.layout, order: p.order, selected: p.selected, gkBadge: t('piece.badge.gk'),
        ...(p.pieces ? { pieces: p.pieces } : {}), ...(p.labels ? { labels: p.labels } : {}),
        ...(p.colors ? { colors: p.colors } : {}),
      }),
    [vp, p.theme, p.layout, p.order, p.selected, p.colors, p.pieces, p.labels],
  );
  const nodes = useRef(pieces);
  nodes.current = pieces;

  // The recording can refuse a drop (the 100-step cap, the 11-action cap): the layout then stays as it was and React writes no style, so the piece
  // would be left where it was dropped and the board would show a state that was never recorded. After the render that follows a drop the
  // pieces are set to the scene (the same value React writes for an accepted move).
  useLayoutEffect(() => {
    if (!syncAfterDrop.current) return;
    syncAfterDrop.current = false;
    const svg = svgRef.current;
    if (!svg) return;
    for (const n of pieces) {
      if (drag.current?.id === n.id) continue;
      const el = svg.querySelector<SVGElement>(`[data-piece="${n.id}"]`);
      if (el) el.style.transform = nodeCss(n);
    }
  }, [pieces]);

  // Window-level listeners are installed per drag, so DOM reordering during a drag cannot lose the gesture.
  const listeners = useRef<{ move: (e: PointerEvent) => void; up: (e: PointerEvent) => void; cancel: (e: PointerEvent) => void } | null>(null);

  const stopListening = () => {
    const l = listeners.current;
    if (!l) return;
    window.removeEventListener('pointermove', l.move);
    window.removeEventListener('pointerup', l.up);
    window.removeEventListener('pointercancel', l.cancel);
    listeners.current = null;
  };

  const showCandidate = (id: PieceId | null) => {
    const g = candidate.current;
    if (!g) return;
    g.style.display = id ? '' : 'none';
    if (!id) return;
    const { viewport: v, layout, pieces: infos } = props.current;
    const c = v.toScreen(layout[id]);
    g.setAttribute('transform', `translate(${c.x} ${c.y})`);
    for (const ring of g.children) ring.setAttribute('r', String(playerRadius(v, id, infos) + 4));
  };

  /** Puts an element back where the latest scene has it, gliding unless motion is reduced. */
  const sendHome = (el: SVGGElement, id: PieceId) => {
    const home = nodes.current.find((n) => n.id === id);
    if (!prefersReducedMotion()) {
      el.style.transition = `transform ${config.drag.returnMs}ms ease-out`;
      window.setTimeout(() => {
        el.style.transition = '';
      }, config.drag.returnMs);
    }
    if (home) el.style.transform = nodeCss(home);
  };

  /** Ends the current drag; `notify` is false on unmount, where the parent state is gone. */
  const endDrag = (cancelled: boolean, notify = true) => {
    const d = drag.current;
    if (!d) return;
    drag.current = null;
    stopListening();
    showCandidate(null);
    window.clearTimeout(snapTimer.current);
    d.el.style.transition = '';
    const cur = props.current;
    const v = cur.viewport;
    const distance = d.moved ? Math.max(d.dist, startThreshold(d.kind)) : d.dist; // out and back within the start threshold is still a drag
    let outcome: DragOutcome = classifyDrag({ pointer: d.kind, distance, moveThreshold: v.moveThreshold(), cancelled });
    if (outcome.kind === 'move' && d.last.x === d.startCourt.x && d.last.y === d.startCourt.y && d.last.hold?.by === d.startCourt.hold?.by) outcome = { kind: 'cancelled-short' }; // clamped onto the start: no displacement
    if (notify) cur.onDragEnd?.();
    if (outcome.kind === 'move') {
      const s = v.toScreen(d.last);
      d.el.style.transform = css(s, d.scale);
      if (notify) {
        syncAfterDrop.current = true;
        cur.onMove(d.id, d.last);
      }
      return;
    }
    // Not a move: the piece returns to where it started, in every mode (STORY-003). Restore from the latest scene, never from a stored string.
    if (d.moved) {
      sendHome(d.el, d.id);
      if (d.carried) sendHome(d.carried, 'ball');
    } else {
      const home = nodes.current.find((n) => n.id === d.id);
      if (home) d.el.style.transform = nodeCss(home);
    }
    if (!notify) return;
    if (outcome.kind === 'tap') cur.onSelect(cur.selected === d.id ? null : d.id);
    else if (outcome.kind === 'cancelled-short') cur.onTooShort?.();
  };

  // Esc and window blur cancel; so does leaving the page. Pointer tracking supports the second-finger rule.
  useEffect(() => {
    const onKey = (e: KeyboardEvent<Element> | globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') endDrag(true);
    };
    const onBlur = () => {
      pointers.current.clear(); // a lost pointer-up must not leave a pen "down" and block the fingers for ever
      endDrag(true);
    };
    const onRelease = (e: PointerEvent) => void pointers.current.delete(e.pointerId);
    window.addEventListener('keydown', onKey as EventListener);
    window.addEventListener('blur', onBlur);
    window.addEventListener('pointerup', onRelease);
    window.addEventListener('pointercancel', onRelease);
    return () => {
      window.removeEventListener('keydown', onKey as EventListener);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('pointerup', onRelease);
      window.removeEventListener('pointercancel', onRelease);
      endDrag(true, false);
    };
    // endDrag only touches refs, so it is stable in effect.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Rotation, resize, view or theme change: the gesture is cancelled and the piece restored from the new scene.
  useEffect(() => {
    endDrag(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vp]);

  /** A touch while a Pencil is down is the palm: iPadOS rejects most of it, the rest is ignored here (STORY-116). */
  const palm = (type: string): boolean => type === 'touch' && [...pointers.current.values()].includes('pen');

  const onDown = (e: ReactPointerEvent<SVGGElement>, pressed: PieceId) => {
    const cur = props.current;
    let id = pressed;
    let el: SVGGElement = e.currentTarget;
    if (cur.disabled || (e.pointerType === 'mouse' && e.button !== 0)) return;
    if (palm(e.pointerType)) return; // a palm next to a Pencil is not a second finger
    if (drag.current || pointers.current.size > 1) {
      endDrag(true); // a second pointer cancels the drag and never makes a piece jump
      return;
    }
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    // A held ball's hit area overlaps its holder: inside the holder's visible disc the touch is the player's (docs/02 4.4.1).
    const by = id === 'ball' ? cur.layout.ball.hold?.by : undefined;
    if (by) {
      const c = cur.viewport.toScreen(cur.layout[by]);
      const holderEl = svg.querySelector<SVGGElement>(`[data-piece="${by}"]`);
      if (holderEl && Math.hypot(e.clientX - rect.left - c.x, e.clientY - rect.top - c.y) <= playerRadius(cur.viewport, by, cur.pieces)) {
        id = by;
        el = holderEl;
      }
    }
    const node = nodes.current.find((n) => n.id === id);
    if (!node) return;
    const drawn = drawnLayout(cur.viewport, cur.layout, cur.pieces)[id];
    const start: Spot = id === 'ball' && cur.layout.ball.hold ? { ...drawn, hold: cur.layout.ball.hold } : { ...drawn };
    const kind = kindOf(e.pointerType);
    const grab = grabOffset(kind, { x: e.clientX - rect.left - node.x, y: e.clientY - rect.top - node.y });
    const d: DragState = {
      id, pointerId: e.pointerId, kind, startX: e.clientX, startY: e.clientY,
      offX: grab.x, offY: grab.y, startCourt: start,
      scale: node.scale, el, last: start, dist: 0, moved: false,
      holder: start.hold?.by ?? null,
      carried: id !== 'ball' && cur.layout.ball.hold?.by === id ? svg.querySelector<SVGGElement>('[data-piece="ball"]') : null,
    };
    d.el.style.transition = '';
    drag.current = d;
    const l = {
      move: (ev: PointerEvent) => {
        if (ev.pointerId !== d.pointerId || drag.current !== d) return;
        const r = svgRef.current?.getBoundingClientRect();
        if (!r) return;
        const v = props.current.viewport;
        d.dist = Math.hypot(ev.clientX - d.startX, ev.clientY - d.startY);
        if (!d.moved) {
          if (d.dist < startThreshold(d.kind)) return;
          d.moved = true;
          props.current.onDragStart?.(d.id);
        }
        // Follow the pointer inside the court plus margin; at the edge the piece slides, it does not snap back.
        const b = boundsOf(v.view);
        const raw = v.toCourt(ev.clientX - r.left - d.offX, ev.clientY - r.top - d.offY);
        const free: Point = { x: Math.min(b.xMax, Math.max(b.xMin, raw.x)), y: Math.min(b.yMax, Math.max(b.yMin, raw.y)) };
        const { layout, pieces: infos, order } = props.current;
        if (d.id === 'ball') {
          const held = snapBall(v, layout, v.toScreen(free), d.holder, infos, order);
          const holder = held?.hold?.by ?? null;
          if (holder !== d.holder && !prefersReducedMotion()) {
            d.el.style.transition = `transform ${config.possession.snapMs}ms ease-out`;
            window.clearTimeout(snapTimer.current);
            snapTimer.current = window.setTimeout(() => {
              d.el.style.transition = '';
            }, config.possession.snapMs);
          }
          d.holder = holder;
          d.last = held ?? free;
          showCandidate(holder);
        } else d.last = free;
        d.el.style.transform = css(v.toScreen(d.last), d.scale * config.layout.liftScale);
        const ball = nodes.current.find((n) => n.id === 'ball');
        if (d.carried && ball) d.carried.style.transform = css(v.toScreen(drawnLayout(v, { ...layout, [d.id]: d.last }, infos).ball), ball.scale);
      },
      up: (ev: PointerEvent) => {
        if (ev.pointerId !== d.pointerId || drag.current !== d) return;
        d.dist = Math.hypot(ev.clientX - d.startX, ev.clientY - d.startY);
        endDrag(false);
      },
      cancel: (ev: PointerEvent) => {
        if (ev.pointerId === d.pointerId) endDrag(true);
      },
    };
    listeners.current = l;
    window.addEventListener('pointermove', l.move);
    window.addEventListener('pointerup', l.up);
    window.addEventListener('pointercancel', l.cancel);
  };

  const onKeyDown = (e: KeyboardEvent<SVGGElement>, id: PieceId) => {
    const arrow = ARROWS[e.key];
    if (arrow && !p.disabled && !e.altKey && !e.ctrlKey && !e.metaKey) {
      e.preventDefault();
      if (drag.current) return; // a pointer drag is in progress
      const step = keyboardStepPx(vp.drawnCourtWidth, e.shiftKey);
      if (id === 'ball') {
        p.onKeyMove?.(id, keyBall(vp, p.layout, arrow, step, p.pieces, p.order), e.timeStamp);
        return;
      }
      const at = vp.toScreen(p.layout[id]);
      p.onKeyMove?.(id, vp.toCourt(at.x + arrow.x * step, at.y + arrow.y * step), e.timeStamp);
      return;
    }
    if (e.key === 'Enter' || e.key === ' ' || e.key === 'F2') {
      e.preventDefault();
      p.onSelect(p.selected === id && e.key !== 'F2' ? null : id, 'key');
    }
  };

  return (
    <svg
      ref={svgRef}
      className="board-svg"
      width={vp.width}
      height={vp.height}
      viewBox={`0 0 ${vp.width} ${vp.height}`}
      role="group"
      aria-label={t('board.label', { view: vp.view })}
      data-testid="board"
      data-view={vp.view}
      onPointerDownCapture={(e) => {
        if (palm(e.pointerType)) return;
        pointers.current.set(e.pointerId, e.pointerType);
        if (drag.current && e.pointerId !== drag.current.pointerId) endDrag(true); // second finger anywhere cancels
      }}
      onPointerDown={(e) => {
        if ((e.target as Element).closest('[data-piece]') === null) p.onSelect(null);
      }}
    >
      <rect width={vp.width} height={vp.height} fill={THEMES[p.theme].margin} />
      <CourtSvg items={court} />
      {p.trail ? <StepTrail trail={p.trail} viewport={vp} theme={p.theme} {...(p.pieces ? { pieces: p.pieces } : {})} {...(p.labels ? { labels: p.labels } : {})} {...(p.colors ? { colors: p.colors } : {})} /> : null}
      <g ref={candidate} data-testid="ball-candidate" aria-hidden="true" pointerEvents="none" style={{ display: 'none' }}>
        <circle fill="none" stroke="#FFFFFF" strokeWidth={config.layout.focusRingOuter} />
        <circle fill="none" stroke={TOKENS.accent} strokeWidth={config.layout.focusRingInner} />
      </g>
      {pieces.map((node) => {
        const info = (p.pieces ?? PIECES).find((x) => x.id === node.id) ?? PIECES[0]!;
        const holder = node.id === 'ball' ? (p.pieces ?? PIECES).find((x) => x.id === p.layout.ball.hold?.by) : undefined;
        const label = holder ? t('piece.ball.held', { holder: pieceLabel(holder) }) : pieceLabel(info);
        const ring = node.hitRadius / node.scale - config.layout.focusInset;
        return (
          <g
            key={node.id}
            className="piece"
            data-piece={node.id}
            role="button"
            tabIndex={p.disabled ? -1 : 0}
            aria-label={label}
            aria-pressed={node.selected}
            style={{ transform: nodeCss(node) }}
            onPointerDown={(e) => onDown(e, node.id)}
            onKeyDown={(e) => onKeyDown(e, node.id)}
          >
            <circle r={node.hitRadius / node.scale} fill="transparent" />
            <circle className="focus-ring" r={ring} fill="none" stroke="#FFFFFF" strokeWidth={config.layout.focusRingOuter} />
            <circle className="focus-ring" r={ring} fill="none" stroke={TOKENS.accent} strokeWidth={config.layout.focusRingInner} />
            <PieceBody items={node.items} />
          </g>
        );
      })}
    </svg>
  );
}
