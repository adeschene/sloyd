import type { BandType, Board, CutFrom, FlatDocument, MiterKey, SloydDocument } from './types';
import type { V3 } from './angleCuts';
import { hasMiterKeys, keyEdge, keyPlanes, keyPrism, keyVolume, miterKeysOf, mirrorMiterKeys, withMiterKeys, type KeyEdge } from './miterKeys';
import { miterKeyFaults } from './miterKeyFaults';
import { convexPiece, type ConvexPiece } from './hulls';
import { slotFace, withMiterSlots } from './miterSlots';
import { leastBeside, slotBehindKerf, type SlotInWay } from './keySlots';
import {
  ceilToGrid, clampRange, CLEAR, cornerCandidates, linkSplit, oneTargetPerGroup, outsideDefinition, writePlanned, type CornerWords,
} from './splines';
import { fromWorld, toWorld } from './snapPoints';
import { partBounds } from './worldBounds';
import { TOUCH } from './checkTolerances';
import { hasEnteringBore, stockChecks } from './holeFaults';
import { DIMENSION_ORDER } from './geometry';
import { nextId } from './ids';
import { mirrorDim } from './frames';
import { flatDocument, sideAt, worldParts } from './tree';
import { catalogOf } from './materials';
import {
  KEY_COUNT, KEY_MATERIAL_UNKNOWN, KEY_NO_CORNER, KEY_SIZE_POSITIVE, keyAlready, keyAlreadyDowelled, keyCompound, keyCutInTheWay, keyFault,
  keyKerfsCrowded, keyLeaning, keyLinkedDisagree, keyLinkSplit, keyOffset, keyOutsideDefinition, keyRatios, keyScarf, keySlotInTheWay, keyTooShort, keyTwoParts,
} from './keyText';
import { add, dot, scale, sub } from './vec';
import { EPS } from './tolerance';

/**
 * The KEY JOINT (keyed miters spec §6; invs 38, 39 (d)): THE recogniser, in the WORLD (`worldParts` entries, so the two parts
 * may sit in different assemblies or under mirrors), on `splineJoints`' structure. Nothing about the joint is stored: it is
 * read off two parts' key kerfs every time, and the key that fills it is derived (`keyOf`), never a part.
 *
 * The FIFTH exception to "holes are ignored by every check" (inv 38; the seated round tenon, the dowel joint, the seated rect
 * tenon and the spline joint are the others): a kerf is hole-like and never in the bodies, so it decides no overlap, contact,
 * footprint or weight there — except that a matched pair of kerfs joins its two parts in `partners` (inv 39 (d), toward the
 * floor only).
 *
 * Comparisons at 1e-9 (the kept normals) and at `TOUCH` (where the faces and the kerfs meet: the checks' own contact tolerance;
 * never a looser one).
 */

export interface KeyJoint {
  /** Board indices into `doc.boards`, `a < b`. */
  a: number;
  b: number;
  /** The kerf pairs, in `a`'s stored (canonical) kerf order: `ka` on `a`, `kb` on `b`. At least one (C3). */
  pairs: { ka: string; kb: string }[];
}

const world = (b: Board, p: readonly number[]): V3 => toWorld(b, { length: p[0]!, width: p[1]!, thickness: p[2]! });

/** A kerf in the world: its four MITER-FACE vertices (P and Q = P + depth·e, at the run's near and far faces), a point on its
 *  miter face's plane and the face's kept normal (into the wood). */
interface WorldKey { id: string; face: V3[]; o: V3; n: V3 }

/**
 * The kerf in world terms, null when it has no prism. Every point goes through `toWorld` (the turn, the lean, the min corner);
 * the normal is the world image of the miter face's part-local kept normal (`slotFace`'s `n`), as the difference of two `toWorld`
 * images (an affine map's linear part: inv 44's frame, never `board[dim] − u`).
 */
function worldKey(b: Board, k: MiterKey): WorldKey | null {
  const f = slotFace(b, k.end);
  const p = f && keyPrism(b, k);
  if (!f || !p) return null;
  const o = world(b, p.near[0]);
  const n = sub(world(b, [p.near[0][0] + f.n[0], p.near[0][1] + f.n[1], p.near[0][2] + f.n[2]]), o);
  return { id: k.id, face: [p.near[0], p.near[1], p.far[0], p.far[1]].map((q) => world(b, q)), o, n };
}

/** Every vertex of `p` within `TOUCH` of some vertex of `q`. */
const covered = (p: readonly V3[], q: readonly V3[]) => p.every((x) => q.some((y) => Math.hypot(...sub(x, y)) <= TOUCH));

/**
 * Whether world kerfs `x` (on part a) and `y` (on part b) are a KEY PAIR (spec §6), both already fault-free (condition 1):
 * 2. the miter faces coincide: the kept normals opposite to 1e-9 (each component of their sum), and `y`'s face within `TOUCH`
 *    of `x`'s plane;
 * 3. the two kerfs' four miter-face vertices coincide as SETS within `TOUCH`, both ways round (so the edges, the depths and the
 *    kerf runs agree to `TOUCH`).
 * The plane clause of 2 is implied by 3 (the vertices lie on the faces); it stays, as the spec states it, and is cheap. The
 * REVERSE cover is load-bearing (`isSplinePair`'s reason): when a kerf is 2·`TOUCH` or narrower, its near and far vertices can
 * both match ONE of `y`'s, so the forward cover passes a run far narrower than `y`'s.
 */
