import type { Board, CutFrom, Dimension, Mortise, RectTenon, SloydDocument } from './types';
import type { V3 } from './angleCuts';
import { DIMENSION_ORDER } from './geometry';
import { mortiseClearance, mortiseFor, type WorldTenon } from './aprons';
import { seatedInMortise } from './mortiseJoints';
import { mortiseFaults, mortisesOf, onStock, withMortises } from './mortises';
import { rectTenonCorners, rectTenonFaults, rectTenonsOf } from './rectTenons';
import { legRefusal } from './stretchers';
import { fromWorld, toWorld } from './snapPoints';
import { TOUCH } from './checkTolerances';
import { displayNames, worldParts } from './tree';
import { storageKey } from './treeEdit';
import {
  MORTISE_FIT_DONE, MORTISE_FIT_INTERNAL, MORTISE_FIT_NO_FACE, MORTISE_FIT_TWO, mortiseFaultText, mortiseFitMirrored, mortiseFitTooSteep,
  rectTenonFaultText,
} from './rectTenonText';

/**
 * Mortise to fit (hand-placed tenons spec §5): the ONE fitting planner for a hand-placed rect tenon. Pure; reads the WORLD
 * (`worldParts`: the lean composed, inv 57 R1; hidden parts counted, inv 43). Its sentences are `rectTenonText.ts`'; it takes
 * no `→ units` edge (they name parts only; the readout's lengths are `mortiseFitText`'s). Every refusal is decided here, before
 * anything is written; the store re-runs it and adds its own gates (`rectTenonHit`, `holesZoneRefusal`).
 */

/** What Mortise to fit will do: the receiver (a world id), the mortise (board-local to it, `mortiseFor`'s), whether it has a
 *  slope or twist, how many world copies of the receiver's stored part it lands in (1 when it is placed once), and whether
 *  the receiver has Shape mates (the mortise is shared, inv 45). */
export interface FitPlan { receiverId: string; mortise: Omit<Mortise, 'id'>; tilted: boolean; copies: number; linked: boolean }

const EPS = 1e-9;
/** The trial mortise's id: a `/` is never in a stored id (inv 33), so it cannot be another mortise's. The store mints the real
 *  one (`nextId`); the planner mints none, so a readout memo burns no ids. */
const TRIAL = 'mortise-to-fit/trial';

type P = readonly number[];
const sub = (a: P, b: P): V3 => [a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!];
const dot = (a: P, b: P) => a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!;
const cross = (a: P, b: P): V3 => [a[1]! * b[2]! - a[2]! * b[1]!, a[2]! * b[0]! - a[0]! * b[2]!, a[0]! * b[1]! - a[1]! * b[0]!];
const unit = (a: P): V3 => { const l = Math.hypot(a[0]!, a[1]!, a[2]!); return [a[0]! / l, a[1]! / l, a[2]! / l]; };
const neg = (a: P): V3 => [0 - a[0]!, 0 - a[1]!, 0 - a[2]!];
const mean = (ps: readonly P[]): V3 => [0, 1, 2].map((i) => ps.reduce((acc, p) => acc + p[i]!, 0) / ps.length) as V3;
/** A board-local point `[length, width, thickness]` in the world. */
const world = (b: Board, p: P) => toWorld(b, { length: p[0]!, width: p[1]!, thickness: p[2]! });

/** The tenon in the world, as `seatedInMortise` reads it: the shoulder's section centre, the tip's, the unit outward length
 *  direction (`into`), the width edge's world direction (`up`), and the shoulder plane's unit normal pointing toward the tip
 *  (through three mapped shoulder corners: `toWorld` is affine, so the plane through mapped points is the mapped plane). `t`
 *  must build. */
function worldTenonOf(a: Board, t: RectTenon, depth: number): { w: WorldTenon; tip: V3; shoulderN: V3 } {
  const k = rectTenonCorners(a, t);
  const c = mean(k.slice(0, 4));
  const centre = world(a, c);
  const tip = world(a, mean(k.slice(4, 8)));
  const dir = (v: P) => unit(sub(world(a, [c[0] + v[0]!, c[1] + v[1]!, c[2] + v[2]!]), centre));
  const into = dir([t.end === 'max' ? 1 : -1, 0, 0]);
  const up = dir([0, 1, 0]);
  const s0 = world(a, k[0]!);
  let n = unit(cross(sub(world(a, k[1]!), s0), sub(world(a, k[3]!), s0)));
  if (dot(n, into) < 0) n = neg(n);
  return { w: { centre, into, up, long: t.width, short: t.thickness, depth }, tip, shoulderN: n };
}

/** `b`'s `face`/`from` stock face as a world plane: a point on it and its unit OUTWARD normal (three mapped corners, the sense
 *  taken away from the mapped centre of the box). */
