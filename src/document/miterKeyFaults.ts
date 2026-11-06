import type { BandType, Board, MiterKey } from './types';
import type { V3 } from './angleCuts';
import { DIMENSION_ORDER } from './geometry';
import { boardHoles, holeEnvelope, HOLE_EPS } from './holes';
import { boreHull, dot, hullsMeet } from './hulls';
import { stockChecks } from './holeFaults';
import { featureMeetsBox, shapedFeatures } from './featureRegions';
import { dovetailZones } from './dovetails';
import { fingerJointZones } from './boxJoints';
import { tenonsOf, tenonZone } from './roundTenons';
import { rectTenonsOf } from './rectTenons';
import { mortiseHulls } from './mortises';
import { miterSlotsOf, slotHull, slotMiter } from './miterSlots';
import { bandsMeet, boxOf, boxTouches, finiteKey, finiteSlot } from './miterSlotFaults';
import { biscuitSlotsOf, faceSlotHull, hasBiscuitSlots } from './biscuitSlots';
import { keyEdge, keyHull, keyPrism, miterKeysOf, type MiterKeyFault } from './miterKeys';

/*
 * THE miter key kerf fault decider (keyed miters spec §4), apart from `miterKeys.ts` because it reads mortises, holes and the
 * joint zones, which reach `frames.ts`, which imports `miterKeys.ts` (an import cycle otherwise; SM-R1's reason for
 * `miterSlotFaults.ts`). Every reader of a kerf's faults imports it from here.
 */

const EPS = HOLE_EPS;

/**
 * THE kerf fault decider (spec §4), CONSERVATIVE (may over-report, never under-report), never sampled; faults in the order
 * `size`, `no-miter`, `off-face`, `breaks-out`, `meets` (`miterSlotFaults`' shape). `k` is judged on `b` (stored there or not;
 * the OTHER kerfs are `b`'s with a different id).
 * - `size`: `kerf` or `depth` not positive, `at` negative, or any number not finite. A non-finite number stops here: there is
 *   no prism to judge (NaN comparisons would read as clear).
 * - `no-miter`: no usable miter at `end` (`keyEdge`), or `line` is not its edge's dimension (`keyPrism` null). Stops here.
 * - `off-face`: the run `[a0, a0 + kerf]` not inside `[0, b[line]]` (tangent allowed: `at` 0 is legal), or `depth ≥ R` (the
 *   bottom reaches the face's far edge; within `HOLE_EPS` of R counts), or a vertex ON the miter face (P, Q of each triangle) on
 *   any OTHER angle cut's removed side.
 * - `breaks-out` (C11: plain containment, NO zero-skin rule, `floorBreaksBox` never called): any of the six vertices outside the
 *   stock box, or on any angle cut's removed side, the end's own miter INCLUDED, each plane at `HOLE_EPS`. P lies ON two box
 *   faces (the outside face and the length end face) and S ON the outside face by construction: that is the kerf's shape, sawn
 *   from outside, not an exemption; the miter-face vertices lie on the own miter only to rounding, so a strict test there
 *   would fault the planner's own output.
 * - `meets`: the prism's hull (`keyHull`) meets a bore (`boreHull` of each `holeEnvelope` piece), a mortise piece
 *   (`mortiseHulls`), a miter slot's hull, a FACE biscuit slot's judged hull (`faceSlotHull`, butt biscuits spec §3.2: gated
 *   on face slots being present) or another kerf's (`hullsMeet`, touching included); or the prism's box touches a
 *   rectangular cut region (`stockChecks`), a dovetail or finger zone, a round or rect tenon's zone (`tenonZone`), a curve or
 *   profile (`featureMeetsBox`) or a band (`bandsMeet`, the slot decider's rule with the kerf's end).
 */