function isKeyPair(x: WorldKey, y: WorldKey): boolean {
  if (![0, 1, 2].every((k) => Math.abs(x.n[k]! + y.n[k]!) <= EPS)) return false;
  if (Math.abs(dot(x.n, sub(y.o, x.o))) > TOUCH) return false;
  return covered(x.face, y.face) && covered(y.face, x.face);
}

/**
 * The ids of `b`'s FAULT-FREE kerfs (`miterKeyFaults` empty, judged with `bandTypes`), CACHED (final review I1): the decider is
 * part-local, so a drag (the gizmo writes the document every pointer move, and `keyJoints` runs per document: the viewport's key
 * halves, the checks) need not re-judge every kerf every frame — measured 5.7 ms a move on a box keyed 8 to a corner (64 kerfs),
 * `viewport/keysPerf.test.ts`. The key is EVERYTHING the part holds but its place (`position`), its `id` (which only picks the
 * slot) and its `name`, plus `bandTypes`: conservative by construction, never a hand-written field list (inv 15's lesson), so a
 * new feature the decider reads cannot go stale. `geometryKey` alone would NOT do: it leaves out bands, band types, miter slots
 * and faulted tenons, all of which the decider reads. Non-finite numbers are kept apart (JSON would write NaN and Infinity alike
 * as `null`). `section.ts`' local-cap pattern: ONE slot per part id, a hit needs the same key, least recently used evicted past
 * `CLEAN_KERFS_MAX`. The returned set is shared: never mutated.
 */
export function cleanKerfIds(b: Board, bandTypes: readonly BandType[] | undefined): ReadonlySet<string> {
  const { position: _p, id: _i, name: _n, ...local } = b;
  const key = JSON.stringify([local, bandTypes], (_k, v: unknown) => (typeof v === 'number' && !Number.isFinite(v) ? `\u0000${v}` : v));
  const hit = CLEAN_KERFS.get(b.id);
  if (hit) CLEAN_KERFS.delete(b.id);                     // re-inserted below: most recently used
  if (hit && hit.key === key) { CLEAN_KERFS.set(b.id, hit); return hit.ids; }
  const ids: ReadonlySet<string> = new Set(miterKeysOf(b).filter((k) => miterKeyFaults(b, k, bandTypes).length === 0).map((k) => k.id));
  CLEAN_KERFS.set(b.id, { key, ids });
  if (CLEAN_KERFS.size > CLEAN_KERFS_MAX) CLEAN_KERFS.delete(CLEAN_KERFS.keys().next().value!);
  return ids;
}
const CLEAN_KERFS = new Map<string, { key: string; ids: ReadonlySet<string> }>();
const CLEAN_KERFS_MAX = 256;

/**
 * Every key JOINT in `doc` (spec §6): each pair of parts (in world order, `a < b`) joined by ONE OR MORE key pairs (C3: one
 * glued key is a joint). Only FAULT-FREE kerfs take part (`miterKeyFaults`, the ONE decider, through `cleanKerfIds`' cache; condition 1). Kerfs are matched in
 * world order — `a`'s kerfs in stored order, each against the later parts' kerfs in world and stored order — and each kerf is
 * used in at most ONE pair, the first match (`splineJoints`' rule). Only parts whose bounds come within `TOUCH` (`partBounds`,
 * the lean included) are compared, and a part with no fault-free kerf is skipped before any pair geometry. A frame-type end
 * may pair with a case-type end (C9: a key follows the edge). Empty for a key-free document.
 */
export function keyJoints(doc: FlatDocument): KeyJoint[] {
  const boards = doc.boards;
  const keys: (WorldKey[] | null)[] = boards.map((b) => {
    if (!hasMiterKeys(b)) return null;
    const clean = cleanKerfIds(b, doc.bandTypes);
    const ws = miterKeysOf(b).flatMap((k) => {
      if (!clean.has(k.id)) return [];
      const w = worldKey(b, k);
      return w ? [w] : [];
    });
    return ws.length > 0 ? ws : null;
  });
  const bounds = boards.map((b, k) => (keys[k] ? partBounds(b) : null));
  const near = (i: number, j: number) => {
    const p = bounds[i]!;
    const q = bounds[j]!;
    return [0, 1, 2].every((k) => p.min[k]! <= q.max[k]! + TOUCH && q.min[k]! <= p.max[k]! + TOUCH);
  };
  const used = boards.map(() => new Set<string>());
  const out: KeyJoint[] = [];
  for (let i = 0; i < boards.length; i += 1) {
    if (!keys[i]) continue;
    for (let j = i + 1; j < boards.length; j += 1) {
      if (!keys[j] || !near(i, j)) continue;
      const pairs: KeyJoint['pairs'] = [];
      for (const x of keys[i]!) {
        if (used[i]!.has(x.id)) continue;
        const y = keys[j]!.find((w) => !used[j]!.has(w.id) && isKeyPair(x, w));
        if (!y) continue;
        used[i]!.add(x.id);
        used[j]!.add(y.id);
        pairs.push({ ka: x.id, kb: y.id });
      }
      if (pairs.length >= 1) out.push({ a: i, b: j, pairs });
    }
  }
  return out;
}

