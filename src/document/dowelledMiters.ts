import type { Board, CutFrom, Dimension, FlatDocument, HardwareType, HoleRow, SloydDocument } from './types';
import { newDowelType } from './hardware';
import type { V3 } from './angleCuts';
import { miterFields, miterLongSide } from './angleCuts';
import { keyEdge, miterKeysOf } from './miterKeys';
import { miterSlotsOf, slotFace, slotMiter } from './miterSlots';
import { isBiscuitSlot } from './biscuitModel';
import { dowelAlreadyBiscuited } from './biscuitText';
import { hasEnteringBore, holeFaults, stockChecks } from './holeFaults';
import { faceSlotJointRefusal } from './biscuitSlotFaults';
import { mirrorHoleRow } from './holes';
import { formatLength } from '../units/length';
import {
  clampRange, cornerCandidates, linkSplit, oneTargetPerGroup, outsideDefinition, symmetricRound, writePlanned, type CornerSide, type CornerWords,
} from './splines';
import { fromWorld, toWorld } from './snapPoints';
import { TOUCH } from './checkTolerances';
import { nextId } from './ids';
import { mirrorDim } from './frames';
import { flatDocument, sideAt, worldParts } from './tree';
import { dowelJoints } from './dowelJoints';
import {
  DOWEL_COUNT, DOWEL_NO_CORNER, DOWEL_SIZE_POSITIVE, dowelAlready, dowelAlreadyKeyed, dowelAlreadySplined, dowelFault,
  dowelLinkedDisagree, dowelLinkSplit, dowelOutsideDefinition, dowelTooMany, dowelTooThin,
  dowelCompound, dowelLeaning, dowelOffset, dowelRatios, dowelScarf, dowelSteep, dowelTwoParts,
} from './dowelText';
import { add, dot, scale, sub } from './vec';
import { EPS } from './tolerance';

/**
 * Dowel the miters (dowelled miters spec §7; fu 680): the corner finder, the layout and the planner.
 */

/** One dowelled corner (spec §7.1): world parts `a` (the earlier in world order) and `b`, the ends whose usable miters meet, and
 *  `run`, the SHARED RUN along `a`'s miter-face u axis (`CornerSide.r`, spec §7.2's `[r0, r1]`). */
export interface DowelCorner { a: string; b: string; endA: CutFrom; endB: CutFrom; run: [number, number] }

const world = (b: Board, p: readonly number[]): V3 => toWorld(b, { length: p[0]!, width: p[1]!, thickness: p[2]! });

const DOWEL_WORDS: CornerWords = { leaning: dowelLeaning, compound: dowelCompound, offset: dowelOffset, ratios: dowelRatios, twoParts: dowelTwoParts };

/** A side's corner edge in the world: `P` (line coordinate 0), `l` (unit +line), `L` (its length). */
function edgeOf(b: Board, end: CutFrom) {
  const g = keyEdge(b, end)!;                            // the candidate test passed only usable miters
  const P = world(b, g.p0);
  return { P, l: sub(world(b, add(g.p0, g.l)), P), L: g.L };
}

/** A miter steeper than 45° off square: the dowel square to it would pass the tilt bound (spec §3.3). */
const steep = (b: Board, end: CutFrom) => miterFields(slotMiter(b, end)!, b)!.ratio > 1 + EPS;

/**
 * The dowelled corners among world parts `ids` (spec §7.1), or the first refusal: `cornerCandidates` with Dowel the miters'
 * words and Key the miters' two changes (`findKeyCorners`: the u axes need not be parallel; a collinear scarf, whose two corner
 * edges are a face run apart, is `dowelScarf`). A miter steeper than 45° off square refuses (`dowelSteep`, spec §3.3), judged
 * per side inside the take callback, after the candidate's own refusals and AFTER the scarf test (copy review fu 824 item E: a
 * collinear steep pair is a scarf, and is named as one; a steep corner that is not a scarf still says steep). The run is the shared run along `a`'s face u.
 */
export function dowelCorners(flat: FlatDocument, ids: readonly string[]): DowelCorner[] | string {
  const found = cornerCandidates<{ xa: CornerSide; xb: CornerSide; run: [number, number] }>(flat, ids, DOWEL_WORDS, (xa, xb) => {
    const A = edgeOf(xa.b, xa.end);
    const B = edgeOf(xb.b, xb.end);
    const ends = [B.P, add(B.P, scale(B.l, B.L))];
    const t = ends.map((p) => dot(sub(p, A.P), A.l));
    const offLine = ends.some((p, i) => Math.hypot(...sub(sub(p, A.P), scale(A.l, t[i]!))) > TOUCH);
    if (offLine || !(clampRange(t, A.L)[1] - clampRange(t, A.L)[0] > EPS)) return dowelScarf(xa.b.name, xb.b.name);
    for (const x of [xa, xb]) if (steep(x.b, x.end)) return dowelSteep(x.b.name);
    return { xa, xb, run: xa.r };
  });
  if (typeof found === 'string') return found;
  return found.map(({ xa, xb, run }) => ({ a: xa.b.id, b: xb.b.id, endA: xa.end, endB: xb.end, run }));
}

/* ------------------------------------------------------------------------------------------------------------------------
 * The layout and the Auto rules (spec §7.2, §7.3).
 */

/** The panel's fields (spec §7.3): each Auto (`null`) or typed, inches. `each` (fu 819): true, every dowel as deep as ITS place
 *  allows and a typed depth the most any may have; false, one depth per corner (C5); absent or null, one depth, or on Dowel again
 *  whatever the corner has. */
