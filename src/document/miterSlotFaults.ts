import type { BandType, Board, CutFrom, Dimension, MiterSlot, Region } from './types';
import type { V3 } from './angleCuts';
import { DIMENSION_ORDER } from './geometry';
import { holeEnvelope, HOLE_EPS, type Plane } from './holes';
import { boreHull, convexPiece, dot, hullsMeet, piecesMinusBox, prismPlanes, type ConvexPiece, type Hull } from './hulls';
import { honouredHoles, stockChecks } from './holeFaults';
import { bandRegions, featureTouchesBox, shapedFeatures } from './featureRegions';
import { dovetailZones } from './dovetails';
import { fingerJointZones } from './boxJoints';
import { tenonsOf, tenonZone } from './roundTenons';
import { clearZone, rectTenonsOf } from './rectTenons';
import { mortiseHulls } from './mortises';
import { biscuitLens, isThroughSlot, miterSlotsOf, slotFace, slotHull, slotMiter, slotPrism, stoppedRun, type MiterSlotFault } from './miterSlots';
import { biscuitSpec, isBiscuitSlot } from './biscuitModel';
import { hasMiterKeys, keyHull, miterKeysOf } from './miterKeys';
import { biscuitSlotsOf, faceSlotHull, hasBiscuitSlots } from './biscuitSlots';

/*
 * THE miter slot fault decider (splined miters spec §4), apart from `miterSlots.ts` because it reads mortises, holes and the
 * joint zones, which reach `frames.ts`, which imports `miterSlots.ts` (an import cycle otherwise). Every reader of a slot's
 * faults imports it from here.
 */

const EPS = HOLE_EPS;

/** The box of a point set, as a Region (also the kerf decider's, `miterKeyFaults.ts`). */
export function boxOf(ps: readonly V3[]): Region {
  const out = {} as Region;
  DIMENSION_ORDER.forEach((d, i) => { out[d] = [Math.min(...ps.map((p) => p[i]!)), Math.max(...ps.map((p) => p[i]!))]; });
  return out;
}

/** Closed box overlap on every dimension: touching meets (spec §4; also the kerf decider's). */
export function boxTouches(a: Region, r: Region): boolean {
  return DIMENSION_ORDER.every((d) => Math.min(a[d][1], r[d][1]) - Math.max(a[d][0], r[d][0]) >= -EPS);
}

/**
 * A slot's WOOD as convex pieces, board-local (through splines spec §4a): the exact prism (`prismPlanes` with no push) minus every
 * rectangular cut region (`stockChecks`' `regions`) whose box touches the prism's, each subtracted by `piecesMinusBox`. A STOPPED
 * slot, or a through one no region touches, is one piece, the prism. No usable miter, or an empty prism (a `size` fault): none.
 * What a through spline half fills and what its weight counts (`slotSolids.ts` in a shaped edge); `core` keeps only that much of the
 * width (`slotCore`). It lives here, not in `miterSlots.ts`, because `stockChecks`
 * (`holeFaults.ts`) reaches `miterSlots.ts` (through `mortises.ts` and `boxJoints.ts`): an import cycle otherwise.
 */
export function throughSlotPieces(b: Board, s: MiterSlot, core: readonly [number, number] = [0, b.width]): ConvexPiece[] {
  const p = slotPrism(b, s);
  const ends: Plane[] = [...(core[0] > 0 ? [{ n: [0, 1, 0] as V3, d: -core[0] }] : []), ...(core[1] < b.width ? [{ n: [0, -1, 0] as V3, d: core[1] }] : [])];
  const prism = p && convexPiece([...prismPlanes(p.mouth, p.floor, 0), ...ends]);
  if (!p || !prism) return [];
  if (!isThroughSlot(s)) return [prism];
  const box = boxOf([...p.mouth, ...p.floor]);
  return stockChecks(b).regions.filter((r) => boxTouches(box, r)).reduce<ConvexPiece[]>((ps, r) => piecesMinusBox(ps, r), [prism]);
}

/** The least of a through slot's run, along the width, that shaped edges may leave whole (fu 790): what fu 802's Auto keeps beside a key. */
const LEAST_CORE = 1 / 4;
/** The finest slice of the run a curve or profile is asked about: what `slotCore` may lose at an easing's inner end. */
const CORE_SLICE = 1 / 32;

