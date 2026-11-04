import type { Board, CutFrom, FlatDocument } from './types';
import type { V3 } from './angleCuts';
import { miterFields } from './angleCuts';
import { keyEdge } from './miterKeys';
import { slotMiter } from './miterSlots';
import { clampRange, cornerCandidates, type CornerSide, type CornerWords } from './splines';
import { toWorld } from './snapPoints';
import { TOUCH } from './checkTolerances';
import {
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
