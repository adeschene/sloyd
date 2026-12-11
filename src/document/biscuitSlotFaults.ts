import type { BandType, BiscuitSlot, Board } from './types';
import type { V3 } from './angleCuts';
import { HOLE_EPS } from './holes';
import { dot } from './hulls';
import { stockChecks } from './holeFaults';
import { biscuitMisfits, boxOf, finiteSlot, floorBreaksBox, slotMeets } from './miterSlotFaults';
import { biscuitSlotsOf, faceBiscuitLens, faceSlotFace, faceSlotHull, hasBiscuitSlots } from './biscuitSlots';
import { biscuitSlotFaultSentence, faceSlotCutByJoint } from './biscuitText';

/*
 * THE face biscuit slot fault decider (butt biscuits spec §3.2), apart from `biscuitSlots.ts` for `miterSlotFaults.ts`' reason
 * (it reads mortises, holes and the joint zones; ruling R-P1: `biscuitSlots.ts` imports no `*Faults` module). Every term is
 * `miterSlotFaults.ts`' own, imported, never copied. Every reader of a face slot's faults imports it from here.
 */

const EPS = HOLE_EPS;

/** A face slot's fault kinds, in the decider's order: the miter biscuit slot's without `no-miter` (a stock face always exists). */
export type BiscuitSlotFault = 'size' | 'off-face' | 'breaks-out' | 'meets';

/**
 * THE face slot fault decider (spec §3.2), CONSERVATIVE (may over-report, never under-report), never sampled: the stopped miter
 * biscuit slot's rules (biscuits spec §3.3), in its order, over `stockFace` and the JUDGED lens (`faceBiscuitLens(b, s,
 * 'judged')`, circumscribed, so it CONTAINS the true lens). `s` is judged on `b` (stored there or not; the OTHER face slots are
 * `b`'s with a different id, one id scope with the miter slots).
 * - `size`: `long`, `short` or `depth` not positive, `station` or `inset` negative, any number not finite, or the biscuit does
 *   not fit (`biscuitMisfits`: `long ≥ L`, `depth ≥ W/2`, `short ≥ T`, `depth < long/2`, each to 1e-9). A non-finite number
 *   stops here (`finiteSlot`): there is no lens to judge.
 * - `off-face`: the mouth not inside the face's rectangle `[0, U] × [0, V]` (tangent allowed, `HOLE_EPS`), both bounds on both
 *   axes, whichever side `station` and `inset` are measured from.
 * - `breaks-out`: EVERY judged-lens vertex is a FLOOR vertex (BI-R5), the chord ends included: outside the stock box, zero skin
 *   on a box face (`floorBreaksBox`, `through` false, the entry face being the mouth plane: its `entry`), or on ANY angle cut's
 *   removed side, at `HOLE_EPS`. A stock face has no own miter, so no plane is exempted: a mouth on wood a chamfer, a taper or an
 *   end cut removed breaks out there.
 * - `meets`: `miterSlotFaults`' terms with the judged hull (`faceSlotHull`): a bore, a mortise piece, a miter slot's hull, another
 *   face slot's, a kerf's (gated on kerfs, as there); or the judged vertices' box touching a rectangular cut region, a dovetail or
 *   finger zone, a tenon's zone, a curve or profile, or a band (`bandsMeetSide`: a band ON the slot's own end or edge; a broad
 *   face has none, its strips tested by box). All of it is `slotMeets`, the ONE composition the three deciders share.
 */