export interface DowelFields { count: number | null; diameter: number | null; depth: number | null; each?: boolean | null }

/** One corner's planned dowels (spec §7.2), in side `a`'s face coordinates (`slotFace(a, endA)`: `u` along the face, `v` across
 *  it, from `o`): the diameter, the depth in the wood (the same in both parts, C5; the LEAST of `depths`), each dowel's centre on the miter
 *  face in ascending `u`, each one's own depth in that order (all equal but for `each`, fu 819), and whether the row was PACKED
 *  (the user's ruling, "Shift dowels inward"). */
export interface DowelLayout { d: number; depth: number; depths: number[]; at: { u: number; v: number }[]; packed: boolean }

interface DowelRules { per: number; unit: number; sizes: readonly number[]; skin: number; cap: number }
const MM = 1 / 25.4;
const DOWEL_IMPERIAL: DowelRules = { per: 16, unit: 2, sizes: [1 / 4, 5 / 16, 3 / 8, 1 / 2], skin: 1 / 8, cap: 1 };
const DOWEL_METRIC: DowelRules = { per: 25.4, unit: 50 * MM, sizes: [6 * MM, 8 * MM, 10 * MM, 12 * MM], skin: 3 * MM, cap: 25 * MM };
/** The grid Auto depths are stored on (`rules.per` steps per inch: 16, or 25.4 for whole mm), for Dowel again's kept-depth read-back. */
export const dowelDepthGrid = (units: SloydDocument['units']): number => (units.display === 'metric-mm' ? DOWEL_METRIC : DOWEL_IMPERIAL).per;
/** Dowel the miters' count limits, read by its panel (cleanup round). */
export const DOWEL_COUNT_MIN = 2;
export const DOWEL_COUNT_MAX = 8;
const AUTO_COUNT_MAX = 6;

/** The typed fields' refusal (spec §7.3), or null: a Count a whole number 2..8 (`DOWEL_COUNT`), a diameter or depth finite
 *  and more than zero (`DOWEL_SIZE_POSITIVE`). The layout and the plan (first, before the finder) both read it. */
function fieldRefusal(f: DowelFields): string | null {
  if (f.count !== null && !(Number.isInteger(f.count) && f.count >= DOWEL_COUNT_MIN && f.count <= DOWEL_COUNT_MAX)) return DOWEL_COUNT;
  if (![f.diameter, f.depth].every((x) => x === null || (Number.isFinite(x) && x > 0))) return DOWEL_SIZE_POSITIVE;
  return null;
}

/** A half-space `m·x + c ≥ 0` in a part's own frame, `m` unit and into the wood. */
interface Plane { m: V3; c: number }

/** Where positions along one face axis are MEASURED and ROUNDED from (Task 5 fix round 1, the controller's ruling): `fromStart`
 *  the coordinate's low end (`start`), else its high end (`end`), so equal corners write equal rows whichever way `slotFace`'s
 *  axis happens to run. */
interface AxisRef { fromStart: boolean; start: number; end: number; /** `fromStart` read off the WORLD (a lower end or face), not geometry */ world?: true }

/** The world axis `w` is most nearly parallel to, and whether `w` runs up it (+): the low end along it is the coordinate's start. */
const runsUp = (w: V3) => w[[0, 1, 2].reduce((m, i) => (Math.abs(w[i]!) > Math.abs(w[m]!) ? i : m), 0)]! > 0;

/** One side of a corner as the layout sees it: the part, its bit (`slotFace`'s inward `n`, unit), the planes that bound its
 *  wood (the stock faces but the entered end's, and every angle cut but the entered miter; rectangular cuts are left to the
 *  decider, spec §11), and `local`, a face point of `a` (u, v) in this part's frame. */
interface LayoutSide { b: Board; n: V3; planes: Plane[]; local: (u: number, v: number) => V3 }

const E3: V3[] = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
const DIMS = ['length', 'width', 'thickness'] as const;

/** `r·‖m − (m·n)·n‖`: a disc of radius r square to the unit `n` reaches this far along `m` either side of its centre. The
 *  crossing curve `E` of a bit square to the face (`n·b̂ = 1`: spec §4's `h = m − n(m·n)`) and the bottom disc `D` both. */
const reach = (m: V3, n: V3, r: number) => r * Math.hypot(...sub(m, scale(n, dot(m, n))));

function layoutSide(b: Board, end: CutFrom, local: (u: number, v: number) => V3): LayoutSide {
  const f = slotFace(b, end)!;                            // the finder passed only usable miters
  const entered = slotMiter(b, end)!.id;
  // The six stock faces but the entered end's, which the miter removed (it meets the wood only along the long point's edge).
  const planes: Plane[] = DIMS.flatMap((dim, i) => [{ m: E3[i]!, c: 0 }, { m: scale(E3[i]!, -1), c: b[dim] }])
    .filter((_, k) => k !== (end === 'min' ? 0 : 1));
  for (const p of stockChecks(b).planes) if (p.cut.id !== entered) planes.push({ m: p.n, c: p.d });
  return { b, n: f.n, planes, local };
}

/**
 * The deepest a dowel of diameter `d` centred at face point `at` may run into `side`'s wood, along its bit, leaving `skin`
 * beyond the bore (spec §7.3): a closed form, never a search over the decider. The bottom disc at depth `t` reaches
 * `m·(p + t·n) + c − reach` along each plane's inward normal, linear in `t`; a plane the bit runs toward (`m·n < 0`) bounds
 * `t ≤ (m·p + c − reach − skin) / (−m·n)`. A plane the bit runs away from or along bounds nothing the crossing curve `E`
 * does not (the wood piece is the hull of `E` and the bottom disc, and the layout keeps `E` inside the skin). Infinity when no
 * plane bounds it.
 */