/** The key of a joint pair (spec §6, C6): its BLANK, `base` × `height`, each rounded UP to the grid, `kerf` thick, and its
 *  material. */
interface Key { base: number; height: number; kerf: number; material: Board['material'] }

/** The pair's two kerfs, resolved: part `a` and its kerf `ka`, part `b` and its kerf `kb`. */
function pairKeys(doc: FlatDocument, j: KeyJoint, k: number): { a: Board; ka: MiterKey; b: Board; kb: MiterKey } {
  const pair = j.pairs[k]!;
  const a = doc.boards[j.a]!;
  const b = doc.boards[j.b]!;
  return { a, ka: miterKeysOf(a).find((x) => x.id === pair.ka)!, b, kb: miterKeysOf(b).find((x) => x.id === pair.kb)! };
}

/**
 * The key of pair `k` of joint `j` (spec §6), derived, never stored, not a part. Its shape is the union of the two kerfs'
 * triangles: apex at the corner's edge, height `depth` along the shared `e` (the bisector), each half `depth · tan θ` wide
 * (the right triangle at Q, θ that part's wedge at the long point), so the base is `ka.depth·tan θa + kb.depth·tan θb` —
 * `2·depth·tan θ` when the two θ agree (every joinable square corner: C's observation), the general sum when a corner's miters
 * split it unevenly. The blank is that triangle's bounding rectangle, `base` × `height` (`ka.depth`), each rounded UP to the
 * planner's grid (`ceilToGrid`: 1/16", or 1 mm in a metric project; C6: a key is cut oversize and trimmed flush, never short),
 * `ka.kerf` thick (the pair's kerfs agree to `TOUCH` by the recogniser), in `ka`'s stored `material`, else part `a`'s (the
 * spline's rule: the material is never a joint condition).
 */
export function keyOf(doc: FlatDocument, j: KeyJoint, k: number): Key {
  const { a, ka, b, kb } = pairKeys(doc, j, k);
  // Both kerfs are fault-free (condition 1), so both edges exist.
  const ta = keyEdge(a, ka.end)!.theta;
  const tb = keyEdge(b, kb.end)!.theta;
  const base = ka.depth * Math.tan(ta) + kb.depth * Math.tan(tb);
  return { base: ceilToGrid(base, doc.units), height: ceilToGrid(ka.depth, doc.units), kerf: ka.kerf, material: ka.material ?? a.material };
}

/**
 * Every part's KEY FILLS (spec §6, inv 63, C7), by flat board id: per JOINED pair whose kerfs carry a stored `material`, each
 * part's own kerf volume (`keyVolume`, `½·depth²·tan θ·kerf`) filled by a key of that material, `splineFills`' shape. With NO
 * stored material the pair adds nothing, so the weight stays byte for byte (the net change would be zero, but only skipping the
 * term keeps the bits: G5). fu 809: then each EMPTY kerf — a fault-free kerf in no key pair — as `material: null`, its wood
 * (`keyVolume`) gone and nothing filling it; a FAULTED kerf adds nothing (kept at the part's weight, as before). A document whose
 * kerfs are all joined is byte for byte as before. Empty for a key-free document.
 */
export function keyFills(flat: FlatDocument): Map<string, { volume: number; material: string | null }[]> {
  const out = new Map<string, { volume: number; material: string | null }[]>();
  const push = (id: string, v: { volume: number; material: string | null }) => { const l = out.get(id); if (l) l.push(v); else out.set(id, [v]); };
  const joined = new Set<string>();
  for (const j of keyJoints(flat)) {
    for (let k = 0; k < j.pairs.length; k += 1) {
      const { a, ka, b, kb } = pairKeys(flat, j, k);
      joined.add(`${a.id}\u0000${ka.id}`).add(`${b.id}\u0000${kb.id}`);
      if (ka.material === undefined) continue;
      push(a.id, { volume: keyVolume(a, ka), material: ka.material });
      push(b.id, { volume: keyVolume(b, kb), material: ka.material });
    }
  }
  for (const b of flat.boards) {
    for (const k of miterKeysOf(b)) {
      if (joined.has(`${b.id}\u0000${k.id}`) || miterKeyFaults(b, k, flat.bandTypes).length > 0) continue;
      push(b.id, { volume: keyVolume(b, k), material: null });
    }
  }
  return out;
}

