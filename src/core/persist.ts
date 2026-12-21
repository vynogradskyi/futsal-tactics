import { config } from './config';
import { initialBoard, type BoardState } from './board';
import { boundsOf, PIECE_IDS } from './pieces';
import { apply, foldSteps, newRecording, type Op, type Recording } from './recording';
import { initialSession, type Mode, type SessionState } from './session';
import type { Layout, PieceId, Point, ViewKind } from './types';

/**
 * Guest snapshot (STORY-011): the board plus the unsaved recording, versioned.
 * It stores the same shapes as a saved tactic will (initial layout plus ops);
 * theme and piece style are NOT part of it (per-viewer settings).
 */
export interface StoredBoard {
  readonly schemaVersion: number;
  readonly board: {
    readonly view: ViewKind;
    readonly full: Layout;
    readonly half: Layout | null;
    readonly order: readonly PieceId[];
  };
  readonly session: {
    readonly mode: Exclude<Mode, 'playing'>;
    readonly rec: Recording | null;
    readonly addToStep: boolean;
    readonly activeStep: number;
  };
}

export function serialize(s: SessionState): StoredBoard {
  return {
    schemaVersion: config.schemaVersion,
    board: { view: s.board.view, full: s.board.layouts.full, half: s.board.layouts.half, order: s.board.order },
    session: {
      mode: s.mode === 'playing' ? 'review' : s.mode, // playback is never resumed
      rec: s.rec,
      addToStep: s.mode === 'recording' ? s.addToStep : false,
      activeStep: s.activeStep,
    },
  };
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

function parsePoint(v: unknown, view: ViewKind): Point | null {
  if (!isObj(v) || !Number.isInteger(v['x']) || !Number.isInteger(v['y'])) return null;
  const b = boundsOf(view);
  const x = v['x'] as number;
  const y = v['y'] as number;
  return x >= b.xMin && x <= b.xMax && y >= b.yMin && y <= b.yMax ? { x, y } : null;
}

function parseLayout(v: unknown, view: ViewKind): Layout | null {
  if (!isObj(v)) return null;
  const out: Partial<Record<PieceId, Point>> = {};
  for (const id of PIECE_IDS) {
    const p = parsePoint(v[id], view);
    if (!p) return null;
    out[id] = p;
  }
  return out as Layout;
}

function parseOps(v: unknown, view: ViewKind): Op[] | null {
  if (!Array.isArray(v) || v.length > config.recording.maxOps) return null;
  const ops: Op[] = [];
  for (const o of v as unknown[]) {
    if (!isObj(o)) return null;
    switch (o['type']) {
      case 'move': {
        const to = parsePoint(o['to'], view);
        const piece = PIECE_IDS.find((id) => id === o['piece']);
        if (!to || !piece || (o['mode'] !== 'newStep' && o['mode'] !== 'addToStep')) return null;
        ops.push({ type: 'move', piece, to, mode: o['mode'] });
        break;
      }
      case 'merge':
      case 'split':
        if (!Number.isInteger(o['index'])) return null;
        ops.push({ type: o['type'], index: o['index'] as number });
        break;
      case 'text':
        if (!Number.isInteger(o['index']) || (o['title'] !== undefined && typeof o['title'] !== 'string') || (o['description'] !== undefined && typeof o['description'] !== 'string')) return null;
        ops.push({
          type: 'text', index: o['index'] as number,
          ...(typeof o['title'] === 'string' ? { title: o['title'] } : {}),
          ...(typeof o['description'] === 'string' ? { description: o['description'] } : {}),
        });
        break;
      default:
        return null;
    }
  }
  return ops;
}

/** Version migrations live here from day one; only the experimental version 0 exists so far. */
export function migrate(raw: unknown): unknown {
  return raw;
}

/** Defensive parse: anything unknown, old or corrupt yields null and the app starts with the default board. */
export function parseStored(text: string | null): SessionState | null {
  if (!text) return null;
  let raw: unknown;
  try {
    raw = migrate(JSON.parse(text));
  } catch {
    return null;
  }
  if (!isObj(raw) || raw['schemaVersion'] !== config.schemaVersion || !isObj(raw['board']) || !isObj(raw['session'])) return null;
  const b = raw['board'];
  const view = b['view'] === 'half' ? 'half' : b['view'] === 'full' ? 'full' : null;
  if (!view) return null;
  const full = parseLayout(b['full'], 'full');
  const half = b['half'] === null ? null : parseLayout(b['half'], 'half');
  if (!full || (b['half'] !== null && !half)) return null;
  if (view === 'half' && !half) return null;
  const order = Array.isArray(b['order']) ? (b['order'] as unknown[]).filter((id): id is PieceId => PIECE_IDS.includes(id as PieceId) && id !== 'ball') : [];
  const fixedOrder = [...new Set([...order, ...initialBoard().order])];
  const board: BoardState = { view, layouts: { full, half }, order: fixedOrder };

  const s = raw['session'];
  const mode = s['mode'] === 'recording' || s['mode'] === 'review' ? s['mode'] : 'idle';
  let rec: Recording | null = null;
  if (mode !== 'idle') {
    const r = s['rec'];
    if (isObj(r) && (r['view'] === 'full' || r['view'] === 'half')) {
      const rv = r['view'];
      const initial = parseLayout(r['initial'], rv);
      const ops = parseOps(r['ops'], rv);
      if (initial && ops) {
        // Replaying through the reducer re-validates every rule; a log that does not replay cleanly is dropped.
        let cur = newRecording(rv, initial);
        let clean = true;
        for (const op of ops) {
          const res = apply(cur, op);
          if (res.refused) {
            clean = false;
            break;
          }
          cur = res.rec;
        }
        if (clean) rec = cur;
      }
    }
  }
  if (mode !== 'idle' && !rec) return { ...initialSession(board) };
  const n = rec ? foldSteps(rec).length : 0;
  const activeRaw = Number.isInteger(s['activeStep']) ? (s['activeStep'] as number) : n - 1;
  const activeStep = Math.max(-1, Math.min(n - 1, activeRaw));
  if (mode === 'review' && n === 0) return { ...initialSession(board) };
  return { board, mode, rec, addToStep: mode === 'recording' && s['addToStep'] === true, activeStep, notice: null };
}