/**
 * The stretch of a THROUGH slot's run that no shaped edge touches (fu 790), as an interval of the part's WIDTH (its u ends lie on the
 * width faces, so a section square to the width runs mouth to floor): the whole width when nothing touches the slot, else the ONE
 * run left between what is taken at its two ends, or null when that is not one run or is under `LEAST_CORE`. "Shaped" is every angle
 * cut but the slot's own miter (exact: its plane is linear along the prism's four long edges) and every curve and profile
 * (`featureTouchesBox`, closed, on slices: may lose up to `CORE_SLICE` more, never less). Null for a stopped slot.
 */
export function slotCore(b: Board, s: MiterSlot): readonly [number, number] | null {
  if (!isThroughSlot(s)) return null;
  let per = CORES.get(b);
  if (!per) { per = new WeakMap(); CORES.set(b, per); }
  let core = per.get(s);
  if (core === undefined) { core = coreOf(b, s); per.set(s, core); }
  return core;
}
/** One answer per part and slot OBJECT (the document is immutable): the decider, the wood and the lines each ask. */
const CORES = new WeakMap<Board, WeakMap<MiterSlot, readonly [number, number] | null>>();

function coreOf(b: Board, s: MiterSlot): readonly [number, number] | null {
  const prism = slotPrism(b, s);
  const own = slotMiter(b, s.end);
  if (!prism || !own || !finiteSlot(s)) return null;
  const W = b.width;
  const edges = [prism.mouth, prism.floor].flatMap((q) => [[q[0], q[1]], [q[3], q[2]]] as [V3, V3][]);
  let lo = 0, hi = W;
  for (const q of stockChecks(b).planes) {
    if (q.cut.id === own.id) continue;
    for (const [a, z] of edges) {
      const ga = dot(q.n, a) + q.d, gz = dot(q.n, z) + q.d;
      if (ga < -EPS && gz < -EPS) return null;
      if (ga < -EPS) lo = Math.max(lo, (W * ga) / (ga - gz));
      else if (gz < -EPS) hi = Math.min(hi, (W * ga) / (ga - gz));
    }
  }
  const { view, features } = shapedFeatures(b);
  if (features.length > 0) {
    const part = (w0: number, w1: number) => boxOf(edges.flatMap(([a, z]) => [w0, w1].map((w): V3 => [a[0] + ((z[0] - a[0]) * w) / W, w, a[2] + ((z[2] - a[2]) * w) / W])));
    const clear: [number, number][] = [];
    const walk = (w0: number, w1: number): void => {
      const box = part(w0, w1);
      if (!features.some((f) => featureTouchesBox(view, f, box))) {
        const last = clear[clear.length - 1];
        if (last && last[1] === w0) last[1] = w1; else clear.push([w0, w1]);
      } else if (w1 - w0 > CORE_SLICE) { const m = (w0 + w1) / 2; walk(w0, m); walk(m, w1); }
    };
    walk(0, W);
    if (clear.length !== 1) return null;
    lo = Math.max(lo, clear[0]![0]);
    hi = Math.min(hi, clear[0]![1]);
  }
  return (lo === 0 && hi === W) || hi - lo >= LEAST_CORE - EPS ? [lo, hi] : null;
}

/** A band reaching a slot-like feature (mortises' `bandsMeet` rule, CONSERVATIVE; `slotMeets`' band term): without `bandTypes`
 *  ANY band; with them a band whose type is unknown, a band on the feature's OWN side `own` (the side it is cut into, so the face
 *  would be cut through the edging: a miter slot's or kerf's length end, `{ across: 'length', from: end }`, as before; a face
 *  slot's end or edge; `null` for a broad face, which no band covers), or a strip (`bandRegions`) touching `box`. */
export function bandsMeetSide(b: Board, own: { across: Dimension; from: CutFrom } | null, box: Region, bandTypes: readonly BandType[] | undefined): boolean {
  if (b.bands.length === 0) return false;
  if (bandTypes === undefined) return true;
  return b.bands.some((band) => (own !== null && band.side.across === own.across && band.side.from === own.from) || !bandTypes.some((t) => t.id === band.type))
    || bandRegions(b, bandTypes).some(({ region }) => region !== null && boxTouches(box, region));
}

/** Every number of the kerf finite (a non-finite kerf has no hull to judge; keyed miters spec §4). */
export const finiteKey = (k: { at: number; kerf: number; depth: number }) => [k.at, k.kerf, k.depth].every(Number.isFinite);

