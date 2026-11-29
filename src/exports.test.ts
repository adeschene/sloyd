import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, normalize, relative } from 'node:path';

// "No export without a production importer" (cleanup round, fu 889; code review §4.1). Every exported name a production
// module never imports — read only by tests, or only inside its own file — is either a deliberate test seam or dead code.
// Today's set is the allow-list (`exports.allow.json`); a NEW one fails here: import it from production code, stop
// exporting it, or add it to the list on purpose. A name that later gains a production importer, or is deleted, must leave
// the list (the second test), so the list only shrinks by itself. Regenerate it on purpose with
// `UPDATE_EXPORTS_ALLOW=1 npx vitest run src/exports.test.ts`.
const SRC = __dirname;
const ALLOW = join(SRC, 'exports.allow.json');
const isTestOnly = (p: string) =>
  /\.test\.tsx?$/.test(p) || /Fixtures?\.ts$/.test(p) || /(meshCases|holesSquareCases|test-setup)\.ts$/.test(p);

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? files(p) : /\.tsx?$/.test(n) && !n.endsWith('.d.ts') ? [p] : [];
  });
}
const strip = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
function resolve(from: string, spec: string): string | null {
  if (!spec.startsWith('.')) return null;
  const base = normalize(join(dirname(from), spec));
  for (const c of [base, `${base}.ts`, `${base}.tsx`, join(base, 'index.ts'), join(base, 'index.tsx')]) {
    if (existsSync(c) && statSync(c).isFile()) return c;
  }
  return null;
}
const names = (list: string) => list.split(',').map((s) => s.trim().replace(/^type\s+/, '')).filter(Boolean);

/** `file:name` for every exported name no production module imports (use inside its own file does not make an export
 *  needed). A barrel's by-name re-exports are judged at their home module. */
export function unimportedExports(): string[] {
  const all = files(SRC);
  const text = new Map(all.map((p) => [p, strip(readFileSync(p, 'utf8'))]));
  const exported = new Map<string, Set<string>>(); // file -> names it declares or re-exports by name
  const named = new Map<string, Map<string, [string, string]>>(); // file -> alias -> [origin file, origin name]
  const stars = new Map<string, string[]>(); // file -> `export *` targets
  for (const [p, s] of text) {
    const own = new Set<string>();
    for (const m of s.matchAll(/^export\s+(?:declare\s+)?(?:default\s+)?(?:async\s+function|function\*?|const|let|var|class|abstract\s+class|type|interface|enum)\s+([A-Za-z_$][\w$]*)/gm)) own.add(m[1]!);
    for (const m of s.matchAll(/^export\s+(?:type\s+)?\{([^}]*)\}\s*(?:from\s+['"]([^'"]+)['"])?/gm)) {
      const target = m[2] ? resolve(p, m[2]) : null;
      for (const part of names(m[1]!)) {
        const [orig, alias] = part.includes(' as ') ? part.split(' as ').map((x) => x.trim()) as [string, string] : [part, part];
        own.add(alias);
        if (target) (named.get(p) ?? named.set(p, new Map()).get(p)!).set(alias, [target, orig]);
      }
    }
    for (const m of s.matchAll(/^export\s+\*\s+from\s+['"]([^'"]+)['"]/gm)) {
      const t = resolve(p, m[1]!);
      if (t) (stars.get(p) ?? stars.set(p, []).get(p)!).push(t);
    }
    exported.set(p, own);
  }
  const origin = (file: string, name: string, seen = new Set<string>()): [string, string] => {
    const key = `${file}:${name}`;
    if (seen.has(key)) return [file, name];
    seen.add(key);
    const n = named.get(file)?.get(name);
    if (n) return origin(n[0], n[1], seen);
    for (const t of stars.get(file) ?? []) if (exported.get(t)?.has(name) || stars.has(t)) {
      const o = origin(t, name, seen);
      if (exported.get(o[0])?.has(o[1])) return o;
    }
    return [file, name];
  };
  const used = new Set<string>(); // `file:name` imported by production
  const wholeFile = new Set<string>(); // files a production module imports as a namespace or dynamically
  for (const [p, s] of text) {
    if (isTestOnly(p)) continue;
    for (const m of s.matchAll(/import\s+(?:type\s+)?([^;]*?)\s+from\s+['"]([^'"]+)['"]/g)) {
      const t = resolve(p, m[2]!);
      if (!t) continue;
      const clause = m[1]!;
      if (clause.includes('* as')) wholeFile.add(t);
      const braces = /\{([^}]*)\}/.exec(clause);
      if (braces) for (const part of names(braces[1]!)) { const [f, n] = origin(t, part.split(' as ')[0]!.trim()); used.add(`${f}:${n}`); used.add(`${t}:${part.split(' as ')[0]!.trim()}`); }
      if (/^\s*[A-Za-z_$][\w$]*\s*(,|$)/.test(clause)) used.add(`${t}:default`);
    }
    for (const m of s.matchAll(/import\(\s*['"]([^'"]+)['"]\s*\)/g)) { const t = resolve(p, m[1]!); if (t) wholeFile.add(t); }
  }
  const out: string[] = [];
  for (const [p, own] of exported) {
    if (isTestOnly(p)) continue;
    for (const n of own) {
      if (wholeFile.has(p)) continue;
      const isReexport = named.get(p)?.has(n);
      if (isReexport) continue; // the barrel's own re-exports were trimmed by hand; their origin is judged at home
      if (used.has(`${p}:${n}`)) continue;
      // `export default function App` is imported as the default
      if (used.has(`${p}:default`) && new RegExp(`export\\s+default\\s+(?:function\\s+|class\\s+)?${n}\\b`).test(text.get(p)!)) continue;
      out.push(`${relative(SRC, p)}:${n}`);
    }
  }
  return out.sort();
}

describe('exports without a production importer (code review §4.1)', () => {
  const now = unimportedExports();
  if (process.env.UPDATE_EXPORTS_ALLOW) writeFileSync(ALLOW, `${JSON.stringify(now, null, 1)}\n`);
  const allow: string[] = JSON.parse(readFileSync(ALLOW, 'utf8'));

  it('no NEW export lacks a production importer', () => {
    expect(now.filter((x) => !allow.includes(x))).toEqual([]);
  });
  it('the allow-list names only exports that still lack one (it shrinks as they gain an importer or go)', () => {
    expect(allow.filter((x) => !now.includes(x))).toEqual([]);
  });
});
