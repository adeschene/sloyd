import type { Board, Dimension, SloydDocument } from './types';
import type { Vec3 } from './frames';
import { containerAt, flatDocument, parentPath, worldParts } from './tree';
import { partBounds } from './worldBounds';
import { toWorld } from './snapPoints';
import { tenonJoints } from './tenonJoints';
import { mortiseJoints } from './mortiseJoints';
import { looseTenonJoints } from './looseTenons';
import { dowelMouth, dowelPairings } from './dowelJoints';
import { fingerCorners } from './boxJoints';
import { storedCorners } from './dovetails';

/** Slider 0..1 → amount (spec §3). Callers apply it; tuned by eye with the user. */
export const EXPLODE_SPREAD = 1;
/**
 * The weight of every level below the top one (spec §3, amended). MUST stay below 1: with equal
 * weights the per-level terms telescope to `amount·(centre(part) − centre(root))`, plain radial
 * explode, and an assembly no longer moves out as a unit.
 */
export const EXPLODE_INNER = 0.5;

/**
 * How the parts move apart (fu 257, explode along joints spec E1): `'centre'`, the hierarchical radial explode (option B, the
 * default); `'joints'`, each jointed part along the directions its joints slide apart (option C). View state, never stored.
 */
export type ExplodeMode = 'centre' | 'joints';

/** Along joints (spec E4): a jointed part moves this share of the piece's largest extent per joint direction, at amount 1. */
const EXPLODE_ALONG = 0.3;

const ROOT = '';
const cache = new WeakMap<SloydDocument, Map<string, ReadonlyMap<string, Vec3>>>();
const jointCache = new WeakMap<SloydDocument, ReadonlyMap<string, readonly Vec3[]>>();

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a: Vec3): Vec3 => { const n = Math.hypot(a[0], a[1], a[2]); return [a[0] / n, a[1] / n, a[2] / n]; };
const ORIGIN = { length: 0, width: 0, thickness: 0 };
/** A part's local dimension as a world axis (unit; a turn, posture and lean all read through `toWorld`). */
const axisOf = (b: Board, dim: Dimension): Vec3 => unit(sub(toWorld(b, { ...ORIGIN, [dim]: 1 }), toWorld(b, ORIGIN)));
const centreOf = (b: Board): Vec3 => {
  const r = partBounds(b);
  return [(r.min[0] + r.max[0]) / 2, (r.min[1] + r.max[1]) / 2, (r.min[2] + r.max[2]) / 2];
};

/**
 * Each jointed part's directions apart (spec E2, E3), by occurrence id, cached per document. Every recognised joint gives each
 * of its two parts an ENGAGEMENT AXIS (spec E2's table): a round or rect tenon's own length axis (both parts); a loose tenon's
 * mortise-face normal (both); a dowel's bore axis (both); a box-jointed or dovetailed corner, the PARTNER's jointed run axis (a
 * drawer front slides off along the side's length). The sense is the one pointing from the partner's centre to the part's own
 * (spec E3), so each part moves AWAY from what it is joined to; an axis square to that line gives nothing. Directions alike to
 * 1e-6 count once, so a part joined twice the same way moves once that way, and opposite ones cancel: an apron tenoned into
 * two legs stays, and the legs move out. A part in the map but with no directions (all cancelled, or square) is still
 * JOINTED: it keeps its place in its assembly. Recognised: round tenons, rect tenons, loose tenons and Dominos, dowels, box
 * joints, dovetails. Not (spec §4): splines, biscuits, keys, cams, pins.
 */
function jointDirections(doc: SloydDocument): ReadonlyMap<string, readonly Vec3[]> {
  const hit = jointCache.get(doc);
  if (hit) return hit;
  const flat = flatDocument(doc);
  const boards = flat.boards;
  const out = new Map<string, Vec3[]>();
  const index = new Map(boards.map((b, i) => [b.id, i] as const));
  const add = (i: number, j: number, axisI: Vec3, axisJ: Vec3) => {
    const bi = boards[i]!;
    const bj = boards[j]!;
    const d = sub(centreOf(bi), centreOf(bj));
    for (const [b, axis, sign] of [[bi, axisI, 1], [bj, axisJ, -1]] as const) {
      const list = out.get(b.id) ?? [];
      out.set(b.id, list);
      const s = sign * dot(d, axis);
      if (Math.abs(s) < 1e-6) continue;
      const dir: Vec3 = s > 0 ? axis : [-axis[0], -axis[1], -axis[2]];
      if (!list.some((v) => dot(v, dir) > 1 - 1e-6)) list.push(dir);
    }
  };
  for (const j of tenonJoints(flat)) {
    const ax = axisOf(boards[j.a]!, 'length');
    add(j.a, j.b, ax, ax);
  }
  for (const j of mortiseJoints(flat)) {
    const ax = axisOf(boards[j.tenonPart]!, 'length');
    add(j.tenonPart, j.mortisePart, ax, ax);
  }
  for (const j of looseTenonJoints(flat)) {
    const m = boards[j.a]!.mortises?.find((x) => x.id === j.pairs[0]!.ma);
    if (!m) continue;
    const ax = axisOf(boards[j.a]!, m.face);
    add(j.a, j.b, ax, ax);
  }
  for (const j of dowelPairings(flat)) {
    const row = boards[j.a]!.holes.find((r) => r.id === j.pairs[0]!.rowA);
    if (!row) continue;
    const ax = unit(dowelMouth(boards[j.a]!, row).u as Vec3);
    add(j.a, j.b, ax, ax);
  }
  for (const c of fingerCorners(boards)) {
    const [e0, e1] = c.ends;
    add(e0.part, e1.part, axisOf(boards[e1.part]!, e1.dim), axisOf(boards[e0.part]!, e0.dim));
  }
  for (const { pair: [d0, d1], parts: [p0, p1] } of storedCorners(boards)) {
    const i = index.get(p0.id);
    const j = index.get(p1.id);
    if (i === undefined || j === undefined || i === j) continue;
    add(i, j, axisOf(boards[j]!, d1.dim), axisOf(boards[i]!, d0.dim));
  }
  jointCache.set(doc, out);
  return out;
}