function depthLimit(side: LayoutSide, at: { u: number; v: number }, d: number, skin: number): number {
  const p = side.local(at.u, at.v);
  let t = Infinity;
  for (const { m, c } of side.planes) {
    const mn = dot(m, side.n);
    if (mn < -EPS) t = Math.min(t, (dot(m, p) + c - reach(m, side.n, d / 2) - skin) / -mn);
  }
  return t;
}

/** `E`'s clearance beyond the skin from one plane, at face point (u, v): `m·p + c − reach − skin` (≥ 0 keeps the skin). */
const eSlack = (s: LayoutSide, pl: Plane, u: number, v: number, d: number, skin: number) =>
  dot(pl.m, s.local(u, v)) + pl.c - reach(pl.m, s.n, d / 2) - skin;

/**
 * The row's v (spec §7.2) for dowels at `us`: over the range where every `E` keeps the skin from every plane of both parts
 * (linear in v), the v whose least depth limit is greatest, a 1D max-min of linear functions solved exactly (the range ends,
 * the middle and every pairwise crossing are the candidates; ties to the middle), then rounded to the grid TOWARD THE INSIDE
 * (the nearer of the two grid points that lie in the range; never out of it, builder check Q2), the grid measured from
 * `vRef`'s physical edge. Null when no grid point keeps the skin. `limit` is the least depth limit at the rounded v, uncapped.
 */
function solveV(
  sides: readonly LayoutSide[], us: readonly number[], d: number, rules: DowelRules, vRef: AxisRef,
): { v: number; limit: number } | null {
  let lo = -Infinity;
  let hi = Infinity;
  const fns: { a: number; k: number }[] = [];         // depth limits a + k·v
  for (const s of sides) {
    for (const u of us) {
      for (const pl of s.planes) {
        const g0 = eSlack(s, pl, u, 0, d, rules.skin);
        const k = eSlack(s, pl, u, 1, d, rules.skin) - g0;
        if (Math.abs(k) <= EPS) { if (g0 < -EPS) return null; }
        else if (k > 0) lo = Math.max(lo, -g0 / k);
        else hi = Math.min(hi, -g0 / k);
      }
      // One linear function per plane the bit runs toward (depthLimit's terms one by one: their minimum bends where a
      // different plane takes over, so it is never sampled at two v's).
      for (const pl of s.planes) {
        const mn = dot(pl.m, s.n);
        if (!(mn < -EPS)) continue;
        const t0 = eSlack(s, pl, u, 0, d, rules.skin) / -mn;
        fns.push({ a: t0, k: eSlack(s, pl, u, 1, d, rules.skin) / -mn - t0 });
      }
    }
  }
  if (!(lo <= hi + EPS) || !Number.isFinite(lo) || !Number.isFinite(hi)) return null;
  const mid = (lo + hi) / 2;
  const F = (v: number) => Math.min(Infinity, ...fns.map((f) => f.a + f.k * v));
  const cands = [lo, hi, mid];
  for (let i = 0; i < fns.length; i += 1) for (let j = i + 1; j < fns.length; j += 1) {
    const dk = fns[i]!.k - fns[j]!.k;
    if (Math.abs(dk) > EPS) {
      const v = (fns[j]!.a - fns[i]!.a) / dk;
      if (v > lo && v < hi) cands.push(v);
    }
  }
  let best = lo;
  for (const v of cands) {
    const [fv, fb] = [F(v), F(best)];
    if (fv > fb + EPS || (Math.abs(fv - fb) <= EPS && Math.abs(v - mid) < Math.abs(best - mid))) best = v;
  }
  // The grid is measured from the face's PHYSICAL reference edge (`vRef`), so equal corners round alike.
  const x = vRef.fromStart ? best : vRef.end - best;
  const grid = [Math.floor(x * rules.per), Math.ceil(x * rules.per)].map((k) => k / rules.per)
    .map((g) => (vRef.fromStart ? g : vRef.end - g))
    .filter((v) => v >= lo - EPS && v <= hi + EPS)
    .sort((x, y) => Math.abs(x - best) - Math.abs(y - best));
  // A row solved at the exact CENTRE of a face measured from a WORLD reference (`vRef.world`: a frame miter's lower face) keeps
  // the centre: on a thickness off the grid (23/32") the nearest grid point from one face is not the one from the other, so two
  // placements of one part, one turned, disagreed (D8, code review M4); the centre is the one place both read alike. A geometric
  // reference (a case miter's long point) rounds as before.
  // `end / 2` exactly, never the solver's `best` (a few ulps off): equal corners write BITWISE-equal rows (inv 40).
  const centred = vRef.world === true && Math.abs(best - vRef.end / 2) <= EPS;
  const v = centred ? vRef.end / 2 : grid[0];
  if (v === undefined) return null;
  return { v, limit: Math.min(...sides.flatMap((s) => us.map((u) => depthLimit(s, { u, v }, d, rules.skin)))) };
}

