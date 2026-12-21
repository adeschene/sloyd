/**
 * THE place a SWEPT profile becomes geometry (profile runs spec §4.2, Q3; chunk b1): the kept-wood construction the b1 probe
 * proved. Nothing else derives a swept profile's wood; `boardBodies` intersects the part's curve-free cells with the pieces
 * built here (bodies stay CONVEX, invariant 48), then applies a2's run-out at each station end (B1).
 *
 * The construction, in PLAN coordinates (skeleton.ts: plan-CCW, wood on the left, for either face):
 * - the path's truncated straight skeleton to the profile's reach (edge events: a swallowed chord collapses and its
 *   neighbours rejoin), each face clipped at a station end's plane across the path (B1);
 * - BAND pieces: each skeleton face (its convex pieces) × each convex piece of the profile's KEPT (s, t) section, s measured
 *   in from the face's own chord line, t in from the profile's broad face;
 * - REST pieces: the convex pieces of the outline minus the band (a loop: the wavefront; an open path: the outline from the
 *   path's end round to its start, then the wavefront back, spikes removed where a through end's ray runs along the end
 *   face), full thickness.
 * Band and rest pieces tile the outline × the thickness, so a body inside one keeps its object and a body outside the
 * outline (in a through-thickness curve's waste, which is never applied again: Q3) meets none and is dropped.
 *
 * TAG CONTRACT (Q5; Tasks 5–7 read these, `BodyFace`):
 * - a VERTICAL piece plane lying on an outline chord of a through-thickness curve carries `{ curve: <that curve's id> }` —
 *   a band face's own chord edge, an end-ray edge along an end face, the section's s = 0 edge, a rest piece's outline edge —
 *   so chunk 1's radial normals and smooth lines below the profile are unchanged;
 * - a SECTION plane on a section-outline edge off the part's faces carries `{ profileEdge: profileEdgeName(<profile id>, a,
 *   b), sweep: <path segment> }`: [a, b] the collinear run of `profileSection(...).pts` edges (the same index space as the
 *   profile's run-out faces), `sweep` the index of the path chord whose band it is in `profilePath`'s own order (the face's
 *   frame: for face min, plan chord i is path chord n − 1 − i; `PlanChain.index`);
 * - every other plane (a bisector, the wavefront, a station plane, a diagonal between pieces, the section's broad-face and
 *   far edges) carries nothing: it is a seam between pieces, or a face the body already has.
 * `keptSection`'s `onArc` flags say which section edges are arc chords (bodyMesh's normals, Task 5); no face carries it.
 *
 * Memoised per (view object, profile id) and deep-frozen: never mutate a result.
 */
import { convexPieces, distToSegment, inPolygonClosed, twiceArea, type P2, type ViewCurve } from './curves';
import { builtPath, faceOutline, profilePath, type OutlineChord } from './profilePath';
import { profileAsCurve, stopRamp, viewProfileFaults } from './profiles';
import { BEARING, inRamp, outlineRun, profileSection, sectionArcs, sectionFrame, type StopFrame, type StopRamp } from './runout';
import type { Hole } from './holes';
import { profileEdgeOf, sectionEdgeNamer } from './sectionEdges';
import { leftNormal, pathSkeleton, planChain, tidy, type PlanChain, type Skeleton, type StationClip } from './skeleton';
import type { Board, Dimension, ProfileCut, ProfileSide, Region } from './types';
import { DIMENSION_ORDER } from './geometry';
import { EPS } from './tolerance';

export { pathSkeleton } from './skeleton';

type V3 = [number, number, number];
/** A piece plane's cap tag (a subset of `BodyFace`'s; bodies.ts copies it onto the cap). */
export type BodyFaceTag = { curve?: string; profileEdge?: string; sweep?: number; overlap?: true };
type SweepBoard = Pick<Board, Dimension | 'curves'> & { profiles?: readonly ProfileCut[] };

/** One convex piece: board-local half-spaces (kept where n·x + d >= 0), each plane's cap tag, the plan bounding box
 *  [u0, v0, u1, v1], and whether it is a band piece (they are applied first). */
export interface SweptPiece {
  planes: { n: V3; d: number }[]; tags: BodyFaceTag[]; bb: [number, number, number, number]; band: boolean;
  /** Band pieces of one skeleton face share their first `prefix` planes (its prism): `group` numbers that face, so a body
   *  is clipped by the prism ONCE before each section piece (Task 5, lever 1; the same planes in the same order). */
  group?: number; prefix?: number;
}


/** The profile on one straight side (width min, End to end): the curve whose section is the profile's (s, t) section. */
export function oneSideCurve(p: ProfileCut, side: ProfileSide = { across: 'width', from: 'min' }): ViewCurve {
  return profileAsCurve({ ...p, run: { start: { side, through: 'min' }, end: { side: { ...side }, through: 'max' } } });
}

/**
 * The profile's KEPT (s, t) section (the probe's `section`): s in from the edge, t in from the profile's broad face, from
 * `profileSection` of its straight one-side curve. The waste runs from the corner out along t = 0 to the reach, round the
 * profile, and back up s = 0 from its depth (normalised to that order: an asymmetric kind with facing 'edge' is stored the
 * other way round); the kept outline is `[big, 0], …waste[1..], [0, T], [big, T]` (big = reach + 1/2), cut into convex
 * pieces. Per piece edge: `onArc` (an arc chord of the profile) and `edge`, its `profileEdgeName` run in `profileSection`'s
 * own `pts` index space (null on the part's faces, the far edge, or a diagonal).
 */
export function keptSection(view: Pick<Board, Dimension>, p: ProfileCut): { pieces: { pts: P2[]; onArc: boolean[]; edge: (string | null)[] }[]; reach: number; depth: number } {
  const c = oneSideCurve(p);
  const sec = profileSection(view, c);
  const T = view.thickness;
  const m = sec.pts.length;
  if (sec.pts[0]![0] !== 0 || sec.pts[0]![1] !== 0) throw new Error('keptSection: the section does not start at the corner');
  // The waste as [corner, (reach, 0), …, (0, depth)] with per-edge arc flags (edge i: w[i] → w[i + 1]).
  let w: P2[] = sec.pts.slice();
  let arc: boolean[] = sec.arc.slice();
  if (!(sec.pts[1]![1] === 0 && sec.pts[1]![0] > 0)) {
    w = [sec.pts[0]!, ...sec.pts.slice(1).reverse()];
    // Reversed edge i (w[i] → w[i+1]) is original edge (m − 1 − i) for i >= 1, and edge 0 is the old closing edge m − 1.
    arc = w.map((_, i) => sec.arc[(m - 1 - i + m) % m]!);
  }
  const reach = Math.max(...w.map((q) => q[0]));
  const depth = Math.max(...w.map((q) => q[1]));
  const big = reach + 0.5;
  const kept: P2[] = [[big, 0], ...w.slice(1), [0, T], [big, T]];
  const flags: boolean[] = [false, ...arc.slice(1, m - 1), false, false, false];
  const name = sectionEdgeNamer(sec.pts, p.id);
  const pieces = convexPieces(kept, flags).map((pc) => ({
    pts: pc.pts,
    onArc: pc.onArc,
    edge: pc.pts.map((a, i) => name(outlineRun(sec.pts, a, pc.pts[(i + 1) % pc.pts.length]!))),
  }));
  return { pieces, reach, depth };
}