export function biscuitSlotFaults(b: Board, s: BiscuitSlot, bandTypes?: readonly BandType[]): BiscuitSlotFault[] {
  const out: BiscuitSlotFault[] = [];
  const positive = (x: number) => Number.isFinite(x) && x > 0;
  const nonNegative = (x: number) => Number.isFinite(x) && x >= 0;
  if (!positive(s.long) || !nonNegative(s.station) || !positive(s.short) || !positive(s.depth) || !nonNegative(s.inset)
    || biscuitMisfits(s, s.long)) out.push('size');
  if (!finiteSlot(s)) return out;
  const face = faceSlotFace(b, s);

  // The mouth's (u, v) runs are [station, station + long] and [inset, inset + short] measured from either side: the same test.
  const offFace = s.station < -EPS || s.station + s.long > face.U + EPS || s.inset < -EPS || s.inset + s.short > face.V + EPS;
  if (offFace) out.push('off-face');

  const lens = faceBiscuitLens(b, s, 'judged');
  const corners = [...lens.near, ...lens.far];
  const checks = stockChecks(b);
  const below = (p: V3, q: { n: V3; d: number }) => dot(q.n, p) + q.d < -EPS;
  const entry = { face: s.face, from: s.from };
  const breaks = corners.some((p) => floorBreaksBox(b, p, false, entry)) || checks.planes.some((q) => corners.some((p) => below(p, q)));
  if (breaks) out.push('breaks-out');

  // A broad face has no band side of its own (its strips are still tested by box).
  const own = s.face === 'thickness' ? null : { across: s.face, from: s.from };
  const meets = slotMeets(b, faceSlotHull(b, s), boxOf(corners), { regions: checks.regions, own, bandTypes, exceptFaceSlot: s.id });
  if (meets) out.push('meets');
  return out;
}

/** The first face slot of `after` with a fault KIND its `before` self (same id) lacked (`addedMiterSlotFaults`' edit rule: an
 *  edit is refused only for what it ADDS, so a kept fault stays editable), or null. A slot absent from `before` has every fault
 *  added. `afterTypes` (default `bandTypes`) judges `after` with other band types (fu 781: a band TYPE's thickness edit, the part unchanged). */
export function addedBiscuitSlotFaults(before: Board, after: Board, bandTypes?: readonly BandType[], afterTypes: readonly BandType[] | undefined = bandTypes): { id: string; fault: BiscuitSlotFault } | null {
  for (const s of biscuitSlotsOf(after)) {
    const old = biscuitSlotsOf(before).find((o) => o.id === s.id);
    const had = old ? biscuitSlotFaults(before, old, bandTypes) : [];
    const fault = biscuitSlotFaults(after, s, afterTypes).find((f) => !had.includes(f));
    if (fault) return { id: s.id, fault };
  }
  return null;
}

/** Whether the face slot lies wholly in the stock: no `off-face` and no `breaks-out` (`miterSlotInStock`'s rule; a `meets` does
 *  not put a line in air). A clean slot's lines are drawn whole (`faceSlotLines`). `bandTypes` as `biscuitSlotFaults`'. */
export function biscuitSlotInStock(b: Board, s: BiscuitSlot, bandTypes?: readonly BandType[]): boolean {
  const f = biscuitSlotFaults(b, s, bandTypes);
  return !f.includes('off-face') && !f.includes('breaks-out');
}

/**
 * The corner planners' face slot confirmation (fix round 1 ruling: dovetails and box joints, before edit(); Dowel the miters too,
 * fu 858, whose bores `holeFaults` judges without face slots): every planned WORLD
 * part (`parts`, the planner's trial result) against its original (`before`), `addedBiscuitSlotFaults` with the band types. The
 * first ADDED fault refuses: a `meets` (the pins, tails or fingers cutting into the slot) in the joint's words
 * (`faceSlotCutByJoint`), any other in the face slot's edit words (`biscuitSlotFaultSentence`). Gated on face slots (G5): a
 * face-slot-free plan is judged by nothing new. `nameOf` gives a world part's display name by id.
 */
export function faceSlotJointRefusal(before: ReadonlyMap<string, Board>, parts: ReadonlyMap<string, Board>, bandTypes: readonly BandType[],
  nameOf: (id: string) => string, joint: 'dovetails' | 'box joints' | 'dowel bores'): string | null {
  for (const [id, after] of parts) {
    if (!hasBiscuitSlots(after)) continue;
    const hit = addedBiscuitSlotFaults(before.get(id)!, after, bandTypes);
    if (!hit) continue;
    const s = biscuitSlotsOf(after).find((o) => o.id === hit.id)!;
    return hit.fault === 'meets' ? faceSlotCutByJoint(nameOf(id), joint, s) : biscuitSlotFaultSentence(nameOf(id), hit.fault, s);
  }
  return null;
}