/**
 * The layout of one corner (spec §7.2, §7.3), or the refusal sentence. In order:
 * 1. the typed fields: a Count a whole number 2..8 (`DOWEL_COUNT`), a diameter or depth finite and more than zero;
 * 2. the diameter (Auto: the largest standard size at most a third of the THINNER part's thickness, else the smallest) and the
 *    count (Auto: `floor(L / 2")`, 50 mm, clamped to 2..6), `L` the shared run;
 * 3. EVEN spacing: dowel i of N at `L·(2i + 1)/(2N)` from the run's PHYSICAL first end (`uRef`), that distance rounded to the
 *    NEAREST grid step once, so equal corners write equal rows (spec §7.2's purpose; the controller's ruling); a gap under
 *    one diameter between two dowels' edges, or from an edge to the run's end, refuses (`dowelTooMany`);
 * 4. v by `solveV`; the even row's Auto depth is its least limit over every dowel and both parts, capped, rounded DOWN;
 * 5. PACKED, when that depth is below the diameter on a FRAME miter (either side's `along` is the width; only there does the
 *    depth vary along u): pitch `2·d`, the last dowel slid toward one end of the run until its `E` keeps exactly the skin
 *    from every plane (at the even row's v), each distance from the first end then rounded away from that end (toward
 *    the long point, inside the range); both ends are tried and the deeper kept (the end where depth grows). v is solved
 *    again, its grid measured from `vRef` (a case miter's long point, a frame miter's lower world face);
 * 6. an Auto depth still below the diameter refuses (`dowelTooThin`); a TYPED depth is judged by the decider only (C11), so it
 *    is not compared, and it does not change the positions (the switch reads the Auto depth). No v keeping the skin refuses
 *    `dowelTooThin` whatever the depth;
 * 7. `each` (fu 819): the positions are the same, and each dowel's depth is its OWN least limit over both parts, rounded DOWN, at
 *    most the typed depth (or the cap). One that reaches neither its diameter nor the typed depth refuses `dowelTooThin`: this
 *    depth is always one that fits, so nothing is left for the decider to catch but what the planes don't know.
 */
export function dowelLayout(flat: FlatDocument, c: DowelCorner, f: DowelFields, units: SloydDocument['units']): DowelLayout | string {
  const bad = fieldRefusal(f);
  if (bad) return bad;
  const rules = units.display === 'metric-mm' ? DOWEL_METRIC : DOWEL_IMPERIAL;
  const floorTo = (x: number) => Math.floor(x * rules.per + 1e-9) / rules.per;
  const ceilTo = (x: number) => Math.ceil(x * rules.per - 1e-9) / rules.per;
  const roundTo = (x: number) => Math.round(x * rules.per) / rules.per;

  const A = flat.boards.find((b) => b.id === c.a)!;
  const B = flat.boards.find((b) => b.id === c.b)!;
  const fa = slotFace(A, c.endA)!;
  const onA = (u: number, v: number): V3 => add(add(fa.o, scale(fa.u, u)), scale(fa.v, v));
  const sides = [
    layoutSide(A, c.endA, onA),
    layoutSide(B, c.endB, (u, v) => { const q = fromWorld(B, world(A, onA(u, v))); return [q.length, q.width, q.thickness]; }),
  ];
  // The PHYSICAL first ends (controller's ruling, Task 5 fix round 1; `splines.ts` `findCorners`' `first`). Along u: on a
  // frame miter (a scarf included) a's LONG POINT, at u = 0 when it is on the width min side (u runs toward +width); on a case
  // miter the run end lower along the world axis the run is most nearly parallel to. Along v the same two rules swapped: on
  // a case miter (v the diagonal across the thickness, toward +thickness) the long point, on a frame miter (v the thickness)
  // the lower world end.
  const ma = slotMiter(A, c.endA)!;
  const wo = world(A, onA(0, 0));
  const [wu, wv] = [world(A, onA(1, 0)), world(A, onA(0, 1))].map((w) => sub(w, wo));
  const longMin = miterLongSide(ma, A) === 'min';
  const frameA = ma.along === 'width';
  const uRef: AxisRef = { fromStart: frameA ? longMin : runsUp(wu!), start: c.run[0], end: c.run[1] };
  const vRef: AxisRef = { fromStart: frameA ? runsUp(wv!) : longMin, start: 0, end: fa.V, ...(frameA ? { world: true as const } : {}) };
  /** A distance from uRef's first end ↔ a's u. */
  const uAt = (x: number) => (uRef.fromStart ? uRef.start + x : uRef.end - x);
  const xAt = (u: number) => (uRef.fromStart ? u - uRef.start : uRef.end - u);
  const thinner = Math.min(A.thickness, B.thickness);
  const d = f.diameter ?? [...rules.sizes].reverse().find((s) => s <= thinner / 3 + EPS) ?? rules.sizes[0]!;
  const [r0, r1] = c.run;
  const L = r1 - r0;
  const N = f.count ?? Math.min(AUTO_COUNT_MAX, Math.max(DOWEL_COUNT_MIN, Math.floor(L / rules.unit + 1e-9)));
  const tooThin = dowelTooThin(A.name, B.name, formatLength(d, units));

  // A frame miter's centres are rounded from its LONG POINT (geometry); a case miter's run has no long point, and rounding from
  // its lower WORLD end planned two placements of one part differently on a half step (D8, code review M4): there each centre's
  // distance from its NEARER run end is rounded (`symmetricRound`), a lone middle dowel exactly centred.
  const exactU = Array.from({ length: N }, (_, i) => (L * (2 * i + 1)) / (2 * N));
  const even = (frameA ? exactU.map(roundTo) : symmetricRound(L, exactU, 0, roundTo)).map(uAt).sort((x, y) => x - y);
  const margins = [even[0]! - d / 2 - r0, r1 - even[N - 1]! - d / 2, ...even.slice(1).map((u, i) => u - even[i]! - d)];
  if (margins.some((m) => m < d - EPS)) return dowelTooMany(A.name, B.name);

  const autoOf = (limit: number) => floorTo(Math.min(rules.cap, limit));
  const ev = solveV(sides, even, d, rules, vRef);
  let pick: { us: number[]; v: number; limit: number; packed: boolean } | null = ev && { us: even, ...ev, packed: false };
  const frame = [[A, c.endA], [B, c.endB]].some(([b, end]) => slotMiter(b as Board, end as CutFrom)!.along === 'width');
  if (frame && !(pick && autoOf(pick.limit) >= d - EPS)) {
    const v0 = ev?.v ?? fa.V / 2;
    let packed: { us: number[]; v: number; limit: number; packed: boolean } | null = null;
    for (const dir of [1, -1] as const) {
      // The last dowel's extreme u toward `dir`: the nearest bound of every plane whose E clearance falls that way.
      let s = dir * Infinity;
      for (const sd of sides) for (const pl of sd.planes) {
        const g0 = eSlack(sd, pl, 0, v0, d, rules.skin);
        const k = eSlack(sd, pl, 1, v0, d, rules.skin) - g0;
        if (dir * k < -EPS) s = dir > 0 ? Math.min(s, -g0 / k) : Math.max(s, -g0 / k);
      }
      if (!Number.isFinite(s)) continue;
      // Rounded in the distance from the first end, AWAY from the end slid to (toward the long point on a frame), so inside
      // the range: down when that end is the far one. The packed row's margin from the long point is not checked: depth
      // governs there (the user's ruling, "Shift dowels inward").
      const farEnd = (dir > 0) === uRef.fromStart;
      const us = Array.from({ length: N }, (_, i) => s - dir * (N - 1 - i) * 2 * d)
        .map((u) => uAt((farEnd ? floorTo : ceilTo)(xAt(u)))).sort((x, y) => x - y);
      const pv = solveV(sides, us, d, rules, vRef);
      if (pv && (!packed || pv.limit > packed.limit + EPS)) packed = { us, ...pv, packed: true };
    }
    pick = packed ?? pick;
  }
  if (!pick) return tooThin;
  const auto = autoOf(pick.limit);
  if (f.depth === null && auto < d - EPS) return tooThin;
  const at = pick.us.map((u) => ({ u, v: pick!.v }));
  if (f.each !== true) return { d, depth: f.depth ?? auto, depths: at.map(() => f.depth ?? auto), at, packed: pick.packed };
  const most = f.depth ?? rules.cap;
  // Room for `most` to within EPS IS `most`: a typed whole-mm depth a few ulps off its grid point never makes two equal dowels differ.
  const depths = at.map((p) => { const fit = floorTo(Math.min(...sides.map((s) => depthLimit(s, p, d, rules.skin)))); return fit >= most - EPS ? most : fit; });
  if (depths.some((x) => x < Math.min(most, d) - EPS)) return tooThin;
  return { d, depth: Math.min(...depths), depths, at, packed: pick.packed };
}