function stockFace(b: Board, face: Dimension, from: CutFrom): { p: V3; n: V3 } {
  const i = DIMENSION_ORDER.indexOf(face);
  const [j, l] = [0, 1, 2].filter((x) => x !== i) as [number, number];
  const size = DIMENSION_ORDER.map((d) => b[d]);
  const at = (u: number, v: number): V3 => {
    const q: V3 = [0, 0, 0];
    q[i] = from === 'max' ? size[i]! : 0;
    q[j] = u;
    q[l] = v;
    return world(b, q);
  };
  const p = at(0, 0);
  let n = unit(cross(sub(at(size[j]!, 0), p), sub(at(0, size[l]!), p)));
  if (dot(n, sub(world(b, size.map((x) => x / 2)), p)) > 0) n = neg(n);
  return { p, n };
}

/**
 * Mortise to fit's plan for rect tenon `tenonId` of WORLD part `boardId` (spec §5.1), or the refusal, in order:
 * 1. the tenon faulted (it must BUILD): its first fault's words (`rectTenonFaultText`);
 * 2. the receiver: every OTHER world part with a stock face whose world plane IS the shoulder plane — the shoulder's section
 *    centre on it within `TOUCH`, the face's outward normal the shoulder normal's exact opposite (1e-9) — and whose stock
 *    (`onStock`: the box and its angle cuts' kept sides) holds the tip's centre. None: `MORTISE_FIT_NO_FACE`; two or more:
 *    `MORTISE_FIT_TWO`, naming the first two in world order. On a mitred end (a raked leg) the shoulder is not square to the
 *    tenon, so the plane is compared with the SHOULDER's normal, never `−into` (as `seatedInMortise`'s check 5);
 * 3. the two parts' checks (`legRefusal`, called with `[part, receiver]`: a turned-twist lean, the container, a mirrored
 *    instance on the chain, `mortiseFitMirrored`);
 * 4. a mortise of the receiver's already seating the tenon (`seatedInMortise`): `MORTISE_FIT_DONE`;
 * 5. the mortise (`mortiseFor`, depth the tenon's length plus `mortiseClearance`) past the tilt bound: `mortiseFitTooSteep`;
 * 6. any `mortiseFaults` of it on the receiver with it added (THE decider, the document's band types): its words;
 * 7. it not seating the tenon there (`seatedInMortise`, THE recogniser; support is never granted by proximity):
 *    `MORTISE_FIT_INTERNAL`.
 * Throws for a stale part or tenon id (the store checks them first).
 */
export function mortiseToFitPlan(doc: SloydDocument, boardId: string, tenonId: string): FitPlan | string {
  const all = worldParts(doc);
  const part = all.find((b) => b.id === boardId);
  const t = part && rectTenonsOf(part).find((x) => x.id === tenonId);
  if (!part || !t) throw new Error(`mortiseToFitPlan: no tenon ${tenonId} on ${boardId}`);
  const names = displayNames(doc);
  const nameOf = (b: Board) => names.get(b.id) ?? b.name;

  const fault = rectTenonFaults(part, t)[0];
  if (fault) return rectTenonFaultText(fault);

  const { w, tip, shoulderN } = worldTenonOf(part, t, t.length + mortiseClearance(doc.units));
  const hits: { b: Board; entry: { face: Dimension; from: CutFrom } }[] = [];
  for (const b of all) {
    if (b.id === part.id) continue;
    const local = fromWorld(b, tip);
    if (!onStock(b, [local.length, local.width, local.thickness])) continue;
    for (const face of DIMENSION_ORDER) for (const from of ['min', 'max'] as const) {
      const f = stockFace(b, face, from);
      const opposed = Math.hypot(...[0, 1, 2].map((i) => f.n[i]! + shoulderN[i]!)) <= EPS;
      if (opposed && Math.abs(dot(f.n, sub(w.centre, f.p))) <= TOUCH) hits.push({ b, entry: { face, from } });
    }
  }
  if (hits.length === 0) return MORTISE_FIT_NO_FACE(nameOf(part));
  if (hits.length > 1) return MORTISE_FIT_TWO(nameOf(hits[0]!.b), nameOf(hits[1]!.b));
  const { b: receiver, entry } = hits[0]!;

  const refused = legRefusal(doc, [part, receiver], nameOf, mortiseFitMirrored);
  if (refused) return refused;
  if (mortisesOf(receiver).some((m) => seatedInMortise(part, t, receiver, m, doc.bandTypes))) return MORTISE_FIT_DONE(nameOf(part));

  const m = mortiseFor(receiver, entry, w);
  if (m === null) return mortiseFitTooSteep(nameOf(receiver));
  const row: Mortise = { ...m, id: TRIAL };
  const trial = withMortises(receiver, [...mortisesOf(receiver), row]);
  const faults = mortiseFaults(trial, row, doc.bandTypes);
  if (faults.length > 0) return mortiseFaultText(faults[0]!);
  if (!seatedInMortise(part, t, trial, row, doc.bandTypes)) return MORTISE_FIT_INTERNAL;

  const key = storageKey(doc, receiver.id);
  const copies = key === null ? 1 : all.filter((u) => storageKey(doc, u.id) === key).length;
  const linked = receiver.shape !== undefined
    && all.some((u) => u.id !== receiver.id && u.shape === receiver.shape && (key === null || storageKey(doc, u.id) !== key));
  return { receiverId: receiver.id, mortise: m, tilted: m.tiltAlong !== undefined || m.tiltAcross !== undefined || m.twist !== undefined, copies, linked };
}