/** Every number of the slot finite: a through slot's three (it stores no run), a stopped slot's five. A face biscuit slot
 *  (`BiscuitSlot`: never through, butt biscuits spec §3.2) is read as a stopped slot's five, by the same rule. */
export const finiteSlot = (s: Pick<MiterSlot, 'through' | 'station' | 'long' | 'inset' | 'short' | 'depth'>) => (isThroughSlot(s) ? [s.inset, s.short, s.depth] : [s.station, s.long, s.inset, s.short, s.depth]).every(Number.isFinite);

/**
 * A FLOOR corner breaks the stock box (`breaks-out`'s box terms, spec §4; SM-R3): outside the box (tangent allowed, `HOLE_EPS`),
 * or ON or past a box face (zero skin breaks through, holes' `tooDeep`). ONE exemption, for a THROUGH slot only (through splines
 * spec §4): its width coordinate within `HOLE_EPS` of 0 or `b.width` is not zero skin, because the slot exits there by
 * definition. The exemption skips that ONE clause, never the corner: zero skin on a length or thickness face still breaks out,
 * and a corner more than `HOLE_EPS` past a width face is outside. Not a widening of inv 67's haunch exemption.
 * `entry` (a FACE biscuit slot only, butt biscuits spec §3.2; no miter slot passes it, so every miter and through slot is judged
 * byte for byte as before): the box face the slot is cut into is its MOUTH plane, not skin, so on `entry.face` the zero-skin
 * clause reads only the FAR face. Every vertex is still tested (outside on all three dimensions, zero skin on the other two and
 * at the far face): the chord ends ON the face's edge break out (BI-R5).
 */
export function floorBreaksBox(b: Board, p: V3, through: boolean, entry?: { face: Dimension; from: CutFrom }): boolean {
  return DIMENSION_ORDER.some((d, i) => {
    if (p[i]! < -EPS || p[i]! > b[d] + EPS) return true;
    // A FACE slot's entry face (butt biscuits spec §3.2): its mouth IS that box face, as a miter slot's is its miter, so on that
    // one dimension only the FAR face is skin (the depth reaching through). Outside is tested above on every dimension, and
    // zero skin on the other two dimensions below, for every vertex. Never passed for a miter slot (its mouth is no box face).
    if (entry && d === entry.face) return entry.from === 'min' ? p[i]! >= b[d] - EPS : p[i]! <= EPS;
    if (through && d === 'width' && (Math.abs(p[i]!) <= EPS || Math.abs(p[i]! - b.width) <= EPS)) return false;
    return p[i]! <= EPS || p[i]! >= b[d] - EPS;
  });
}

/**
 * The mouth area a through slot keeps in wood (spec §4a's whole-mouth rule), closed form: the pieces (`throughSlotPieces`) are
 * disjoint convex pieces whose union is the prism minus the regions, so the mouth left is the sum over the pieces of each one's
 * face ON the mouth plane (`n·x = n·mouth[0]`, its vertices within `HOLE_EPS`), each a convex polygon in the face's (u, v),
 * shoelaced about its centroid. A piece touching the plane at an edge or a vertex adds nothing.
 */
function mouthAreaLeft(pieces: readonly ConvexPiece[], f: { u: V3; v: V3; n: V3 }, m0: V3): number {
  const level = dot(f.n, m0);
  let area = 0;
  for (const piece of pieces) {
    const on = piece.verts.filter((x) => Math.abs(dot(f.n, x) - level) <= EPS)
      .map((x): [number, number] => [dot(f.u, x) - dot(f.u, m0), dot(f.v, x) - dot(f.v, m0)]);
    if (on.length < 3) continue;
    const c = [on.reduce((a, q) => a + q[0], 0) / on.length, on.reduce((a, q) => a + q[1], 0) / on.length];
    const ring = on.sort((x, y) => Math.atan2(x[1] - c[1]!, x[0] - c[0]!) - Math.atan2(y[1] - c[1]!, y[0] - c[0]!));
    let twice = 0;
    for (let i = 0; i < ring.length; i += 1) {
      const p = ring[i]!, q = ring[(i + 1) % ring.length]!;
      twice += (p[0] - c[0]!) * (q[1] - c[1]!) - (q[0] - c[0]!) * (p[1] - c[1]!);
    }
    area += Math.abs(twice) / 2;
  }
  return area;
}

/** The tolerance of a biscuit's fit in its slot (biscuits spec §3.3: `long ≥ L`, `depth ≥ W/2`, `short ≥ T`, `depth < long/2`,
 *  each to 1e-9), so the planner's own numbers (`short` is `T` exactly) never fault. */