/* ------------------------------------------------------------------------------------------------------------------------
 * The plan and the action (spec §7.4).
 */

/** The plan: every dowelled WORLD part (its occurrence id) with its full new world board; `corners` dowelled; `perCorner`
 *  dowels in each, `d` the diameter and `depth` the depth in the wood (each `null` when the corners' values differ: the
 *  success note then cannot name one); `span` the least and the most depth when a corner's own dowels differ (fu 819), else null. */
/** `newTypes` (fu 677): the marked dowel type of each diameter the plan bores that no type is marked with yet, appended by
 *  `applyDowels` in the SAME edit. */
export interface DowelPlan {
  parts: Map<string, Board>; corners: number; perCorner: number | null; d: number | null; depth: number | null;
  span: [number, number] | null; newTypes: HardwareType[];
}

export { hasEnteringBore };

/** A corner's kept values (Dowel again, fu 818): each present key replaces the field for that corner. */
export interface DowelKept { count?: number; diameter?: number; depth?: number; each?: boolean }
/** A dowel planner's restriction (Dowel again; `SplineScope`'s pattern): `only` is applied right after the finder, BEFORE the
 *  "already" checks; `kept` gives a corner's kept values, `sides` = `[c.a, c.b]`. A kept depth takes the TYPED-depth path (C11).
 *  No scope: byte for byte as before. */
interface DowelScope { only: (sides: readonly string[]) => boolean; kept?: (sides: readonly string[]) => DowelKept | null }

const flipFrom = (f: CutFrom): CutFrom => (f === 'min' ? 'max' : 'min');
/** A stored coordinate or slope this close to 0 is written as exactly 0 (a mouth exactly on an edge, spec §3.2) or absent (a
 *  slope): world round-trip noise of a few ulps, never geometry. */
const NOISE = 1e-12;

