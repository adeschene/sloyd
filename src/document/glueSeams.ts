import type { Board, BandType, Dimension } from './types';
import type { V3 } from './angleCuts';
import type { Point, Segment } from './cuts';
import { DIMENSION_ORDER } from './geometry';
import { glueUpStrips } from './glueStrips';
import { bandSideThicknesses } from './banding';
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

/** The dimension the seams lie across (each seam is a plane `across = u`): the part's width, or its length on a width-grain part. */
export function seamAcross(part: Board): Dimension {
  return part.grain === 'width' ? 'length' : 'width';
}

const EMPTY: readonly Segment[] = Object.freeze([]);
const CACHE = new Map<string, readonly Segment[]>();
const CACHE_MAX = 64;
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
