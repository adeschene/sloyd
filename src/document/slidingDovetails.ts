import type { Board, Cut, RectTenon, SloydDocument } from './types';
import { axisDimensions, endFacing, spanFromWorldOffset } from './geometry';
import { flatDocument, displayNames, worldParts } from './tree';
import { mapWorld } from './treeEdit';
import { buttJoints } from './biscuits';
import { growForTenon } from './tenonGrow';
import { floorToGrid } from './stretchers';
import { hasUndercut, reachedRegion } from './cuts';
import { builtTenons, featuresMeeting } from './roundTenons';
import { dovetailCutRefusal } from './dovetails';
import { fingerCutInZone } from './boxJoints';
import { addedRectTenonFaults, builtRectTenons, faultOfKey, isTail, neckOf, rectTenonAt, rectTenonFaults, rectTenonsOf } from './rectTenons';
import { rectTenonFaultText } from './rectTenonText';
import { slidingJointsOf, socketFaults } from './slidingJoints';
import {
  SLIDING_NO_JOINT, SLIDING_NONE_TO_REMOVE, slidingEndTaken, slidingLinked, slidingStopTooFar, slidingTooDeep, slidingTooThin, slidingZone, socketFaultText,
} from './slidingDovetailText';
import { isMetric, type Units } from '../units/length';
import { EPS } from './tolerance';

/**
 * SLIDING DOVETAILS (fu 500, sliding dovetails spec S5), the PLANNER: every selected END that butts a broad FACE gets a tail (the part grows by
 * it, its shoulder staying put, `growForTenon`) and the face its socket. All or nothing; the output is asserted against the recogniser.
 */

/** The angles offered: the common dovetail router bits, 14° first. */
export const SLIDING_ANGLES: readonly number[] = [14, 7, 8, 10];

/** The section's fields: `depth` null for Auto; `stop` null for right through, else how far short of the world `side` of the run the joint ends. */
export interface SlidingFields { angle: number; depth: number | null; stop: { side: 1 | -1; by: number } | null }

const metric = (units: Units, mm: number, inches: number) => (isMetric(units) ? mm / 25.4 : inches);
/** The tail's shoulder each side at its tip, and the least neck. */
const shoulderOf = (units: Units) => metric(units, 1.5, 1 / 16);
const leastNeck = (units: Units) => metric(units, 3, 1 / 8);
/** Auto's depth: a third of the socketed part, on the grid. */
const autoDepth = (thickness: number, units: Units) => Math.max(metric(units, 3, 1 / 8), floorToGrid(thickness / 3, units));

/** The offered joints among `ids`, each an end on a broad face, or a whole-action refusal (a leaning part). */
export function slidingButts(doc: SloydDocument, ids: readonly string[]): { a: string; b: string; end: RectTenon['end']; from: Cut['from']; run: number }[] | string {
  const flat = flatDocument(doc);
  const all = buttJoints(flat, ids);
  if (typeof all === 'string') return all;
  return all.filter((j) => j.kind === 'end-face').map((j) => ({
    a: j.a, b: j.b, end: j.sides[0].from, from: j.sides[1].from, run: axisDimensions(flat.boards.find((x) => x.id === j.a)!).indexOf('width'),
  }));
}

const tailKey = (id: string, tenon: string) => `${id}|t|${tenon}`;
const socketKey = (id: string, cut: string) => `${id}|c|${cut}`;

/** Every tail in no socket and every socket with no tail, by world part: what the plan may not add to. */
function halves(doc: SloydDocument): Map<string, string> {
  const boards = worldParts(doc);
  const out = new Map<string, string>();
  for (const b of boards) {
    for (const t of rectTenonsOf(b)) if (isTail(t)) out.set(tailKey(b.id, t.id), b.id);
    if (hasUndercut(b)) for (const c of b.cuts) if (c.undercut !== undefined) out.set(socketKey(b.id, c.id), b.id);
  }
  for (const j of slidingJointsOf(boards)) {
    out.delete(tailKey(boards[j.tail]!.id, j.tenon));
    out.delete(socketKey(boards[j.socket]!.id, j.cut));
  }
  return out;
}

/** The first part `after` leaves with half a joint it did not have in `before`, named; null for none. */
function orphan(before: SloydDocument, after: SloydDocument): string | null {
  const had = halves(before);
  for (const [key, id] of halves(after)) if (!had.has(key)) return displayNames(after).get(id) ?? id;
  return null;
}

const near = (x: number, y: number) => Math.abs(x - y) <= 1e-6;
const CUT_NUMBERS = ['offset', 'width', 'depth', 'stopMin', 'stopMax'] as const;
const sameSocket = (x: Cut, y: Omit<Cut, 'id'>) => x.face === y.face && x.from === y.from && x.across === y.across
  && x.undercut !== undefined && near(x.undercut, y.undercut!) && CUT_NUMBERS.every((k) => near(x[k], y[k]));

