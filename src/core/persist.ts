import { config } from './config';
import { initialBoard, type BoardState } from './board';
import { defaultLook, normalizeName, normalizeNumber, type Look } from './look';
import { boundsOf, PIECE_IDS } from './pieces';
import { compact, foldSteps, replay, type Op, type Recording } from './recording';
import { initialSession, type Mode, type SessionState } from './session';
import { DEFAULT_COLORS, SIDE_PALETTE, type LookColors } from './palette';
import type { Hold, Layout, PieceId, PieceInfo, Spot, ViewKind } from './types';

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
    readonly look: {
      readonly pieces: readonly { readonly id: PieceId; readonly number: string; readonly name: string; readonly gk: boolean }[];
      readonly colors: LookColors;
    };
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
    board: { view: s.board.view, full: s.board.layouts.full, half: s.board.layouts.half, order: s.board.order, look: { pieces: s.board.look.pieces.filter((p) => p.kind === 'player').map((p) => ({ id: p.id, number: p.number, name: p.name, gk: p.gk })), colors: s.board.look.colors } },
    session: {
      mode: s.mode === 'playing' ? 'review' : s.mode, // playback is never resumed
      // A log longer than the app reads back (hundreds of replaced drags in add mode) is stored in its shortest equal form, so a reload never drops a recording.
      rec: s.rec && s.rec.ops.length > config.recording.maxOps ? compact(s.rec) : s.rec,
      addToStep: s.mode === 'recording' ? s.addToStep : false,
      activeStep: s.activeStep,
    },
  };
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** A holder must be a player and the angle whole degrees; boards saved before possession have no `hold`. */
function parseHold(v: unknown): Hold | null {
  if (!isObj(v)) return null;
  const by = PIECE_IDS.find((id) => id === v['by'] && id !== 'ball');
  const angle = v['angle'];
  return by && Number.isInteger(angle) && (angle as number) >= 0 && (angle as number) < 360 ? { by, angle: angle as number } : null;
}

function parsePoint(v: unknown, view: ViewKind, piece: PieceId): Spot | null {
  if (!isObj(v) || !Number.isInteger(v['x']) || !Number.isInteger(v['y'])) return null;
  const b = boundsOf(view);
  const x = v['x'] as number;
  const y = v['y'] as number;
  if (x < b.xMin || x > b.xMax || y < b.yMin || y > b.yMax) return null;
  if (piece !== 'ball' || v['hold'] === undefined) return { x, y };
  const hold = parseHold(v['hold']);
  return hold ? { x, y, hold } : null;
}

function parseLayout(v: unknown, view: ViewKind): Layout | null {
  if (!isObj(v)) return null;
  const out: Partial<Record<PieceId, Spot>> = {};
  for (const id of PIECE_IDS) {
    const p = parsePoint(v[id], view, id);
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
        const piece = PIECE_IDS.find((id) => id === o['piece']);
        const to = piece ? parsePoint(o['to'], view, piece) : null;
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
          ...(o['autoTitle'] === true ? { autoTitle: true as const } : {}),
          ...(typeof o['description'] === 'string' ? { description: o['description'] } : {}),
        });
        break;
      default:
        return null;
    }
  }
  return ops;
}

/**
 * Numbers, names and goalkeepers, re-validated field by field: anything missing or malformed falls back to the default
 * for that piece, and each side ends with exactly one goalkeeper. Older snapshots without `look` read as the default look.
 */
function parseLook(v: unknown): Look {
  const base = defaultLook();
  const stored = isObj(v) && Array.isArray(v['pieces']) ? (v['pieces'] as unknown[]).filter(isObj) : [];
  const by = new Map(stored.map((p) => [p['id'], p]));
  const pieces: PieceInfo[] = base.pieces.map((d) => {
    const p = by.get(d.id);
    if (d.kind === 'ball' || !p) return d;
    return {
      ...d,
      number: typeof p['number'] === 'string' ? normalizeNumber(p['number'], d.id) : d.number,
      name: typeof p['name'] === 'string' ? normalizeName(p['name']) : d.name,
      gk: p['gk'] === true,
    };
  });
  for (const side of [1, 2] as const) {
    const mine = pieces.filter((p) => p.side === side);
    const gks = mine.filter((p) => p.gk);
    if (gks.length !== 1) {
      const keep = gks[0] ?? mine.find((p) => base.pieces.find((d) => d.id === p.id)?.gk) ?? mine[0]!;
      for (const p of mine) pieces[pieces.indexOf(p)] = { ...p, gk: p.id === keep.id };
    }
  }
  return { pieces, colors: parseColors(isObj(v) ? v['colors'] : undefined) };
}

/** Only palette colours are accepted; Side 2 may not equal Side 1. Anything else falls back to the default for that field. */
function parseColors(v: unknown): LookColors {
  const pick = (x: unknown): string | null => {
    const hit = typeof x === 'string' ? SIDE_PALETTE.find((c) => c.hex.toLowerCase() === x.toLowerCase()) : undefined;
    return hit?.hex ?? null;
  };
  if (!isObj(v)) return DEFAULT_COLORS;
  const side1 = pick(v['side1']) ?? DEFAULT_COLORS.side1;
  const side2raw = pick(v['side2']) ?? DEFAULT_COLORS.side2;
  const side2 = side2raw === side1 ? (side1 === DEFAULT_COLORS.side2 ? DEFAULT_COLORS.side1 : DEFAULT_COLORS.side2) : side2raw;
  return { side1, side2, gk: pick(v['gk']) };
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
  const board: BoardState = { view, layouts: { full, half }, order: fixedOrder, look: parseLook(b['look']) };

  const s = raw['session'];
  const mode = s['mode'] === 'recording' || s['mode'] === 'review' ? s['mode'] : 'idle';
  let rec: Recording | null = null;
  if (mode !== 'idle') {
    const r = s['rec'];
    if (isObj(r) && r['view'] === view) {
      const rv = view;
      const initial = parseLayout(r['initial'], rv);
      const ops = parseOps(r['ops'], rv);
      if (initial && ops) {
        // Replaying through the reducer re-validates every rule; a log that does not replay cleanly is dropped.
        const res = replay(initial, rv, ops);
        if (!res.refused) rec = res.rec;
      }
    }
  }
  if (mode !== 'idle' && !rec) return { ...initialSession(board) };
  const n = rec ? foldSteps(rec).length : 0;
  const activeRaw = Number.isInteger(s['activeStep']) ? (s['activeStep'] as number) : n - 1;
  const activeStep = Math.max(-1, Math.min(n - 1, activeRaw));
  if (mode === 'review' && n === 0) return { ...initialSession(board) };
  return { board, mode, rec, addToStep: mode === 'recording' && s['addToStep'] === true, activeStep, notice: null, offer: null, lastKey: null };
}
