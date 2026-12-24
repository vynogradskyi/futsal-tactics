import { config } from '@/core/config';
import { teamsConfig } from './config';
import type { TacticInput } from '@/core/ports';
import { codePoints, sanitizeLine } from './sanitize';

/**
 * Server-side validation helpers (STORY-093). Pure and dependency-free (core has no zod): the same rules as the contract's
 * `tacticInput` schema, written as plain checks and cross-tested against it. Strict: unknown keys are refused, so a `from`
 * or `after` keyframe, a name or an image inside a tactic never gets in (N42).
 */

export type Validated<T> = { readonly ok: true; readonly value: T } | { readonly ok: false; readonly issues: readonly string[] };

type Rec = Readonly<Record<string, unknown>>;
const isRec = (v: unknown): v is Rec => typeof v === 'object' && v !== null && !Array.isArray(v);
const isInt = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v);
const isStr = (v: unknown, min: number, max: number): v is string => typeof v === 'string' && v.length >= min && v.length <= max;
/** Identifiers inside a tactic (piece ids, roster and sticker ids) are plain ASCII tokens: no slash, space, bidi or invisible character can get in. Mirrors the contract. */
export const SAFE_ID_RE = /^[A-Za-z0-9_-]+$/;
export const SHIRT_NUMBER_RE = /^[0-9]*$/;
const isSafeId = (v: unknown, max: number): v is string => isStr(v, 1, max) && SAFE_ID_RE.test(v);

function onlyKeys(r: Rec, allowed: readonly string[], path: string, issues: string[]): void {
  for (const k of Object.keys(r)) if (!allowed.includes(k)) issues.push(`${path}: unknown key`);
}

/** Collapses internal whitespace runs and trims: team names, titles and tags are single-line text. */
export const cleanLine = (s: string): string => s.replace(/\s+/g, ' ').trim();

export function validateTeamName(name: unknown): Validated<string> {
  if (typeof name !== 'string') return { ok: false, issues: ['name'] };
  const v = cleanLine(name);
  return v.length >= teamsConfig.teamNameMin && v.length <= teamsConfig.teamNameMax ? { ok: true, value: v } : { ok: false, issues: ['name'] };
}

export function validateComment(body: unknown): Validated<string> {
  if (typeof body !== 'string') return { ok: false, issues: ['body'] };
  // Plain text only: comments keep line breaks, other control characters are refused.
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u0009\u000B-\u001F\u007F]/.test(body)) return { ok: false, issues: ['body'] };
  const v = body.trim();
  return v.length >= 1 && v.length <= teamsConfig.commentMax ? { ok: true, value: v } : { ok: false, issues: ['body'] };
}

export function validateInvitationLabel(label: unknown): Validated<string | undefined> {
  if (label === undefined) return { ok: true, value: undefined };
  if (typeof label !== 'string') return { ok: false, issues: ['label'] };
  const v = cleanLine(label);
  return v.length <= teamsConfig.invitationLabelMax ? { ok: true, value: v === '' ? undefined : v } : { ok: false, issues: ['label'] };
}

/** Tags are NFC, trimmed, lower-cased and de-duplicated (OQ-24: case-insensitive, trimmed). Lenient: used for FILTERING stored data, never for validating input (see `parseTag`). */
export const normalizeTags = (tags: readonly string[]): string[] => [...new Set(tags.map((t) => cleanLine(t).normalize('NFC').toLowerCase()).filter((t) => t !== ''))];

/**
 * Letters, combining marks, digits, space, `-`, `_` and `/` (PM ruling 5, STORY-062). Marks (stress in Russian and Ukrainian, Indic and Arabic
 * vowel signs, the dot of a lower-cased Turkish İ) are allowed after a base character only: not first, at most `TAG_MARKS_RUN` in a row, and
 * never a variation selector (invisible).
 */
export const TAG_CHARS_RE = /^[\p{L}\p{M}\p{N} _/-]+$/u;
const TAG_MARKS_RUN = 4;
const INVISIBLE_MARK_RE = /[\u180B-\u180D\uFE00-\uFE0F\u{E0100}-\u{E01EF}]/u;
const MARKS_RUN_RE = new RegExp(`\\p{M}{${TAG_MARKS_RUN + 1}}`, 'u');

/** Why a tag was refused: `char` carries the first offending character (a symbol or punctuation mark), never an invisible one. */
export type TagRefusal =
  | { readonly reason: 'empty' | 'unsafe' | 'long' | 'size' | 'marks' }
  | { readonly reason: 'char'; readonly char: string };

