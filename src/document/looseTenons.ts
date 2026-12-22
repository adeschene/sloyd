import type { Board, DominoSize, FlatDocument, Mortise, SloydDocument } from './types';
import { dominoDims } from './dominos';
import type { V3 } from './angleCuts';
import { hasStep, isFlared, isThrough, mortiseClearance, mortiseFaults, mortiseGroove, mortiseFrame, mortiseShapes, mortisesOf, roundEnded } from './mortises';
import { HOLE_SEGMENTS } from './holes';
import { convexPiece, prismPlanes, stadiumRings, type ConvexPiece } from './hulls';
import { mortiseJoints } from './mortiseJoints';
import { builtRectTenons } from './rectTenons';
import { toWorld } from './snapPoints';
import { TOUCH } from './checkTolerances';
import { add, cross, dot, sub } from './vec';
import { EPS } from './tolerance';
import { flatDocument } from './tree';
import { storageKey } from './treeEdit';
import type { ButtJoint } from './biscuits';
import { rectTenonsOf } from './rectTenons';

/**
 * LOOSE TENONS (fu 674, loose tenons spec §5, §6): a loose tenon is two facing blind mortises on two parts; nothing about the
 * tenon is stored. This module is THE recogniser (`looseTenonJoints`) and the derived tenon (`looseTenonOf`).
 *
 * Every world point and direction comes from `toWorld` (points, and differences of points for directions), as
 * `seatedInMortise` reads them (`mortiseJoints.ts`): `toWorld` composes the turn, the lean and a mirrored instance's flags, so a
 * flat document's parts are judged exactly where they stand. Directions and sizes compare at 1e-9 (`EPS`), mouths at `TOUCH`.
 */

/** A recognised loose-tenon joint: parts `a < b` (board indices into `flat.boards`), each pair's mortise ids on `a` and `b`. */
export interface LooseJoint { a: number; b: number; pairs: { ma: string; mb: string }[] }

/** One drawn loose tenon half (`looseTenonHalves`): `stadium` only on a round one (fu 1102). */
export interface LooseHalf { pieces: ConvexPiece[]; material: string; stadium?: readonly V3[] }

/** The derived tenon of one pair (spec §5, Ruling 4), UNROUNDED: `thickness` the smaller of `ma`'s section sizes and `width` the
 *  larger (a mortise stored in the turned pairing has `long < short`),
 *  `length = ma.depth + mb.depth − 2c` (`c = mortiseClearance`), and its material: the pick both halves store alike, else part
 *  A's (fu 900, `pairMaterial`); `picked` says which (Properties names only a stored pick, loose tenon material spec C10). */
/** A derived loose tenon. `round` (fu 898, C6): its edges are rounded over full, a stadium section, when EITHER half is
 *  `roundEnded` (a round tenon fits a square mortise; a square one does not fit a round mortise). */
export interface LooseTenon { thickness: number; width: number; length: number; material: string; picked: boolean; round: boolean }

type P = readonly number[];
const norm = (a: P) => Math.hypot(a[0]!, a[1]!, a[2]!);
const unit = (a: P): V3 => { const l = norm(a); return [a[0]! / l, a[1]! / l, a[2]! / l]; };
/** Unit vectors parallel (either sense), to 1e-9. */
const parallel = (a: P, b: P) => norm(cross(a, b)) <= EPS;
const same = (x: number, y: number) => Math.abs(x - y) <= EPS;
/** A board-local point `[length, width, thickness]` in the world. */
const world = (b: Board, p: P): V3 => toWorld(b, { length: p[0]!, width: p[1]!, thickness: p[2]! }) as V3;
/** A board-local direction `v` at local point `p`, in the world, unit. */
const worldDir = (b: Board, p: P, v: P): V3 => unit(sub(world(b, add(p, v)), world(b, p)));
/** Every corner of `p` within `TOUCH` of some corner of `q` (`splines.ts`' `covered`, the face biscuit pairs' rule). */
const covered = (p: readonly V3[], q: readonly V3[]) => p.every((x) => q.some((y) => norm(sub(x, y)) <= TOUCH));