/**
 * The key drawn as WOOD (keyed miters spec §5; viewport only), `throughSplineHalves`' keying: for every JOINED pair, each part's
 * kerf prism as one convex piece (`convexPiece` over `keyPlanes`' EXACT planes, push 0), board-local to that part, keyed by the
 * flat board id (the world occurrence), with the key's material (`keyOf`'s: `ka.material ?? a.material`, on both halves). A
 * faulted or unpaired kerf is in no joint, so it draws nothing (lines only). Empty for a key-free document. Never read the
 * pieces' count.
 */
export function keyHalves(flat: FlatDocument): Map<string, { pieces: ConvexPiece[]; material: string }[]> {
  const out = new Map<string, { pieces: ConvexPiece[]; material: string }[]>();
  const push = (id: string, v: { pieces: ConvexPiece[]; material: string }) => { const l = out.get(id); if (l) l.push(v); else out.set(id, [v]); };
  const piece = (b: Board, k: MiterKey): ConvexPiece[] => {
    const planes = keyPlanes(b, k, 0);
    const p = planes && convexPiece(planes);
    return p ? [p] : [];
  };
  for (const j of keyJoints(flat)) {
    for (let k = 0; k < j.pairs.length; k += 1) {
      const { a, ka, b, kb } = pairKeys(flat, j, k);
      const material = keyOf(flat, j, k).material;
      push(a.id, { pieces: piece(a, ka), material });
      push(b.id, { pieces: piece(b, kb), material });
    }
  }
  return out;
}

/*
 * ---- Key the miters (keyed miters spec §7): the corners, the plan and its write. ----
 */

/** One keyed corner (spec §7.1): world parts `a` (the earlier in world order) and `b`, the ends whose usable miters meet, and
 *  `run`, the corner's EDGE RUN: the overlap of the two corner edges along `a`'s `line` (from `a`'s edge point at line
 *  coordinate 0, `keyEdge`'s `p0`), each end within 1e-9 of 0 or `a`'s `L` snapped onto it. Computed afresh from the edges,
 *  never `MiterCorner.run` (which is along the face's u). */
export interface KeyCorner { a: string; b: string; endA: CutFrom; endB: CutFrom; run: [number, number] }


/** One side of a keyed corner: the world part, its end, its corner edge (`keyEdge`, part-local), and the edge in the world: `P`
 *  (the point at line coordinate 0) and `l` (the world image of +line, a unit vector: the turn is a rotation). */
interface KeySide { b: Board; end: CutFrom; g: KeyEdge; P: V3; l: V3 }
interface FoundKeyCorner { sides: [KeySide, KeySide]; run: [number, number] }

function keySide(b: Board, end: CutFrom): KeySide {
  // The candidate test passed only usable miters, so the edge exists.
  const g = keyEdge(b, end)!;
  const P = world(b, g.p0);
  return { b, end, g, P, l: sub(world(b, add(g.p0, g.l)), P) };
}

const KEY_WORDS: CornerWords = { leaning: keyLeaning, compound: keyCompound, offset: keyOffset, ratios: keyRatios, twoParts: keyTwoParts };

/**
 * The keyed corners among world parts `ids` (spec §7.1), or the first refusal: `cornerCandidates` (Spline the miters' candidate
 * test: coinciding planes, overlapping faces, a leaning part, a compound or offset miter, ratios that differ, an end in two
 * corners) with Key the miters' words, and WITHOUT the u-parallel refusal (C9: a frame-type end may key to a case-type end, since
 * the kerf follows the edge, not u). Instead, per corner, the two corner EDGES must coincide in the world: both of `b`'s edge
 * ends within `TOUCH` of `a`'s edge line, and the two edges overlapping along it with positive length; else (a collinear scarf,
 * its edges a face run apart) `keyScarf`.
 */
function findKeyCorners(flat: FlatDocument, ids: readonly string[]): FoundKeyCorner[] | string {
  return cornerCandidates<FoundKeyCorner>(flat, ids, KEY_WORDS, (xa, xb) => {
    const A = keySide(xa.b, xa.end);
    const B = keySide(xb.b, xb.end);
    const ends = [B.P, add(B.P, scale(B.l, B.g.L))];
    const t = ends.map((p) => dot(sub(p, A.P), A.l));
    const offLine = ends.some((p, i) => Math.hypot(...sub(sub(p, A.P), scale(A.l, t[i]!))) > TOUCH);
    const run = clampRange(t, A.g.L);
    if (offLine || !(run[1] - run[0] > EPS)) return keyScarf(A.b.name, B.b.name);
    return { sides: [A, B], run };
  });
}

/** The keyed corners among world parts `ids` of `flat` (spec §7.1), or a refusal sentence. Ids that are not world parts are
 *  skipped. */
export function keyCorners(flat: FlatDocument, ids: readonly string[]): KeyCorner[] | string {
  const found = findKeyCorners(flat, ids);
  if (typeof found === 'string') return found;
  return found.map(({ sides: [a, b], run }) => ({ a: a.b.id, b: b.b.id, endA: a.end, endB: b.end, run }));
}

/** The action's fields (spec §7.2): `null` is Auto; `material` null is `Same as the part` (writes no key). */
export interface KeyFields { count: number | null; kerf: number | null; depth: number | null; material: string | null }