export function slidingDovetailPlan(doc: SloydDocument, ids: readonly string[], f: SlidingFields, mint: () => string): { doc: SloydDocument; joints: number } | string {
  const butts = slidingButts(doc, ids);
  if (typeof butts === 'string') return butts;
  if (butts.length === 0) return SLIDING_NO_JOINT;
  const names = displayNames(doc);
  const nameOf = (id: string) => names.get(id) ?? id;
  const { units } = doc;
  const slope = Math.tan((f.angle * Math.PI) / 180);
  let out = doc;
  for (const j of butts) {
    const part = (id: string) => worldParts(out).find((b) => b.id === id)!;
    const a0 = part(j.a);
    const b0 = part(j.b);
    const depth = f.depth ?? autoDepth(b0.thickness, units);
    if (depth >= b0.thickness - EPS) return slidingTooDeep(nameOf(j.b));
    const by = f.stop?.by ?? 0;
    const side = f.stop?.side ?? 1;
    if (by >= a0.width - EPS) return slidingStopTooFar(nameOf(j.a));
    const [kf, kp, kr] = (['length', 'thickness', 'width'] as const).map((d) => axisDimensions(a0).indexOf(d)) as [number, number, number];
    const sh = shoulderOf(units);
    const tail: Omit<RectTenon, 'id'> = {
      end: j.end, length: depth, width: a0.width - by, widthFrom: by > 0 ? endFacing(a0, kr, side) : 'min', widthInset: by,
      thickness: a0.thickness - 2 * sh, thicknessFrom: 'min', thicknessInset: sh, flare: slope,
    };
    if (neckOf(tail) < leastNeck(units) - EPS) return slidingTooThin(nameOf(j.a), leastNeck(units), units);
    const own = rectTenonAt(a0, j.end);
    // A linked copy's joint may have given this end its tail already; anything else there is in the way.
    if (own) {
      const same = isTail(own) && (['length', 'width', 'thickness', 'widthInset', 'thicknessInset', 'flare'] as const).every((k) => near(own[k]!, tail[k]!))
        && (by <= EPS || own.widthFrom === tail.widthFrom);
      if (!same) return slidingEndTaken(nameOf(j.a));
    } else {
      const id = mint();
      const grown = growForTenon(out, j.a, j.end, depth, (b) => [...rectTenonsOf(b), { id, ...tail }]);
      if (typeof grown === 'string') return grown;
      out = grown;
    }
    const a = part(j.a);
    const t = rectTenonAt(a, j.end)!;
    if (!builtRectTenons(a).some((x) => x.id === t.id)) return rectTenonFaultText(rectTenonFaults(a, t)[0] ?? 'clear');

    const b = part(j.b);
    const neck = neckOf(tail);
    const lo = a.position[kp]! + (a.thickness - neck) / 2;
    const db = axisDimensions(b);
    const across = db[kr]!;
    const [offset] = spanFromWorldOffset(b, kp, [lo - b.position[kp]!, lo + neck - b.position[kp]!]);
    // Stopped: the socket ends where the tail does, measured to the part's own edge on that side.
    const gap = by <= 0 ? 0 : side === 1
      ? b.position[kr]! + b[across] - (a.position[kr]! + a.width - by)
      : a.position[kr]! + by - b.position[kr]!;
    const stopEnd = endFacing(b, kr, side);
    const socket: Omit<Cut, 'id'> = {
      face: db[kf]!, from: j.from, across, offset, width: neck, depth,
      stopMin: stopEnd === 'min' ? gap : 0, stopMax: stopEnd === 'max' ? gap : 0, undercut: slope,
    };
    if (b.cuts.some((c) => sameSocket(c, socket))) continue;
    const added: Cut = { id: mint(), ...socket };
    const next: Board = { ...b, cuts: [...b.cuts, added] };
    const span = spanFromWorldOffset(b, kr, [a.position[kr]! - b.position[kr]!, a.position[kr]! + a.width - b.position[kr]!]);
    const fault = socketFaults(next, added, span)[0];
    if (fault) return socketFaultText(fault, nameOf(j.b));
    // Past the tail the socket may run out into a rabbet, never through anything else.
    if (featuresMeeting(b, reachedRegion(next, added), 'min', null).some((x) => x !== 'cut' && x !== 'band')) return socketFaultText('meets', nameOf(j.b));
    if (builtTenons(next).length < builtTenons(b).length) return slidingZone(nameOf(j.b));
    if (dovetailCutRefusal(next, added) !== null || fingerCutInZone(b, added)) return slidingZone(nameOf(j.b));
    for (const end of ['min', 'max'] as const) {
      const hit = addedRectTenonFaults(b, next, end)[0];
      if (hit) return faultOfKey(hit) === 'clear' ? slidingZone(nameOf(j.b)) : rectTenonFaultText(faultOfKey(hit));
    }
    out = mapWorld(out, (w) => w.map((x) => (x.id === j.b ? { ...x, cuts: [...x.cuts, added] } : x)));
  }
  const left = orphan(doc, out);
  if (left !== null) return slidingLinked(left);
  return { doc: out, joints: butts.length };
}

