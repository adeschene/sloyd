import type { Board, CutFrom, FlatDocument, SloydDocument } from './types';
import type { V3 } from './angleCuts';
import { miterFields, miterLongSide } from './angleCuts';
import { keyEdge } from './miterKeys';
import { slotFace, slotMiter } from './miterSlots';
import { stockChecks } from './holeFaults';
import { formatLength } from '../units/length';
import { clampRange, cornerCandidates, type CornerSide, type CornerWords } from './splines';
import { fromWorld, toWorld } from './snapPoints';
import { TOUCH } from './checkTolerances';
import {
  DOWEL_COUNT, DOWEL_SIZE_POSITIVE, dowelTooMany, dowelTooThin,
  dowelCompound, dowelLeaning, dowelOffset, dowelRatios, dowelScarf, dowelSteep, dowelTwoParts,
} from './dowelText';

/**
 * Dowel the miters (dowelled miters spec §7; fu 680): the corner finder. The planner and the layout follow in later tasks.
 */

/** One dowelled corner (spec §7.1): world parts `a` (the earlier in world order) and `b`, the ends whose usable miters meet, and
 *  `run`, the SHARED RUN along `a`'s miter-face u axis (`CornerSide.r`, spec §7.2's `[r0, r1]`). */
export interface DowelCorner { a: string; b: string; endA: CutFrom; endB: CutFrom; run: [number, number] }

const EPS = 1e-9;
const sub = (p: readonly number[], q: readonly number[]): V3 => [p[0]! - q[0]!, p[1]! - q[1]!, p[2]! - q[2]!];
const add = (p: readonly number[], q: readonly number[]): V3 => [p[0]! + q[0]!, p[1]! + q[1]!, p[2]! + q[2]!];
const scale = (p: readonly number[], k: number): V3 => [p[0]! * k, p[1]! * k, p[2]! * k];
const dot = (p: readonly number[], q: readonly number[]) => p[0]! * q[0]! + p[1]! * q[1]! + p[2]! * q[2]!;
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
 * per side inside the take callback, after the candidate's own refusals and BEFORE the scarf test (equal ratios on a real, square
 * corner are always 45°, so a steep pair is a collinear one: it says steep, not scarf). The run is the shared run along `a`'s face u.
 */
export function dowelCorners(flat: FlatDocument, ids: readonly string[]): DowelCorner[] | string {
  const found = cornerCandidates<{ xa: CornerSide; xb: CornerSide; run: [number, number] }>(flat, ids, DOWEL_WORDS, (xa, xb) => {
    for (const x of [xa, xb]) if (steep(x.b, x.end)) return dowelSteep(x.b.name);
    const A = edgeOf(xa.b, xa.end);
    const B = edgeOf(xb.b, xb.end);
    const ends = [B.P, add(B.P, scale(B.l, B.L))];
    const t = ends.map((p) => dot(sub(p, A.P), A.l));
    const offLine = ends.some((p, i) => Math.hypot(...sub(sub(p, A.P), scale(A.l, t[i]!))) > TOUCH);
    if (offLine || !(clampRange(t, A.L)[1] - clampRange(t, A.L)[0] > EPS)) return dowelScarf(xa.b.name, xb.b.name);
    return { xa, xb, run: xa.r };
  });
  if (typeof found === 'string') return found;
  return found.map(({ xa, xb, run }) => ({ a: xa.b.id, b: xb.b.id, endA: xa.end, endB: xb.end, run }));
}

/* ------------------------------------------------------------------------------------------------------------------------
 * The layout and the Auto rules (spec §7.2, §7.3).
 */

/** The panel's fields (spec §7.3): each Auto (`null`) or typed, inches. */
export interface DowelFields { count: number | null; diameter: number | null; depth: number | null }

/** One corner's planned dowels (spec §7.2), in side `a`'s face coordinates (`slotFace(a, endA)`: `u` along the face, `v` across
 *  it, from `o`): the diameter, the depth in the wood (the same in both parts, C5), each dowel's centre on the miter face in
 *  ascending `u`, and whether the row was PACKED (the user's ruling, "Shift dowels inward"). */
export interface DowelLayout { d: number; depth: number; at: { u: number; v: number }[]; packed: boolean }

interface DowelRules { per: number; unit: number; sizes: readonly number[]; skin: number; cap: number }
const MM = 1 / 25.4;
const DOWEL_IMPERIAL: DowelRules = { per: 16, unit: 2, sizes: [1 / 4, 5 / 16, 3 / 8, 1 / 2], skin: 1 / 8, cap: 1 };
const DOWEL_METRIC: DowelRules = { per: 25.4, unit: 50 * MM, sizes: [6 * MM, 8 * MM, 10 * MM, 12 * MM], skin: 3 * MM, cap: 25 * MM };
const COUNT_MIN = 2;
const COUNT_MAX = 8;
const AUTO_COUNT_MAX = 6;

/** A half-space `m·x + c ≥ 0` in a part's own frame, `m` unit and into the wood. */
interface Plane { m: V3; c: number }

/** Where positions along one face axis are MEASURED and ROUNDED from (Task 5 fix round 1, the controller's ruling): `fromStart`
 *  the coordinate's low end (`start`), else its high end (`end`), so equal corners write equal rows whichever way `slotFace`'s
 *  axis happens to run. */
interface AxisRef { fromStart: boolean; start: number; end: number }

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
  const v = grid[0];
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
 *    `dowelTooThin` whatever the depth.
 */
export function dowelLayout(flat: FlatDocument, c: DowelCorner, f: DowelFields, units: SloydDocument['units']): DowelLayout | string {
  if (f.count !== null && !(Number.isInteger(f.count) && f.count >= COUNT_MIN && f.count <= COUNT_MAX)) return DOWEL_COUNT;
  if (![f.diameter, f.depth].every((x) => x === null || (Number.isFinite(x) && x > 0))) return DOWEL_SIZE_POSITIVE;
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
  const vRef: AxisRef = { fromStart: frameA ? runsUp(wv!) : longMin, start: 0, end: fa.V };
  /** A distance from uRef's first end ↔ a's u. */
  const uAt = (x: number) => (uRef.fromStart ? uRef.start + x : uRef.end - x);
  const xAt = (u: number) => (uRef.fromStart ? u - uRef.start : uRef.end - u);
  const thinner = Math.min(A.thickness, B.thickness);
  const d = f.diameter ?? [...rules.sizes].reverse().find((s) => s <= thinner / 3 + EPS) ?? rules.sizes[0]!;
  const [r0, r1] = c.run;
  const L = r1 - r0;
  const N = f.count ?? Math.min(AUTO_COUNT_MAX, Math.max(COUNT_MIN, Math.floor(L / rules.unit + 1e-9)));
  const tooThin = dowelTooThin(A.name, B.name, formatLength(d, units));

  const even = Array.from({ length: N }, (_, i) => uAt(roundTo((L * (2 * i + 1)) / (2 * N)))).sort((x, y) => x - y);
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
  return { d, depth: f.depth ?? auto, at: pick.us.map((u) => ({ u, v: pick!.v })), packed: pick.packed };
}