/** The plan: every keyed WORLD part (its occurrence id) with its full new world board; `corners` keyed, `perCorner` keys in
 *  each (`null` when Auto gave the corners different counts: the success note then names no number). */
export interface KeyPlan { parts: Map<string, Board>; corners: number; perCorner: number | null }

/** Key again's per-corner KEPT values (fu 806): each present key wins over the field for that corner (the caller passes one only
 *  where the field is Auto): the corner's old kerfs' `kerf`, `depth` and `material` (null: none). */
export interface KeyKept { kerf?: number; depth?: number; material?: string | null }
/** A key planner's restriction (Key again, fu 806; `PlanScope`'s pattern): `only` admits a corner by its two world part ids in the
 *  finder's side order, applied right after the finder, BEFORE the "already" checks; `kept` its kept values. No scope: as before. */
interface KeyScope { only: (sides: readonly string[]) => boolean; kept?: (sides: readonly string[]) => KeyKept | null }

/** The Auto rules' numbers (spec §7.2, C4), each in inches: imperial on the 1/16" grid, metric whole mm (its own values, never
 *  the imperial ones converted; stored as `k / 25.4`). `unit` is the run one key is counted per; `margin` the face left beyond
 *  the kerf's bottom (and, fu 802, before a slot in line with it); `cap` the deepest Auto kerf; `wall` how near across a slot counts
 *  as in line (`keySlots.ts`). */
interface KeyRules { per: number; unit: number; kerf: number; margin: number; cap: number; wall: number }
const KEY_IMPERIAL: KeyRules = { per: 16, unit: 1.5, kerf: 1 / 8, margin: 1 / 8, cap: 3 / 4, wall: 1 / 16 };
const KEY_METRIC: KeyRules = { per: 25.4, unit: 38 / 25.4, kerf: 3 / 25.4, margin: 3 / 25.4, cap: 19 / 25.4, wall: 2 / 25.4 };
/** Key the miters' count limit, read by its panel (cleanup round). */
export const KEY_COUNT_MAX = 8;

/**
 * The deepest kerf (before rounding) at near face `a0` (part-local line coordinate) on side `s` whose BOX stays clear of
 * rectangular cut region `r` (SM-R14's rule turned to depth: the decider's `meets` tests the kerf's box against `stockChecks`'
 * regions, touching included), closed form, never a search over the decider. The kerf's vertices are P (on the edge, over
 * `[a0, a0 + kerf]` along l), P + d·e and P + (d / cos θ)·w; e and w have no line component, so along each dimension the box is
 * `[min P + d·min(0, e, w'), max P + d·max(0, e, w')]`, each bound linear in d. The box is clear when ONE dimension separates
 * it from the region by `CLEAR`; the limit is the best such dimension's. Infinity when a dimension separates at every depth;
 * negative when none separates at depth 0.
 */
function regionDepth(s: KeySide, a0: number, kerf: number, r: ReturnType<typeof stockChecks>['regions'][number]): number {
  const { g } = s;
  const wd = scale(g.w, 1 / dot(g.e, g.w));
  let best = -Infinity;
  DIMENSION_ORDER.forEach((dim, i) => {
    const ps = [a0, a0 + kerf].map((t) => g.p0[i]! + t * g.l[i]!);
    const hi = Math.max(...ps);
    const lo = Math.min(...ps);
    const up = Math.max(0, g.e[i]!, wd[i]!);
    const down = Math.min(0, g.e[i]!, wd[i]!);
    const below = r[dim][0] - CLEAR - hi;   // room under the region's low side, used at `up` per unit depth
    const above = lo - (r[dim][1] + CLEAR);  // room over the region's high side, used at `-down` per unit depth
    for (const [room, rate] of [[below, up], [above, -down]] as const) {
      if (rate <= 1e-12) { if (room > 0) best = Infinity; } else best = Math.max(best, room / rate);
    }
  });
  return best;
}

/** A world part's kerf in the WORLD part's flags chosen so the STORED kerf is canonical (C13's rule, `worldSlot0`'s pattern): a
 *  part seen across an odd number of mirrors (`sideAt`) along its `line` measures `at` from the other side (`from: 'max'`), so
 *  the write-back's flag flip (`lowerMiterKeys`) lands on `'min'`. Along `length` the end flips, which needs nothing here. `at`
 *  within 1e-9 of the grid is snapped onto it (the world round trip's float noise; the corner's value is on the grid). A picked
 *  `material` is appended LAST, and only when picked (G5). */
function worldKey0(doc: SloydDocument, s: KeySide, a0: number, kerf: number, depth: number, material: string | null, per: number): MiterKey {
  const flipped = sideAt(doc, s.b.id) ? mirrorDim(s.b) : null;
  const from: CutFrom = flipped === s.g.line ? 'max' : 'min';
  const raw = from === 'max' ? s.g.L - a0 - kerf : a0;
  const grid = Math.round(raw * per) / per;
  const at = Math.abs(grid - raw) <= EPS ? grid : raw;
  return { id: nextId(), end: s.end, line: s.g.line, from, at, kerf, depth, ...(material !== null ? { material } : {}) };
}

