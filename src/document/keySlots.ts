import type { Board, CutFrom, MiterKey } from './types';
import type { V3 } from './angleCuts';
import type { Side, SideSlot } from './splines';
import { keyEdge, keyHull, miterKeysOf } from './miterKeys';
import { isThroughSlot, miterSlotsOf, slotHull, slotMiter } from './miterSlots';
import { isBiscuitSlot } from './biscuitModel';
import { dot, sub } from './vec';
import { EPS } from './tolerance';
import type { Units } from '../units/length';

/*
 * KEYS AND SLOTS ON ONE MITER (fu 802): the one home of the room each leaves the other, for the Auto values of Key, Spline and
 * Biscuit the miters. A kerf's bottom is square to the miter face, so at every depth into the wood the kerf stands over exactly
 * `[0, depth]` from the corner's edge along `e` and `[a0, a0 + kerf]` along the edge: whether it meets a slot is two intervals on
 * the miter face, never a box in the part's own axes (which would reserve about the slot's depth again). Two features are apart when
 * EITHER interval is apart. The faults stay `miterKeyFaults`' and `miterSlotFaults`' alone; nothing here judges a stored feature.
 *
 * The gap along `e` is the SAME number in both directions (the key margin and the slot stop's allowance, 1/8" or 3 mm), so keying a
 * splined miter and then splining it again leaves the slot where it was. Across, a kerf nearer than `wall` counts as in line.
 */

/** The least Auto leaves of a kerf's depth beside a slot, or of a slot's length past a kerf (inches: 1/4", 6 mm): less would hold
 *  nothing, so Auto refuses. A typed depth or stop may go under it. */
export const leastBeside = (units: Units): number => (units.display === 'metric-mm' ? 6 / 25.4 : 1 / 4);

/** What is in a kerf's way: the kind of slot, and whether it runs the whole miter. */
export type SlotInWay = 'spline' | 'through' | 'biscuit';

const range = (xs: readonly number[]): [number, number] => [Math.min(...xs), Math.max(...xs)];
/** Two intervals nearer than `gap` (exactly `gap` apart is clear). */
const near = (a: readonly [number, number], b: readonly [number, number], gap: number) => a[0] - b[1] < gap - EPS && b[0] - a[1] < gap - EPS;

/** How far a slot at `end` in line with a kerf at `[a0, a0 + kerf]` stands from the corner's edge (the nearest one, its judged hull),
 *  or null when none is in line. */
export function slotBehindKerf(b: Board, end: CutFrom, a0: number, kerf: number, wall: number): { from: number; kind: SlotInWay } | null {
  const g = keyEdge(b, end);
  if (!g) return null;
  let best: { from: number; kind: SlotInWay } | null = null;
  for (const s of miterSlotsOf(b)) {
    const hull = s.end === end ? slotHull(b, s) : null;
    if (!hull) continue;
    const rel = hull.verts.map((v) => sub(v, g.p0));
    if (!near(range(rel.map((v) => dot(v, g.l))), [a0, a0 + kerf], wall)) continue;
    const from = Math.min(...rel.map((v) => dot(v, g.e)));
    if (best === null || from < best.from) best = { from, kind: isBiscuitSlot(s) ? 'biscuit' : isThroughSlot(s) ? 'through' : 'spline' };
  }
  return best;
}

/** A stored kerf over side `s`'s miter face, in its (u, v). */
function kerfOnFace(s: Side, k: MiterKey): { u: [number, number]; v: [number, number] } | null {
  const hull = k.end === s.end ? keyHull(s.b, k) : null;
  const g = keyEdge(s.b, s.end);
  if (!hull || !g) return null;
  // P and Q only (the miter face): the outside bottom S lies deeper, and over the same place on the face.
  const on = [0, 1, 3, 4].map((i) => sub(hull.verts[i] as V3, s.f.o));
  return { u: range(on.map((p) => dot(p, s.f.u))), v: range(on.map((p) => dot(p, s.f.v))) };
}

/** The stop, before its allowance, that takes a slot at `[y0, y0 + short]` past every kerf in line with it, from face coordinate `e`
 *  inward by `sigma`: a FRAME corner's long point only (0 on a case corner, whose kerfs run across the slot and no stop clears). */
export function kerfStop(s: Side, e: number, sigma: 1 | -1, y0: number, short: number, wall: number): number {
  if (slotMiter(s.b, s.end)?.along !== 'width') return 0;
  let need = 0;
  for (const k of miterKeysOf(s.b)) {
    const f = kerfOnFace(s, k);
    if (f && near(f.v, [y0, y0 + short], wall)) need = Math.max(need, sigma === 1 ? f.u[1] - e : e - f.u[0]);
  }
  return need;
}

/** Whether a planned slot stands within `wall` of a kerf on side `s`, both ways on the face. */
export function kerfInWay(s: Side, p: SideSlot, wall: number): boolean {
  return miterKeysOf(s.b).some((k) => {
    const f = kerfOnFace(s, k);
    return f !== null && near(f.u, [p.x0, p.x0 + p.long], wall) && near(f.v, [p.y0, p.y0 + p.short], wall);
  });
}