/**
 * THE planned dowel row (spec §7.2's stored row; ruling R1: written independently of the tests' `squareToMiterRow`): a single
 * bore of diameter `d` in world part `b`, centred at `p` (b-local, on the miter face at `end`), the bit `slotFace(b, end).n`
 * (b's OWN kept normal, square to the miter face), `woodDepth` past the face. The row:
 * - `face 'length'`, `from` the end, `along 'width'` (`acrossOf`: thickness), `count 1`, `pitch 0`;
 * - the bit unnormalised with its length component ±1 (`holeInstances`' convention): `bit = n / |n_length|`;
 * - the mouth is the axis traced back along the bit to the end's plane (through the waste: air, spec §3.2), `t` the axial run
 *   from there to `p`; `depth` = `t·‖bit‖ + woodDepth` (along the bit, `entryWoodDepth` gives `woodDepth` back);
 * - `station` (width) and `inset` (thickness) ≥ 0 (the loader drops a negative one): each flag picked in the STORED frame — the
 *   coordinate as the storage target measures it from its min side (`flip`, the dimension `sideAt`'s mirror reflects, measures
 *   it from the world part's max side), `max` only when that is negative — then raised into the world part's flags (a flip of
 *   the flag on `flip`'s dimension, the number kept), so a mirrored placement and a plain one write one stored row;
 * - each slope the bit's lateral component signed by the WORLD flag (inv 44: relative to the flags, so the write-back's flag
 *   flip carries it), absent when zero.
 */
export function dowelRowAt(b: Board, end: CutFrom, p: readonly number[], d: number, woodDepth: number, flip: Dimension | null): HoleRow {
  const n = slotFace(b, end)!.n;
  const bit = scale(n, 1 / Math.abs(n[0]!));
  const t = ((end === 'min' ? 0 : b.length) - p[0]!) / -bit[0]!;
  const mouth = sub(p, scale(bit, t));
  const place = (dim: 'width' | 'thickness', i: 1 | 2) => {
    const raw = flip === dim ? b[dim] - mouth[i]! : mouth[i]!;
    const at = Math.abs(raw) <= NOISE ? 0 : raw;
    const stored: CutFrom = at >= 0 ? 'min' : 'max';
    const from = flip === dim ? flipFrom(stored) : stored;
    const slope = (from === 'min' ? 1 : -1) * bit[i]!;
    return { from, value: stored === 'min' ? at : b[dim] - at, slope: Math.abs(slope) <= NOISE ? 0 : slope };
  };
  const w = place('width', 1);
  const k = place('thickness', 2);
  return {
    id: nextId(), face: 'length', from: end, diameter: d, depth: t * Math.hypot(...bit) + woodDepth,
    along: 'width', alongFrom: w.from, station: w.value, count: 1, pitch: 0, acrossFrom: k.from, inset: k.value,
    ...(w.slope !== 0 ? { tiltAlong: w.slope } : {}), ...(k.slope !== 0 ? { tiltAcross: k.slope } : {}),
  };
}

/** A world part's rows in its storage target's own form: the flag flips of `sideAt`'s mirror (inv 44). A flip is its own
 *  inverse, so the same call raises a stored form back into the world part's flags. */
const storedRows = (doc: SloydDocument, b: Board, rs: HoleRow[]): HoleRow[] =>
  (sideAt(doc, b.id) ? rs.map((r) => mirrorHoleRow(r, mirrorDim(b))) : rs);

/** Two stored-form row lists equal to 1e-9 (planned values, `keysAgree`' rule): the same flags and tilt keys, every number
 *  within 1e-9 (a world round trip's noise; `oneTargetPerGroup` then copies the representative's numbers exactly). */
function rowsAgree(x: readonly HoleRow[], y: readonly HoleRow[]): boolean {
  return x.length === y.length && x.every((r, i) => {
    const s = y[i]!;
    if (r.from !== s.from || r.alongFrom !== s.alongFrom || r.acrossFrom !== s.acrossFrom) return false;
    if ((r.tiltAlong === undefined) !== (s.tiltAlong === undefined) || (r.tiltAcross === undefined) !== (s.tiltAcross === undefined)) return false;
    const nums = (q: HoleRow) => [q.diameter, q.depth as number, q.station, q.inset, q.tiltAlong ?? 0, q.tiltAcross ?? 0];
    const [a, c] = [nums(r), nums(s)];
    return a.every((v, j) => Math.abs(v - c[j]!) <= EPS);
  });
}

/** The canonical order of a part's planned rows (so two users of one target compare in order): by STORED end, then station,
 *  then inset. */
function canonical(doc: SloydDocument, b: Board, rs: HoleRow[]): HoleRow[] {
  const st = storedRows(doc, b, rs);
  const key = rs.map((_, i) => st[i]!);
  return rs.map((r, i) => ({ r, k: key[i]! }))
    .sort((x, y) => (x.k.from === y.k.from ? 0 : x.k.from === 'min' ? -1 : 1) || x.k.station - y.k.station || x.k.inset - y.k.inset)
    .map(({ r }) => r);
}

/** Within this of a grid point, a face coordinate on side b IS that grid point (world round-trip noise, a few ulps of the
 *  parts' positions); far below the joint's 1e-9 coaxial tolerance, so a snap never moves a pair apart. */
const SNAP = 1e-11;
/** `x` in [0, extent], snapped onto the grid measured from either end of the face when within `SNAP` of it, else as is. */
function snapFace(x: number, extent: number, per: number): number {
  const g = Math.round(x * per) / per;
  if (Math.abs(g - x) <= SNAP) return g;
  // The face's exact CENTRE (a centred row on a thickness off the grid, D8): snapped too, so side b writes it bitwise (inv 40).
  if (Math.abs(x - extent / 2) <= SNAP) return extent / 2;
  const h = Math.round((extent - x) * per) / per;
  return Math.abs(h - (extent - x)) <= SNAP ? extent - h : x;
}