const BISCUIT_FIT = 1e-9;

/** Whether a biscuit slot's numbers fail to take its biscuit, or its arc is not minor (biscuits spec §3.3's `size` clauses):
 *  `long < L`, `depth < W/2`, `short < T`, or `depth ≥ long/2` (a half circle or more), each to `BISCUIT_FIT`. A non-finite
 *  number compares false here; the stopped slot's clauses fault it. */
export function biscuitMisfits(s: Pick<MiterSlot, 'biscuit' | 'depth' | 'short'>, long: number): boolean {
  const k = biscuitSpec(s.biscuit!);
  return long < k.L - BISCUIT_FIT || s.depth < k.W / 2 - BISCUIT_FIT || s.short < k.T - BISCUIT_FIT || s.depth >= long / 2 - BISCUIT_FIT;
}

/**
 * THE one "what a slot meets" composition (butt biscuits Task 3 review: one list, so a new feature kind is added once and no
 * decider silently under-reports), shared by the three slot-like deciders: `miterSlotFaults`, `miterKeyFaults` and
 * `biscuitSlotFaults`. True when `hull` (the feature's judged hull) meets, `hullsMeet` touching included, a bore (`boreHull` of
 * each `holeEnvelope` piece), a mortise piece (`mortiseHulls`), a miter slot's hull, a kerf's (`keyHull`, gated on kerfs being
 * present) or a face slot's (`faceSlotHull`, gated on face slots being present: G5), each but the feature itself (`except…`, one
 * id scope per part for miter and face slots); or `box` (the feature's box) touches one of `regions` (the caller's
 * `stockChecks` regions, `[]` where waived: a through slot), a dovetail or finger zone, a round or rect tenon's zone, a curve
 * or profile (`featureTouchesBox`: CLOSED, touching meets, fu 780), or a band (`bandsMeetSide` with the feature's `own` side). Non-finite features have no hull
 * and contribute none. `bottom` (fu 804; passed ONLY by `miterKeyFaults`): the boxes a curve or profile is judged on in place of
 * `box`. `edgesWaived` (fu 790; passed ONLY for a THROUGH slot that keeps a core, `slotCore`): the curve and profile term is skipped.
 */
export function slotMeets(b: Board, hull: Hull, box: Region, o: {
  regions: readonly Region[]; own: { across: Dimension; from: CutFrom } | null; bandTypes: readonly BandType[] | undefined;
  exceptSlot?: string; exceptKey?: string; exceptFaceSlot?: string; bottom?: readonly Region[]; edgesWaived?: boolean;
}): boolean {
  const hulls = [
    ...honouredHoles(b).flatMap((h) => holeEnvelope(h).map(boreHull)),
    ...mortiseHulls(b),
    ...miterSlotsOf(b).filter((x) => x.id !== o.exceptSlot && finiteSlot(x)).flatMap((x) => slotHull(b, x) ?? []),
    ...(hasMiterKeys(b) ? miterKeysOf(b).filter((x) => x.id !== o.exceptKey && finiteKey(x)).flatMap((x) => keyHull(b, x) ?? []) : []),
    ...(hasBiscuitSlots(b) ? biscuitSlotsOf(b).filter((x) => x.id !== o.exceptFaceSlot && finiteSlot(x)).map((x) => faceSlotHull(b, x)) : []),
  ];
  const { view, features } = shapedFeatures(b);
  const zones = [
    ...o.regions, ...dovetailZones(b), ...fingerJointZones(b).map((z) => z.region),
    ...tenonsOf(b).map((t) => tenonZone(b, t)), ...rectTenonsOf(b).map((t) => clearZone(b, t)),   // a rect tenon by inv 67's ONE zone
  ];
  return hulls.some((h) => hullsMeet(hull, h))
    || zones.some((r) => boxTouches(box, r))
    || (!o.edgesWaived && features.some((x) => (o.bottom ?? [box]).some((r) => featureTouchesBox(view, x, r))))
    || bandsMeetSide(b, o.own, box, o.bandTypes);
}