/**
 * Inches past the reach the BAND runs when the section has a WALL there (a bead's quirk: the waste's first edge runs from
 * (reach, 0) straight down): the wall is then a section face inside the band, tagged as every other (its facets join, its
 * shading is the swept surface's — Task 6 fix round 1), never a face of the rest's wavefront, which is part wall and part seam.
 * Past the reach the section is whole stock, so the wood is the same; the fault rule keeps the true reach.
 */
export const WALL_MARGIN = 1 / 64;
/** The offset the band's skeleton is truncated at: the section's reach, plus WALL_MARGIN when a wall stands at the reach. */
export function bandReach(sec: ReturnType<typeof keptSection>): number {
  const wall = sec.pieces.some((kp) => kp.pts.some((a, j) => {
    const b = kp.pts[(j + 1) % kp.pts.length]!;
    return kp.edge[j] !== null && a[0] === sec.reach && b[0] === sec.reach && Math.min(a[1], b[1]) === 0;
  }));
  return wall ? sec.reach + WALL_MARGIN : sec.reach;
}

/**
 * A swept profile's INNER line on its face (part diagrams, spec §5 / Q8): the path offset into the wood by the profile's reach
 * (the skeleton's wavefront at the TRUE reach, clipped at B1 stations), plan coordinates (length, width) — the face's
 * thickness view's own. Closed for a loop. Null when the profile has no plan.
 */
export function sweptInnerLine(view: SweepBoard, p: ProfileCut): { pts: P2[]; closed: boolean } | null {
  const path = builtPath(view, p);
  if (!path) return null;
  const chain = planChain(view, path, p.face);
  if (!chain) return null;
  const { reach } = keptSection(view as Pick<Board, Dimension>, p);
  const sk = pathSkeleton(chain.chords, chain.loop, reach, chain.rays);
  if (!sk) return null;
  let wave = sk.wave;
  for (const st of chain.stations) if (!st.stop) wave = clipWave(chain, wave, st);
  const pts = wave.map((q) => [q[0], q[1]] as P2);
  // I2 (Task 6 fix round 1): an open run whose two ends' bands overlap crosses its own wavefront there; the inner line is
  // the loop between the crossing (the tails lie inside the other end's band). No other wavefront crosses itself.
  const trimmed = chain.loop ? null : trimWave(pts);
  if (trimmed) return trimmed;
  return pts.length >= 2 ? { pts, closed: chain.loop } : null;
}

/** The plan pieces of a swept profile before they become half-spaces: the chain, its skeleton, each face (station-clipped),
 *  and the rest of the outline. */
export interface SweptPlan {
  chain: PlanChain; skeleton: Skeleton; faces: P2[][]; rest: P2[]; reach: number;
  /** Task 6 fix round 1 (I2): only when two NON-adjacent faces of an open path overlap (a run whose two ends come within the
   *  reach of each other, round one sharp corner): the band polygons that replace `faces` — each with the chord it carries
   *  and, for the overlap itself, `also` the other chord, whose kept section it takes too (the router's two passes remove
   *  the UNION of their waste, so the wood there is the intersection of both kept sections) — and the rest of the outline's
   *  further simple loops (`rest` is the first). Absent otherwise: every other plan is byte for byte as before. */
  bands?: { index: number; poly: P2[]; also?: number }[];
  restMore?: P2[][];
  /** fu 1150 (b) (opening profiles spec O5): a run round an opening — the rest of the outline is a polygon with a hole (the
   *  wave), given here as CONVEX pieces: each convex piece of the face outline less the wave (convex: the opening is, and an
   *  outward offset of a convex loop stays convex). `rest` is then empty. */
  restPieces?: P2[][];
}

/*
 * The station clips (fix rounds 1 and 2 of b2 Task 5; I1, N1). A b2 STOP never clips: the skeleton already ends its band on
 * the stop's ray N, which lies IN the stop plane (`planChain`, Q12), and Q13's zone keeps the end chord's back vertex behind
 * it. A B1 STATION clips its END of the band, back from the end to the first face wholly on the kept side. With B1's ε
 * extension the station plane sits at the built end and the end ray (the extension's own normal) lies in it, so the clip
 * cuts nothing; it is real only where the next side is too short for ε (the ray is then the arc's bisector, `shortEnds`).
 * A two-side run (b2) may carry its band round two whole sides, out of the station's half-plane and back in elsewhere: that
 * band is the router's too, and is not clipped (N1). Every face wholly on the kept side still passes through
 * `tidy(clip2(…))`, a no-op clip, because that is b1's bytes (dropping it changes sweepEdges' pinned hashes). With no such
 * far face (every b1 run: an End to end never wraps) every face and the wave clip exactly as before, byte for byte.
 */
const BEYOND = -1e-9;
const gOf = (st: StationClip, q: P2) => st.n[0] * q[0] + st.n[1] * q[1] + st.d;
/** Is the station at the chain's start (else its end)? Its `at` is the tangent point, within ε of that end. */
const atStart = (chain: PlanChain, st: StationClip): boolean => {
  const a = chain.chords[0]!.a, b = chain.chords[chain.chords.length - 1]!.b;
  return Math.hypot(st.at[0] - a[0], st.at[1] - a[1]) <= Math.hypot(st.at[0] - b[0], st.at[1] - b[1]);
};
function clipFaces(chain: PlanChain, faces: P2[][], st: StationClip): P2[][] {
  const beyond = (f: readonly P2[]) => f.some((q) => gOf(st, q) < BEYOND);
  const local = new Set<number>();
  const start = atStart(chain, st);
  for (let i = start ? 0 : faces.length - 1; i >= 0 && i < faces.length; i += start ? 1 : -1) {
    if (faces[i]!.length >= 3 && !beyond(faces[i]!)) break;
    local.add(i);
  }
  return faces.map((f, i) => (f.length >= 3 && (local.has(i) || !beyond(f)) ? tidy(clip2(f, st.n, st.d)) : f));
}
function clipWave(chain: PlanChain, wave: P2[], st: StationClip): P2[] {
  const start = atStart(chain, st);
  let k = start ? 0 : wave.length - 1;
  while (k >= 0 && k < wave.length && gOf(st, wave[k]!) < BEYOND) k += start ? 1 : -1;
  const far = wave.some((q, i) => (start ? i > k : i < k) && gOf(st, q) < BEYOND);
  if (!far) return clipLine(wave, st.n, st.d);
  return start ? [...clipLine(wave.slice(0, k + 1), st.n, st.d), ...wave.slice(k + 1)]
    : [...wave.slice(0, k), ...clipLine(wave.slice(k), st.n, st.d)];
}

