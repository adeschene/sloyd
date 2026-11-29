import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, normalize, relative, sep } from 'node:path';

// CLAUDE.md's layer order, checked mechanically (cleanup round, fu 889). Each layer depends only on the ones before it; a
// runtime import that breaks the order fails here. `import type` is not a runtime edge (the dialogs read the hooks' run
// types), and test files and test-only modules are not production. The root's `textEntry.ts` imports nothing, so any layer
// may read it; the rest of the root (App, main, the use* hooks) is the top and may import anything.
const ALLOWED: Record<string, readonly string[]> = {
  units: [],
  document: ['units'],
  store: ['document', 'units'],
  storage: ['document', 'units'],
  llm: [],
  generate: ['document', 'llm', 'units'],
  viewport: ['document', 'store', 'units', 'textEntry'],
  // panels import generate/ and llm/ for the four AI dialogs (code review §4.3, written into the layer order here).
  panels: ['document', 'store', 'storage', 'units', 'generate', 'llm', 'textEntry'],
};

const SRC = join(__dirname);
const isTestOnly = (p: string) =>
  /\.test\.tsx?$/.test(p) || /Fixtures?\.ts$/.test(p) || /(meshCases|holesSquareCases|test-setup)\.ts$/.test(p);

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? files(p) : /\.tsx?$/.test(n) ? [p] : [];
  });
}

/** `textEntry` for the root leaf, the folder name for a layer, `(root)` for the rest of the root. */
function layerOf(p: string): string {
  const parts = relative(SRC, p).split(sep);
  // A bare folder specifier (`'../storage'`) resolves to the folder itself: its index belongs to that layer.
  if (parts.length > 1 || !/\.tsx?$/.test(parts[0]!) && existsSync(p) && statSync(p).isDirectory()) return parts[0]!;
  return parts[0]!.replace(/\.tsx?$/, '') === 'textEntry' ? 'textEntry' : '(root)';
}

/** Every runtime (non-type) relative import or re-export of `src`, as `[target path, statement]`. */
export function runtimeImports(path: string, text: string): [string, string][] {
  const code = text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
  const out: [string, string][] = [];
  for (const m of code.matchAll(/(?:^|\n)\s*(import|export)\s+(type\s+)?([^;]*?)\s+from\s+['"](\.[^'"]+)['"]/g)) {
    if (m[2]) continue; // `import type …` / `export type … from`
    const clause = m[3]!;
    // `import { type A, type B }`: every name type-only is no runtime edge.
    const braces = /^\{([^}]*)\}$/.exec(clause.trim());
    if (braces && braces[1]!.split(',').map((s) => s.trim()).filter(Boolean).every((s) => s.startsWith('type '))) continue;
    out.push([normalize(join(dirname(path), m[4]!)), m[0].trim()]);
  }
  for (const m of code.matchAll(/import\(\s*['"](\.[^'"]+)['"]\s*\)/g)) out.push([normalize(join(dirname(path), m[1]!)), m[0]]);
  return out;
}

describe('the layer order (CLAUDE.md, Architecture)', () => {
  it('no production module imports a layer its own may not depend on', () => {
    const bad: string[] = [];
    for (const p of files(SRC)) {
      if (isTestOnly(p)) continue;
      const from = layerOf(p);
      if (from === '(root)' || from === 'textEntry') continue;
      for (const [target, stmt] of runtimeImports(p, readFileSync(p, 'utf8'))) {
        const to = layerOf(target);
        if (to === from || ALLOWED[from]?.includes(to)) continue;
        bad.push(`${relative(SRC, p)} (${from}) -> ${to}: ${stmt}`);
      }
    }
    expect(bad).toEqual([]);
  });

  it('textEntry.ts, which every layer may read, imports nothing', () => {
    expect(runtimeImports(join(SRC, 'textEntry.ts'), readFileSync(join(SRC, 'textEntry.ts'), 'utf8'))).toEqual([]);
  });

  it('the parser sees a runtime edge and ignores a type-only one (so the guard can fail)', () => {
    const at = join(SRC, 'units', 'x.ts');
    expect(runtimeImports(at, "import { a } from '../document/b';").length).toBe(1);
    expect(runtimeImports(at, "import type { a } from '../document/b';")).toEqual([]);
    expect(runtimeImports(at, "import { type a, type b } from '../document/b';")).toEqual([]);
    expect(runtimeImports(at, "import { type a, b } from '../document/b';").length).toBe(1);
  });
});
