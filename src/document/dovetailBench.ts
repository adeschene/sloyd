import type { Board, Dovetail } from './types';
import { builtDovetails } from './dovetails';
import { proudEnds } from './proud';
import { dovetailLayout, dovetailSpan } from './dovetailModel';
import { BENCH_BOTH_ENDS, BENCH_INSIDE_FACE, BENCH_OUTSIDE_FACE, benchBaseline, benchEnd, benchLap, benchStations, slopeText } from './dovetailText';
import { formatLengthBare, type Units } from '../units/length';

/**
 * The bench drawings (dovetails spec §5.2, the user's rulings: BOTH figures, side by side, on the cut list sheet beside the
 * TAIL part's diagrams): what you lay out from, one pair per distinct tails layout on a part.
 *
 * Coordinates are board-local INCHES: `x` along the part's joint line J from J's min, `y` inward — figure A from the END
 * face (0) into the part, figure B from the pin part's OUTSIDE face (0) to its inside face. Every string a person reads is
 * assembled HERE (inv 19: the measured string and the drawn string are one string); `DovetailBench.tsx` only measures and
 * places them. Lengths are a drawing's, `formatLengthBare` (inv 52: bare mm in metric, the sheet carries `Dimensions in mm`;
 * imperial is `formatLength`'s string exactly, so the chain reads as the cut-list line does).
 *
 * Only a FAULT-FREE tails dovetail is drawn (`builtDovetails`): a faulted one builds nothing, and its cut-list line (kept)
 * is the record. The chain's numbers are the stored layout's `p` and `Te`, display-rounded (inv 18); the overall `H` is
 * printed so the chain's sum can be checked.
 */

/** What a label says about the drawing, so the component knows where it goes (an addition to the brief's interface). */
export type BenchLabelKind = 'baseline' | 'overall' | 'slope' | 'ends' | 'outside' | 'inside' | 'lap';

export interface BenchFigure {
  /** The drawn region, inches: `H` along J, and the depth shown. */
  width: number;
  height: number;
  outline: [number, number][];
  /** The waste, one convex polygon per socket. */
  waste: [number, number][][];
  /** The dimension chain `p, Te, p, …, Te, p`: each mark at the middle of its span, on `y = 0`. */
  chain: { at: [number, number]; text: string }[];
  /** Every other label, anchored at the point it describes. */
  labels: { at: [number, number]; text: string; kind: BenchLabelKind }[];
  /** The chain's tick positions along J (the layout's `bounds`, computed directly). */
  bounds: number[];
  /** Figure A only: the dashed baseline's depth from the end face. */
  baseline?: number;
  /** Figure B of a HALF-BLIND bench only (half-blind spec §5.2): the lap, the band `[0, lap]` from the outside face that
   *  the sockets stop at. Absent — never `undefined` — on figure A and on a through figure B. */
  lap?: number;
}

/** `stations` (fu 515): the stations line under figure A, `benchStations`' text — every tick's distance from the BOARD's J-min
 *  edge, each `span[0] + bound` formatted once (an uneven end's plain wood at J's min, `plainMin`, puts the joint's start first;
 *  the figure itself is drawn from the span's start). */
export interface DovetailBench { key: string; ends: 'one' | 'both'; tail: BenchFigure; pin: BenchFigure; stations: string }

/** A tails dovetail's layout identity on its part: everything that shapes the drawing, exact (inv 18), ids ignored. `dim`
 *  is in it (it decides H), `end` is not (two equal ends are one drawing). A half-blind end's `lap` is in it (half-blind
 *  spec §5.2's builder check: else a through and a half-blind end of one depth would merge into one `both ends` bench); a
 *  through end adds nothing. A lipped end's `lip` is in it too (lipped fronts spec §5, Task 6): a lipped and a
 *  half-blind end of one depth and lap are two drawings. The height is the ONE J span's length (`benchHeight`). An uneven
 *  end's plain margins are in it too, each only when present (uneven corners spec §5.2): an uneven end never merges with an
 *  even one, nor with one whose plain wood lies on the other edge, into `both ends`; an even end's key is as before. */
const layoutKey = (b: Board, d: Dovetail) =>
  [d.dim, benchHeight(b, d), d.count, d.slope, d.pin, d.depth, ...(d.lap === undefined ? [] : [`lap=${d.lap}`]), ...(d.lip === undefined ? [] : [`lip=${d.lip}`]),
    ...(d.plainMin === undefined ? [] : [`plainMin=${d.plainMin}`]), ...(d.plainMax === undefined ? [] : [`plainMax=${d.plainMax}`])].map(String).join('|');

/** A figure's height `H`: the ONE J span's length (`dovetailSpan`, lipped fronts spec §3.5) — `b[J]` exactly on a part without
 *  J lips. The figure's bounds stay figure-local (from 0), never offset by the span's start. */
const benchHeight = (b: Board, d: Dovetail): number => {
  const [j0, j1] = dovetailSpan(b, d);
  return j1 - j0;
};

/** The stations line (fu 515): the bounds but the figure's 0, each offset by the span's start and formatted ONCE; a span
 *  starting past the board's edge (`plainMin`) lists its start first. */
