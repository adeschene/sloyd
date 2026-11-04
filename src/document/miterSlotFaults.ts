import type { BandType, Board, MiterSlot, Region } from './types';
import type { V3 } from './angleCuts';
import { DIMENSION_ORDER } from './geometry';
import { boardHoles, holeEnvelope, HOLE_EPS } from './holes';
import { boreHull, convexPiece, dot, hullsMeet, piecesMinusBox, prismPlanes, type ConvexPiece } from './hulls';
import { stockChecks } from './holeFaults';
import { bandRegions, featureMeetsBox, shapedFeatures } from './featureRegions';
import { dovetailZones } from './dovetails';
import { fingerJointZones } from './boxJoints';
import { tenonsOf, tenonZone } from './roundTenons';
import { rectTenonsOf } from './rectTenons';
import { mortiseHulls } from './mortises';
import { isThroughSlot, miterSlotsOf, slotFace, slotHull, slotMiter, slotPrism, stoppedRun, type MiterSlotFault } from './miterSlots';

/*
 * THE miter slot fault decider (splined miters spec §4), apart from `miterSlots.ts` because it reads mortises, holes and the
 * joint zones, which reach `frames.ts`, which imports `miterSlots.ts` (an import cycle otherwise). Every reader of a slot's
 * faults imports it from here.
 */

const EPS = HOLE_EPS;

/** The box of a point set, as a Region. */
function boxOf(ps: readonly V3[]): Region {
  const out = {} as Region;
  DIMENSION_ORDER.forEach((d, i) => { out[d] = [Math.min(...ps.map((p) => p[i]!)), Math.max(...ps.map((p) => p[i]!))]; });
  return out;
}

/** Closed box overlap on every dimension: touching meets (spec §4). */
function boxTouches(a: Region, r: Region): boolean {
  return DIMENSION_ORDER.every((d) => Math.min(a[d][1], r[d][1]) - Math.max(a[d][0], r[d][0]) >= -EPS);
}

/**
 * A slot's WOOD as convex pieces, board-local (through splines spec §4a): the exact prism (`prismPlanes` with no push) minus every
 * rectangular cut region (`stockChecks`' `regions`) whose box touches the prism's, each subtracted by `piecesMinusBox`. A STOPPED
 * slot, or a through one no region touches, is one piece, the prism. No usable miter, or an empty prism (a `size` fault): none.
 * What a through spline half fills and what its weight counts. It lives here, not in `miterSlots.ts`, because `stockChecks`
 * (`holeFaults.ts`) reaches `miterSlots.ts` (through `mortises.ts` and `boxJoints.ts`): an import cycle otherwise.
 */
export function throughSlotPieces(b: Board, s: MiterSlot): ConvexPiece[] {
  const p = slotPrism(b, s);
  const prism = p && convexPiece(prismPlanes(p.mouth, p.floor, 0));
  if (!p || !prism) return [];
  if (!isThroughSlot(s)) return [prism];
  const box = boxOf([...p.mouth, ...p.floor]);
  return stockChecks(b).regions.filter((r) => boxTouches(box, r)).reduce<ConvexPiece[]>((ps, r) => piecesMinusBox(ps, r), [prism]);
}

/** A band reaching the slot (mortises' `bandsMeet` rule, CONSERVATIVE): without `bandTypes` ANY band; with them a band whose
 *  type is unknown, a band on the slot's own end (the face would be cut through the edging), or a strip (`bandRegions`)
 *  touching the prism's box. */
function bandsMeet(b: Board, s: MiterSlot, box: Region, bandTypes: readonly BandType[] | undefined): boolean {
  if (b.bands.length === 0) return false;
  if (bandTypes === undefined) return true;
  return b.bands.some((band) => (band.side.across === 'length' && band.side.from === s.end) || !bandTypes.some((t) => t.id === band.type))
    || bandRegions(b, bandTypes).some(({ region }) => region !== null && boxTouches(box, region));
}

// TODO(through-splines Task 4): reads the stopped run; a through slot is handled by its own decider.
const finiteSlot = (s: MiterSlot) => [s.station, s.long, s.inset, s.short, s.depth].every(Number.isFinite);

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
 *   (`mortiseHulls`) or another slot's hull (`hullsMeet`, touching included); or the WHOLE prism's box touches a rectangular
 *   cut region (`stockChecks`), a dovetail or finger zone, a round or rect tenon's zone (`tenonZone`), a curve or profile
 *   (`featureMeetsBox`) or a band (`bandsMeet`).
 */
export function miterSlotFaults(b: Board, s: MiterSlot, bandTypes?: readonly BandType[]): MiterSlotFault[] {
  const out: MiterSlotFault[] = [];
  const positive = (x: number) => Number.isFinite(x) && x > 0;
  const nonNegative = (x: number) => Number.isFinite(x) && x >= 0;
  // TODO(through-splines Task 4): a through slot has no stored run; its faults are its own.
  const run = stoppedRun(s);
  if (!positive(run.long) || !positive(s.short) || !positive(s.depth) || !nonNegative(run.station) || !nonNegative(s.inset)) out.push('size');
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

  const offFace = run.station + run.long > face.U + EPS || s.inset + s.short > face.V + EPS
    || others.some((q) => prism.mouth.some((p) => below(p, q)));
  if (offFace) out.push('off-face');

  const corners = [...prism.mouth, ...prism.floor];
  const outside = (p: V3) => DIMENSION_ORDER.some((d, i) => p[i]! < -EPS || p[i]! > b[d] + EPS);
  const zeroSkin = (p: V3) => DIMENSION_ORDER.some((d, i) => p[i]! <= EPS || p[i]! >= b[d] - EPS);
  const breaks = corners.some(outside) || prism.floor.some(zeroSkin)
    || others.some((q) => corners.some((p) => below(p, q)))
    || own.some((q) => corners.some((p) => below(p, q)));
  if (breaks) out.push('breaks-out');

  const hull = slotHull(b, s)!;
  const hulls = [
    ...boardHoles(b).flatMap((h) => holeEnvelope(h).map(boreHull)),
    ...mortiseHulls(b),
    ...miterSlotsOf(b).filter((o) => o.id !== s.id && finiteSlot(o)).flatMap((o) => slotHull(b, o) ?? []),
  ];
  const box = boxOf(corners);
  const { view, features } = shapedFeatures(b);
  const zones = [
    ...checks.regions, ...dovetailZones(b), ...fingerJointZones(b).map((z) => z.region),
    ...tenonsOf(b).map((t) => tenonZone(b, t)), ...rectTenonsOf(b).map((t) => tenonZone(b, t)),
  ];
  const meets = hulls.some((h) => hullsMeet(hull, h))
    || zones.some((r) => boxTouches(box, r))
    || features.some((x) => featureMeetsBox(view, x, box))
    || bandsMeet(b, s, box, bandTypes);
  if (meets) out.push('meets');
  return out;
}

/** The first slot of `after` with a fault KIND its `before` self (same id) lacked (the edit rule, `addedMortiseFaults`' pattern:
 *  an edit is refused only for what it ADDS, so a kept fault stays editable), or null. A slot absent from `before` has every
 *  fault added. */
export function addedMiterSlotFaults(before: Board, after: Board, bandTypes?: readonly BandType[]): { id: string; fault: MiterSlotFault } | null {
  for (const s of miterSlotsOf(after)) {
    const old = miterSlotsOf(before).find((o) => o.id === s.id);
    const had = old ? miterSlotFaults(before, old, bandTypes) : [];
    const fault = miterSlotFaults(after, s, bandTypes).find((f) => !had.includes(f));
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
