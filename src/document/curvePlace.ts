import type { Board, CurveCut, Dimension } from './types';
import {
  CURVE_EPS, bowCurve, bowFields, cornerCurve, cornerFields, curveAs, defaultBow, defaultCorner, defaultCorners, uvDims,
} from './curves';
import type { BowFields, CornerFields, CurveKindChoice } from './curves';
import { endShoulder, runOf } from './shoulders';

// fu 417: where a shifted Bow or corner sits. Its own module, not `curves.ts`: `shoulders` reaches `cuts`, which imports `curves`, and
// a `curves` -> `shoulders` import made that cycle change what the biscuit modules computed at load (155 tests). `curves.ts` stays a leaf.

/** Where a Bow sits on its part (fu 417), in the person's terms: `edge` the whole edge on a part with no shoulder; `shoulders` the
 *  run between the shoulders (`runOf`); `across` a start-0 Bow whose extent passes a shoulder (it runs past a
 *  tenon: its next edit refits it); `short` a start-0 Bow that passes no shoulder yet is not the whole edge (a resize's); `literal` anything else, a
 *  non-zero start that misses the run. Min-measured, mirrored when the Bow is measured from max. */
type BowPlace = 'edge' | 'shoulders' | 'across' | 'short' | 'literal';
export function bowPlace(f: BowFields, b: Board): BowPlace {
  const L = b[f.along];
  const start = f.start ?? 0;
  const [lo, hi] = f.from === 'max' ? [L - (start + f.span), L - start] : [start, start + f.span];
  const other = uvDims(f.through).find((d) => d !== f.along)!;
  const run = runOf(b, f.along, { dim: other, side: f.side });
  if (run.shouldered && Math.abs(lo - run.lo) <= CURVE_EPS && Math.abs(hi - run.hi) <= CURVE_EPS) return 'shoulders';
  if (f.start === undefined) {
    // Ruling R9: `across` only when the extent really passes a shoulder; a start-0 Bow that stays inside the run is `short`.
    if (run.shouldered && (lo < run.lo - CURVE_EPS || hi > run.hi + CURVE_EPS)) return 'across';
    return Math.abs(f.span - L) <= CURVE_EPS ? 'edge' : 'short';
  }
  return 'literal';
}

/** Where a Rounded corner sits (fu 417): `corner` the stored corner (no start); `shoulder` its offset along `start.dim` is the
 *  shoulder of that stored end (`endShoulder`, on the corner's OTHER edge: the face its arc meets); else `literal`. */
type CornerPlace = 'corner' | 'shoulder' | 'literal';
export function cornerPlace(f: CornerFields, b: Board): CornerPlace {
  if (!f.start) return 'corner';
  const [u] = uvDims(f.through);
  const [other, otherFrom] = f.start.dim === u ? [uvDims(f.through)[1], f.vFrom] : [u, f.uFrom];
  const end = f.start.dim === u ? f.uFrom : f.vFrom;
  const at = end === 'min' ? f.start.at : b[f.start.dim] - f.start.at;
  const s = endShoulder(b, f.start.dim, end, { dim: other, side: otherFrom });
  return s !== null && Math.abs(s - at) <= CURVE_EPS ? 'shoulder' : 'literal';
}

// ── The writers over the run (fu 417, spec D4). They live here, not in `curves.ts`, for the same reason `bowPlace` does: they read
//    `runOf`/`endShoulder`. The shape writers (`bowCurve`, `cornerCurve`) stay in `curves.ts` and take the `start`.

type Draft = Omit<CurveCut, 'id'>;

/** THE Bow writer over the run. A `literal` Bow (judged on `was`, the fields BEFORE the edit; default `f`) is written as `f`
 *  stores it, start and span kept. Anything else is written over `runOf(b, f.along, edge)`, from `f.from ?? 'min'`: on a part
 *  with no shoulder that is the whole edge (today's refit, byte for byte); when the Bow's own extent is already the run (within
 *  `CURVE_EPS`) its stored `start` and `span` are written exactly, so a re-write at the same Rise changes no number (D4). */