/** A blind, step-free, straight mortise: the only kind that can be a loose half (the gate's cheap test; faults come later). */
const blindPlain = (m: Mortise) => !isThrough(m) && !hasStep(m) && !isFlared(m);

/** Whether `b` carries a blind, step-free mortise: the gate's per-part test, for a caller holding world parts (Viewport's memo). */
export const hasBlindMortise = (b: Board): boolean => mortisesOf(b).some(blindPlain);

/** The gate (G5): two DIFFERENT parts each carry a blind, step-free mortise. Reads no fault and no geometry. */
export function hasLooseCandidates(flat: FlatDocument): boolean {
  let first = -1;
  for (let i = 0; i < flat.boards.length; i += 1) {
    if (!mortisesOf(flat.boards[i]!).some(blindPlain)) continue;
    if (first >= 0) return true;
    first = i;
  }
  return false;
}

/** A candidate half in the world: its id, depth, section sizes, and the world axis, section edges and mouth corners. */
interface WorldHalf { id: string; depth: number; long: number; short: number; axis: V3; el: V3; es: V3; mouth: V3[] }

function worldHalf(b: Board, m: Mortise): WorldHalf {
  const fr = mortiseFrame(b, m);
  return {
    id: m.id, depth: m.depth as number, long: m.long, short: m.short,
    axis: worldDir(b, fr.centre, fr.axis), el: worldDir(b, fr.centre, fr.long), es: worldDir(b, fr.centre, fr.short),
    mouth: fr.mouth.map((p) => world(b, p)),
  };
}

/**
 * Whether candidate halves `x` and `y` (on two different parts) are a loose pair (spec §6), in this order:
 * 1. the axes ANTIPARALLEL (1e-9): each runs into its own part, away from the other;
 * 2. the section edges parallel and the sizes equal (1e-9), in either pairing (long ↔ long, or the turned pairing), as
 *    `seatedInMortise`'s condition 3;
 * 3. the mouths' four world corners coincide both ways within `TOUCH` (the reverse cover is load-bearing, as for slots);
 * 4. each `depth > c`, so the tenon's length `da + db − 2c` is positive.
 */
function isLoosePair(x: WorldHalf, y: WorldHalf, c: number): boolean {
  if (!parallel(x.axis, y.axis) || dot(x.axis, y.axis) >= 0) return false;
  const straight = parallel(x.el, y.el) && parallel(x.es, y.es) && same(x.long, y.long) && same(x.short, y.short);
  if (!straight && !(parallel(x.el, y.es) && parallel(x.es, y.el) && same(x.long, y.short) && same(x.short, y.long))) return false;
  if (!covered(x.mouth, y.mouth) || !covered(y.mouth, x.mouth)) return false;
  return x.depth > c && y.depth > c;
}

/** Whether any two blind, step-free mortises on two different parts pass `isLoosePair`, faults and claims unread. */
function someLoosePair(flat: FlatDocument): boolean {
  const c = mortiseClearance(flat.units);
  const all = flat.boards.map((b) => mortisesOf(b).filter(blindPlain).map((m) => worldHalf(b, m)));
  for (let i = 0; i < all.length; i += 1) for (let j = i + 1; j < all.length; j += 1) {
    for (const x of all[i]!) if (all[j]!.some((y) => isLoosePair(x, y, c))) return true;
  }
  return false;
}