/** A world part's kerfs in its storage target's own form, canonical order: the flag flips of `sideAt`'s mirror (inv 44). A flip
 *  is its own inverse, so the same call RAISES a stored form back into the world part's flags. */
const storedKeys = (doc: SloydDocument, b: Board, ks: MiterKey[]): MiterKey[] =>
  (sideAt(doc, b.id) ? mirrorMiterKeys(ks, mirrorDim(b)) : withMiterKeys<Pick<Board, 'miterKeys'>>({}, ks).miterKeys ?? []);

/** Two stored-form kerf lists equal to 1e-9 (planned values, inv 61's rule): the same ends, lines, flags and `material`, `at`,
 *  `kerf` and `depth` within 1e-9. */
function keysAgree(x: readonly MiterKey[], y: readonly MiterKey[]): boolean {
  return x.length === y.length && x.every((k, i) => {
    const t = y[i]!;
    if (k.end !== t.end || k.line !== t.line || k.from !== t.from || k.material !== t.material) return false;
    return (['at', 'kerf', 'depth'] as const).every((f) => Math.abs(k[f] - t[f]) <= EPS);
  });
}

const positiveOrAuto = (x: number | null) => x === null || (Number.isFinite(x) && x > 0);

/**
 * Key the miters (spec §7.3) among world parts `ids`: the plan, or the first refusal sentence. Pure; every refusal is decided
 * here, before any `edit()`, in this order (`splinePlan`'s, every rule):
 * 1. the fields: a typed Count a whole number 1..8; a typed kerf or depth finite and more than zero; a picked `material` in the
 *    catalog (`catalogOf`);
 * 2. the corners (`findKeyCorners`: a leaning part, a compound or offset miter, ratios that differ, a collinear scarf, an end in
 *    two corners), none at all;
 * 3. an end already keyed or dowelled (a splined or biscuited one is planned round its slots, fu 802: step 4's Auto depth stops
 *    `margin` short of a slot in line, `slotBehindKerf`; no room refuses `keySlotInTheWay`);
 * 4. per corner, the values (§7.2, C4, C5, C13), `L` its edge run: Count (Auto `floor(L / 1.5")`, 38 mm, clamped to 1..8);
 *    kerf (Auto 1/8", 3 mm); `L < 2N·kerf` refuses (C13); key i's near face at `L·(2i+1)/(2N) − kerf/2` from the run's start,
 *    that OFFSET rounded to the NEAREST grid step ONCE along `a`'s STORED line (fu 811, recorded: the run is the reference both
 *    parts share, so when the run starts off the grid on a part, that part's `at` reads off the grid; rounding the absolute line
 *    coordinate instead only moves the untidy number to the partner and refused 19 linked layouts that plan today), then mapped into each side's own line
 *    coordinate through world points and `fromWorld` (never a hand reflection, inv 44); depth (Auto: the deepest leaving the
 *    margin of face beyond the bottom over both parts, `R − margin`, capped, kept clear of every rectangular cut region at
 *    every planned kerf (`regionDepth`), rounded DOWN to the grid; a region that leaves no depth refuses, naming its part);
 * 5. every planned kerf confirmed by `miterKeyFaults`, the ONE decider (named by kind, the decider's order);
 * 6. one storage target per group (`oneTargetPerGroup`: a Shape's users, a stored part's placements, planned values to 1e-9);
 * 7. a corner across a definition's boundary (C14, `outsideDefinition`);
 * 8. on the written trial: the link post-condition (`linkSplit`); then the recogniser ASSERTION: every planned corner is a
 *    `keyJoints` joint with one pair per key, or the planner throws.
 */