/** A convex polygon clipped to n·x + d >= 0. */
function clip2(poly: readonly P2[], n: P2, d: number): P2[] {
  const out: P2[] = [];
  for (let i = 0; i < poly.length; i += 1) {
    const a = poly[i]!, b = poly[(i + 1) % poly.length]!;
    const ga = n[0] * a[0] + n[1] * a[1] + d, gb = n[0] * b[0] + n[1] * b[1] + d;
    if (ga >= 0) out.push(a);
    if (ga * gb < 0) { const t = ga / (ga - gb); out.push([a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]); }
  }
  return out;
}
/** An open polyline clipped to n·x + d >= 0 (the wavefront at a station). */
function clipLine(line: readonly P2[], n: P2, d: number): P2[] {
  const out: P2[] = [];
  for (let i = 0; i < line.length; i += 1) {
    const a = line[i]!, g = n[0] * a[0] + n[1] * a[1] + d;
    if (g >= 0) out.push(a);
    if (i + 1 < line.length) {
      const b = line[i + 1]!, gb = n[0] * b[0] + n[1] * b[1] + d;
      if (g * gb < 0) { const t = g / (g - gb); out.push([a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]); }
    }
  }
  return out;
}
const near = (a: P2, b: P2) => Math.hypot(a[0] - b[0], a[1] - b[1]) <= 1e-12;
const area = (p: readonly P2[]) => twiceArea(p as P2[]) / 2;

/**
 * The plan of a swept profile (above), or null when it has no path, its chain cannot be built, or its skeleton does not exist
 * (an end chord swallowed: `too-tight`). `opts.events: false` is TEST ONLY (the notch regression).
 */
export function sweptPlan(view: SweepBoard, p: ProfileCut, opts?: { events?: boolean }): SweptPlan | null {
  const path = builtPath(view, p);
  const outline = faceOutline(view);
  if (!path || !outline) return null;
  const chain = planChain(view, path, p.face);
  if (!chain) return null;
  const sec = keptSection(view as Pick<Board, Dimension>, p);
  const reach = bandReach(sec);
  const sk = pathSkeleton(chain.chords, chain.loop, reach, chain.rays, opts);
  if (!sk) return null;
  let faces = sk.faces;
  let wave = sk.wave;
  for (const st of chain.stations) {
    if (st.stop) continue;
    faces = clipFaces(chain, faces, st);
    wave = clipWave(chain, wave, st);
  }
  let rest: P2[];
  if (path.opening !== undefined) {
    // fu 1150 (b) (O5): the wood outside the band is the outline less the wave polygon. A wave that is not convex (never for
    // a handhold or cut-out) or not inside the outline builds nothing: the fault decider says runs-off first.
    const w = ccw(tidy(wave));
    const pts = outline.chords.map((c) => c.a);
    if (w.length < 3 || !isConvex(w) || !w.every((q) => inPolygonClosed(pts, q))) return null;
    const restPieces = convexPieces(pts, pts.map(() => false)).flatMap((rp) => convexMinus(rp.pts, w));
    // fu 1156 (a) (pocket-mouth spec M3): round a recess's or pocket's mouth the opening itself is wood right through here
    // (its own convex polygon, the band's inner edge); the curves loop then carves the pocket from it by `recessView`, THE
    // place a recess becomes geometry, so the floor is the recess's own. Through, it stays air (the opening's own waste).
    if (view.curves.find((c) => c.id === path.opening)?.recess) {
      const hole = ccw(tidy(chain.chords.map((c) => c.a)));
      restPieces.push(...(isConvex(hole) ? [hole] : convexPieces(hole, hole.map(() => false)).map((x) => x.pts)));
    }
    return { chain, skeleton: sk, faces, rest: [], reach, restPieces };
  }
  if (chain.loop) rest = tidy(wave);
  else {
    // The outline from the path's end round to its start (an uncovered part of a split chord included), then the wave.
    const m = outline.chords.length;
    const c0 = path.cover[0]!, c1 = path.cover[path.cover.length - 1]!;
    const pts: P2[] = [];
    const push = (q: P2) => { if (!pts.length || !near(pts[pts.length - 1]!, q)) pts.push(q); };
    push(chain.chords[chain.chords.length - 1]!.b);
    push(outline.chords[c1.chord]!.b);
    for (let k = (c1.chord + 1) % m; k !== c0.chord; k = (k + 1) % m) push(outline.chords[k]!.b);
    push(chain.chords[0]!.a);
    for (const q of wave) push(q);
    if (pts.length > 1 && near(pts[0]!, pts[pts.length - 1]!)) pts.pop();
    rest = tidy(pts);
    const overlaps = endOverlaps(faces);
    if (overlaps.length > 0) {
      // The rest polygon crosses itself where the two ends' bands overlap: its simple loops, the doubly covered (negative)
      // one dropped — the overlap belongs to the bands.
      const loops = simpleLoops(rest).filter((l) => area(l) > 1e-14).map((l) => tidy(l));
      const bands: { index: number; poly: P2[]; also?: number }[] = [];
      const polys = faces.map((f) => [f]);
      for (const { i, j } of overlaps) {
        polys[i] = polys[i]!.flatMap((f) => convexMinus(f, faces[j]!));
        polys[j] = polys[j]!.flatMap((f) => convexMinus(f, faces[i]!));
      }
      polys.forEach((ps, i) => { for (const poly of ps) bands.push({ index: i, poly }); });
      for (const { i, j, o } of overlaps) bands.push({ index: i, poly: o, also: j });
      return { chain, skeleton: sk, faces, rest: loops[0] ?? [], reach, bands, restMore: loops.slice(1) };
    }
  }
  return { chain, skeleton: sk, faces, rest, reach };
}