/**
 * Every loose-tenon joint of `flat` (spec §6), THE recogniser. Gated (G5): unless two different parts carry a blind, step-free
 * mortise, nothing is scanned and the result is `[]`. Candidates are blind, step-free, fault-free mortises (`mortiseFaults` with
 * the document's band types) not taken by a seated cut tenon (`mortiseJoints` claims first, C4; it runs only when some part has a
 * built rect tenon, as the design check gates it). Parts in world order (`a < b`), `a`'s mortises in stored order, each against
 * `b`'s in stored order; the first match wins and each mortise is used once (keyed by part AND id: ids repeat across copies).
 *
 * A geometric pre-check comes first (fu 909, 910; loose tenon callouts spec §5.3): unless SOME two blind, step-free mortises on
 * two different parts already pass `isLoosePair` (faults and claims not yet read), the result is `[]` without running
 * `mortiseJoints` or any `mortiseFaults`. Exact, never a second rule: the real candidates are a subset of those mortises, so a
 * document the pre-check clears has no pair. It keeps a tenoned-apron table's drag frames cheap (viewport/looseHalvesPerf.test.ts).
 */
export function looseTenonJoints(flat: FlatDocument): LooseJoint[] {
  if (!hasLooseCandidates(flat) || !someLoosePair(flat)) return [];
  const boards = flat.boards;
  const key = (i: number, id: string) => `${i}\u0000${id}`;
  const taken = new Set<string>();
  if (boards.some((b) => builtRectTenons(b).length > 0)) {
    for (const j of mortiseJoints(flat)) taken.add(key(j.mortisePart, j.mortise));
  }
  const halves: (WorldHalf[] | null)[] = boards.map((b, i) => {
    const hs = mortisesOf(b)
      .filter((m) => blindPlain(m) && !taken.has(key(i, m.id)) && mortiseFaults(b, m, flat.bandTypes).length === 0 && mortiseGroove(b, m) === null)
      .map((m) => worldHalf(b, m));
    return hs.length > 0 ? hs : null;
  });
  const c = mortiseClearance(flat.units);
  const used = new Set<string>();
  const out: LooseJoint[] = [];
  for (let i = 0; i < boards.length; i += 1) {
    if (!halves[i]) continue;
    for (let j = i + 1; j < boards.length; j += 1) {
      if (!halves[j]) continue;
      const pairs: LooseJoint['pairs'] = [];
      for (const x of halves[i]!) {
        if (used.has(key(i, x.id))) continue;
        const y = halves[j]!.find((w) => !used.has(key(j, w.id)) && isLoosePair(x, w, c));
        if (!y) continue;
        used.add(key(i, x.id));
        used.add(key(j, y.id));
        pairs.push({ ma: x.id, mb: y.id });
      }
      if (pairs.length > 0) out.push({ a: i, b: j, pairs });
    }
  }
  return out;
}

/** The size both halves declare, confirmed by the catalogue's section (T and W, either pairing, 1e-9) and a depth of at least `l / 2`
 *  on each (Dominos spec §5, C10); `null` for anything else. Reads the two mortises only, so it needs no units (the clearance is not read). */
function dominoMark(ma: Mortise, mb: Mortise): DominoSize | null {
  const size = ma.domino;
  if (size === undefined || mb.domino !== size) return null;
  const d = dominoDims(size);
  const fits = (m: Mortise) => (same(m.long, d.width) && same(m.short, d.thickness)) || (same(m.long, d.thickness) && same(m.short, d.width));
  if (!fits(ma) || !fits(mb)) return null;
  const half = d.length / 2 - EPS;
  if (typeof ma.depth !== 'number' || typeof mb.depth !== 'number' || ma.depth < half || mb.depth < half) return null;
  return size;
}

/** A pair's tenon material (loose tenon material spec §4, fu 900): the `material` BOTH halves store, when they are equal (`picked`);
 *  otherwise part A's (`a`), today's rule (C2: a half-marked or disagreeing pair is never one side's pick). Read only by `looseTenonOf`. */
function pairMaterial(ma: Mortise, mb: Mortise, a: Board): { material: string; picked: boolean } {
  return ma.material !== undefined && ma.material === mb.material ? { material: ma.material, picked: true } : { material: a.material, picked: false };
}