/** `parseTag` with the reason: the tag normalised (NFC, trimmed, collapsed, lower-cased, NFC again), or why it is refused. */
export function checkTag(raw: unknown): { readonly ok: true; readonly tag: string } | { readonly ok: false; readonly refusal: TagRefusal } {
  const s = sanitizeLine(raw);
  if (s === null) return { ok: false, refusal: { reason: 'unsafe' } };
  // Lower-case first, NFC last: a lower-cased capital can decompose (İ gives i and U+0307), and the stored form must be composed.
  const t = s.toLowerCase().normalize('NFC');
  if (t === '') return { ok: false, refusal: { reason: 'empty' } };
  // `long`: the person typed more than the limit. `size`: what he typed fits, but the stored form (lower-cased, composed) does not: a capital
  // İ becomes two code points, a letter outside the BMP is two UTF-16 units. The message must not claim a count he did not exceed.
  if (codePoints(t) > teamsConfig.tagMax) return { ok: false, refusal: { reason: codePoints(s) > teamsConfig.tagMax ? 'long' : 'size' } };
  if (!TAG_CHARS_RE.test(t)) {
    const bad = [...t].find((c) => !TAG_CHARS_RE.test(c));
    return { ok: false, refusal: bad === undefined ? { reason: 'unsafe' } : { reason: 'char', char: bad } };
  }
  if (/^\p{M}/u.test(t) || MARKS_RUN_RE.test(t) || INVISIBLE_MARK_RE.test(t)) return { ok: false, refusal: { reason: 'marks' } };
  // Also at most 24 UTF-16 units: the LIVE client's answer schema bounds a tag at 24 units, so a longer one (only possible with letters outside
  // the BMP) would hide the tactic from it (live-compatibility rule, docs/09 7.2). Drop this line when the live client is retired.
  if (t.length > 24) return { ok: false, refusal: { reason: codePoints(s) > teamsConfig.tagMax ? 'long' : 'size' } };
  return { ok: true, tag: t };
}

/**
 * One tag of a NEW input (PM ruling 5): NFC, trimmed, inner whitespace collapsed to one space, lower-cased; then 1 to 20 code points of
 * letters, marks, digits, space, `-`, `_`, `/`. Returns the normalised tag, or null when the input is not a valid tag (it is refused, never
 * cleaned: an invisible or bidi character, a symbol, an empty text).
 */
export function parseTag(raw: unknown): string | null {
  const r = checkTag(raw);
  return r.ok ? r.tag : null;
}

/**
 * The tags of a tactic to store: an array of at most 5 texts, each a valid tag after `parseTag`; duplicates (after normalising) are dropped
 * silently, the first spelling's position is kept. `keep` is the list ALREADY STORED on the tactic being updated: when the input is exactly
 * that list, it is accepted as it is, so a tactic saved under older (looser) rules can still be edited without touching its tags.
 */
export function validateTags(raw: unknown, keep?: readonly string[]): Validated<string[]> {
  if (keep !== undefined && Array.isArray(raw) && raw.length === keep.length && raw.every((t, i) => t === keep[i])) return { ok: true, value: [...keep] };
  if (!Array.isArray(raw) || raw.length > teamsConfig.tagsMax) return { ok: false, issues: ['tags'] };
  const out: string[] = [];
  for (const t of raw) {
    const p = parseTag(t);
    if (p === null) return { ok: false, issues: ['tags'] };
    if (!out.includes(p)) out.push(p);
  }
  return { ok: true, value: out };
}

const SPOT_KEYS = ['x', 'y', 'hold'];

function checkSpot(v: unknown, path: string, issues: string[], pieceIds: ReadonlySet<string>): void {
  if (!isRec(v)) return void issues.push(`${path}: not an object`);
  onlyKeys(v, SPOT_KEYS, path, issues);
  const { court } = config;
  if (!isInt(v['x']) || v['x'] < -court.margin || v['x'] > court.width + court.margin) issues.push(`${path}.x`);
  if (!isInt(v['y']) || v['y'] < -court.margin || v['y'] > court.height + court.margin) issues.push(`${path}.y`);
  const hold = v['hold'];
  if (hold !== undefined) {
    if (!isRec(hold)) return void issues.push(`${path}.hold`);
    onlyKeys(hold, ['by', 'angle'], `${path}.hold`, issues);
    if (!isSafeId(hold['by'], 32)) issues.push(`${path}.hold.by`);
    else if (!pieceIds.has(hold['by'])) issues.push(`${path}.hold.by: unknown piece`);
    if (!isInt(hold['angle']) || hold['angle'] < 0 || hold['angle'] > 359) issues.push(`${path}.hold.angle`);
  }
}