/**
 * World point `w` (side a's dowel centre) as a point of part `b`'s miter face at `end`, b-local, computed from b's OWN face frame
 * (`slotFace`): its face coordinates (the world round trip's), each snapped onto the grid from either end of the face (`snapFace`),
 * then `o + u·fu + v·fv`. In an equal corner the dowel sits on the grid from b's physical ends too (spec §7.2: the positions are
 * distances from the run's physical first end), so b's row is computed from b's geometry alone and identical frames anywhere in
 * the world write bitwise-identical rows (inv 40: the cut list groups by exact fields); otherwise the coordinate is kept as is.
 */
function facePointOn(b: Board, end: CutFrom, w: V3, per: number): V3 {
  const f = slotFace(b, end)!;
  const q = fromWorld(b, w);
  const rel = sub([q.length, q.width, q.thickness], f.o);
  const u = snapFace(dot(rel, f.u), f.U, per);
  const v = snapFace(dot(rel, f.v), f.V, per);
  return add(add(f.o, scale(f.u, u)), scale(f.v, v));
}

const same = <T>(xs: readonly T[]): T | null => (xs.length > 0 && xs.every((x) => x === xs[0]) ? xs[0]! : null);

/**
 * Dowel the miters (spec §7.4) among world parts `ids`: the plan, or the first refusal sentence. Pure; every refusal is decided
 * here, before any `edit()`, in `keyPlan`'s order:
 * 0. (Dowel again, fu 818) an optional `scope` restricts the corners right after the finder and gives each its kept values;
 * 1. the typed fields (`fieldRefusal`: Count a whole number 2..8, a diameter or depth more than zero), before the finder;
 * 2. the corners (`dowelCorners`: a leaning part, a compound or offset miter, ratios that differ, a miter past 45°, a collinear
 *    scarf, an end in two corners), none at all;
 * 3. an end already dowelled (an entering bore, `hasEnteringBore`), biscuited (biscuits spec §8.3), splined or keyed (C8);
 * 4. per corner, the layout (`dowelLayout`: the Auto rules, even or packed, too many, too thin);
 * 5. the rows: per dowel, `dowelRowAt` on each side, at the layout's face point (side b's through world points: `toWorld` /
 *    `fromWorld`, inv 44), the flags picked in the STORED frame (`sideAt`'s mirror), each part's rows in canonical order;
 * 6. every planned row confirmed by `holeFaults` (`camPairs: false`), the ONE decider, the first fault named by kind; then every
 *    face biscuit slot on the trial parts (`faceSlotJointRefusal`, fu 858: `holeFaults` sees none);
 * 7. one storage target per group (`oneTargetPerGroup`, `rowsAgree`), a corner across a definition's boundary
 *    (`outsideDefinition`);
 * 8. on the written trial: the link post-condition (`linkSplit`); then the recogniser ASSERTION (C9): every planned corner is a
 *    `dowelJoints` joint whose pairs are EXACTLY the planned ones, or the planner throws (a planner bug never ships a joint the
 *    checks don't see).
 */