/** Which size a recognised pair `k` of joint `j` is, when it is a bought Domino (Dominos spec §5, C4, C10): the ONE decision.
 *  Both mortises carry the same `domino`, the section matches the table (either pairing, 1e-9) and each depth is at least `l / 2`;
 *  otherwise `null` and the pair stays an ordinary, cut loose tenon. The mark is a declaration the shape only confirms. */
export function dominoOf(flat: FlatDocument, j: LooseJoint, k: number): DominoSize | null {
  const pair = j.pairs[k]!;
  const ma = mortisesOf(flat.boards[j.a]!).find((m) => m.id === pair.ma)!;
  const mb = mortisesOf(flat.boards[j.b]!).find((m) => m.id === pair.mb)!;
  return dominoMark(ma, mb);
}

/** The derived tenon of pair `k` of joint `j` (spec §5, Ruling 4), UNROUNDED (the cut list rounds the blank UP):
 *  `T = min(ma.long, ma.short)`, `W = max(…)` (either pairing stores the same rectangle), `L = ma.depth + mb.depth − 2c`, the material
 *  `pairMaterial` decides (a pick stored alike on both halves, else part A's, `flat.boards[j.a]`; fu 900). The ONE reader of a mortise's `material`. */
export function looseTenonOf(flat: FlatDocument, j: LooseJoint, k: number): LooseTenon {
  const pair = j.pairs[k]!;
  const a = flat.boards[j.a]!;
  const ma = mortisesOf(a).find((m) => m.id === pair.ma)!;
  const mb = mortisesOf(flat.boards[j.b]!).find((m) => m.id === pair.mb)!;
  const size = dominoMark(ma, mb);
  const m = pairMaterial(ma, mb, a);
  const round = roundEnded(ma) || roundEnded(mb);
  if (size) return { ...dominoDims(size), ...m, round };
  const c = mortiseClearance(flat.units);
  return { thickness: Math.min(ma.long, ma.short), width: Math.max(ma.long, ma.short), length: (ma.depth as number) + (mb.depth as number) - 2 * c, ...m, round };
}

/** `looseJointsOf`'s results, per STORED document object (fu 910). A document is never edited in place (every edit makes a new one),
 *  so a hit is that document's joints; a dropped document drops its entry. */
const jointsCache = new WeakMap<SloydDocument, readonly LooseJoint[]>();

/**
 * The loose joints of the STORED document `doc`, recognised once per document object (fu 910): `looseTenonJoints(flatDocument(doc))`,
 * indexed into `flatDocument(doc)`'s boards (the flatten is deterministic, so every caller's own flatten lines up). For the read-only
 * readers that run on EVERY drag frame (the Viewport's loose halves, Properties' locked mortises and selection weight), which before
 * each ran the recogniser on one document: measured 2026-12-08 on a loose-tenoned carcase with a divider, 1.2–1.3 ms per run, and on
 * sixteen of them (80 parts, 96 pairs) about 18 ms per run; a linked-leg table (a Shape, a TREE document) 1.2 ms per run against a
 * 0.03 ms flatten, so a cache on the stored document serves tree projects too. Planners keep `looseTenonJoints` on their own working
 * documents. The array is SHARED: never mutate it.
 */
export function looseJointsOf(doc: SloydDocument): readonly LooseJoint[] {
  const hit = jointsCache.get(doc);
  if (hit) return hit;
  const out = looseTenonJoints(flatDocument(doc));
  jointsCache.set(doc, out);
  return out;
}

