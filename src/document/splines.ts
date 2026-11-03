import type { Board, FlatDocument, MiterSlot } from './types';
import type { V3 } from './angleCuts';
import { hasMiterSlots, miterSlotsOf, slotFace, slotPrism } from './miterSlots';
import { miterSlotFaults } from './miterSlotFaults';
import { toWorld } from './snapPoints';
import { partBounds } from './worldBounds';
import { TOUCH } from './checkTolerances';

/**
 * The SPLINE JOINT (splined miters spec §6; invs 38, 39 (d)): THE recogniser, in the WORLD (`worldParts` entries, so the two
 * parts may sit in different assemblies or under mirrors). Nothing about the joint is stored: it is read off two parts' miter
 * slots every time, and the spline that fills it is derived (`splineOf`), never a part.
 *
 * The FOURTH exception to "holes are ignored by every check" (inv 38; the seated round tenon, the dowel joint and the seated
 * rect tenon are the others): a slot is hole-like and never in the bodies, so it decides no overlap, contact, footprint or
 * weight — except that a matched pair of slots joins its two parts in `partners` (inv 39 (d), toward the floor only).
 *
 * Comparisons at 1e-9 (the kept normals) and at `TOUCH` (where the faces and the mouths meet: the checks' own contact
 * tolerance; never a looser one).
 */

export interface SplineJoint {
  /** Board indices into `doc.boards`, `a < b`. */
  a: number;
  b: number;
  /** The slot pairs, in `a`'s stored (canonical) slot order: `sa` on `a`, `sb` on `b`. At least one (C3). */
  pairs: { sa: string; sb: string }[];
}

const EPS = 1e-9;
const sub = (p: readonly number[], q: readonly number[]): V3 => [p[0]! - q[0]!, p[1]! - q[1]!, p[2]! - q[2]!];
const dot = (p: readonly number[], q: readonly number[]) => p[0]! * q[0]! + p[1]! * q[1]! + p[2]! * q[2]!;
const world = (b: Board, p: readonly number[]): V3 => toWorld(b, { length: p[0]!, width: p[1]!, thickness: p[2]! });

/** A slot in the world: its mouth's four corners, a point on its face's plane and its kept normal (into the wood). */
interface WorldSlot { id: string; mouth: V3[]; o: V3; n: V3 }

/**
 * The slot in world terms, null when it has no prism. Every point goes through `toWorld` (the turn, the lean, the min corner);
 * the normal is the world image of the part-local `n`, as the difference of two `toWorld` images (an affine map's linear
 * part: inv 44's frame, never `board[dim] − u`).
 */
function worldSlot(b: Board, s: MiterSlot): WorldSlot | null {
  const f = slotFace(b, s.end);
  const p = f && slotPrism(b, s);
  if (!f || !p) return null;
  const o = world(b, f.o);
  return { id: s.id, mouth: p.mouth.map((q) => world(b, q)), o, n: sub(world(b, [f.o[0] + f.n[0], f.o[1] + f.n[1], f.o[2] + f.n[2]]), o) };
}

/** Every corner of `p` within `TOUCH` of some corner of `q`. */
const covered = (p: readonly V3[], q: readonly V3[]) => p.every((x) => q.some((y) => Math.hypot(...sub(x, y)) <= TOUCH));

/**
 * Whether world slots `x` (on part a) and `y` (on part b) are a SPLINE PAIR (spec §6), both already fault-free:
 * 2. the faces coincide: the kept normals opposite to 1e-9 (each component of their sum), and `y`'s face within `TOUCH` of
 *    `x`'s plane;
 * 3. the two mouths' corners coincide as SETS within `TOUCH`, both ways round (so `long` and `short` agree to `TOUCH`).
 * The plane clause of 2 is implied by 3 (the mouth corners lie on the faces); it stays, as the spec states it, and is cheap.
 * The REVERSE cover is load-bearing: when a side of `x`'s mouth is 2·`TOUCH` or less (a fault-free 1 mm or 1/16" kerf), two
 * of its corners can match ONE of `y`'s, so the forward cover passes a mouth far narrower than `y`'s.
 */
function isSplinePair(x: WorldSlot, y: WorldSlot): boolean {
  if (![0, 1, 2].every((k) => Math.abs(x.n[k]! + y.n[k]!) <= EPS)) return false;
  if (Math.abs(dot(x.n, sub(y.o, x.o))) > TOUCH) return false;
  return covered(x.mouth, y.mouth) && covered(y.mouth, x.mouth);
}

/**
 * Every spline JOINT in `doc` (spec §6): each pair of parts (in world order, `a < b`) joined by ONE OR MORE spline pairs
 * (C3: one glued spline is a joint). Only FAULT-FREE slots take part (`miterSlotFaults`, the ONE decider, condition 1). Slots
 * are matched in world order — `a`'s slots in stored order, each against the later parts' slots in world and stored order —
 * and each slot is used in at most ONE pair, the first match (as `dowelJoints`). Only parts whose bounds come within `TOUCH`
 * (`partBounds`, the lean included) are compared, and a part with no fault-free slot is skipped before any pair geometry.
 * Empty for a slot-free document.
 */
export function splineJoints(doc: FlatDocument): SplineJoint[] {
  const boards = doc.boards;
  const slots: (WorldSlot[] | null)[] = boards.map((b) => {
    if (!hasMiterSlots(b)) return null;
    const ws = miterSlotsOf(b).flatMap((s) => {
      if (miterSlotFaults(b, s, doc.bandTypes).length > 0) return [];
      const w = worldSlot(b, s);
      return w ? [w] : [];
    });
    return ws.length > 0 ? ws : null;
  });
  const bounds = boards.map((b, k) => (slots[k] ? partBounds(b) : null));
  const near = (i: number, j: number) => {
    const p = bounds[i]!;
    const q = bounds[j]!;
    return [0, 1, 2].every((k) => p.min[k]! <= q.max[k]! + TOUCH && q.min[k]! <= p.max[k]! + TOUCH);
  };
  const used = boards.map(() => new Set<string>());
  const out: SplineJoint[] = [];
  for (let i = 0; i < boards.length; i += 1) {
    if (!slots[i]) continue;
    for (let j = i + 1; j < boards.length; j += 1) {
      if (!slots[j] || !near(i, j)) continue;
      const pairs: SplineJoint['pairs'] = [];
      for (const x of slots[i]!) {
        if (used[i]!.has(x.id)) continue;
        const y = slots[j]!.find((w) => !used[j]!.has(w.id) && isSplinePair(x, w));
        if (!y) continue;
        used[i]!.add(x.id);
        used[j]!.add(y.id);
        pairs.push({ sa: x.id, sb: y.id });
      }
      if (pairs.length >= 1) out.push({ a: i, b: j, pairs });
    }
  }
  return out;
}

/**
 * The spline of pair `k` of joint `j` (spec §6), derived, never stored, not a part: `sa.long` × (`sa.depth + sb.depth`) ×
 * `sa.short`, EXACT (inv 18: machined, never rounded; the pair's `long` and `short` agree to `TOUCH` by the recogniser), in
 * part `a`'s material (C4), its grain across the joint.
 */
export function splineOf(doc: FlatDocument, j: SplineJoint, k: number): { long: number; width: number; short: number; material: Board['material'] } {
  const pair = j.pairs[k]!;
  const a = doc.boards[j.a]!;
  const sa = miterSlotsOf(a).find((s) => s.id === pair.sa)!;
  const sb = miterSlotsOf(doc.boards[j.b]!).find((s) => s.id === pair.sb)!;
  return { long: sa.long, width: sa.depth + sb.depth, short: sa.short, material: a.material };
}