function stationsOf(b: Board, d: Dovetail, units: Units): string {
  const [j0] = dovetailSpan(b, d);
  const { bounds } = dovetailLayout(benchHeight(b, d), d.count, d.slope, d.pin);
  const marks = [...(j0 > 0 ? [j0] : []), ...bounds.slice(1).map((x) => j0 + x)];
  return benchStations(marks.map((x) => formatLengthBare(x, units)));
}

function figures(b: Board, d: Dovetail, ends: 'one' | 'both', units: Units): Pick<DovetailBench, 'tail' | 'pin'> {
  const f = (n: number) => formatLengthBare(n, units);
  const H = benchHeight(b, d);
  const { N, Te, p, bounds } = dovetailLayout(H, d.count, d.slope, d.pin);
  const X = d.depth;
  const run = X / d.slope;
  const chain = bounds.slice(1).map((hi, i) => ({
    at: [(bounds[i]! + hi) / 2, 0] as [number, number],
    text: f(i % 2 === 0 ? p : Te),
  }));
  const box = (h: number): [number, number][] => [[0, 0], [H, 0], [H, h], [0, h]];

  // A: the pin sockets between the tails (N + 1, the half pins included). Each edge moves AWAY from its socket's tail side
  // by `run` at the baseline — a tail narrows toward the baseline — except a half pin's board edge, which stays square.
  const tailWaste = Array.from({ length: N + 1 }, (_, i): [number, number][] => {
    const L = bounds[2 * i]!;
    const R = bounds[2 * i + 1]!;
    return [[L, 0], [R, 0], [i === N ? H : R + run, X], [i === 0 ? 0 : L - run, X]];
  });
  // B: the tail sockets (N), full `Te` at the outside face, narrowing by `run` each side at the inside face. Half-blind
  // (half-blind spec §5.2): the pin board is `tP = depth + lap` thick, the band `[0, lap]` stays, and the sockets run from
  // the lap plane (full `Te`, where the tails' ends land) to the inside face, narrowing by `(tP − lap) / s` = `run`.
  const lap = d.lap;
  const y0 = lap ?? 0;
  const tP = X + y0;
  const pinWaste = Array.from({ length: N }, (_, k): [number, number][] => {
    const L = bounds[2 * k + 1]!;
    const R = bounds[2 * k + 2]!;
    return [[L, y0], [R, y0], [R - run, tP], [L + run, tP]];
  });

  const tail: BenchFigure = {
    width: H, height: 2 * X, outline: box(2 * X), waste: tailWaste, chain, bounds, baseline: X,
    labels: [
      { kind: 'baseline', at: [H, X], text: benchBaseline(f(X)) },
      { kind: 'overall', at: [H / 2, 2 * X], text: f(H) },
      { kind: 'slope', at: [0, 2 * X], text: slopeText(d.slope) },
      { kind: 'ends', at: [0, 2 * X], text: ends === 'both' ? BENCH_BOTH_ENDS : benchEnd(d.dim, d.end) },
    ],
  };
  // The chain runs along the outside face, or a half-blind board's lap plane (where the pins' narrow ends are).
  const pin: BenchFigure = {
    width: H, height: tP, outline: box(tP), waste: pinWaste, chain: chain.map((c) => ({ ...c, at: [c.at[0], y0] })), bounds,
    labels: [
      { kind: 'outside', at: [0, 0], text: BENCH_OUTSIDE_FACE },
      { kind: 'inside', at: [0, tP], text: BENCH_INSIDE_FACE },
      // Fix round 1 (the controller's ruling): the overall H on figure B too, drawn when the chain is labelled once per value
      // (the component's single-value mode), so the chain's sum can be checked on either figure.
      { kind: 'overall', at: [H / 2, tP], text: f(H) },
      ...(lap === undefined ? [] : [{ kind: 'lap' as const, at: [0, lap] as [number, number], text: benchLap(f(lap)) }]),
    ],
    ...(lap === undefined ? {} : { lap }),
  };
  return { tail, pin };
}

/**
 * The part's bench drawings: one per distinct fault-free TAILS layout, in canonical dovetail order (length min, length max,
 * width min, width max); two equal ends are ONE bench, `ends: 'both'`. A part with no built tails dovetail has none.
 */
export function dovetailBenches(b: Board, units: Units, proud = 0): DovetailBench[] {
  const groups = new Map<string, Dovetail[]>();
  // A proud end (inv 72): the bench is the marking-out, gauged from the CUT end, so its baseline is the depth to cut (the joint
  // line's number); the layout along the joint is unchanged. At 0 every dovetail is the built one.
  const ends = proud > 0 ? proudEnds(b) : [];
  for (const built of builtDovetails(b)) {
    const d = ends.some((e) => e.dim === built.dim && e.end === built.end) ? { ...built, depth: built.depth + proud } : built;
    if (d.role !== 'tails') continue;
    const k = layoutKey(b, d);
    const g = groups.get(k);
    if (g) g.push(d); else groups.set(k, [d]);
  }
  return [...groups.values()].map((g) => {
    const d = g[0]!;
    const ends = g.length > 1 ? 'both' : 'one';
    return { key: `bench:${d.dim}:${d.end}`, ends, ...figures(b, d, ends, units), stations: stationsOf(b, d, units) };
  });
}