/**
 * Every part's LOOSE TENON FILLS (spec §5, inv 63, C10), by flat board id, `splineFills`' shape: an EQUAL-VOLUME swap. Each
 * joined mortise's engaged wood `T × W × h` (`h` its depth less the clearance `c`, a Domino pair's `l / 2`, Dominos spec §5; the
 * clearance void is a hole, ignored) is weighed as the tenon's material (`looseTenonOf`: a pick both halves store alike, else part
 * A's; fu 900). A side whose own material IS the tenon's swaps like for like and adds nothing; any other side adds its fill (loose
 * tenon material spec C4). With no pick the tenon is part A's, so side A adds nothing and side B only when its material differs: a
 * pick-free project weighs byte for byte as before (G5). Empty with no loose joint, and empty WITHOUT a scan when every part is of
 * one material and no mortise stores a `material` (no fill can be non-zero, C11). `joints` is the document's loose joints when the
 * caller has them already (the cut list's one recogniser run); omitted, they are recognised here.
 */
export function looseFills(flat: FlatDocument, joints?: readonly LooseJoint[]): Map<string, { volume: number; material: string }[]> {
  const out = new Map<string, { volume: number; material: string }[]>();
  const first = flat.boards[0]?.material;
  if (flat.boards.every((b) => b.material === first && !(b.mortises ?? []).some((m) => m.material !== undefined))) return out;
  const c = mortiseClearance(flat.units);
  for (const j of joints ?? looseTenonJoints(flat)) {
    const a = flat.boards[j.a]!, b = flat.boards[j.b]!;
    for (let k = 0; k < j.pairs.length; k += 1) {
      const t = looseTenonOf(flat, j, k);
      // A Domino's half is the table's l / 2, never depth − c (spec §5: a units switch moves the clearance, not the stored depth).
      const domino = dominoOf(flat, j, k) !== null;
      for (const [part, id] of [[a, j.pairs[k]!.ma], [b, j.pairs[k]!.mb]] as const) {
        if (part.material === t.material) continue;
        const m = mortisesOf(part).find((x) => x.id === id)!;
        const h = domino ? t.length / 2 : (m.depth as number) - c;
        // A round tenon's section is the stadium (fu 898, inv 63): exact, (W − T)·T + π·T²/4.
        const section = t.round ? (t.width - t.thickness) * t.thickness + (Math.PI * t.thickness ** 2) / 4 : t.thickness * t.width;
        const v = { volume: section * h, material: t.material };
        const l = out.get(part.id);
        if (l) l.push(v); else out.set(part.id, [v]);
      }
    }
  }
  return out;
}

/** A locked mortise's partner (and the group-mate it is paired through, `via`), and the pair's Domino size when `dominoOf` names one
 *  (Dominos spec §7: the row reads `for a Domino 5 × 30 into …`); absent for a shop-made pair; `material` the pair's PICKED tenon
 *  material id (fu 900, C10: `looseTenonOf`'s `picked`), absent when it falls back to part A's. */
export interface LooseLock { partner: string; via?: string; domino?: DominoSize; material?: string }

/**
 * For part `partId`, each mortise id that is LOCKED as half of a recognised loose pair (spec §8, inv 71), mapped to the display
 * name of the part across the joint (`partner`), and, when the pair is a group-mate's, that mate's name (`via`, fu 906 E). A mortise is SHARED (inv 45): an edit is written to the STORED part and reaches every world
 * part sharing that storage — a Shape's users (`shape`), else every placement of one stored part (`storageKey`, as `levelEnds`
 * groups them). So a mortise is locked when it is paired on ANY member of the group, not only on `partId` itself; the part's OWN
 * partner names it first, a group-mate's otherwise; `domino` is the pair's size by `dominoOf` (never the mortise's own mark).
 * ONE recogniser scan per document (`looseJointsOf`, fu 910); empty when the part is not in the document. The store's
 * gate (`updateMortise`) and the Mortises panel both read this, so a row is read-only exactly when the store would refuse it.
 */
