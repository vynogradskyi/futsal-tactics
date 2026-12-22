import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { IntlMessageFormat } from 'intl-messageformat';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import { enPhase2, type Phase2Key } from '@/i18n/en.phase2';
import { tp } from '@/i18n/phase2';

/** STORY-085 for the account screens: the catalogue is separate (so the production bundle has none of it) but obeys the same rules as `t()`. */
const SRC = join(__dirname, '..', '..', '..', 'src');
const files = (dir: string): string[] =>
  readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? files(p) : /\.(ts|tsx)$/.test(n) ? [p] : [];
  });
const sources = files(SRC).map((p) => ({ path: relative(SRC, p), text: readFileSync(p, 'utf8') }));
const keys = Object.keys(enPhase2) as Phase2Key[];

function icuArgs(message: string): string[] {
  const out = new Set<string>();
  const walk = (els: ReturnType<IntlMessageFormat['getAst']>): void => {
    for (const e of els) {
      if (e.type === 7) continue;
      if (e.type !== 0) out.add((e as { value: string }).value);
      if (e.type === 5 || e.type === 6) for (const o of Object.values((e as { options: Record<string, { value: typeof els }> }).options)) walk(o.value);
    }
  };
  walk(new IntlMessageFormat(message, 'en').getAst());
  return [...out].sort();
}

describe('the account catalogue (src/i18n/en.phase2.ts)', () => {
  it('every message is valid ICU and formats with its own arguments', () => {
    for (const k of keys) {
      const values = Object.fromEntries(icuArgs(enPhase2[k]).map((a) => [a, a === 'kind' ? 'player' : 2]));
      expect(() => tp(k, values), k).not.toThrow();
      expect(tp(k, values), k).not.toMatch(/\{|\}/);
    }
  });

  it('every tp() call with a literal key passes exactly the arguments the message uses', () => {
    const problems: string[] = [];
    for (const s of sources) {
      const sf = ts.createSourceFile(s.path, s.text, ts.ScriptTarget.ES2020, true, s.path.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
      const visit = (n: ts.Node): void => {
        if (ts.isCallExpression(n) && ts.isIdentifier(n.expression) && n.expression.text === 'tp' && n.arguments[0] && ts.isStringLiteral(n.arguments[0])) {
          const key = n.arguments[0].text as Phase2Key;
          const where = `${s.path}:${sf.getLineAndCharacterOfPosition(n.getStart(sf)).line + 1} tp('${key}')`;
          if (!(key in enPhase2)) problems.push(`${where} unknown key`);
          else {
            const needed = icuArgs(enPhase2[key]);
            const second = n.arguments[1];
            if (!second && needed.length > 0) problems.push(`${where} needs ${needed.join(', ')}`);
            if (second && ts.isObjectLiteralExpression(second) && second.properties.every((p) => ts.isPropertyAssignment(p) || ts.isShorthandPropertyAssignment(p))) {
              const given = second.properties.map((p) => (p as ts.PropertyAssignment).name.getText(sf)).sort();
              if (JSON.stringify(given) !== JSON.stringify(needed)) problems.push(`${where} passes ${given.join(', ')} but needs ${needed.join(', ')}`);
            }
          }
        }
        ts.forEachChild(n, visit);
      };
      visit(sf);
    }
    expect(problems).toEqual([]);
  });

  it('no key is unused', () => {
    const body = sources.filter((s) => !s.path.startsWith('i18n/')).map((s) => s.text).join('\n');
    const templates = [...body.matchAll(/tp\(`([a-zA-Z0-9.]*)\$\{[^`]*?\}([a-zA-Z0-9.]*)`/g)].map((m) => ({ pre: m[1]!, post: m[2]! }));
    const roleKeys = body.includes("'role.admin'") && body.includes("'role.teamAdmin'") && body.includes("'role.player'");
    const unused = keys.filter((k) => !(body.includes(`'${k}'`) || body.includes(`"${k}"`) || templates.some((t) => k.startsWith(t.pre) && k.endsWith(t.post)) || (k.startsWith('role.') && roleKeys)));
    expect(unused).toEqual([]);
  });

  it('the guest catalogue and the account catalogue never share a key (one source for each string)', () => {
    return import('@/i18n/en').then(({ en }) => {
      const both = keys.filter((k) => k in en);
      expect(both).toEqual([]);
    });
  });
});