/** A polygon made counter-clockwise. */
const ccw = (p: readonly P2[]): P2[] => (area(p) < 0 ? p.slice().reverse() : p.slice());
/** A convex polygon intersected with a convex polygon. */
function convexAnd(a: readonly P2[], c: readonly P2[]): P2[] {
  const k = ccw(c);
  let out: P2[] = a.slice();
  for (let e = 0; e < k.length && out.length >= 3; e += 1) {
    const n = leftNormal(k[e]!, k[(e + 1) % k.length]!);
    out = clip2(out, n, -(n[0] * k[e]![0] + n[1] * k[e]![1]));
  }
  return out.length >= 3 ? tidy(out) : [];
}
/** A convex polygon minus a convex polygon, as convex pieces: outside each edge of `c` in turn, inside the edges before it. */
function convexMinus(a: readonly P2[], c: readonly P2[]): P2[][] {
  const k = ccw(c);
  const out: P2[][] = [];
  let rem: P2[] = a.slice();
  for (let e = 0; e < k.length && rem.length >= 3; e += 1) {
    const n = leftNormal(k[e]!, k[(e + 1) % k.length]!);
    const d = -(n[0] * k[e]![0] + n[1] * k[e]![1]);
    const outside = tidy(clip2(rem, [-n[0], -n[1]], -d));
    if (outside.length >= 3 && Math.abs(area(outside)) > 1e-14) out.push(outside);
    rem = clip2(rem, n, d);
  }
  return out;
}
/** The pairs of NON-adjacent convex faces of an open path that overlap with area, and their overlap (I2). */
function endOverlaps(faces: readonly P2[][]): { i: number; j: number; o: P2[] }[] {
  const out: { i: number; j: number; o: P2[] }[] = [];
  const ok = faces.map((f) => f.length >= 3 && Math.abs(area(f)) > 1e-14 && isConvex(ccw(f)));
  const bbs = faces.map((f) => (f.length ? bbOf(f) : null));
  for (let i = 0; i < faces.length; i += 1) {
    for (let j = i + 2; j < faces.length; j += 1) {
      if (!ok[i] || !ok[j]) continue;
      const a = bbs[i]!, b = bbs[j]!;
      if (a[0] >= b[2] - 1e-12 || b[0] >= a[2] - 1e-12 || a[1] >= b[3] - 1e-12 || b[1] >= a[3] - 1e-12) continue;
      const o = convexAnd(faces[i]!, faces[j]!);
      if (o.length >= 3 && Math.abs(area(o)) > 1e-12) out.push({ i, j, o });
    }
  }
  return out;
}
/** The proper crossing point of segments p–q and r–s, or null. */
function crossing(p: P2, q: P2, r: P2, s: P2): P2 | null {
  const d1: P2 = [q[0] - p[0], q[1] - p[1]], d2: P2 = [s[0] - r[0], s[1] - r[1]];
  const den = d1[0] * d2[1] - d1[1] * d2[0];
  if (Math.abs(den) < 1e-18) return null;
  const t = ((r[0] - p[0]) * d2[1] - (r[1] - p[1]) * d2[0]) / den;
  const u = ((r[0] - p[0]) * d1[1] - (r[1] - p[1]) * d1[0]) / den;
  if (t <= 1e-12 || t >= 1 - 1e-12 || u <= 1e-12 || u >= 1 - 1e-12) return null;
  return [p[0] + t * d1[0], p[1] + t * d1[1]];
}
/** A closed polygon split at its proper self-crossings into simple loops (their orientations kept). */
function simpleLoops(poly: readonly P2[]): P2[][] {
  const n = poly.length;
  for (let i = 0; i < n; i += 1) {
    for (let j = i + 2; j < n; j += 1) {
      if (i === 0 && j === n - 1) continue;
      const x = crossing(poly[i]!, poly[(i + 1) % n]!, poly[j]!, poly[(j + 1) % n]!);
      if (!x) continue;
      const one = [x, ...poly.slice(i + 1, j + 1)];
      const two = [...poly.slice(j + 1), ...poly.slice(0, i + 1), x];
      return [...simpleLoops(one), ...simpleLoops(two)];
    }
  }
  return [poly.slice()];
}
/** An open wavefront that crosses itself (I2: the two ends' bands overlap) trimmed to the loop between its first crossing. */
function trimWave(wave: readonly P2[]): { pts: P2[]; closed: boolean } | null {
  const n = wave.length;
  for (let i = 0; i + 1 < n; i += 1) {
    for (let j = n - 2; j >= i + 2; j -= 1) {
      const x = crossing(wave[i]!, wave[i + 1]!, wave[j]!, wave[j + 1]!);
      if (x) return { pts: [x, ...wave.slice(i + 1, j + 1)], closed: true };
    }
  }
  return null;
}

/** Does segment p–q lie along chord c (both ends on its line, its midpoint within its extent)? */
function along(p: P2, q: P2, c: { a: P2; b: P2 }): boolean {
  const d: P2 = [c.b[0] - c.a[0], c.b[1] - c.a[1]];
  const l = Math.hypot(d[0], d[1]);
  const off = (x: P2) => Math.abs(d[0] * (x[1] - c.a[1]) - d[1] * (x[0] - c.a[0])) / l;
  if (off(p) > EPS || off(q) > EPS) return false;
  const mid: P2 = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
  const t = (d[0] * (mid[0] - c.a[0]) + d[1] * (mid[1] - c.a[1])) / (l * l);
  return t >= -EPS && t <= 1 + EPS;
}
const bbOf = (p: readonly P2[]): [number, number, number, number] => {
  let u0 = Infinity, v0 = Infinity, u1 = -Infinity, v1 = -Infinity;
  for (const q of p) { if (q[0] < u0) u0 = q[0]; if (q[0] > u1) u1 = q[0]; if (q[1] < v0) v0 = q[1]; if (q[1] > v1) v1 = q[1]; }
  return [u0, v0, u1, v1];
};
const isConvex = (p: readonly P2[]) => p.every((_, i) => {
  const a = p[i]!, b = p[(i + 1) % p.length]!, c = p[(i + 2) % p.length]!;
  return (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]) >= -1e-12;
});

/**
 * Freeze `o` and everything reachable from it through objects not already frozen (an already-frozen object is not entered:
 * a memoised, shared structure stays as it is). Chunk c1: the same objects frozen as the `Object.values` recursion it
 * replaces — an array's elements by index (every array frozen here is built by literals, map, filter, flatMap or push:
 * indices only, so `Object.values` yields exactly these, holes skipped either way), any other object's own enumerable
 * properties by `for…in` (the same keys in the same order; no prototype here carries an enumerable property), and a
 * primitive never entered (it was returned at once) — without the `Object.values` arrays or a call per number. Which
 * objects get frozen does not depend on the order they are reached in.
 */
function deepFreeze<T>(o: T): T {
  if (typeof o !== 'object' || o === null || Object.isFrozen(o)) return o;
  Object.freeze(o);
  if (Array.isArray(o)) {
    for (let i = 0; i < o.length; i += 1) { const v: unknown = o[i]; if (typeof v === 'object' && v !== null) deepFreeze(v); }
    return o;
  }
  for (const k in o) { const v: unknown = (o as Record<string, unknown>)[k]; if (typeof v === 'object' && v !== null) deepFreeze(v); }
  return o;
}

