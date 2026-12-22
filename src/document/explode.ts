import type { Board, CutFrom, Dimension, SloydDocument } from './types';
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
import { biscuitJoints, splineJoints } from './splines';
import { keyJoints } from './keyedMiters';
import { miterSlotsOf, slotFace, type SlotFace } from './miterSlots';
import { miterKeysOf } from './miterKeys';
import { biscuitSlotsOf, faceSlotFace } from './biscuitSlots';
import { camJointEnds } from './camJoint';
import { slideWays, slidingJointsOf } from './slidingJoints';
import { housedDirections, housings, type WayOut } from './housings';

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
/** A slot face's inward normal (into the part's wood) as a world direction. */
const normalOf = (b: Board, f: SlotFace): Vec3 => {
  const at = (p: readonly number[]) => toWorld(b, { length: p[0]!, width: p[1]!, thickness: p[2]! });
  return unit(sub(at([f.o[0] + f.n[0], f.o[1] + f.n[1], f.o[2] + f.n[2]]), at(f.o)));
};
const worldDir = (w: WayOut): Vec3 => { const v: Vec3 = [0, 0, 0]; v[w.k] = w.sign; return v; };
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
 * JOINTED: it keeps its place in its assembly.
 *
 * Fu 1142 (explode every joint spec, X1–X7): where the joint itself says which way is off, the sense is ITS, not the centres': a
 * splined, biscuited or keyed miter and a face biscuit move each part along its own glue face's inward normal; a cam lock moves
 * the locked part back from its end. Then the HOUSINGS (`housings.ts`: dados, grooves, rabbets, laps, cut tenons) of every pair
 * no named joint joins. Pins add nothing: a pin is a bore through a joint already here.
 */
