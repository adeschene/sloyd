import type { Board, FlatDocument, HoleRow } from './types';
import type { V3 } from './angleCuts';
import { holeInstances } from './holes';
import { cutMouthT } from './holeFaults';
import { boreAlongAxis, boreEnds } from './legSockets';
import { toWorld } from './snapPoints';
import { partBounds } from './worldBounds';
import { TOUCH } from './checkTolerances';
import { camRowIds } from './camBolt';
import { dot, sub } from './vec';
import { EPS } from './tolerance';

/**
 * The DOWEL JOINT (aprons spec §5.1; invs 38, 39): THE recogniser, in the WORLD (`worldParts` entries, so the two parts may
 * sit in different assemblies or under mirrors). Nothing is stored: a joint is read off two parts' hole rows every time.
 *
 * The SECOND exception to "holes are ignored by every check" (inv 38; the first is the seated round tenon, `tenonJoints`):
 * a part's bodies stay hole-free (inv 50), so a bore still never decides an overlap, a contact, the footprint or the weight
 * — except that two or more dowel pairs between the same two parts make a JOINT, which holds and grounds either part
 * toward the floor (inv 39 (d), beside the tenon's entry in `partners`). Nothing else about a hole reaches the checks.
 *
 * Comparisons at 1e-9 (the axis and the diameter, `boreAlongAxis`'s own tolerance) and at `TOUCH` (where the two mouths
 * meet: the checks' own contact tolerance; never a looser one).
 */

export interface DowelJoint {
  /** Board indices into `doc.boards`, `a < b`. */
  a: number;
  b: number;
  /** The dowel pairs, in `a`'s row order: `rowA` on `a`, `rowB` on `b`. At least two from `dowelJoints`; one or more from
   *  `dowelPairings`. */
  pairs: { rowA: string; rowB: string }[];
}

const unit = (p: readonly number[]): V3 => { const n = Math.hypot(p[0]!, p[1]!, p[2]!); return [p[0]! / n, p[1]! / n, p[2]! / n]; };

/** A row that may take part in a dowel pair at all, read off the stored row alone: a single blind headless bore that is
 *  not a recognised cam pair's cam or bolt (as `seatedIn` excludes them, inv 58). A through row takes no part (spec §5.1,
 *  builder's call: a dowel pair is blind on both sides). */
export const dowelRow = (b: Board, r: HoleRow): boolean =>
  // A reamed row (fu 449, tapered sockets spec §6) is a tenon's socket, never a dowel's: no pair, no apron dowel, no count.
  r.count === 1 && r.depth !== 'through' && r.head === undefined && r.taper === undefined && !camRowIds(b).has(r.id);

/** The bore's world MOUTH centre — on the cut plane for a bore entering through an end cut's face (`cutMouthT`, aprons spec
 *  §3.4), else on the stock face — and its world bit (unit, into the part). */
export function dowelMouth(b: Board, r: HoleRow): { m: V3; u: V3 } {
  const h = holeInstances(b, r)[0]!;
  const t = cutMouthT(b, h);
  const c = h.centre;
  const local = [c[0] + t * h.bit[0], c[1] + t * h.bit[1], c[2] + t * h.bit[2]];
  const [stock, far] = boreEnds(b, r);
  return { m: toWorld(b, { length: local[0]!, width: local[1]!, thickness: local[2]! }), u: unit(sub(far, stock)) };
}

/**
 * Whether bore `ra` of world part `a` and bore `rb` of world part `b` are a DOWEL PAIR (spec §5.1), all in the world:
 * 1. two different parts; both rows single, blind, headless and in no cam pair (`dowelRow`);
 * 2. the same diameter, to 1e-9;
 * 3. coaxial: `rb` lies along the line through `ra`'s mouth along its bit (`boreAlongAxis`, THE ONE coaxial test, inv 50);
 * 4. facing each other: their world bits opposite (3 makes them parallel to 1e-9, so the sign of their dot decides);
 * 5. the mouths meet: the two mouth centres, each at its `cutMouthT`, within `TOUCH`.
 */
export function isDowelPair(a: Board, ra: HoleRow, b: Board, rb: HoleRow): boolean {
  if (a === b || a.id === b.id || !dowelRow(a, ra) || !dowelRow(b, rb)) return false;
  if (Math.abs(ra.diameter - rb.diameter) > EPS) return false;
  const pa = dowelMouth(a, ra);
  if (!boreAlongAxis(b, rb, { p: pa.m, u: pa.u })) return false;
  const pb = dowelMouth(b, rb);
  if (!(dot(pa.u, pb.u) < 0)) return false;
  return Math.hypot(...sub(pa.m, pb.m)) <= TOUCH;
}

/** Every dowel JOINT in `doc` (spec §5.1): `dowelPairings` with TWO OR MORE pairs (one dowel is a pivot, not a joint). */
export const dowelJoints = (doc: FlatDocument): DowelJoint[] => dowelPairings(doc).filter((j) => j.pairs.length >= 2);

/**
 * Every DOWELLING in `doc` (fu 677, fu 678): each pair of parts (in world order, `a < b`) joined by ONE OR MORE dowel pairs — what
 * Hardware counts (one dowel per pair) and the Plans key names; `dowelJoints` is it filtered to joints. Rows are matched in world order — `a`'s rows in row order, each against the later
 * parts' rows in world and row order — and each row is used in at most ONE pair, the first match (as `tenonJoints`: first
 * match wins). A row claimed by a pair of parts that ends with a single pair stays claimed: it is still that pair's dowel,
 * not another part's. Only parts whose bounds come within `TOUCH` (`partBounds`, the lean included) are compared, and a part
 * with no candidate row (`dowelRow`) is skipped before any geometry. Empty for a document with no dowel pair.
 */
export function dowelPairings(doc: FlatDocument): DowelJoint[] {
  const boards = doc.boards;
  const rows = boards.map((b) => b.holes.filter((r) => dowelRow(b, r)));
  const bounds = boards.map((b, k) => (rows[k]!.length > 0 ? partBounds(b) : null));
  const near = (i: number, j: number) => {
    const p = bounds[i]!;
    const q = bounds[j]!;
    return [0, 1, 2].every((k) => p.min[k]! <= q.max[k]! + TOUCH && q.min[k]! <= p.max[k]! + TOUCH);
  };
  const used = boards.map(() => new Set<string>());
  const out: DowelJoint[] = [];
  for (let i = 0; i < boards.length; i += 1) {
    if (!bounds[i]) continue;
    for (let j = i + 1; j < boards.length; j += 1) {
      if (!bounds[j] || !near(i, j)) continue;
      const pairs: DowelJoint['pairs'] = [];
      for (const ra of rows[i]!) {
        if (used[i]!.has(ra.id)) continue;
        const rb = rows[j]!.find((r) => !used[j]!.has(r.id) && isDowelPair(boards[i]!, ra, boards[j]!, r));
        if (!rb) continue;
        used[i]!.add(ra.id);
        used[j]!.add(rb.id);
        pairs.push({ rowA: ra.id, rowB: rb.id });
      }
      if (pairs.length >= 1) out.push({ a: i, b: j, pairs });
    }
  }
  return out;
}