export function dowelPlan(doc: SloydDocument, ids: readonly string[], f: DowelFields, scope?: DowelScope): DowelPlan | string {
  const bad = fieldRefusal(f);
  if (bad) return bad;
  const flat = flatDocument(doc);
  const all = dowelCorners(flat, ids);
  if (typeof all === 'string') return all;
  const found = scope ? all.filter((c) => scope.only([c.a, c.b])) : all;
  if (found.length === 0) return DOWEL_NO_CORNER;
  const boardOf = (id: string) => flat.boards.find((b) => b.id === id)!;
  for (const c of found) for (const [id, end] of [[c.a, c.endA], [c.b, c.endB]] as const) {
    const b = boardOf(id);
    if (hasEnteringBore(b, end)) return dowelAlready(b.name, end);
    // Biscuits spec §8.3 (both ways): biscuit slots say so, before the slot test would call them splined.
    if (miterSlotsOf(b).some((x) => x.end === end && isBiscuitSlot(x))) return dowelAlreadyBiscuited(b.name, end);
    if (miterSlotsOf(b).some((x) => x.end === end)) return dowelAlreadySplined(b.name, end);
    if (miterKeysOf(b).some((x) => x.end === end)) return dowelAlreadyKeyed(b.name, end);
  }

  const layouts: DowelLayout[] = [];
  for (const c of found) {
    const l = dowelLayout(flat, c, { ...f, ...(scope?.kept?.([c.a, c.b]) ?? {}) }, doc.units);
    if (typeof l === 'string') return l;
    layouts.push(l);
  }

  // Rows per world part, ids minted; per corner the planned pairs (row ids, a's and b's, dowel by dowel).
  const world0 = worldParts(doc);
  const byId = new Map(world0.map((b) => [b.id, b]));
  const nameOf = (id: string) => boardOf(id)?.name ?? byId.get(id)!.name;
  const flipOf = (b: Board) => (sideAt(doc, b.id) ? mirrorDim(b) : null);
  const per = (doc.units.display === 'metric-mm' ? DOWEL_METRIC : DOWEL_IMPERIAL).per;
  const fresh = new Map<string, HoleRow[]>();
  const pairs: [string, string][][] = [];
  found.forEach((c, k) => {
    const l = layouts[k]!;
    const A = boardOf(c.a);
    const B = boardOf(c.b);
    const fa = slotFace(A, c.endA)!;
    const cornerPairs: [string, string][] = [];
    for (const [i, { u, v }] of l.at.entries()) {
      const pa = add(add(fa.o, scale(fa.u, u)), scale(fa.v, v));
      const ra = dowelRowAt(A, c.endA, pa, l.d, l.depths[i]!, flipOf(A));
      const rb = dowelRowAt(B, c.endB, facePointOn(B, c.endB, world(A, pa), per), l.d, l.depths[i]!, flipOf(B));
      fresh.set(A.id, [...(fresh.get(A.id) ?? []), ra]);
      fresh.set(B.id, [...(fresh.get(B.id) ?? []), rb]);
      cornerPairs.push([ra.id, rb.id]);
    }
    pairs.push(cornerPairs);
  });
  for (const [id, rs] of fresh) fresh.set(id, canonical(doc, byId.get(id)!, rs));

  // The trial parts: each planned world part with its rows added.
  const parts = new Map<string, Board>();
  for (const [id, added] of fresh) {
    const b = byId.get(id)!;
    parts.set(id, { ...b, holes: [...b.holes, ...added] });
  }
  // Every planned row confirmed by the ONE decider (named by kind, the decider's order).
  for (const [id, added] of fresh) {
    const after = parts.get(id)!;
    for (const r of added) {
      const fault = holeFaults(after, r, { camPairs: false })[0];
      if (fault) return dowelFault(nameOf(id), r.from, fault.kind);
    }
  }
  // Fu 858: `holeFaults` sees no face biscuit slot, so every face slot is confirmed on the trial parts too (the corner planners'
  // check, BB-R24: an ADDED fault refuses, a `meets` in the planner's words). Gated on face slots (G5).
  const faceSlotHit = faceSlotJointRefusal(byId, parts, doc.bandTypes, nameOf, 'dowel bores');
  if (faceSlotHit) return faceSlotHit;

  // One storage target per group; the members' rows are then the representative's (its ids too): rename the planned pairs.
  const minted = new Map([...fresh].map(([id, rs]) => [id, rs.map((r) => r.id)]));
  const disagree = oneTargetPerGroup(doc, byId, fresh, (b, rs) => storedRows(doc, b, rs), rowsAgree, nameOf, dowelLinkedDisagree);
  if (disagree) return disagree;
  const rename = new Map<string, Map<string, string>>();
  for (const [id, rs] of fresh) rename.set(id, new Map(minted.get(id)!.map((x, i) => [x, rs[i]!.id])));
  // The written parts carry each group's REWRITTEN rows (the representative's, code review M1), as `finishSlotPlan` builds
  // its parts after `oneTargetPerGroup`: built before it, two members of one Shape wrote different rows, so the output
  // assertion threw or the link split. The trial parts above judged the planned rows; a member's rewritten rows are the
  // representative's, which agree with its own to 1e-9 (`rowsAgree`).
  for (const [id, added] of fresh) {
    const b = byId.get(id)!;
    parts.set(id, { ...b, holes: [...b.holes, ...added] });
  }
  const planned = new Set(fresh.keys());
  const outside = outsideDefinition(doc, world0, found.map((c) => [boardOf(c.a), boardOf(c.b)] as const), planned, dowelOutsideDefinition);
  if (outside) return outside;

  const newTypes: HardwareType[] = [];
  for (const l of layouts) {
    const t = newDowelType({ ...doc, hardwareTypes: [...doc.hardwareTypes, ...newTypes] }, l.d);
    if (t) newTypes.push(t);
  }
  const allDepths = layouts.flatMap((l) => l.depths);
  const plan: DowelPlan = {
    parts, corners: found.length,
    perCorner: same(layouts.map((l) => l.at.length)), d: same(layouts.map((l) => l.d)), depth: same(allDepths),
    span: layouts.some((l) => same(l.depths) === null) ? [Math.min(...allDepths), Math.max(...allDepths)] : null,
    newTypes,
  };
  const after = applyDowels(doc, plan);
  const split = linkSplit(doc, after, world0, nameOf, dowelLinkSplit);
  if (split) return split;

  // The recogniser asserts the planner's output (C9; stretchers' and keyPlan's pattern): every corner a dowel joint whose
  // pairs are exactly the planned ones.
  const afterFlat = flatDocument(after);
  const index = new Map(afterFlat.boards.map((b, i) => [b.id, i]));
  const joints = dowelJoints(afterFlat);
  found.forEach((c, k) => {
    const [i, j] = [index.get(c.a)!, index.get(c.b)!];
    const joint = joints.find((x) => x.a === Math.min(i, j) && x.b === Math.max(i, j));
    const key = (x: string, y: string) => `${x}|${y}`;
    const want = new Set(pairs[k]!.map(([x, y]) => key(rename.get(c.a)!.get(x)!, rename.get(c.b)!.get(y)!)));
    const got = new Set((joint?.pairs ?? []).map((p) => (i < j ? key(p.rowA, p.rowB) : key(p.rowB, p.rowA))));
    if (got.size !== want.size || [...want].some((x) => !got.has(x))) throw new Error(`dowelPlan: ${c.a} and ${c.b} are not the planned dowel joint`);
  });
  return plan;
}

/** Write a dowel plan (spec §7.4): `writePlanned` (`writeBackParts`, keepWorld, inv 46), so every placement of a definition
 *  and every user of a Shape follows. */
export function applyDowels(doc: SloydDocument, plan: DowelPlan): SloydDocument {
  const written = writePlanned(doc, plan.parts);
  return plan.newTypes.length === 0 ? written : { ...written, hardwareTypes: [...written.hardwareTypes, ...plan.newTypes] };
}