function buildPieces(view: SweepBoard, p: ProfileCut, opts?: { events?: boolean }): SweptPiece[] {
  const plan = sweptPlan(view, p, opts);
  if (!plan) return [];
  const outline = faceOutline(view)!;
  // fu 1150 (b): a run round an opening tags its band's chord planes with the opening's id, as an outline curve's.
  const curved = [...outline.chords.filter((c) => c.curve !== undefined), ...(plan.restPieces ? plan.chain.chords : [])];
  /** The tag of a vertical plane along p–q: the curve of the outline chord it lies along, if any. */
  const chordTag = (a: P2, b: P2): BodyFaceTag => {
    const c = curved.find((x) => along(a, b, x));
    return c ? { curve: c.curve! } : {};
  };
  const sec = keptSection(view as Pick<Board, Dimension>, p);
  const f = sectionFrame(view as Pick<Board, Dimension>, oneSideCurve(p));
  // t = vIn·(x_thickness − vFace): in from the profile's broad face.
  const vIn = f.vIn, vFace = f.vFace;
  const out: SweptPiece[] = [];
  const prism = (poly: readonly P2[], tagOf: (a: P2, b: P2) => BodyFaceTag) => {
    const planes: { n: V3; d: number }[] = [];
    const tags: BodyFaceTag[] = [];
    for (let i = 0; i < poly.length; i += 1) {
      const a = poly[i]!, b = poly[(i + 1) % poly.length]!;
      const d = [b[0] - a[0], b[1] - a[1]];
      const l = Math.hypot(d[0]!, d[1]!);
      if (l < 1e-14) continue;
      const n: V3 = [-d[1]! / l, d[0]! / l, 0];
      planes.push({ n, d: -(n[0] * a[0] + n[1] * a[1]) });
      tags.push(tagOf(a, b));
    }
    return { planes, tags };
  };
  const { chain } = plan;
  let groups = 0;
  /** One kept-section piece's planes and tags in chord i's frame, appended. */
  const section = (i: number, kp: (typeof sec.pieces)[number], planes: { n: V3; d: number }[], tags: BodyFaceTag[]) => {
    const ch: OutlineChord = chain.chords[i]!;
    const P = ch.a;
    const nIn = leftNormal(ch.a, ch.b);
    const nP = nIn[0] * P[0] + nIn[1] * P[1];
    const seg = chain.index[i]!;
    const sTag: BodyFaceTag = ch.curve !== undefined ? { curve: ch.curve } : {};
    kp.pts.forEach((a, j) => {
      const b = kp.pts[(j + 1) % kp.pts.length]!;
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (l < 1e-14) return;
      const ns = -(b[1] - a[1]) / l, nt = (b[0] - a[0]) / l, c = -(ns * a[0] + nt * a[1]);
      // ns·s + nt·t + c >= 0 with s = nIn·x − nIn·P and t = vIn·(z − vFace).
      planes.push({ n: [ns * nIn[0], ns * nIn[1], nt * vIn], d: c - ns * nP - nt * vIn * vFace });
      const name = kp.edge[j]!;
      tags.push(name !== null ? { profileEdge: name, sweep: seg } : a[0] === 0 && b[0] === 0 ? sTag : {});
    });
  };
  const bands = plan.bands ?? plan.faces.map((poly, index) => ({ index, poly }));
  for (const { index: i, poly: face, also } of bands as { index: number; poly: P2[]; also?: number }[]) {
    if (face.length < 3 || area(face) < 1e-14) continue;
    const parts = isConvex(face) ? [face] : convexPieces(face, face.map(() => false)).map((x) => x.pts);
    for (const fp of parts) {
      const base = prism(fp, chordTag);
      const group = groups;
      groups += 1;
      for (const kp of sec.pieces) {
        // I2: the two ends' overlap takes BOTH chords' kept sections (each pair of pieces, intersected).
        for (const kq of also === undefined ? [null] : sec.pieces) {
          const planes = base.planes.slice();
          const tags = base.tags.slice();
          section(i, kp, planes, tags);
          if (kq) section(also!, kq, planes, tags);
          // Fix round 2 (N1): every face this piece cuts is marked, so the fast edges leave it to bodyEdges (bodies.ts).
          out.push({ planes, tags: kq ? tags.map((t) => ({ ...t, overlap: true as const })) : tags, bb: bbOf(fp), band: true, group, prefix: base.planes.length });
        }
      }
    }
  }
  for (const rp of plan.restPieces ?? []) {
    const { planes, tags } = prism(rp, chordTag);
    out.push({ planes, tags, bb: bbOf(rp), band: false });
  }
  for (const rest of [plan.rest, ...(plan.restMore ?? [])]) {
    if (rest.length < 3 || area(rest) <= 1e-14) continue;
    for (const rp of convexPieces(rest, rest.map(() => false))) {
      const { planes, tags } = prism(rp.pts, chordTag);
      out.push({ planes, tags, bb: bbOf(rp.pts), band: false });
    }
  }
  return out;
}

const memo = new WeakMap<object, Map<string, readonly SweptPiece[]>>();

/** A swept profile's convex pieces (above): band pieces first, then rest pieces. Memoised per (view, profile id), frozen.
 *  Empty when the profile has no path or skeleton (it builds nothing). `opts` (TEST ONLY) bypasses the memo. */
export function sweptPieces(view: SweepBoard, p: ProfileCut, opts?: { events?: boolean }): readonly SweptPiece[] {
  if (opts) return deepFreeze(buildPieces(view, p, opts));
  let m = memo.get(view);
  if (!m) { m = new Map(); memo.set(view, m); }
  const hit = m.get(p.id);
  if (hit) return hit;
  const built = deepFreeze(buildPieces(view, p));
  m.set(p.id, built);
  return built;
}

/**
 * The swept profiles `boardBodies` builds (Q3, per profile): those with no fault (a faulted swept profile builds nothing,
 * Q6 — judged on the STORED profile through the view, `viewProfileFaults`) and with a plan.
 */
export function builtSwept(view: SweepBoard & { profiles: readonly ProfileCut[] }): ProfileCut[] {
  return view.profiles.filter((p) => viewProfileFaults(p).length === 0 && sweptPieces(view, p).length > 0);
}

/** The through-thickness curves the face outline carries (Q3: never applied again under a swept profile), by id. */
export function outlineCurves(view: Pick<Board, Dimension | 'curves'>): Set<string> {
  const o = faceOutline(view);
  return new Set(o ? o.chords.flatMap((c) => (c.curve !== undefined ? [c.curve] : [])) : []);
}

/**
 * A swept profile's run-outs (B1): for each STATION end, the profile's one-side view curve on that end's adjacent side with
 * a span stopping at the station — `stopHi` when the side's tangent away from the run points to its run dimension's max,
 * else `stopLo` — so a2's `runoutPieces` revolves the profile about the bit's axis 1/4" outside that side, beyond the
 * station. A mitre or through end has none.
 */
export function sweptRunouts(view: SweepBoard, p: ProfileCut): ViewCurve[] {
  const path = builtPath(view, p);
  if (!path || !path.ends) return [];
  const out: ViewCurve[] = [];
  for (const e of path.ends) {
    if (e.kind !== 'station') continue;
    const c = oneSideCurve(p, e.side);
    const k = c.through === 'length' ? 0 : 1;
    const x = e.at[k]!;
    const span = e.tangent[k]! > 0
      ? { lo: 0, hi: x, stopLo: false, stopHi: true }
      : { lo: x, hi: (view as Pick<Board, Dimension>)[c.through], stopLo: true, stopHi: false };
    out.push({ ...c, span });
  }
  return out;
}