function jointDirections(doc: SloydDocument): ReadonlyMap<string, readonly Vec3[]> {
  const hit = jointCache.get(doc);
  if (hit) return hit;
  const flat = flatDocument(doc);
  const boards = flat.boards;
  const out = new Map<string, Vec3[]>();
  const index = new Map(boards.map((b, i) => [b.id, i] as const));
  const claimed = new Set<string>();
  const pairKey = (i: number, j: number) => `${Math.min(i, j)}|${Math.max(i, j)}`;
  const listOf = (i: number) => {
    const id = boards[i]!.id;
    const list = out.get(id) ?? [];
    out.set(id, list);
    return list;
  };
  const alike = (a: Vec3, b: Vec3) => dot(a, b) > 1 - 1e-6;
  const push = (i: number, dir: Vec3) => { const list = listOf(i); if (!list.some((v) => alike(v, dir))) list.push(dir); };
  /** Each part off its own glue face, along the face's inward normal. */
  const offFaces = (i: number, fi: SlotFace | null, j: number, fj: SlotFace | null) => {
    if (!fi || !fj) return;
    claimed.add(pairKey(i, j));
    push(i, normalOf(boards[i]!, fi));
    push(j, normalOf(boards[j]!, fj));
  };
  const add = (i: number, j: number, axisI: Vec3, axisJ: Vec3) => {
    claimed.add(pairKey(i, j));
    const bi = boards[i]!;
    const bj = boards[j]!;
    const d = sub(centreOf(bi), centreOf(bj));
    for (const [n, axis, sign] of [[i, axisI, 1], [j, axisJ, -1]] as const) {
      listOf(n);
      const s = sign * dot(d, axis);
      if (Math.abs(s) < 1e-6) continue;
      push(n, s > 0 ? axis : [-axis[0], -axis[1], -axis[2]]);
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
  const miterFace = (i: number, id: string, on: (b: Board) => readonly { id: string; end: CutFrom }[]) => {
    const s = on(boards[i]!).find((x) => x.id === id);
    return s ? slotFace(boards[i]!, s.end) : null;
  };
  for (const j of splineJoints(flat)) for (const p of j.pairs) offFaces(j.a, miterFace(j.a, p.sa, miterSlotsOf), j.b, miterFace(j.b, p.sb, miterSlotsOf));
  for (const j of keyJoints(flat)) for (const p of j.pairs) offFaces(j.a, miterFace(j.a, p.ka, miterKeysOf), j.b, miterFace(j.b, p.kb, miterKeysOf));
  const buttFace = (i: number, id: string) => {
    const s = biscuitSlotsOf(boards[i]!).find((x) => x.id === id);
    return s ? faceSlotFace(boards[i]!, s) : null;
  };
  for (const j of biscuitJoints(flat)) {
    for (const p of j.pairs) {
      if (p.kind === 'face') offFaces(j.a, buttFace(j.a, p.sa), j.b, buttFace(j.b, p.sb));
      else offFaces(j.a, miterFace(j.a, p.sa, miterSlotsOf), j.b, miterFace(j.b, p.sb, miterSlotsOf));
    }
  }
  for (const c of camJointEnds(flat)) {
    const [i, j] = [index.get(c.a)!, index.get(c.b)!];
    claimed.add(pairKey(i, j));
    push(i, worldDir({ k: c.k, sign: c.side === 1 ? -1 : 1 }));
    push(j, worldDir({ k: c.k, sign: c.side }));
  }
  // A sliding dovetail (sliding dovetails spec S8) is locked along its tail: it slides out of the socket's open end, toward the side the
  // tail's centre already lies when both ends are open.
  for (const j of slidingJointsOf(boards)) {
    claimed.add(pairKey(j.tail, j.socket));
    const ways = slideWays(boards[j.socket]!, boards[j.socket]!.cuts.find((c) => c.id === j.cut)!);
    const d = sub(centreOf(boards[j.tail]!), centreOf(boards[j.socket]!));
    const w = ways.length > 1 ? ways.find((x) => x.sign * d[x.k]! > 1e-6) ?? ways.find((x) => x.sign === 1)! : ways[0];
    if (!w) continue;
    push(j.tail, worldDir(w));
    listOf(j.socket);
  }
  // Last, the pairs no named joint joins (spec X5, X6).
  const housed = new Map<number, { ways: WayOut[]; away: Vec3 }[]>();
  for (const h of housings(boards, (a, b) => claimed.has(pairKey(a, b)))) {
    const d = sub(centreOf(boards[h.a]!), centreOf(boards[h.b]!));
    const back = h.ways.map((w): WayOut => ({ k: w.k, sign: w.sign === 1 ? -1 : 1 }));
    for (const [i, ways, away] of [[h.a, h.ways, d], [h.b, back, sub([0, 0, 0], d)]] as const) {
      housed.set(i, [...(housed.get(i) ?? []), { ways, away }]);
    }
  }
  for (const [i, its] of housed) {
    const list = listOf(i);
    for (const w of housedDirections(its, (x) => list.some((v) => alike(v, worldDir(x))))) push(i, worldDir(w));
  }
  jointCache.set(doc, out);
  return out;
}

/**
 * A part's directions summed (E4), held so that no joint opens by more than one reach along its own direction (spec X7): pulls
 * nearly alike (a staked seat off four splayed legs) would otherwise add up to several. Square pulls and a frame's two miters
 * never pass 1, so they stand as summed.
 */
function pullOf(dirs: readonly Vec3[]): Vec3 {
  const s: Vec3 = [0, 0, 0];
  for (const v of dirs) for (let k = 0; k < 3; k++) s[k] += v[k]!;
  const most = Math.max(1, ...dirs.map((v) => dot(s, v)));
  return [s[0] / most, s[1] / most, s[2] / most];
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
 * container's centre) is replaced by its joint directions' sum (`jointDirections`, `pullOf`) × `EXPLODE_ALONG` × the piece's largest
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
        const pull = pullOf(dirs);
        for (let k = 0; k < 3; k++) off[k] += w * reach * pull[k]!;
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