/** The sliding dovetails joining two parts of `ids`, by world id. */
export function slidingAmong(doc: SloydDocument, ids: readonly string[]): { a: string; end: RectTenon['end']; tenon: string; b: string; cut: string }[] {
  const boards = worldParts(doc);
  const want = new Set(ids);
  return slidingJointsOf(boards).filter((j) => want.has(boards[j.tail]!.id) && want.has(boards[j.socket]!.id)).map((j) => ({
    a: boards[j.tail]!.id, end: rectTenonsOf(boards[j.tail]!).find((t) => t.id === j.tenon)!.end, tenon: j.tenon, b: boards[j.socket]!.id, cut: j.cut,
  }));
}

type Joint = ReturnType<typeof slidingAmong>[number];

/** `joints` taken off `doc`: each tail's part shrinks back to its shoulder, each socket closes. A linked copy's half is gone with the first. */
function without(doc: SloydDocument, joints: readonly Joint[]): SloydDocument | string {
  let out = doc;
  for (const j of joints) {
    const t = rectTenonsOf(worldParts(out).find((b) => b.id === j.a)!).find((x) => x.id === j.tenon);
    if (t) {
      const shrunk = growForTenon(out, j.a, t.end, -t.length, (b) => rectTenonsOf(b).filter((x) => x.id !== j.tenon));
      if (typeof shrunk === 'string') return shrunk;
      out = shrunk;
    }
    out = mapWorld(out, (w) => w.map((x) => (x.id === j.b && x.cuts.some((c) => c.id === j.cut) ? { ...x, cuts: x.cuts.filter((c) => c.id !== j.cut) } : x)));
  }
  return out;
}

/** Take `joints` apart (spec S5), and every joint a linked copy would be left half of: followed to a fixed point, as a dovetail's Remove
 *  follows its corners (fu 504). */
function takeApart(doc: SloydDocument, joints: readonly Joint[]): { doc: SloydDocument; joints: Joint[] } | string {
  const all = slidingAmong(doc, worldParts(doc).map((b) => b.id));
  const had = halves(doc);
  let taken = [...joints];
  for (;;) {
    const out = without(doc, taken);
    if (typeof out === 'string') return out;
    const left = new Set([...halves(out).keys()].filter((k) => !had.has(k)));
    const more = all.filter((j) => !taken.includes(j) && !taken.some((x) => sameJoint(x, j)) && (left.has(tailKey(j.a, j.tenon)) || left.has(socketKey(j.b, j.cut))));
    if (more.length === 0) return { doc: out, joints: taken };
    taken = [...taken, ...more];
  }
}
const sameJoint = (x: Joint, y: Joint) => x.a === y.a && x.tenon === y.tenon && x.b === y.b && x.cut === y.cut;

/** Remove sliding dovetails: those joining two parts of `ids`, and what `takeApart` follows them to. */
export function removeSlidingPlan(doc: SloydDocument, ids: readonly string[]): { doc: SloydDocument; joints: number } | string {
  const joints = slidingAmong(doc, ids);
  if (joints.length === 0) return SLIDING_NONE_TO_REMOVE;
  const p = takeApart(doc, joints);
  return typeof p === 'string' ? p : { doc: p.doc, joints: p.joints.length };
}

/** A row's Remove (spec S6): the joints that tail or socket `feature` of part `id` is half of, taken apart whole, and the OTHER parts it
 *  changes, by display name; null when it is seated in nothing (the row then removes its own half alone). */
export function removeSlidingHalfPlan(doc: SloydDocument, id: string, feature: string): { doc: SloydDocument; joints: number; others: string[] } | string | null {
  const joints = slidingAmong(doc, worldParts(doc).map((b) => b.id)).filter((j) => (j.a === id && j.tenon === feature) || (j.b === id && j.cut === feature));
  if (joints.length === 0) return null;
  const p = takeApart(doc, joints);
  if (typeof p === 'string') return p;
  const names = displayNames(doc);
  const others = [...new Set(p.joints.flatMap((j) => [j.a, j.b]))].filter((x) => x !== id).map((x) => names.get(x) ?? x);
  return { doc: p.doc, joints: p.joints.length, others };
}