const stopsMemo = new WeakMap<object, Map<string, readonly StopFrame[]>>();
/**
 * A swept profile's STOPS (b2, §4.2 (b2), Q12): one frame per user's Start or Stop on the BUILT path (Q13's zone applied),
 * from `planChain`'s station clips that carry `stop` — F the clip's tangent (along the stop's model chord, away from the run),
 * N that chord's plan inward normal, `end` the path's face-frame end. A B1 station or a through or mitre end has none (B1
 * stations keep a2's `sweptRunouts`). Memoised per (view, profile id), deep-frozen: never mutate a result.
 */
export function sweptStops(view: SweepBoard, p: ProfileCut): readonly StopFrame[] {
  let m = stopsMemo.get(view);
  if (!m) { m = new Map(); stopsMemo.set(view, m); }
  const hit = m.get(p.id);
  if (hit) return hit;
  const path = builtPath(view, p);
  const chain = path && !path.loop ? planChain(view, path, p.face) : null;
  const out: StopFrame[] = chain
    ? chain.stations.flatMap((st) => (st.stop ? [{ at: st.at, F: st.tangent, N: st.stop.N, end: st.stop.end }] : []))
    : [];
  const frozen = deepFreeze(out);
  m.set(p.id, frozen);
  return frozen;
}

/*
 * The swept waste as PROBES read it (profile runs b1, Task 4; invariant 16, P3, P14): the b1 oracle's rule on the model chords.
 * A point is waste when, d its plan distance to the path's chords and t its depth in from the profile's broad face,
 * 0 <= d < reach and t < tau(d) (strictly, by CURVE_EPS: a point ON the profile surface is stock, P3's open form); past a
 * STATION end (B1) d is instead the distance to a2's bit axis, BEARING outside the side, less BEARING; past a b2 STOP, to the
 * bit's axis BEARING outside the stop's model chord (`stopAxis`), less BEARING. tau(s) is the top of
 * the profile's own (s, t) section (`profileSection`, a2's) at s. Read only for the profiles `builtSwept` builds: a faulted
 * swept profile builds nothing, so its waste is neither air nor a hole's fault.
 */
interface SweptWaste {
  segs: [P2, P2][];
  tau: (s: number) => number;
  reach: number;
  depth: number;
  /** t from (x_thickness): face max t = T − z, face min t = z. */
  depthOf: (z: number) => number;
  stations: { at: P2; tangent: P2; axis: P2 }[];
  /** b2: some end is a user's stop (the union rule below); false keeps b1's exclusive station rule byte for byte. */
  stops: boolean;
  /** fu 1134 (b) (swept ramps spec S4): a chamfer's hand-cut stops (`stopRamp`), null for the router's; read at the b2 stops
   *  only (`stopAt`), never at a B1 station (S2). */
  ramp: StopRamp | null;
  /** Per station (`stations`' order): its inward normal when it is a b2 stop, else null; and the section's points. */
  stopAt: (P2 | null)[];
  /** Whether the path's START and END (`path.ends`' two, by position) are b2 stops: the first and last chords' ends there.
   *  At a non-stop end the value cannot be observed (a through end's cap is off the part, a B1 station's inside its cutter's
   *  air; measured, sweptRamps.test.ts); it is positional by construction, never read off `stopAt`. */
  endStops: [boolean, boolean];
  pts: P2[];
}
const SURFACE_EPS = 1e-9; // CURVE_EPS: ON the surface (profileAirTester's tolerance)
const outward = (s: ProfileSide): P2 => (s.across === 'length' ? [s.from === 'min' ? -1 : 1, 0] : [0, s.from === 'min' ? -1 : 1]);
const distSeg = (x: number, y: number, a: P2, b: P2): number => {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const l2 = dx * dx + dy * dy;
  const t = l2 === 0 ? 0 : Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / l2));
  return Math.hypot(x - a[0] - t * dx, y - a[1] - t * dy);
};

const wasteMemo = new WeakMap<object, Map<string, SweptWaste | null>>();
/** `built`: the path the construction builds (stockProbe reads the built wood); else the fault path (the hole reach, P14:
 *  ε never decides a fault, fix round 2). */
function sweptWaste(view: SweepBoard, p: ProfileCut, built: boolean): SweptWaste | null {
  let m = wasteMemo.get(view);
  if (!m) { m = new Map(); wasteMemo.set(view, m); }
  const key = `${built ? 'b' : 'f'}:${p.id}`;
  if (m.has(key)) return m.get(key)!;
  const path = built ? builtPath(view, p) : profilePath(view, p);
  let out: SweptWaste | null = null;
  if (path) {
    const dims = view as Pick<Board, Dimension>;
    const pts = profileSection(dims, oneSideCurve(p)).pts;
    const { reach, depth } = keptSection(dims, p);
    const tau = (s: number): number => {
      if (!(s >= 0 && s <= reach)) return 0;
      let best = 0;
      for (let i = 0; i < pts.length; i += 1) {
        const a = pts[i]!, b = pts[(i + 1) % pts.length]!;
        const lo = Math.min(a[0], b[0]), hi = Math.max(a[0], b[0]);
        if (s < lo - 1e-15 || s > hi + 1e-15) continue;
        const t = hi - lo < 1e-15 ? Math.max(a[1], b[1]) : a[1] + ((s - a[0]) / (b[0] - a[0])) * (b[1] - a[1]);
        if (t > best) best = t;
      }
      return best;
    };
    const T = dims.thickness;
    out = {
      segs: path.chords.map((c) => [c.a, c.b]),
      tau, reach, depth,
      depthOf: p.face === 'max' ? (z) => T - z : (z) => z,
      // A B1 station's axis is a2's, BEARING outside its side; a b2 stop's is BEARING outside its MODEL chord along the
      // inward normal (`stopAxis`, Q12: the axis Task 4's run-out pieces revolve about).
      stations: (path.ends ?? []).flatMap((e) => (e.kind === 'station'
        ? [{ at: e.at, tangent: e.tangent, axis: [e.at[0] + BEARING * outward(e.side)[0], e.at[1] + BEARING * outward(e.side)[1]] as P2 }]
        : e.kind === 'stop'
          ? [{ at: e.at, tangent: e.tangent, axis: [e.at[0] - BEARING * e.normal[0], e.at[1] - BEARING * e.normal[1]] as P2 }]
          : [])),
      stops: (path.ends ?? []).some((e) => e.kind === 'stop'),
      ramp: stopRamp(p),
      stopAt: (path.ends ?? []).flatMap((e) => (e.kind === 'station' ? [null] : e.kind === 'stop' ? [e.normal] : [])),
      endStops: [path.ends?.[0]?.kind === 'stop', path.ends?.[1]?.kind === 'stop'],
      pts,
    };
  }
  m.set(key, out);
  return out;
}

/** TEST-ONLY seam: the end stations (at, tangent, axis) `sweptWaste` stores — `built` the probe's path, else the holes'. */
export function sweptWasteStations(view: SweepBoard, p: ProfileCut, built: boolean): readonly { at: P2; tangent: P2; axis: P2 }[] {
  return sweptWaste(view, p, built)?.stations ?? [];
}