/**
 * THE miter slot fault decider (spec §4), CONSERVATIVE (may over-report, never under-report), never sampled; faults in the
 * order `size`, `no-miter`, `off-face`, `breaks-out`, `meets`. `s` is judged on `b` (stored there or not; the OTHER slots are
 * `b`'s with a different id).
 * - `size`: `long`, `short` or `depth` not positive, `station` or `inset` negative, or any number not finite. A non-finite
 *   number stops here: there is no prism to judge (NaN comparisons would read as clear).
 * - `no-miter`: the end has no usable miter (`slotMiter`, spec §3). Stops here: there is no face.
 * - `off-face`: the mouth past the face rectangle's edges (`station + long > U`, `inset + short > V`; tangent allowed), or a
 *   mouth corner on any OTHER angle cut's removed side (`stockChecks`' planes but the face's own miter).
 * - `breaks-out`: a prism corner outside the stock box (tangent allowed), a FLOOR corner on or past a box face (zero skin breaks
 *   through, holes' `tooDeep`), or a corner on any angle cut's removed side, the face's own miter INCLUDED at `HOLE_EPS` (C9:
 *   the mouth corners lie ON it to rounding, −1.8e-15 measured; a strict test would fault the planner's own output).
 * - `meets`: the prism's hull (`slotHull`) meets a bore (`boreHull` of each `holeEnvelope` piece), a mortise piece
 *   (`mortiseHulls`), another slot's hull or a key kerf's (`keyHull`, keyed miters C12: gated on kerfs being present) or a
 *   FACE biscuit slot's judged hull (`faceSlotHull`, butt biscuits spec §3.2: gated on face slots being present) (`hullsMeet`,
 *   touching included); or the WHOLE prism's box touches a rectangular
 *   cut region (`stockChecks`), a dovetail or finger zone, a round or rect tenon's zone (`tenonZone`), a curve or profile
 *   (`featureTouchesBox`, closed: fu 780) or a band (`bandsMeetSide` with the slot's end). All of it is `slotMeets`, the ONE composition.
 * A THROUGH slot (through splines spec §4, §4a; a stopped slot is judged exactly as above): `size` and `off-face` read no run
 * (it stores none: its u run is the face by construction); `breaks-out` exempts a floor corner ON a width face, the ONE
 * exemption (`floorBreaksBox`); `meets` waives rectangular cut regions (the kerf opens into a rabbet) but is a fault when they
 * leave no mouth in wood (`mouthAreaLeft` of `throughSlotPieces` at most `HOLE_EPS · (U + short)`; a slot with a `size` fault is
 * not judged so, its prism being empty or meaningless).
 * Since fu 790 its `off-face`, `breaks-out` and `meets` also waive every other angle cut, curve and profile that takes it only at the
 * ends of its run (`slotCore` not null), and the mouth left beside a rectangular cut is measured on that core.
 * A BISCUIT slot (biscuits spec §3.3; gated on `biscuit`, as the through branch is on `through`, so every other slot is judged
 * byte for byte as before) is judged by the stopped slot's rules, in the same order, with its corners read off the JUDGED lens
 * (`biscuitLens(b, s, 'judged')`: circumscribed, so it CONTAINS the true arc and never under-reports) instead of the box: `size`
 * adds the biscuit's fit and the minor-arc rule (`biscuitMisfits`); `no-miter` and `off-face` read the mouth (the same);
 * `breaks-out` tests every judged vertex as a corner AND as a FLOOR vertex for `floorBreaksBox`, the four mouth corners included
 * (ruling R5: they are the arc's ends, so a chord end ON a box face is zero skin, SM-R3's verdict), with `through` false (no
 * exemption is reachable); `meets` uses `slotHull` (the judged lens) and
 * the judged vertices' box. No rule is widened: the lens is a tighter CONTAINING shape for the same rules. A `size`-faulted
 * biscuit slot is judged on, as every stopped slot is: a major arc's lens reaches past the chord's ends (outside `slotPrism`'s
 * box) and still contains the true segment, so its `breaks-out` and `meets` over-report at worst.
 */