export function keyPlan(doc: SloydDocument, ids: readonly string[], f: KeyFields, scope?: KeyScope): KeyPlan | string {
  if (f.count !== null && !(Number.isInteger(f.count) && f.count >= 1 && f.count <= KEY_COUNT_MAX)) return KEY_COUNT;
  if (![f.kerf, f.depth].every(positiveOrAuto)) return KEY_SIZE_POSITIVE;
  if (f.material !== null && catalogOf(doc).get(f.material) === undefined) return KEY_MATERIAL_UNKNOWN;
  const flat = flatDocument(doc);
  const all = findKeyCorners(flat, ids);
  if (typeof all === 'string') return all;
  const sidesOf = (c: { sides: readonly KeySide[] }) => c.sides.map((x) => x.b.id);
  const found = scope ? all.filter((c) => scope.only(sidesOf(c))) : all;
  if (found.length === 0) return KEY_NO_CORNER;
  for (const c of found) for (const s of c.sides) {
    if (miterKeysOf(s.b).some((x) => x.end === s.end)) return keyAlready(s.b.name, s.end);
    // Dowelled miters §9 (C8 both ways): an end with an entering bore refuses.
    if (hasEnteringBore(s.b, s.end)) return keyAlreadyDowelled(s.b.name, s.end);
  }

  const rules = doc.units.display === 'metric-mm' ? KEY_METRIC : KEY_IMPERIAL;
  const floorTo = (x: number) => Math.floor(x * rules.per + 1e-9) / rules.per;
  const roundTo = (x: number) => Math.round(x * rules.per) / rules.per;

  // Per side, its planned kerfs (near faces, part-local line coordinate, from min), with the corner's depth, kerf and material.
  const planned = new Map<string, { s: KeySide; a0s: number[]; depth: number; kerf: number; material: string | null }[]>();
  let perCorner: number | null | undefined;
  for (const { sides, run } of found) {
    const [A, B] = sides;
    // Key again (fu 806): a corner's kept values win where the caller passes them, else the fields (no scope: the fields).
    const kept: KeyKept = scope?.kept?.(sidesOf({ sides })) ?? {};
    const kerf = kept.kerf ?? f.kerf ?? rules.kerf;
    const material = 'material' in kept ? kept.material! : f.material;
    const L = run[1] - run[0];
    const N = f.count ?? Math.min(KEY_COUNT_MAX, Math.max(1, Math.floor(L / rules.unit + 1e-9)));
    if (L + EPS < 2 * N * kerf) return keyTooShort(A.b.name, B.b.name);
    perCorner = perCorner === undefined || perCorner === N ? N : null;
    // The near faces along `a`'s line, rounded ONCE in the corner's frame (C5): `a`'s STORED line, from its min side, so a
    // mirrored placement (`sideAt` along the line) plans the stored kerfs an unmirrored one does, even where a near face sits
    // on a half step (the even spacing is symmetric about the run's middle; the rounding is not). Then world points on `a`'s
    // edge.
    const flipA = sideAt(doc, A.b.id) && mirrorDim(A.b) === A.g.line;
    const off = (i: number) => roundTo((L * (2 * i + 1)) / (2 * N) - kerf / 2);
    // fu 812: rounded near faces differ by whole steps, so neighbours overlap only when a kerf under one step has two faces
    // round onto the same step. Said in its own words here, before the decider would call it `meets` (another cut).
    for (let i = 1; i < N; i += 1) {
      if (off(i) - off(i - 1) < kerf - EPS) return keyKerfsCrowded(A.b.name, B.b.name, doc.units);
    }
    const t0s = Array.from({ length: N }, (_, i) => (flipA ? run[1] - off(i) - kerf : run[0] + off(i)));
    const a0sOf = (s: KeySide) => t0s.map((t0) => {
      const ws = [t0, t0 + kerf].map((t) => world(A.b, add(A.g.p0, scale(A.g.l, t))));
      const cs = ws.map((w) => fromWorld(s.b, w)[s.g.line]);
      return Math.min(...cs);
    });
    const sideA0s = sides.map(a0sOf);
    let depth = kept.depth ?? f.depth;
    if (depth === null) {
      const faceLimit = Math.min(rules.cap, ...sides.map((s) => s.g.R - rules.margin));
      let regionLimit = Infinity;
      let regionPart: string | null = null;
      // Fu 802: a spline or biscuit slot in line with a kerf stops it one margin short.
      let slot: { limit: number; s: KeySide; kind: SlotInWay } | null = null;
      for (const [k, s] of sides.entries()) {
        for (const a0 of sideA0s[k]!) {
          const behind = slotBehindKerf(s.b, s.end, a0, kerf, rules.wall);
          if (behind && (slot === null || behind.from - rules.margin < slot.limit - EPS)) slot = { limit: behind.from - rules.margin, s, kind: behind.kind };
        }
        for (const r of stockChecks(s.b).regions) {
          for (const a0 of sideA0s[k]!) {
            const lim = regionDepth(s, a0, kerf, r);
            if (lim < regionLimit) { regionLimit = lim; regionPart = s.b.name; }
          }
        }
      }
      const other = Math.min(faceLimit, regionLimit);
      if (slot !== null && slot.limit < other && floorTo(slot.limit) < leastBeside(doc.units) - EPS) return keySlotInTheWay(slot.s.b.name, slot.s.end, slot.kind);
      depth = floorTo(Math.min(other, slot?.limit ?? Infinity));
      if (regionLimit < faceLimit && !(depth > 0)) return keyCutInTheWay(regionPart!);
    }
    sides.forEach((s, k) => planned.set(s.b.id, [...(planned.get(s.b.id) ?? []), { s, a0s: sideA0s[k]!, depth: depth!, kerf, material }]));
  }

  // World kerfs per planned part, ids minted; confirmed by the ONE decider.
  const world0 = worldParts(doc);
  const byId = new Map(world0.map((b) => [b.id, b]));
  const nameOf = (id: string) => flat.boards.find((w) => w.id === id)?.name ?? byId.get(id)!.name;
  const fresh = new Map<string, MiterKey[]>();
  for (const [id, ends] of planned) {
    const b = byId.get(id)!;
    const added = ends.flatMap(({ s, a0s, depth, kerf, material }) => a0s.map((a0) => worldKey0(doc, s, a0, kerf, depth, material, rules.per)));
    const after = withMiterKeys(b, [...miterKeysOf(b), ...added]);
    for (const x of added) {
      const fault = miterKeyFaults(after, x, doc.bandTypes)[0];
      if (fault === 'meets') {
        // Fu 802: a typed depth or count that runs into the end's own slots says so (the ONE decider, judging the part without them).
        const kind = slotBehindKerf(b, x.end, x.from === 'min' ? x.at : keyEdge(b, x.end)!.L - x.at - x.kerf, x.kerf, rules.wall)?.kind;
        if (kind && !miterKeyFaults(withMiterSlots(after, []), x, doc.bandTypes).includes('meets')) return keySlotInTheWay(nameOf(id), x.end, kind);
      }
      if (fault) return keyFault(nameOf(id), x.end, fault);
    }
    fresh.set(id, added);
  }
  // fu 868 (C9's rule, `finishSlotPlan`'s): the world centre of every planned kerf, per end in planned order, BEFORE a group
  // rewrites kerfs into canonical order (a recognised kerf is matched to a planned one by where it is, never by position or id).
  const plannedAt = new Map<string, V3 | null>();   // `${part id}|${end}|${kerf index}` -> world centre
  for (const [id, ends] of planned) {
    const b = byId.get(id)!;
    const added = fresh.get(id)!;
    const withAdded = withMiterKeys(b, [...miterKeysOf(b), ...added]);
    let at = 0;
    for (const { s, a0s } of ends) for (let m = 0; m < a0s.length; m += 1) plannedAt.set(`${id}|${s.end}|${m}`, kerfCentre(withAdded, added[at++]!.id));
  }

  const disagree = oneTargetPerGroup(doc, byId, fresh, (b, ks) => storedKeys(doc, b, ks), keysAgree, nameOf, keyLinkedDisagree);
  if (disagree) return disagree;
  const outside = outsideDefinition(doc, world0, found.map(({ sides: [A, B] }) => [A.b, B.b] as const), planned, keyOutsideDefinition);
  if (outside) return outside;

  const parts = new Map<string, Board>();
  for (const [id, added] of fresh) {
    const b = byId.get(id)!;
    parts.set(id, withMiterKeys(b, [...miterKeysOf(b), ...added]));
  }
  const plan: KeyPlan = { parts, corners: found.length, perCorner: perCorner ?? null };
  const after = applyKeys(doc, plan);
  const split = linkSplit(doc, after, world0, nameOf, keyLinkSplit);
  if (split) return split;

  // The recogniser asserts the planner's output (stretchers' pattern): every corner a joint, one pair per key, and (fu 868, C9's
  // rule as `finishSlotPlan` asserts it) kerf m planned on A recognised as paired with the kerf planned on B at m, by world centre.
  const afterFlat = flatDocument(after);
  const index = new Map(afterFlat.boards.map((b, i) => [b.id, i]));
  const joints = keyJoints(afterFlat);
  for (const { sides: [A, B] } of found) {
    const [i, j] = [index.get(A.b.id)!, index.get(B.b.id)!];
    const joint = joints.find((x) => x.a === Math.min(i, j) && x.b === Math.max(i, j));
    const want = planned.get(A.b.id)!.find((p) => p.s.end === A.end)!.a0s.length;
    const fail = () => new Error(`keyPlan: ${A.b.id} and ${B.b.id} are not a key joint`);
    if (!joint || joint.pairs.length !== want) throw fail();
    const [lo, hi] = [afterFlat.boards[Math.min(i, j)]!, afterFlat.boards[Math.max(i, j)]!];   // `ka` is on the lower-indexed part
    for (let m = 0; m < want; m += 1) {
      const [pa, pb] = [plannedAt.get(`${A.b.id}|${A.end}|${m}`), plannedAt.get(`${B.b.id}|${B.end}|${m}`)];
      const [xa, xb] = i < j ? [pa, pb] : [pb, pa];
      const ok = !!xa && !!xb && joint.pairs.some((p) => {
        const [qa, qb] = [kerfCentre(lo, p.ka), kerfCentre(hi, p.kb)];
        return !!qa && !!qb && sameCentre(qa, xa) && sameCentre(qb, xb);
      });
      if (!ok) throw fail();
    }
  }
  return plan;
}

/** A kerf's world centre (the mean of its four miter-face vertices, `worldKey`'s), null when it has no prism or is not on `b`. */
function kerfCentre(b: Board, id: string): V3 | null {
  const k = miterKeysOf(b).find((x) => x.id === id);
  const w = k && worldKey(b, k);
  if (!w) return null;
  return [0, 1, 2].map((a) => w.face.reduce((t, q) => t + q[a]!, 0) / w.face.length) as V3;
}
const sameCentre = (p: V3, q: V3) => [0, 1, 2].every((a) => Math.abs(p[a]! - q[a]!) <= TOUCH);

/** Write a key plan (spec §7.3): `writePlanned` (`writeBackParts`, keepWorld, inv 46), so every placement of a definition and
 *  every user of a Shape follows. */
export function applyKeys(doc: SloydDocument, plan: KeyPlan): SloydDocument {
  return writePlanned(doc, plan.parts);
}
