import { config } from '@/core/config';
import type { TacticInput } from '@/core/ports';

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

function onlyKeys(r: Rec, allowed: readonly string[], path: string, issues: string[]): void {
  for (const k of Object.keys(r)) if (!allowed.includes(k)) issues.push(`${path}: unknown key`);
}

/** Collapses internal whitespace runs and trims: team names, titles and tags are single-line text. */
export const cleanLine = (s: string): string => s.replace(/\s+/g, ' ').trim();

export function validateTeamName(name: unknown): Validated<string> {
  if (typeof name !== 'string') return { ok: false, issues: ['name'] };
  const v = cleanLine(name);
  return v.length >= config.teams.teamNameMin && v.length <= config.teams.teamNameMax ? { ok: true, value: v } : { ok: false, issues: ['name'] };
}

export function validateComment(body: unknown): Validated<string> {
  if (typeof body !== 'string') return { ok: false, issues: ['body'] };
  // Plain text only: comments keep line breaks, other control characters are refused.
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u0009\u000B-\u001F\u007F]/.test(body)) return { ok: false, issues: ['body'] };
  const v = body.trim();
  return v.length >= 1 && v.length <= config.teams.commentMax ? { ok: true, value: v } : { ok: false, issues: ['body'] };
}

export function validateInvitationLabel(label: unknown): Validated<string | undefined> {
  if (label === undefined) return { ok: true, value: undefined };
  if (typeof label !== 'string') return { ok: false, issues: ['label'] };
  const v = cleanLine(label);
  return v.length <= config.teams.invitationLabelMax ? { ok: true, value: v === '' ? undefined : v } : { ok: false, issues: ['label'] };
}

/** Tags are trimmed, lower-cased and de-duplicated (OQ-24: case-insensitive, trimmed). */
export const normalizeTags = (tags: readonly string[]): string[] => [...new Set(tags.map((t) => cleanLine(t).toLowerCase()).filter((t) => t !== ''))];

const SPOT_KEYS = ['x', 'y', 'hold'];

function checkSpot(v: unknown, path: string, issues: string[]): void {
  if (!isRec(v)) return void issues.push(`${path}: not an object`);
  onlyKeys(v, SPOT_KEYS, path, issues);
  const { court } = config;
  if (!isInt(v['x']) || v['x'] < -court.margin || v['x'] > court.width + court.margin) issues.push(`${path}.x`);
  if (!isInt(v['y']) || v['y'] < -court.margin || v['y'] > court.height + court.margin) issues.push(`${path}.y`);
  const hold = v['hold'];
  if (hold !== undefined) {
    if (!isRec(hold)) return void issues.push(`${path}.hold`);
    onlyKeys(hold, ['by', 'angle'], `${path}.hold`, issues);
    if (!isStr(hold['by'], 1, 32)) issues.push(`${path}.hold.by`);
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
  if (!Array.isArray(pieces) || pieces.length < 1 || pieces.length > config.teams.maxPieces) issues.push('content.pieces');
  else {
    pieces.forEach((p: unknown, i) => {
      const at = `content.pieces[${i}]`;
      if (!isRec(p)) return void issues.push(`${at}: not an object`);
      onlyKeys(p, ['id', 'side', 'kind', 'number', 'rosterId', 'stickerId'], at, issues);
      if (!isStr(p['id'], 1, 32)) issues.push(`${at}.id`);
      else if (ids.has(p['id'])) issues.push(`${at}.id: duplicate`);
      else ids.add(p['id']);
      if (p['side'] !== 1 && p['side'] !== 2) issues.push(`${at}.side`);
      if (p['kind'] !== 'player' && p['kind'] !== 'gk' && p['kind'] !== 'ball') issues.push(`${at}.kind`);
      if (p['number'] !== undefined && !isStr(p['number'], 0, config.text.pieceNumberMax)) issues.push(`${at}.number`);
      for (const k of ['rosterId', 'stickerId']) if (p[k] !== undefined && !isStr(p[k], 1, 64)) issues.push(`${at}.${k}`);
    });
  }

  const initial = c['initial'];
  if (!isRec(initial)) issues.push('content.initial');
  else {
    for (const [k, v] of Object.entries(initial)) {
      if (!ids.has(k)) issues.push(`content.initial.${k}: unknown piece`);
      checkSpot(v, `content.initial.${k}`, issues);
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
        if (!isStr(a['pieceId'], 1, 32)) return void issues.push(`${aa}.pieceId`);
        if (!ids.has(a['pieceId'])) issues.push(`${aa}.pieceId: unknown piece`);
        if (seen.has(a['pieceId'])) issues.push(`${aa}.pieceId: one action per piece per step`);
        seen.add(a['pieceId']);
        checkSpot(a['to'], `${aa}.to`, issues);
      });
    });
  }
  return issues;
}

/** A tactic to save: name (1 to 60, required), tags, visibility and the content. Returns the normalised input (trimmed name, clean tags). */
export function validateTactic(input: unknown): Validated<TacticInput> {
  if (!isRec(input)) return { ok: false, issues: ['input: not an object'] };
  const issues: string[] = [];
  onlyKeys(input, ['title', 'tags', 'visibility', 'content'], 'input', issues);
  const title = typeof input['title'] === 'string' ? cleanLine(input['title']) : '';
  if (title.length < 1 || title.length > config.teams.tacticTitleMax) issues.push('title');
  const rawTags = input['tags'];
  let tags: string[] = [];
  if (!Array.isArray(rawTags) || rawTags.length > config.teams.tagsMax || rawTags.some((t) => !isStr(t, 1, config.teams.tagMax))) issues.push('tags');
  else tags = normalizeTags(rawTags as string[]);
  if (input['visibility'] !== 'private' && input['visibility'] !== 'team') issues.push('visibility');
  issues.push(...validateTacticContent(input['content']));
  if (issues.length > 0) return { ok: false, issues };
  return { ok: true, value: { title, tags, visibility: input['visibility'] as TacticInput['visibility'], content: input['content'] as TacticInput['content'] } };
}