export function looseLockedMortises(doc: SloydDocument, partId: string): Map<string, LooseLock> {
  const out = new Map<string, LooseLock>();
  const flat = flatDocument(doc);
  const i = flat.boards.findIndex((b) => b.id === partId);
  if (i < 0) return out;
  const me = flat.boards[i]!;
  const key = storageKey(doc, partId) ?? partId;
  const group = new Set<number>();
  flat.boards.forEach((w, k) => {
    if (me.shape !== undefined ? w.shape === me.shape : (storageKey(doc, w.id) ?? w.id) === key) group.add(k);
  });
  const mates = new Map<string, LooseLock>();
  const put = (k: number, id: string, other: number, size: DominoSize | null, picked: string | null) => {
    const extra = { ...(size === null ? {} : { domino: size }), ...(picked === null ? {} : { material: picked }) };
    if (k === i) out.set(id, { partner: flat.boards[other]!.name, ...extra });
    else if (!mates.has(id)) mates.set(id, { partner: flat.boards[other]!.name, via: flat.boards[k]!.name, ...extra });
  };
  for (const j of looseJointsOf(doc)) {
    for (let k = 0; k < j.pairs.length; k += 1) {
      const p = j.pairs[k]!;
      if (!group.has(j.a) && !group.has(j.b)) continue;
      const size = dominoOf(flat, j, k);
      const t = looseTenonOf(flat, j, k);
      const picked = t.picked ? t.material : null;
      if (group.has(j.a)) put(j.a, p.ma, j.b, size, picked);
      if (group.has(j.b)) put(j.b, p.mb, j.a, size, picked);
    }
  }
  for (const [id, v] of mates) if (!out.has(id)) out.set(id, v);
  return out;
}

/**
 * Every part's LOOSE TENON HALVES (fu 909, loose tenon callouts spec §5.1), by flat board id, `keyHalves`' shape: for each joined
 * mortise, the tenon's engaged wood, the mortise's prism from its mouth to `h = depth − c` (`c = mortiseClearance`; a Domino pair's
 * `h = l / 2`, the table's, Dominos spec §5; the same `h` `looseFills` weighs), board-local, as ONE exact convex piece (`prismPlanes(…, 0)` → `convexPiece`). Both halves of a pair take the
 * tenon's material (`looseTenonOf`: a pick both halves store alike, else part A's; inv 71, fu 900). Drawn by BoardMesh inside the part's group, as a key half is, so explode,
 * hide, X-ray and the section plane follow. Empty WITHOUT a scan unless `hasLooseCandidates`. A missing or degenerate shape gives
 * that half no piece, never a throw. `joints` is `flat`'s loose joints when the caller has them (the Viewport's `looseJointsOf`, fu 910);
 * omitted, they are recognised here. A ROUND half (a Domino's, or `round` by C6) also carries `stadium` (fu 1102): this side's
 * mouth rectangle, the one its rings were built from, read only to shade it (`halfGeometry`); a square half has no such key.
 */
