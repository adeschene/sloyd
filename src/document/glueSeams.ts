import type { Board, BandType, Dimension } from './types';
import type { V3 } from './angleCuts';
import type { Point, Segment } from './cuts';
import { DIMENSION_ORDER } from './geometry';
import { glueUpStrips } from './glueStrips';
import { bandSideThicknesses, glueLines, type GlueLine } from './banding';
import { sliceGeometryKey, sliceOutline } from './section';

/**
 * THE glue seams (glue seams spec §5, fu 562): a stored glue-up's N − 1 seams, part-local, as `[Point, Point]` segments (the
 * form `banding.ts`' `glueLines` returns). Each seam is the plane across the grain between two equal strips of the CORE (inv 54:
 * a band is never glued into the strips), sliced through the part's own bodies by the section cut's slicer, so a seam meets
 * the surface exactly where the wood is: it stops at a hole's rim and runs down its wall, ends at an angle cut or a curve,
 * and is clipped to the core along the grain so it never runs onto an end band. Empty where `glueUpStrips` is null (no
 * glue-up, end grain, a sheet good). Seams are NOT edges (inv 16): never part of `partGeometry().edges`.
 *
 * Cached by geometry, N and the core (never the position, so a move reuses it); frozen, so never mutated.
 */
export function glueSeams(part: Board, bandTypes: readonly BandType[]): readonly Segment[] {
  const n = glueUpStrips(part);
  if (n === null) return EMPTY;
  const across = seamAcross(part);
  const along: Dimension = across === 'width' ? 'length' : 'width';
  // BAND_SIDES order: width min, width max, length min, length max.
  const t = bandSideThicknesses(part, bandTypes);
  const sideT = (d: Dimension): [number, number] => (d === 'width' ? [t[0]!, t[1]!] : [t[2]!, t[3]!]);
  const [a0, a1] = sideT(across);
  const [b0, b1] = sideT(along);
  const c0 = a0, c1 = part[across] - a1;
  const g0 = b0, g1 = part[along] - b1;
  // `across` is in the key: a square part's geometry key does not tell its grain (final review I1).
  const key = `${sliceGeometryKey(part)}|${n}|${across}|${c0},${c1},${g0},${g1}`;
  const hit = CACHE.get(key);
  if (hit) { CACHE.delete(key); CACHE.set(key, hit); return hit; }
  const li = DIMENSION_ORDER.indexOf(across);
  const gi = DIMENSION_ORDER.indexOf(along);
  const out: Segment[] = [];
  for (let k = 1; k < n; k += 1) {
    const u = c0 + (k * (c1 - c0)) / n;
    for (const [p, q] of sliceOutline(part, li, u)) {
      const clipped = clipAlong(p, q, gi, g0, g1);
      if (clipped) out.push([toPoint(clipped[0]), toPoint(clipped[1])]);
    }
  }
  const frozen = Object.freeze(out.map((s) => Object.freeze(s) as Segment));
  CACHE.set(key, frozen);
  if (CACHE.size > CACHE_MAX) CACHE.delete(CACHE.keys().next().value!);
  return frozen;
}

/**
 * THE drawn glue lines of a part's solid bands (fu 1098 (b), banded notch spec §2.2; inv 16: a line sits only on wood).
 * `glueLines` (`banding.ts`) stays the DECISION: which sides, where each run stops (give-way, shortened ends), the mitres.
 * Each RUN line pair (thickness 0 and the part's thickness) is drawn as the band/core seam plane sliced through the part's
 * own bodies (`sliceOutline`, as `glueSeams`), kept to the decided run: so it stops at a notch's or a hole's rim and runs
 * down its walls and over a floor, and never crosses air. A wall at either run end (the end face, a shortened end's cut)
 * is not drawn, as before. Mitre lines are drawn as decided. An unbroken run draws exactly the decided two lines (ends,
 * order). Cached by geometry and the decision; frozen.
 */
export function bandGlueLines(part: Board, bandTypes: readonly BandType[]): readonly GlueLine[] {
  const decided = glueLines(part, bandTypes);
  if (decided.length === 0) return decided;
  const key = `${sliceGeometryKey(part)}|${JSON.stringify(decided)}`;
  const hit = GLUE_CACHE.get(key);
  if (hit) { GLUE_CACHE.delete(key); GLUE_CACHE.set(key, hit); return hit; }
  const out: GlueLine[] = [];
  const isRun = (g: GlueLine) => g.a[g.side.across] === g.b[g.side.across];
  for (let k = 0; k < decided.length; k += 1) {
    const g = decided[k]!;
    if (!isRun(g)) { out.push(g); continue; }
    // A run's two lines come as a pair (thickness 0, then the part's thickness): slice once for both.
    const pair = decided[k + 1];
    const both = pair !== undefined && isRun(pair) && pair.side === g.side && pair.a.thickness !== g.a.thickness;
    const sliced = sliceRun(part, g);
    if (sliced === null) { out.push(g); if (both) out.push(pair!); }
    else out.push(...sliced);
    if (both) k += 1;
  }
  const frozen = Object.freeze(out.map((g) => Object.freeze(g)));
  GLUE_CACHE.set(key, frozen);
  if (GLUE_CACHE.size > CACHE_MAX) GLUE_CACHE.delete(GLUE_CACHE.keys().next().value!);
  return frozen;
}

