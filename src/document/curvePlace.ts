import type { Board } from './types';
import { CURVE_EPS, uvDims, type BowFields, type CornerFields } from './curves';
import { endShoulder, runOf } from './shoulders';

// fu 417: where a shifted Bow or corner sits. Its own module, not `curves.ts`: `shoulders` reaches `cuts`, which imports `curves`, and
// a `curves` -> `shoulders` import made that cycle change what the biscuit modules computed at load (155 tests). `curves.ts` stays a leaf.

/** Where a Bow sits on its part (fu 417), in the person's terms: `edge` the whole edge on a part with no shoulder; `shoulders` the
 *  run between the shoulders (`runOf`); `across` a start-0 Bow on a part with a shoulder that is not the run (it runs past a
 *  tenon: its next edit refits it); `short` a start-0 Bow short of a shoulder-free edge (a resize's); `literal` anything else, a
 *  non-zero start that misses the run. Min-measured, mirrored when the Bow is measured from max. */
export type BowPlace = 'edge' | 'shoulders' | 'across' | 'short' | 'literal';
export function bowPlace(f: BowFields, b: Board): BowPlace {
  const L = b[f.along];
  const start = f.start ?? 0;
  const [lo, hi] = f.from === 'max' ? [L - (start + f.span), L - start] : [start, start + f.span];
  const other = uvDims(f.through).find((d) => d !== f.along)!;
  const run = runOf(b, f.along, { dim: other, side: f.side });
  if (run.shouldered && Math.abs(lo - run.lo) <= CURVE_EPS && Math.abs(hi - run.hi) <= CURVE_EPS) return 'shoulders';
  if (f.start === undefined) {
    if (run.shouldered) return 'across';
    return f.span === L ? 'edge' : 'short';
  }
  return 'literal';
}

/** Where a Rounded corner sits (fu 417): `corner` the stored corner (no start); `shoulder` its offset along `start.dim` is the
 *  shoulder of that stored end (`endShoulder`, on the corner's OTHER edge: the face its arc meets); else `literal`. */
export type CornerPlace = 'corner' | 'shoulder' | 'literal';
export function cornerPlace(f: CornerFields, b: Board): CornerPlace {
  if (!f.start) return 'corner';
  const [u] = uvDims(f.through);
  const [other, otherFrom] = f.start.dim === u ? [uvDims(f.through)[1], f.vFrom] : [u, f.uFrom];
  const end = f.start.dim === u ? f.uFrom : f.vFrom;
  const at = end === 'min' ? f.start.at : b[f.start.dim] - f.start.at;
  const s = endShoulder(b, f.start.dim, end, { dim: other, side: otherFrom });
  return s !== null && Math.abs(s - at) <= CURVE_EPS ? 'shoulder' : 'literal';
}