export function looseTenonHalves(flat: FlatDocument, joints?: readonly LooseJoint[]): Map<string, LooseHalf[]> {
  const out = new Map<string, LooseHalf[]>();
  if (!hasLooseCandidates(flat)) return out;
  const c = mortiseClearance(flat.units);
  /** `half`: the engaged depth, a Domino's `l / 2` (spec §5) or, shop-made (`null`), `depth − c`. */
  const piece = (b: Board, id: string, half: number | null, round: boolean, material: string): LooseHalf => {
    const none = { pieces: [], material };
    const s = mortiseShapes(b).find((x) => x.id === id);
    const m = mortisesOf(b).find((x) => x.id === id);
    if (!s || !m || typeof m.depth !== 'number') return none;
    const h = half ?? m.depth - c;
    if (!(h > 0)) return none;
    const t = Math.min(h, m.depth) / m.depth;   // a Domino depth may sit EPS under l / 2 (`dominoMark`): never past the floor
    // A ROUND tenon (fu 898, C12): the stadium built from THIS side's rectangle, whatever this side's own ends (on a square half of
    // an imported mixed pair, a round tenon in a square mortise, as it would be in the wood); its rings coincide with a round side's
    // drawn air (the same builder, the same chords), so the wood sits flush.
    const r = round ? stadiumRings(s.mouth, s.bottom, HOLE_SEGMENTS / 2) : { mouth: s.mouth, bottom: s.bottom };
    const inner = r.mouth.map((p, i) => add(p, r.bottom[i]!.map((q, k) => (q - p[k]!) * t)) as V3);
    const p = convexPiece(prismPlanes(r.mouth, inner, 0));
    if (!p) return none;
    // A round half carries the rectangle its rings were built from (fu 1102), so it is drawn shading as one surface.
    return round ? { pieces: [p], material, stadium: s.mouth } : { pieces: [p], material };
  };
  for (const j of joints ?? looseTenonJoints(flat)) {
    const a = flat.boards[j.a]!, b = flat.boards[j.b]!;
    for (let k = 0; k < j.pairs.length; k += 1) {
      const { material, length, round } = looseTenonOf(flat, j, k);
      const half = dominoOf(flat, j, k) !== null ? length / 2 : null;
      for (const [part, id] of [[a, j.pairs[k]!.ma], [b, j.pairs[k]!.mb]] as const) {
        const v = piece(part, id, half, round, material);
        const l = out.get(part.id);
        if (l) l.push(v); else out.set(part.id, [v]);
      }
    }
  }
  return out;
}

/**
 * Every mortise a seated CUT tenon claims (`mortiseJoints`), as `${partId}\u0000${mortiseId}` over `flat`'s world parts; run only
 * when some part has a built rect tenon (as `looseTenonJoints` gates it). Loose tenon again and Remove never touch one (fu 901,
 * spec §3; inv 71's prohibition read the other way).
 */
export function claimedMortises(flat: FlatDocument): Set<string> {
  const out = new Set<string>();
  if (!flat.boards.some((b) => builtRectTenons(b).length > 0)) return out;
  for (const j of mortiseJoints(flat)) out.add(`${flat.boards[j.mortisePart]!.id}\u0000${j.mortise}`);
  return out;
}

/**
 * A butt joint's OLD loose mortises (fu 901, loose tenon again spec §3), per side: the mortises on that side's face (`face`,
 * `from`), blind and step-free, not in `claimed`, whose mouth overlaps the contact rectangle (`s.r` × `s.q` in the face frame, by
 * more than `EPS`: `faceSlotsInContact`'s test). By CONTACT, never by the recogniser: a resize may have broken the pairing, and a
 * lone half counts. `[[], []]` when either side's part carries a STORED rect tenon on that side's end (C6: built, faulted or seated
 * alike, a cut mortise and tenon is never a loose half).
 */
export function looseOldMortises(j: ButtJoint, claimed: ReadonlySet<string>): [Mortise[], Mortise[]] {
  const tenoned = j.sides.some((s) => s.face === 'length' && rectTenonsOf(s.b).some((t) => t.end === s.from));
  if (tenoned) return [[], []];
  const inRect = (lo: number, hi: number, r: readonly [number, number]) => Math.min(hi, r[1]) - Math.max(lo, r[0]) > EPS;
  const side = (s: ButtJoint['sides'][number]): Mortise[] => mortisesOf(s.b).filter((m) => {
    if (m.face !== s.face || m.from !== s.from || !blindPlain(m) || claimed.has(`${s.b.id}\u0000${m.id}`)) return false;
    const mouth = mortiseFrame(s.b, m).mouth;
    const us = mouth.map((p) => dot(sub(p, s.f.o), s.f.u));
    const vs = mouth.map((p) => dot(sub(p, s.f.o), s.f.v));
    return inRect(Math.min(...us), Math.max(...us), s.r) && inRect(Math.min(...vs), Math.max(...vs), s.q);
  });
  return [side(j.sides[0]), side(j.sides[1])];
}
