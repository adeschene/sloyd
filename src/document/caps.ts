import { MAX_MAGNITUDE } from './geometry';
import { HOLE_COUNT_MAX } from './holes';
import { ROOT_STORAGE_ID } from './treeEdit';

/**
 * The size limits of a project (code review R7, D3; the user's ruling 2026-11-23 that edits enforce them too). A file past
 * one hung the app on every reload (L4: a curved part 1e12 wide never finished its edges; 40 rows of 500 holes took 85 s;
 * 17 definitions each placing the next twice expanded to 65,537 parts), and a hang cannot be caught. Measured (R7): the
 * largest real project has 22 parts, 42 holes on a part, 65 in all, sizes and positions to 120"; each cap below is far
 * past that and costs under about 1 s of geometry (holes in a project: about 4.5 s, a bound, not a budget).
 *
 * `capFault` reads the RAW document, so the loader asks it before `repairTree` (whose copies and name passes are what
 * grow); it counts each definition ONCE (memoised) and stops at the first limit crossed, so the count cannot grow either.
 * The store asks it of every edit's result, and `createProject` of every new project, so Sloyd never writes a project
 * it would then refuse to open. Not capped here (R7, recorded): cuts per part and curve chords per part.
 */
export const CAPS = { parts: 2_500, holesPerPart: 1_000, holesPerDocument: 10_000, depth: 32, magnitude: MAX_MAGNITUDE } as const;

export type CapFault =
  | { kind: 'magnitude' }
  | { kind: 'parts' }
  | { kind: 'holes-part'; name: string }
  | { kind: 'holes-document' }
  | { kind: 'depth' };

type Raw = Record<string, unknown>;
const obj = (v: unknown): v is Raw => typeof v === 'object' && v !== null && !Array.isArray(v);
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
/** Past the limit, finite (a non-finite number is the loader's own refusal, worded there). */
const tooBig = (v: unknown) => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) > CAPS.magnitude;
/** A shape the loader keeps: all three sizes positive and finite (`validateSharedFields`); any other claims no id. */
const sized = (s: Raw) => (['length', 'width', 'thickness'] as const).every((k) => typeof s[k] === 'number' && Number.isFinite(s[k]) && (s[k] as number) > 0);
/** The holes a row stores: its count when the loader would keep it, else none. */
const rowHoles = (r: unknown) => (obj(r) && Number.isInteger(r.count) && (r.count as number) >= 1 && (r.count as number) <= HOLE_COUNT_MAX ? (r.count as number) : 0);

/** The first limit `raw` crosses, or null. Never throws; anything malformed counts as nothing (the loader judges it). */
export function capFault(raw: unknown): CapFault | null {
  if (!obj(raw)) return null;
  // A duplicate id resolves to the entry the LOADER keeps, so each map claims an id by the loader's own rule
  // (`validateShapes`, `validateDefinitions`): an entry it drops claims nothing, and a later one may keep the id (R15, M1).
  const shapes = new Map<string, Raw>();
  for (const s of list(raw.shapes)) if (obj(s) && typeof s.id === 'string' && s.id && !shapes.has(s.id) && sized(s)) shapes.set(s.id, s);
  for (const s of shapes.values()) if (tooBig(s.length) || tooBig(s.width) || tooBig(s.thickness)) return { kind: 'magnitude' };
  const defs = new Map<string, Raw>();
  for (const d of list(raw.definitions)) {
    if (obj(d) && typeof d.id === 'string' && d.id && d.id !== ROOT_STORAGE_ID && !defs.has(d.id) && Array.isArray(d.boards)) defs.set(d.id, d);
  }

  /** One container's own parts: a magnitude past the limit, or its part and hole totals (and a part past the hole cap). */
  const own = (boards: unknown[]): CapFault | { parts: number; holes: number } => {
    let holes = 0;
    for (const b of boards) {
      if (!obj(b)) continue;
      if (tooBig(b.length) || tooBig(b.width) || tooBig(b.thickness) || list(b.position).some(tooBig)) return { kind: 'magnitude' };
      const shape = typeof b.shape === 'string' ? shapes.get(b.shape) : undefined;
      const n = list((shape ?? b).holes).reduce<number>((s, r) => s + rowHoles(r), 0);
      if (n > CAPS.holesPerPart) return { kind: 'holes-part', name: typeof b.name === 'string' && b.name.trim() ? b.name.trim() : 'A part' };
      holes += n;
    }
    return { parts: boards.length, holes };
  };
  type Sum = { parts: number; holes: number; depth: number };
  const memo = new Map<string, Sum | CapFault>();
  const onPath = new Set<string>();
  /** A container's totals, its placements expanded; a cycle counts as nothing (repairTree breaks it). */
  const total = (boards: unknown[], instances: unknown[]): Sum | CapFault => {
    const mine = own(boards);
    if ('kind' in mine) return mine;
    const sum: Sum = { parts: mine.parts, holes: mine.holes, depth: 0 };
    for (const i of instances) {
      if (!obj(i) || typeof i.definition !== 'string') continue;
      if (list(i.position).some(tooBig)) return { kind: 'magnitude' };
      const id = i.definition;
      let t = memo.get(id);
      if (t === undefined) {
        const d = defs.get(id);
        if (!d || onPath.has(id)) continue;
        onPath.add(id);
        t = total(list(d.boards), list(d.instances));
        onPath.delete(id);
        memo.set(id, t);
      }
      if ('kind' in t) return t;
      sum.parts += t.parts;
      sum.holes += t.holes;
      sum.depth = Math.max(sum.depth, t.depth + 1);
      if (sum.depth > CAPS.depth) return { kind: 'depth' };
      if (sum.parts > CAPS.parts) return { kind: 'parts' };
      if (sum.holes > CAPS.holesPerDocument) return { kind: 'holes-document' };
    }
    return sum;
  };
  const t = total(list(raw.boards), list(raw.instances));
  if ('kind' in t) return t;
  if (t.parts > CAPS.parts) return { kind: 'parts' };
  if (t.holes > CAPS.holesPerDocument) return { kind: 'holes-document' };
  return null;
}

const n = (v: number) => v.toLocaleString('en-US');
const what = (f: CapFault): string => {
  switch (f.kind) {
    case 'magnitude': return `a size or position past ${n(CAPS.magnitude)} in (254 m)`;
    case 'parts': return `more than ${n(CAPS.parts)} parts, counting every copy`;
    case 'holes-part': return `“${f.name}” with more than ${n(CAPS.holesPerPart)} holes`;
    case 'holes-document': return `more than ${n(CAPS.holesPerDocument)} holes in all`;
    case 'depth': return `assemblies nested more than ${CAPS.depth} deep`;
  }
};

/** The loader's refusal (a `DocumentError` message, shown on open and import). */
export const capLoadSentence = (f: CapFault) => `This project is too large for Sloyd to open: it has ${what(f)}.`;
/** The store's refusal of an edit that would cross a limit. */
export const capEditSentence = (f: CapFault) => `That change wasn’t made: the project would have ${what(f)}, more than Sloyd can open.`;