export function miterKeyFaults(b: Board, k: MiterKey, bandTypes?: readonly BandType[]): MiterKeyFault[] {
  const out: MiterKeyFault[] = [];
  const positive = (x: number) => Number.isFinite(x) && x > 0;
  if (!positive(k.kerf) || !positive(k.depth) || !(Number.isFinite(k.at) && k.at >= 0)) out.push('size');
  if (!finiteKey(k)) return out;
  const miter = slotMiter(b, k.end);
  const g = keyEdge(b, k.end);
  const prism = keyPrism(b, k);
  if (!miter || !g || !prism) {
    out.push('no-miter');
    return out;
  }

  const checks = stockChecks(b);
  const own = checks.planes.filter((q) => q.cut.id === miter.id);
  const others = checks.planes.filter((q) => q.cut.id !== miter.id);
  // Every plane at HOLE_EPS (SM-R2, C11): the miter-face vertices lie on the own miter only to rounding.
  const below = (p: V3, q: { n: V3; d: number }) => dot(q.n, p) + q.d < -EPS;

  const a0 = k.from === 'min' ? k.at : g.L - k.at - k.kerf;
  const onFace = [prism.near[0], prism.near[1], prism.far[0], prism.far[1]];
  const offFace = a0 < -EPS || a0 + k.kerf > g.L + EPS || k.depth >= g.R - EPS
    || others.some((q) => onFace.some((p) => below(p, q)));
  if (offFace) out.push('off-face');

  const corners = [...prism.near, ...prism.far];
  const outside = (p: V3) => DIMENSION_ORDER.some((d, i) => p[i]! < -EPS || p[i]! > b[d] + EPS);
  const breaks = corners.some(outside)
    || others.some((q) => corners.some((p) => below(p, q)))
    || own.some((q) => corners.some((p) => below(p, q)));
  if (breaks) out.push('breaks-out');

  const hull = keyHull(b, k)!;
  const hulls = [
    ...boardHoles(b).flatMap((h) => holeEnvelope(h).map(boreHull)),
    ...mortiseHulls(b),
    ...miterSlotsOf(b).filter(finiteSlot).flatMap((o) => slotHull(b, o) ?? []),
    ...miterKeysOf(b).filter((o) => o.id !== k.id && finiteKey(o)).flatMap((o) => keyHull(b, o) ?? []),
    // Butt biscuits spec §3.2: a face slot's JUDGED hull, gated on face slots being present (G5).
    ...(hasBiscuitSlots(b) ? biscuitSlotsOf(b).filter(finiteSlot).map((o) => faceSlotHull(b, o)) : []),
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
    || bandsMeet(b, k, box, bandTypes);
  if (meets) out.push('meets');
  return out;
}

/** The first kerf of `after` with a fault KIND its `before` self (same id) lacked (the edit rule, `addedMiterSlotFaults`'
 *  pattern: an edit is refused only for what it ADDS, so a kept fault stays editable), or null. A kerf absent from `before`
 *  has every fault added. */
export function addedMiterKeyFaults(before: Board, after: Board, bandTypes?: readonly BandType[]): { id: string; fault: MiterKeyFault } | null {
  for (const k of miterKeysOf(after)) {
    const old = miterKeysOf(before).find((o) => o.id === k.id);
    const had = old ? miterKeyFaults(before, old, bandTypes) : [];
    const fault = miterKeyFaults(after, k, bandTypes).find((f) => !had.includes(f));
    if (fault) return { id: k.id, fault };
  }
  return null;
}

/** Whether the kerf lies wholly in the stock: no `no-miter`, `off-face` or `breaks-out` (`miterSlotInStock`'s rule; a `meets`
 *  does not put a line in air). `bandTypes` as `miterKeyFaults`'. */
export function miterKeyInStock(b: Board, k: MiterKey, bandTypes?: readonly BandType[]): boolean {
  const f = miterKeyFaults(b, k, bandTypes);
  return !f.includes('off-face') && !f.includes('breaks-out') && !f.includes('no-miter');
}