/** One decided run's drawn lines: the seam plane's outline within the run, faces first (thickness 0, then the part's),
 *  then walls and floors by place; null when the plane misses the part (a zero-thickness seam). */
function sliceRun(part: Board, g: GlueLine): GlueLine[] | null {
  const across = g.side.across;
  const r: Dimension = across === 'width' ? 'length' : 'width';
  const li = DIMENSION_ORDER.indexOf(across), ri = DIMENSION_ORDER.indexOf(r), ti = DIMENSION_ORDER.indexOf('thickness');
  const u = g.a[across], lo = Math.min(g.a[r], g.b[r]), hi = Math.max(g.a[r], g.b[r]);
  const outline = sliceOutline(part, li, u);
  if (outline.length === 0) return null;
  const snap = (v: number, to: readonly number[]) => to.find((w) => Math.abs(v - w) <= SNAP_EPS) ?? v;
  const fix = (p: V3): V3 => {
    const q: V3 = [p[0], p[1], p[2]];
    q[li] = u;
    q[ri] = snap(q[ri]!, [lo, hi]);
    q[ti] = snap(q[ti]!, [0, part.thickness]);
    return q;
  };
  const segs: [V3, V3][] = [];
  for (const [p0, q0] of outline) {
    const c = clipAlong(p0, q0, ri, lo, hi);
    if (!c) continue;
    let [p, q] = [fix(c[0]), fix(c[1])];
    const flatR = Math.abs(p[ri]! - q[ri]!) <= SNAP_EPS;
    if (flatR && (p[ri] === lo || p[ri] === hi)) continue;                     // a wall at a run end: never drawn
    if (p[ri]! > q[ri]! || (flatR && p[ti]! > q[ti]!)) [p, q] = [q, p];       // along the run, or up a wall
    segs.push([p, q]);
  }
  // Faces first (thickness 0, then the part's), then walls and floors by place. `sliceOutline` returns its outline merged
  // (`unionOutline`), so a face line is never split where bodies meet.
  const flat = (x: [V3, V3]) => Math.abs(x[0][ti]! - x[1][ti]!) <= SNAP_EPS;
  segs.sort((x, y) => (flat(x) === flat(y) ? 0 : flat(x) ? -1 : 1) || x[0][ti]! - y[0][ti]! || x[0][ri]! - y[0][ri]! || x[1][ti]! - y[1][ti]!);
  return segs.map(([p, q]) => ({ side: g.side, type: g.type, a: toPoint(p), b: toPoint(q) }));
}

/** The dimension the seams lie across (each seam is a plane `across = u`): the part's width, or its length on a width-grain part. */
export function seamAcross(part: Board): Dimension {
  return part.grain === 'width' ? 'length' : 'width';
}

const EMPTY: readonly Segment[] = Object.freeze([]);
const CACHE = new Map<string, readonly Segment[]>();
const CACHE_MAX = 64;
const GLUE_CACHE = new Map<string, readonly GlueLine[]>();
/** Within it a coordinate the slicer computed is the decided one (an end, a face): far below anything drawn. */
const SNAP_EPS = 1e-7;
const CLIP_EPS = 1e-9;

const toPoint = (p: V3): Point => ({ length: p[0], width: p[1], thickness: p[2] });

/** The part of p→q with coordinate `i` in [lo, hi], or null when none (or only a point) of it is. */
function clipAlong(p: V3, q: V3, i: number, lo: number, hi: number): [V3, V3] | null {
  const a = p[i]!, b = q[i]!;
  let t0 = 0, t1 = 1;
  if (Math.abs(b - a) < CLIP_EPS) {
    if (a < lo - CLIP_EPS || a > hi + CLIP_EPS) return null;
  } else {
    const ta = (lo - a) / (b - a), tb = (hi - a) / (b - a);
    t0 = Math.max(0, Math.min(ta, tb));
    t1 = Math.min(1, Math.max(ta, tb));
    if (t1 - t0 < CLIP_EPS) return null;
  }
  const at = (s: number): V3 => [p[0] + s * (q[0] - p[0]), p[1] + s * (q[1] - p[1]), p[2] + s * (q[2] - p[2])];
  return t0 === 0 && t1 === 1 ? [p, q] : [at(t0), at(t1)];
}
