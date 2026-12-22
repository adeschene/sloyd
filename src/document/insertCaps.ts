import type { V3 } from './angleCuts';
import { biscuitSlotsOf, faceBiscuitLens, hasBiscuitSlots } from './biscuitSlots';
import type { CapDrawing, P2 } from './drawing';
import type { ConvexPiece } from './hulls';
import { keyHalves, keyJoints } from './keyedMiters';
import { hasMiterKeys } from './miterKeys';
import { hasBlindMortise, looseJointsOf, looseTenonHalves } from './looseTenons';
import { biscuitLens, hasMiterSlots, isThroughSlot, miterSlotsOf, slotPrism } from './miterSlots';
import { SECTION_EPS, unionOutline } from './outline';
import { sectionAxisIndex, type Section } from './section';
import { sectionViewOf } from './sectionView';
import { toWorld } from './snapPoints';
import { biscuitJoints, splineJoints, throughSplineHalves } from './splines';
import { flatDocument, worldParts } from './tree';
import type { Board, SloydDocument } from './types';
import { dot } from './vec';

/**
 * What FILLS a joint's slot where a section cuts it (fu 796, 805, 838; inv 51): splines (through and stopped), keys, loose tenons
 * (Dominos too) and biscuits, in the viewport's caps and on the Plans section. A part's own cap (`sectionCaps`) still has the
 * slot's VOID, untouched: what fills it depends on the partner part, so it is worked out here, per document, and never enters a
 * part's cap, its outline, its cache or its snap points. A slot with no partner, or a faulted one, is in no joint: it stays void.
 */

/** One insert's half in one part, part-local: each convex piece's vertices. `key` is shared by the two halves of one insert (it
 *  is one piece of wood); `material` null is a biscuit (hardware, no material of the document's). */
export interface InsertHalf { key: string; material: string | null; pieces: readonly (readonly V3[])[] }

type Halves = ReadonlyMap<string, readonly { pieces: ConvexPiece[]; material: string }[]>;

const CACHE = new WeakMap<SloydDocument, ReadonlyMap<string, readonly InsertHalf[]>>();
const NONE: ReadonlyMap<string, readonly InsertHalf[]> = new Map();

/** Every joined insert's halves by flat part id (a world part's id), once per document object; the empty map WITHOUT a flatten
 *  when no part has a slot, a kerf or a blind mortise. */
export function jointInserts(doc: SloydDocument): ReadonlyMap<string, readonly InsertHalf[]> {
  const hit = CACHE.get(doc);
  if (hit) return hit;
  const parts = worldParts(doc);
  const slotted = parts.some(hasMiterSlots);
  const keyed = parts.some(hasMiterKeys);
  const loose = parts.some(hasBlindMortise);
  const built = slotted || keyed || loose || parts.some(hasBiscuitSlots) ? build(doc, slotted, keyed, loose) : NONE;
  CACHE.set(doc, built);
  return built;
}

function build(doc: SloydDocument, slotted: boolean, keyed: boolean, loose: boolean): ReadonlyMap<string, readonly InsertHalf[]> {
  const flat = flatDocument(doc);
  const out = new Map<string, InsertHalf[]>();
  const push = (b: Board, h: InsertHalf) => { const l = out.get(b.id); if (l) l.push(h); else out.set(b.id, [h]); };
  /** The drawn halves (`throughSplineHalves` and kin) come per part, in their joints' pair order: walking the same joints and
   *  taking each part's next half says which two are one piece. */
  const pairUp = (kind: string, halves: Halves, joints: readonly { a: number; b: number; pairs: readonly unknown[] }[], drawn: (j: number, k: number) => boolean) => {
    const at = new Map<string, number>();
    joints.forEach((j, n) => j.pairs.forEach((_, k) => {
      if (!drawn(n, k)) return;
      for (const i of [j.a, j.b]) {
        const b = flat.boards[i]!;
        const m = at.get(b.id) ?? 0;
        at.set(b.id, m + 1);
        const h = halves.get(b.id)?.[m];
        if (h && h.pieces.length > 0) push(b, { key: `${kind}:${n}:${k}`, material: h.material, pieces: h.pieces.map((p) => p.verts) });
      }
    }));
  };
  if (slotted) {
    const joints = splineJoints(flat);
    const slot = (i: number, id: string) => miterSlotsOf(flat.boards[i]!).find((s) => s.id === id)!;
    pairUp('spline', throughSplineHalves(flat, joints), joints, (n, k) => isThroughSlot(slot(joints[n]!.a, joints[n]!.pairs[k]!.sa)));
    // A STOPPED spline has no drawn half (it never shows from outside): its slot's prism, exactly.
    joints.forEach((j, n) => j.pairs.forEach((p, k) => {
      const sa = slot(j.a, p.sa);
      if (isThroughSlot(sa)) return;
      const material = sa.material ?? flat.boards[j.a]!.material;
      for (const [i, s] of [[j.a, sa], [j.b, slot(j.b, p.sb)]] as const) {
        const q = slotPrism(flat.boards[i]!, s);
        if (q) push(flat.boards[i]!, { key: `spline:${n}:${k}`, material, pieces: [[...q.mouth, ...q.floor]] });
      }
    }));
  }
  if (keyed) pairUp('key', keyHalves(flat), keyJoints(flat), () => true);
  if (loose) { const joints = looseJointsOf(doc); pairUp('loose', looseTenonHalves(flat, joints), joints, () => true); }
  // A biscuit fills its slot: the DRAWN lens, which is what the cap cuts away (inv 68, 70).
  biscuitJoints(flat).forEach((j, n) => j.pairs.forEach((p, k) => {
    for (const [i, id] of [[j.a, p.sa], [j.b, p.sb]] as const) {
      const b = flat.boards[i]!;
      const lens = p.kind === 'miter'
        ? biscuitLens(b, miterSlotsOf(b).find((s) => s.id === id)!, 'drawn')
        : faceBiscuitLens(b, biscuitSlotsOf(b).find((s) => s.id === id)!, 'drawn');
      if (lens) push(b, { key: `biscuit:${n}:${k}`, material: null, pieces: [[...lens.near, ...lens.far]] });
    }
  }));
  return out;
}