export function bowOnRun(f: BowFields, b: Board, was: BowFields = f): Draft {
  if (bowPlace(was, b) === 'literal') return bowCurve(f);
  const L = b[f.along];
  const { start: stored, ...rest } = f;
  const run = runOf(b, f.along, { dim: uvDims(f.through).find((d) => d !== f.along)!, side: f.side });
  if (!run.shouldered) return bowCurve({ ...rest, span: L });
  const s0 = stored ?? 0;
  const [lo, hi] = f.from === 'max' ? [L - (s0 + f.span), L - s0] : [s0, s0 + f.span];
  if (Math.abs(lo - run.lo) <= CURVE_EPS && Math.abs(hi - run.hi) <= CURVE_EPS) return bowCurve(f);
  const start = f.from === 'max' ? L - run.hi : run.lo;
  return bowCurve({ ...rest, span: run.hi - run.lo, ...(start !== 0 ? { start } : {}) });
}

/** `f`'s corner offset along `dim` to the shoulder of that end (`endShoulder`, on the corner's OTHER edge), or none: a part with
 *  no shoulder there, or a corner at the very end, takes no `start`. */
function shoulderStart(f: CornerFields, dim: Dimension, b: Board): CornerFields['start'] {
  const [u, v] = uvDims(f.through);
  const [end, other, otherFrom] = dim === u ? [f.uFrom, v, f.vFrom] : [f.vFrom, u, f.uFrom];
  const s = endShoulder(b, dim, end, { dim: other, side: otherFrom });
  if (s === null) return undefined;
  const at = end === 'min' ? s : b[dim] - s;
  return at > CURVE_EPS ? { dim, at } : undefined;
}
const withStart = (f: CornerFields, b: Board, dim: Dimension): CornerFields => {
  const { start: _drop, ...rest } = f;
  const start = shoulderStart(rest, dim, b);
  return start ? { ...rest, start } : rest;
};

/** The Corner select's writer: a `literal` corner (judged on `was`), or any corner whose flags did not change (a Radius edit, R10),
 *  keeps its `start` as stored; any other lands at the
 *  shoulder of the chosen corner's end on the dimension it was on (`was.start.dim`, else u), or at the corner on a part with no
 *  shoulder there. */
export function cornerOnRun(f: CornerFields, b: Board, was: CornerFields = f): Draft {
  if (cornerPlace(was, b) === 'literal') return cornerCurve(f);
  // Ruling R10: the corner has not moved (a Radius edit): the stored place, exactly, whatever it is (a no-start corner stays so).
  if (f.uFrom === was.uFrom && f.vFrom === was.vFrom && f.through === was.through) return cornerCurve(f);
  return cornerCurve(withStart(f, b, was.start?.dim ?? uvDims(f.through)[0]));
}

/** "Bow" preset over the run (`defaultBow` on a part with no shoulder, byte for byte). */
export function defaultBowOnRun(b: Board): Draft { return bowOnRun(bowFields(defaultBow(b), b)!, b); }
/** "Rounded corner" preset: at the shoulder of the length end when there is one. */
export function defaultCornerOnRun(b: Board): Draft { return cornerCurve(withStart(cornerFields(defaultCorner(b))!, b, 'length')); }
/** "Rounded corners": all four, each at the shoulder of its own length end. */
export function defaultCornersOnRun(b: Board): Draft[] {
  return defaultCorners(b).map((c) => cornerCurve(withStart(cornerFields(c)!, b, uvDims(c.through)[0])));
}

/** `curveAs` with the Bow and corner it writes placed on the run (D4: a kind change from an Arch on a tenoned rail lands
 *  between the shoulders). Every other result, and the same-kind `c`, is `curveAs`'s own. */
export function curveAsOnRun(kind: CurveKindChoice, c: Draft, b: Board): Draft | null {
  const next = curveAs(kind, c, b);
  if (!next || next === c) return next;
  if (kind === 'bow') return bowOnRun(bowFields(next, b)!, b);
  if (kind === 'corner') return cornerCurve(withStart(cornerFields(next)!, b, uvDims(next.through)[0]));
  return next;
}