/** THE stock probe's air for one swept profile (above), as a hoisted closure on board-local (length, width, thickness). */
export function sweptAirTester(view: SweepBoard, p: ProfileCut): (pt: V3) => boolean {
  const w = sweptWaste(view, p, true);
  if (!w) return () => false;
  return ([x, y, z]) => {
    const t = w.depthOf(z);
    if (!(t < w.depth)) return false;
    if (w.stops) {
      // b2 (fix round 1): a run with a stop may wrap (two whole sides between its ends), so its own band comes back into the
      // half-plane past a stop, and is cut there. The air is the UNION of the band's (the distance to the path's chords) and
      // each end's run-out past its plane (the bodies subtract the run-out from every body and build the band unclipped by a
      // stop). The band's rounded end cap needs no exclusion: past an end's plane |q − axis| − BEARING <= |q − at| (the
      // triangle inequality, |at − axis| = BEARING) and tau never rises with s, so the cap's air lies inside the cutter's.
      const air = (d: number) => d >= 0 && d < w.reach && t < w.tau(d) - SURFACE_EPS;
      let capped = false;
      for (let i = 0; i < w.stations.length; i += 1) {
        const st = w.stations[i]!;
        const past = (x - st.at[0]) * st.tangent[0] + (y - st.at[1]) * st.tangent[1];
        if (past <= 0) continue;
        const N = w.ramp ? w.stopAt[i] : null;
        if (N) {
          // fu 1134 (b) (S4): past a ramped stop the air is the ramp's (as a straight run's, `inRamp`), and the band's
          // rounded end cap there is wood: the router's cutter covered it, a ramp does not.
          if (inRamp(w.pts, N[0] * (x - st.at[0]) + N[1] * (y - st.at[1]), t, past, w.ramp!.length, w.ramp!.tongue)) return true;
          capped = true;
          continue;
        }
        if (air(Math.hypot(x - st.axis[0], y - st.axis[1]) - BEARING)) return true;
      }
      let band = Infinity;
      w.segs.forEach(([a, b], k) => {
        // A ramped stop's end of the path's first or last chord is OPEN: a point past it reads only the other chords.
        if (capped && w.ramp) {
          const dx = b[0] - a[0], dy = b[1] - a[1];
          const u = ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy);
          if (k === 0 && u < 0 && w.endStops[0]) return;
          if (k === w.segs.length - 1 && u > 1 && w.endStops[1]) return;
        }
        const v = distSeg(x, y, a, b);
        if (v < band) band = v;
      });
      return air(band);
    }
    let beyond = Infinity;
    for (const st of w.stations) {
      if ((x - st.at[0]) * st.tangent[0] + (y - st.at[1]) * st.tangent[1] > 0) beyond = Math.min(beyond, Math.hypot(x - st.axis[0], y - st.axis[1]) - BEARING);
    }
    let d = beyond;
    if (beyond === Infinity) for (const [a, b] of w.segs) { const v = distSeg(x, y, a, b); if (v < d) d = v; }
    return d >= 0 && d < w.reach && t < w.tau(d) - SURFACE_EPS;
  };
}

/** The distance between segment a–b and the axis-aligned rectangle [lo, hi] (0 when they meet). */
function segRectDist(a: P2, b: P2, lo: P2, hi: P2): number {
  const inR = (q: P2) => q[0] >= lo[0] && q[0] <= hi[0] && q[1] >= lo[1] && q[1] <= hi[1];
  if (inR(a) || inR(b)) return 0;
  const corners: P2[] = [lo, [hi[0], lo[1]], hi, [lo[0], hi[1]]];
  const cross = (p: P2, q: P2, r: P2) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  for (let i = 0; i < 4; i += 1) {
    const c = corners[i]!, e = corners[(i + 1) % 4]!;
    if (cross(a, b, c) * cross(a, b, e) <= 0 && cross(c, e, a) * cross(c, e, b) <= 0) return 0;
  }
  let d = Math.min(...corners.map((c) => distSeg(c[0], c[1], a, b)));
  for (const q of [a, b]) {
    const dx = Math.max(lo[0] - q[0], 0, q[0] - hi[0]);
    const dy = Math.max(lo[1] - q[1], 0, q[1] - hi[1]);
    d = Math.min(d, Math.hypot(dx, dy));
  }
  return d;
}

/**
 * Does a hole meet one swept profile's waste (§4.1; P14, CONSERVATIVE; touching is meeting)? Its plan footprint — the disc
 * along the thickness, else the rectangle its side entry projects to — comes within the reach of the path's chords, each
 * station or stop end's band run on straight along its tangent by the run-out's reach (BEARING + reach, P14), AND its depth interval
 * in from the profile's face meets [0, depth]. A hole just clear of the true waste may be judged into it.
 */
export function sweptWasteMeets(view: SweepBoard, p: ProfileCut, hole: Pick<Hole, 'axis' | 'centre' | 'radius' | 'depth' | 'dir'>): boolean {
  const w = sweptWaste(view, p, false);
  if (!w) return false;
  const EPS_M = 1e-9; // HOLE_EPS
  const ax = DIMENSION_ORDER.indexOf(hole.axis);
  const a0 = hole.centre[ax]!, a1 = a0 + hole.dir * hole.depth;
  const span = (k: number): [number, number] => (k === ax ? [Math.min(a0, a1), Math.max(a0, a1)] : [hole.centre[k]! - hole.radius, hole.centre[k]! + hole.radius]);
  // Depth: the thickness extent, in from the face.
  const [z0, z1] = span(2);
  const t0 = Math.min(w.depthOf(z0), w.depthOf(z1)), t1 = Math.max(w.depthOf(z0), w.depthOf(z1));
  if (t1 < -EPS_M || t0 > w.depth + EPS_M) return false;
  const run = Math.max(w.reach + BEARING, w.ramp?.length ?? 0);   // fu 1134 (b) (S4): a ramp reaches its length
  const segs: [P2, P2][] = [...w.segs, ...w.stations.map((st) => [st.at, [st.at[0] + run * st.tangent[0], st.at[1] + run * st.tangent[1]]] as [P2, P2])];
  if (ax === 2) {
    const c: P2 = [hole.centre[0]!, hole.centre[1]!];
    return segs.some(([a, b]) => distSeg(c[0], c[1], a, b) - hole.radius <= w.reach + EPS_M);
  }
  const [u0, u1] = span(0), [v0, v1] = span(1);
  return segs.some(([a, b]) => segRectDist(a, b, [u0, v0], [u1, v1]) <= w.reach + EPS_M);
}

/**
 * `sweptWasteMeets`' footprint test for an axis-aligned box, board-local (joinery features spec §3.3, P4: CONSERVATIVE and
 * CLOSED, touching meets): the box's thickness extent, in from the profile's face, meets [0, depth], and its plan rectangle
 * (length × width) comes within the reach of the path's chords, or of each station or stop end's band run on straight along
 * its tangent by BEARING + reach. A box just clear of the true waste may be judged into it; never the reverse.
 */