interface InsertCap { key: string; material: string | null; pieces: V3[][] }

/** Where the section cuts `board`'s inserts, in world inches where the part is DRAWN (lean and explode offset included, as
 *  `sectionCaps`' are), each piece counter-clockwise in the plane's two axes in index order. */
export function insertCaps(board: Board, halves: readonly InsertHalf[], s: Section, offset?: readonly number[]): InsertCap[] {
  return halves.flatMap((h) => {
    const pieces = h.pieces.flatMap((verts) => {
      const w = verts.map((p): V3 => {
        const q = toWorld(board, { length: p[0], width: p[1], thickness: p[2] });
        return offset ? [q[0] + offset[0]!, q[1] + offset[1]!, q[2] + offset[2]!] : q;
      });
      const cut = sliceHull(w, s);
      return cut ? [cut] : [];
    });
    return pieces.length > 0 ? [{ key: h.key, material: h.material, pieces }] : [];
  });
}

/** Square inches under which a cut is no cut (a plane along an edge). */
const MIN_AREA = 1e-9;

/** The convex hull of `verts` cut by the plane: the hull of the vertices ON it and of every crossing between a vertex on each
 *  side. Null when nothing of the solid is left on the kept side (a plane flush with a face caps it only from the kept side, as
 *  `sectionCaps` does a body's). */
function sliceHull(verts: readonly V3[], s: Section): V3[] | null {
  const k = sectionAxisIndex(s.axis);
  const [i, j] = [0, 1, 2].filter((d) => d !== k) as [number, number];
  const kept: V3[] = [], gone: V3[] = [], pts: P2[] = [];
  for (const v of verts) {
    const g = s.flip ? v[k]! - s.at : s.at - v[k]!;
    if (Math.abs(g) <= SECTION_EPS) pts.push([v[i]!, v[j]!]);
    else (g > 0 ? kept : gone).push(v);
  }
  if (kept.length === 0) return null;
  for (const a of kept) for (const b of gone) {
    const t = (s.at - a[k]!) / (b[k]! - a[k]!);
    pts.push([a[i]! + t * (b[i]! - a[i]!), a[j]! + t * (b[j]! - a[j]!)]);
  }
  const ring = hull2(pts);
  let area = 0;
  ring.forEach((p, n) => { const q = ring[(n + 1) % ring.length]!; area += (p[0] * q[1] - q[0] * p[1]) / 2; });
  if (area <= MIN_AREA) return null;
  return ring.map((p) => { const o: V3 = [0, 0, 0]; o[k] = s.at; o[i] = p[0]; o[j] = p[1]; return o; });
}

/** The 2D hull, counter-clockwise (monotone chain); points on an edge, or a rounding off it, are dropped. The points are put on a
 *  1e-9 grid first: the chain sorts by x, and an edge along y whose ends differ in x by 1e-15 would be walked out of order and lose
 *  its corner (measured on a leaning part's biscuit). */
function hull2(pts: readonly P2[]): P2[] {
  const grid = (v: number) => Math.round(v * 1e9) / 1e9;
  const ps = pts.map((p): P2 => [grid(p[0]), grid(p[1])]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const chain = (from: readonly P2[]) => {
    const h: P2[] = [];
    for (const p of from) {
      while (h.length >= 2) {
        const [a, b] = [h[h.length - 2]!, h[h.length - 1]!];
        if ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) > 1e-12) break;
        h.pop();
      }
      h.push(p);
    }
    return h.slice(0, -1);
  };
  return [...chain(ps), ...chain([...ps].reverse())];
}

/** The inserts on the Plans section, projected as `drawView`'s caps are: ONE entry per insert (its halves together, so it takes
 *  one hatch and no line is drawn where they meet at the joint), `part` its key. */
export function insertDrawings(parts: readonly Board[], inserts: ReadonlyMap<string, readonly InsertHalf[]>, s: Section): CapDrawing[] {
  const by = new Map<string, V3[][]>();
  for (const b of parts) {
    for (const c of insertCaps(b, inserts.get(b.id) ?? [], s)) by.set(c.key, [...(by.get(c.key) ?? []), ...c.pieces]);
  }
  const view = sectionViewOf(s);
  const proj = (p: V3): P2 => [dot(p, view.right), dot(p, view.up)];
  return [...by].map(([key, pieces]) => ({
    part: `insert:${key}`,
    polys: pieces.map((poly) => poly.map(proj)),
    outline: unionOutline(pieces, sectionAxisIndex(s.axis)).map(([a, b]) => ({ a: proj(a), b: proj(b), part: `insert:${key}` })),
  }));
}