/** The saved tactic content: initial layout plus the actions of each step; keyframes are derived and never stored. */
export function validateTacticContent(c: unknown): readonly string[] {
  const issues: string[] = [];
  if (!isRec(c)) return ['content: not an object'];
  onlyKeys(c, ['schemaVersion', 'courtType', 'sideColors', 'pieces', 'initial', 'steps'], 'content', issues);
  if (!isInt(c['schemaVersion']) || c['schemaVersion'] < 0) issues.push('content.schemaVersion');
  if (c['courtType'] !== 'full' && c['courtType'] !== 'half') issues.push('content.courtType');
  const colors = c['sideColors'];
  if (!isRec(colors)) issues.push('content.sideColors');
  else {
    onlyKeys(colors, ['s1', 's2'], 'content.sideColors', issues);
    for (const k of ['s1', 's2']) if (typeof colors[k] !== 'string' || !/^#[0-9A-Fa-f]{6}$/.test(colors[k] as string)) issues.push(`content.sideColors.${k}`);
  }

  const ids = new Set<string>();
  const pieces = c['pieces'];
  if (!Array.isArray(pieces) || pieces.length < 1 || pieces.length > teamsConfig.maxPieces) issues.push('content.pieces');
  else {
    pieces.forEach((p: unknown, i) => {
      const at = `content.pieces[${i}]`;
      if (!isRec(p)) return void issues.push(`${at}: not an object`);
      onlyKeys(p, ['id', 'side', 'kind', 'number', 'rosterId', 'stickerId'], at, issues);
      if (!isSafeId(p['id'], 32)) issues.push(`${at}.id`);
      else if (ids.has(p['id'])) issues.push(`${at}.id: duplicate`);
      else ids.add(p['id']);
      if (p['side'] !== 1 && p['side'] !== 2) issues.push(`${at}.side`);
      if (p['kind'] !== 'player' && p['kind'] !== 'gk' && p['kind'] !== 'ball') issues.push(`${at}.kind`);
      if (p['number'] !== undefined && !(isStr(p['number'], 0, config.text.pieceNumberMax) && SHIRT_NUMBER_RE.test(p['number']))) issues.push(`${at}.number`);
      for (const k of ['rosterId', 'stickerId']) if (p[k] !== undefined && !isSafeId(p[k], 64)) issues.push(`${at}.${k}`);
    });
  }

  const initial = c['initial'];
  if (!isRec(initial)) issues.push('content.initial');
  else {
    for (const [k, v] of Object.entries(initial)) {
      if (!ids.has(k)) issues.push(`content.initial.${k}: unknown piece`);
      checkSpot(v, `content.initial.${k}`, issues, ids);
    }
    for (const id of ids) if (!(id in initial)) issues.push(`content.initial.${id}: missing`);
  }

  const steps = c['steps'];
  if (!Array.isArray(steps) || steps.length > config.recording.maxSteps) issues.push('content.steps');
  else {
    steps.forEach((s: unknown, i) => {
      const at = `content.steps[${i}]`;
      if (!isRec(s)) return void issues.push(`${at}: not an object`);
      onlyKeys(s, ['title', 'description', 'actions'], at, issues);
      if (!isStr(s['title'], 0, config.recording.titleMax)) issues.push(`${at}.title`);
      if (!isStr(s['description'], 0, config.recording.descriptionMax)) issues.push(`${at}.description`);
      const actions = s['actions'];
      if (!Array.isArray(actions) || actions.length < 1 || actions.length > config.recording.maxActionsPerStep) return void issues.push(`${at}.actions`);
      const seen = new Set<string>();
      actions.forEach((a: unknown, j) => {
        const aa = `${at}.actions[${j}]`;
        if (!isRec(a)) return void issues.push(`${aa}: not an object`);
        onlyKeys(a, ['pieceId', 'to'], aa, issues);
        if (!isSafeId(a['pieceId'], 32)) return void issues.push(`${aa}.pieceId`);
        if (!ids.has(a['pieceId'])) issues.push(`${aa}.pieceId: unknown piece`);
        if (seen.has(a['pieceId'])) issues.push(`${aa}.pieceId: one action per piece per step`);
        seen.add(a['pieceId']);
        checkSpot(a['to'], `${aa}.to`, issues, ids);
      });
    });
  }
  return issues;
}

/** A tactic to save: name (1 to 60, required), tags, visibility and the content. Returns the normalised input (trimmed name, clean tags). */
export function validateTactic(input: unknown, opts: { readonly keepTags?: readonly string[] } = {}): Validated<TacticInput> {
  if (!isRec(input)) return { ok: false, issues: ['input: not an object'] };
  const issues: string[] = [];
  onlyKeys(input, ['title', 'tags', 'visibility', 'content'], 'input', issues);
  const title = typeof input['title'] === 'string' ? cleanLine(input['title']) : '';
  if (title.length < 1 || title.length > teamsConfig.tacticTitleMax) issues.push('title');
  const checkedTags = validateTags(input['tags'], opts.keepTags);
  const tags = checkedTags.ok ? checkedTags.value : [];
  if (!checkedTags.ok) issues.push('tags');
  if (input['visibility'] !== 'private' && input['visibility'] !== 'team') issues.push('visibility');
  issues.push(...validateTacticContent(input['content']));
  if (issues.length > 0) return { ok: false, issues };
  return { ok: true, value: { title, tags, visibility: input['visibility'] as TacticInput['visibility'], content: input['content'] as TacticInput['content'] } };
}