/** ['', 'A', 'A/B', 'A/B/p'] for occurrence 'A/B/p'. */
function chainOf(id: string): string[] {
  const out = [id];
  for (let p = parentPath(id); p !== null; p = parentPath(p)) out.unshift(p);
  return [ROOT, ...out];
}

/**
 * Each placed part's exploded offset, by occurrence id. Hidden parts count toward centres, so a
 * part never jumps when another is hidden. The whole exploded set is then lifted by
 * `dy = max(0, assembledMinY − explodedMinY)`, so the lowest part never goes below the assembled
 * piece's lowest point (the user's ruling of 2026-10-11, after the browser pass). Pure; cached
 * per (document object, amount).
 *
 * A container with ONE child is not a level (fu 264): it cannot spread anything, so the first level
 * that actually branches takes full weight and only the levels below it take EXPLODE_INNER. Without
 * this, a piece wrapped in a single assembly exploded at INNER spread — its first term is zero.
 *
 * `mode` `'joints'` (fu 257, explode along joints spec E5): the same, but a JOINTED part's own term (its offset from its
 * container's centre) is replaced by its joint directions' sum (`jointDirections`) × `EXPLODE_ALONG` × the piece's largest
 * extent, at that term's weight. Assemblies still move out as units; an unjointed part keeps its radial term; the floor lift
 * is the same. Cached per (document, mode, amount).
 */
export function explodeOffsets(doc: SloydDocument, amount: number, mode: ExplodeMode = 'centre'): ReadonlyMap<string, Vec3> {
  let byAmount = cache.get(doc);
  if (!byAmount) { byAmount = new Map(); cache.set(doc, byAmount); }
  const key = `${mode}|${amount}`;
  const hit = byAmount.get(key);
  if (hit) return hit;

  const parts = worldParts(doc);
  const lo = new Map<string, Vec3>();
  const hi = new Map<string, Vec3>();
  // Real bounds (splayed legs spec §6.1 R2): a leaning part's centre is its leaned bodies'; an unleaned part's box is
  // `position` to `position + boardExtents`, today's numbers.
  const real = new Map(parts.map((b) => [b.id, partBounds(b)] as const));
  for (const b of parts) {
    const r = real.get(b.id)!;
    const min: Vec3 = [r.min[0], r.min[1], r.min[2]];
    const max: Vec3 = [r.max[0], r.max[1], r.max[2]];
    for (const key of chainOf(b.id)) {
      const l = lo.get(key);
      const h = hi.get(key);
      lo.set(key, l ? [Math.min(l[0], min[0]), Math.min(l[1], min[1]), Math.min(l[2], min[2])] : min);
      hi.set(key, h ? [Math.max(h[0], max[0]), Math.max(h[1], max[1]), Math.max(h[2], max[2])] : max);
    }
  }
  const centre = (key: string): Vec3 => {
    const l = lo.get(key)!;
    const h = hi.get(key)!;
    return [(l[0] + h[0]) / 2, (l[1] + h[1]) / 2, (l[2] + h[2]) / 2];
  };

  const branches = new Map<string, boolean>();
  const branching = (key: string): boolean => {
    let v = branches.get(key);
    if (v === undefined) {
      const c = containerAt(doc, key === ROOT ? null : key);
      v = c !== null && c.boards.length + c.instances.length > 1;
      branches.set(key, v);
    }
    return v;
  };

  const joints = mode === 'joints' && parts.length > 0 ? jointDirections(doc) : null;
  const reach = parts.length > 0 ? Math.max(...[0, 1, 2].map((k) => hi.get(ROOT)![k]! - lo.get(ROOT)![k]!)) * EXPLODE_ALONG : 0;
  const out = new Map<string, Vec3>();
  for (const b of parts) {
    const chain = chainOf(b.id);
    const off: Vec3 = [0, 0, 0];
    let branched = false; // has a branching level been passed above this term?
    const dirs = joints?.get(b.id);
    for (let i = 1; i < chain.length; i++) {
      const w = amount * (branched ? EXPLODE_INNER : 1);
      if (branching(chain[i - 1]!)) branched = true;
      if (dirs && i === chain.length - 1) {
        // The part's own term, along its joints (spec E5).
        for (const v of dirs) for (let k = 0; k < 3; k++) off[k] += w * reach * v[k]!;
        continue;
      }
      const c1 = centre(chain[i]!);
      const c0 = centre(chain[i - 1]!);
      for (let k = 0; k < 3; k++) off[k] += w * (c1[k] - c0[k]);
    }
    out.set(b.id, off);
  }
  let assembledMinY = Infinity;
  let explodedMinY = Infinity;
  // The floor lift on the REAL minimum Y (R2): a leaning part's pre-lean box bottom is not where its foot is.
  for (const b of parts) {
    const minY = real.get(b.id)!.min[1];
    assembledMinY = Math.min(assembledMinY, minY);
    explodedMinY = Math.min(explodedMinY, minY + out.get(b.id)![1]);
  }
  const dy = parts.length > 0 ? Math.max(0, assembledMinY - explodedMinY) : 0;
  if (dy > 0) for (const off of out.values()) off[1] += dy;
  byAmount.set(key, out);
  return out;
}