export function miterSlotFaults(b: Board, s: MiterSlot, bandTypes?: readonly BandType[]): MiterSlotFault[] {
  const out: MiterSlotFault[] = [];
  const positive = (x: number) => Number.isFinite(x) && x > 0;
  const nonNegative = (x: number) => Number.isFinite(x) && x >= 0;
  const through = isThroughSlot(s);
  // A through slot stores no run (its u run is the face by construction); a stopped slot's is judged as chunk 1's.
  const run = through ? null : stoppedRun(s);
  const biscuit = isBiscuitSlot(s);
  if ((run && (!positive(run.long) || !nonNegative(run.station))) || !positive(s.short) || !positive(s.depth) || !nonNegative(s.inset)
    || (biscuit && run !== null && biscuitMisfits(s, run.long))) out.push('size');
  if (!finiteSlot(s)) return out;
  const miter = slotMiter(b, s.end);
  const face = slotFace(b, s.end);
  const prism = slotPrism(b, s);
  if (!miter || !face || !prism) {
    out.push('no-miter');
    return out;
  }

  const checks = stockChecks(b);
  const own = checks.planes.filter((q) => q.cut.id === miter.id);
  const others = checks.planes.filter((q) => q.cut.id !== miter.id);
  // Every plane is tested at HOLE_EPS, as mortises' are; that is what C9 asks of the face's own miter (the mouth lies on it to
  // rounding, −1.8e-15 measured), so a strict test there would fault the planner's own output.
  const below = (p: V3, q: { n: V3; d: number }) => dot(q.n, p) + q.d < -EPS;

  // Fu 790: a shaped edge may take a THROUGH slot at the ends of its run (it is sawn right through), never its core.
  const core = through ? slotCore(b, s) : null;
  const offFace = (run !== null && run.station + run.long > face.U + EPS) || s.inset + s.short > face.V + EPS
    || (!core && others.some((q) => prism.mouth.some((p) => below(p, q))));
  if (offFace) out.push('off-face');

  // A biscuit slot's corners are its judged lens's vertices, and EVERY one is a floor vertex (ruling R5): its mouth corners are
  // the arc's ends, so a chord end ON a box face is zero skin (SM-R3's verdict, as the box's floor corner there).
  const lens = biscuit ? biscuitLens(b, s, 'judged') : null;
  const corners = lens ? [...lens.near, ...lens.far] : [...prism.mouth, ...prism.floor];
  const floor = lens ? corners : prism.floor;
  const outside = (p: V3) => DIMENSION_ORDER.some((d, i) => p[i]! < -EPS || p[i]! > b[d] + EPS);
  const breaks = corners.some(outside) || floor.some((p) => floorBreaksBox(b, p, through && !lens))
    || (!core && others.some((q) => corners.some((p) => below(p, q))))
    || own.some((q) => corners.some((p) => below(p, q)));
  if (breaks) out.push('breaks-out');

  // A through slot waives rectangular cut regions (spec §4a: the kerf opens into a rabbet), unless they leave no mouth in wood.
  const meets = slotMeets(b, slotHull(b, s)!, boxOf(corners), { regions: through ? [] : checks.regions, own: { across: 'length', from: s.end }, bandTypes, exceptSlot: s.id, edgesWaived: core !== null })
    || (through && !out.includes('size') && mouthAreaLeft(throughSlotPieces(b, s, core ?? undefined), face, prism.mouth[0]) <= EPS * (face.U + s.short));
  if (meets) out.push('meets');
  return out;
}

/** The first slot of `after` with a fault KIND its `before` self (same id) lacked (the edit rule, `addedMortiseFaults`' pattern:
 *  an edit is refused only for what it ADDS, so a kept fault stays editable), or null. A slot absent from `before` has every
 *  fault added. `afterTypes` (default `bandTypes`) judges `after` with other band types (fu 781: a band TYPE's thickness edit, the part unchanged). */
export function addedMiterSlotFaults(before: Board, after: Board, bandTypes?: readonly BandType[], afterTypes: readonly BandType[] | undefined = bandTypes): { id: string; fault: MiterSlotFault } | null {
  for (const s of miterSlotsOf(after)) {
    const old = miterSlotsOf(before).find((o) => o.id === s.id);
    const had = old ? miterSlotFaults(before, old, bandTypes) : [];
    const fault = miterSlotFaults(after, s, afterTypes).find((f) => !had.includes(f));
    if (fault) return { id: s.id, fault };
  }
  return null;
}

/** Whether the slot lies wholly in the stock: no `off-face` and no `breaks-out` (`mortiseInStock`'s rule; a `meets` does not
 *  put a line in air). A clean slot's lines are drawn whole (`miterSlotLines`); its walls and floor lie inside the hole-free
 *  bodies, so they are always hidden on paper. `bandTypes` as `miterSlotFaults`'. */
export function miterSlotInStock(b: Board, s: MiterSlot, bandTypes?: readonly BandType[]): boolean {
  const f = miterSlotFaults(b, s, bandTypes);
  return !f.includes('off-face') && !f.includes('breaks-out') && !f.includes('no-miter');
}