export function sweptWasteMeetsBox(view: SweepBoard, p: ProfileCut, box: Region): boolean {
  const w = sweptWaste(view, p, false);
  if (!w) return false;
  const EPS_M = 1e-9; // HOLE_EPS, as sweptWasteMeets
  const [z0, z1] = box.thickness;
  const t0 = Math.min(w.depthOf(z0), w.depthOf(z1)), t1 = Math.max(w.depthOf(z0), w.depthOf(z1));
  if (t1 < -EPS_M || t0 > w.depth + EPS_M) return false;
  const run = Math.max(w.reach + BEARING, w.ramp?.length ?? 0);   // fu 1134 (b) (S4), as sweptWasteMeets
  const segs: [P2, P2][] = [...w.segs, ...w.stations.map((st) => [st.at, [st.at[0] + run * st.tangent[0], st.at[1] + run * st.tangent[1]]] as [P2, P2])];
  const lo: P2 = [box.length[0], box.width[0]];
  const hi: P2 = [box.length[1], box.width[1]];
  return segs.some(([a, b]) => segRectDist(a, b, lo, hi) <= w.reach + EPS_M);
}

/*
 * A swept face's shading (profile runs b1, Task 5; spec §5): the TRUE swept surface's normal at each vertex. The face's `sweep`
 * names its path chord (`profilePath`'s own order) and so the true geometry it was swept along: an arc chord's TRUE arc (its
 * centre and radius), or the straight chord itself. At a vertex v the plan's inward direction is toward the arc's centre
 * (convex) or away from it (concave, the arc bowing into the wood), or the straight chord's inward normal; s is v's distance in
 * from the true arc or line and t its depth in from the profile's face. The section's normal at (s, t) — radial about the
 * section arc's centre (a2's `runoutNormals` rule: `sectionArcs`, the arc the face's `profileEdge` run names, the nearest per
 * vertex when the run spans two arcs, the ogee's collinear inflection) or a straight section edge's own — is lifted as
 * n_s·inward + n_t·t̂ and oriented to agree with the face's outward normal. A straight band's normals are chunk 1's. Per
 * face the chord is chosen once, so at a tangent point the straight band keeps chunk 1's normal while the arc's first band
 * turns radially: their shared bisector vertex steps by a few thousandths (pinned in sweptNormals.test.ts).
 */
type NormalFace = { verts: readonly (readonly number[])[]; n: readonly number[]; sweep?: number; profileEdge?: string };
type FaceNormals = ((v: readonly number[]) => V3) | null;
const normalsMemo = new WeakMap<object, Map<string, (face: NormalFace, v: readonly number[]) => V3 | null>>();

/**
 * THE swept-surface normal (above) of one swept profile's faces: board-local, unit, outward; null for a face that is not one
 * of this profile's swept section faces (no `sweep`, another profile's `profileEdge`, or a run on the part's faces).
 * Memoised per (view, profile id); each face's chord and arc resolved once (by the face object).
 */
export function sweptNormals(view: SweepBoard, p: ProfileCut): (face: NormalFace, v: readonly number[]) => V3 | null {
  let m = normalsMemo.get(view);
  if (!m) { m = new Map(); normalsMemo.set(view, m); }
  const hit = m.get(p.id);
  if (hit) return hit;
  const dims = view as Pick<Board, Dimension>;
  const path = builtPath(view, p);
  const c = oneSideCurve(p);
  const { pts } = profileSection(dims, c);
  const { arcs, edgeArc } = sectionArcs(dims, c, pts);
  const f = sectionFrame(dims, c);
  const vIn = f.vIn, vFace = f.vFace;
  const mpts = pts.length;
  // The path's plan inward side: a face-max path is plan-CCW (wood on its left), a face-min one plan-CW (wood on its right).
  const side = p.face === 'max' ? 1 : -1;
  const perFace = new WeakMap<object, FaceNormals>();
  const resolve = (face: NormalFace): FaceNormals => {
    if (face.sweep === undefined || !path) return null;
    const e = profileEdgeOf(face);
    if (!e || e.curve !== p.id) return null;
    const ch = path.chords[face.sweep];
    if (!ch) return null;
    // The section side: the arcs the run [a, b] covers, or the run's straight line.
    const own: number[] = [];
    for (let j = e.a; ; j = (j + 1) % mpts) {
      const k = edgeArc[j];
      if (k !== null && k !== undefined && !own.includes(k)) own.push(k);
      if (j === e.b) break;
    }
    let line: [number, number] | null = null;
    if (own.length === 0) {
      const p0 = pts[e.a]!, p1 = pts[(e.b + 1) % mpts]!;
      const l = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
      line = [-(p1[1] - p0[1]) / l, (p1[0] - p0[0]) / l];
    }
    const near = (q: P2, k: number) => Math.min(...arcs[k]!.chords.map(([a, b]) => distToSegment(q, a, b)));
    // The plan side: inward direction and s at a point.
    let plan: (x: number, y: number) => [number, number, number];
    if (ch.arc) {
      const { c: o, r, concave } = ch.arc;
      plan = concave
        ? (x, y) => { const dx = x - o[0], dy = y - o[1], d = Math.hypot(dx, dy); return [dx / d, dy / d, d - r]; }
        : (x, y) => { const dx = o[0] - x, dy = o[1] - y, d = Math.hypot(dx, dy); return [dx / d, dy / d, r - d]; };
    } else {
      const ln = Math.hypot(ch.b[0] - ch.a[0], ch.b[1] - ch.a[1]);
      const nx = (side * -(ch.b[1] - ch.a[1])) / ln, ny = (side * (ch.b[0] - ch.a[0])) / ln;
      plan = (x, y) => [nx, ny, nx * (x - ch.a[0]) + ny * (y - ch.a[1])];
    }
    const fn = face.n;
    return (v) => {
      const [ix, iy, s] = plan(v[0]!, v[1]!);
      const t = vIn * (v[2]! - vFace);
      let ns: number, nt: number;
      if (line) [ns, nt] = line;
      else {
        let k = own[0]!;
        if (own.length > 1) { let best = Infinity; for (const j of own) { const d = near([s, t], j); if (d < best) { best = d; k = j; } } }
        const arc = arcs[k]!;
        const ds = s - arc.centre[0], dt = t - arc.centre[1];
        const l = Math.hypot(ds, dt);
        ns = (arc.sign * ds) / l; nt = (arc.sign * dt) / l;
      }
      const N: V3 = [ns * ix, ns * iy, nt * vIn];
      if (N[0] * fn[0]! + N[1] * fn[1]! + N[2] * fn[2]! < 0) { N[0] = -N[0]; N[1] = -N[1]; N[2] = -N[2]; }
      return N;
    };
  };
  const out = (face: NormalFace, v: readonly number[]): V3 | null => {
    let r = perFace.get(face);
    if (r === undefined) { r = resolve(face); perFace.set(face, r); }
    return r ? r(v) : null;
  };
  m.set(p.id, out);
  return out;
}
