import type { Dimension, Region } from './types';
import type { V3 } from './angleCuts';
import { DIMENSION_ORDER } from './geometry';
import { HOLE_EPS, PRISM_EPS, type Hole, type Plane } from './holes';

/*
 * Convex-prism hulls and the separating-axis test (moved verbatim from `mortises.ts`, splined miters plan Task 3), so mortises
 * and miter slots share them without an import cycle. A LEAF: it imports types, `geometry.ts` and `holes.ts` only — never
 * `mortises.ts` or `holeFaults.ts`. `prismPlanes` and `clipSegment` moved here verbatim too (splined miters Task 5), so a slot's
 * section prism and its clipped lines are built the mortise's way without `miterSlots.ts` importing `mortises.ts`.
 */

const EPS = HOLE_EPS;
const ix = (d: Dimension) => DIMENSION_ORDER.indexOf(d);
export const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const len = (a: V3) => Math.hypot(a[0], a[1], a[2]);
/** `+ 0` turns a `-0` component into `+0` (a square mortise's vectors and corners are exact, compared with toEqual). */
export const unit = (a: V3): V3 => { const l = len(a); return [a[0] / l + 0, a[1] / l + 0, a[2] / l + 0]; };
export const at = (p: V3, k: number, v: V3): V3 => [p[0] + k * v[0] + 0, p[1] + k * v[1] + 0, p[2] + k * v[2] + 0];

export const SIGNS: [number, number][] = [[-1, -1], [1, -1], [1, 1], [-1, 1]];

export type Quad = [V3, V3, V3, V3];

/** A convex prism as a hull for the separating-axis test: its vertices and its three edge directions. */
export interface Hull { verts: V3[]; edges: V3[] }

/** A piece's hull from its mouth and bottom corners (each a mouth corner + depth along the axis). */
export function hullOf(mouth: Quad, bottom: Quad, axis: V3): Hull {
  const d = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  return { verts: [...mouth, ...bottom], edges: [axis, d(mouth[1], mouth[0]), d(mouth[3], mouth[0])] };
}

/**
 * A bore piece's BOUNDING prism along its bit (spec §3.4, conservative): the square of half-width r about the bit's line
 * (orthonormal w1, w2 square to the bit: Gram–Schmidt from the face's in-plane axes, so a square bore's prism is its
 * box), between face-parallel caps — the mouth plane and the far one, at axial `reach` (through: the exit) or `reach +
 * r·sin θ` (blind: the bottom disc's deepest point, holeFaults' `tooDeep`). The bore is the hull of its two end curves, each
 * within r of the bit's line and between those planes, so it lies inside. A countersink is judged as its mouth cylinder
 * (`holeEnvelope`).
 */
export function boreHull(h: Hole): Hull {
  const a = ix(h.axis);
  const [u, v] = [0, 1, 2].filter((i) => i !== a) as [number, number];
  const bl = len(h.bit);
  const bh: V3 = [h.bit[0] / bl, h.bit[1] / bl, h.bit[2] / bl];
  const eu: V3 = [0, 0, 0]; eu[u] = 1;
  const w1 = unit(at(eu, -bh[u], bh));
  const ev: V3 = [0, 0, 0]; ev[v] = 1;
  const w2 = unit(at(at(ev, -bh[v], bh), -w1[v], w1));
  const sin = Math.hypot(h.bit[u], h.bit[v]) / bl;
  const far = h.through ? h.reach : h.reach + h.radius * sin;
  const mouth = SIGNS.map(([s1, s2]) => {
    const q = at(at(h.centre, s1 * h.radius, w1), s2 * h.radius, w2);
    const p = at(q, h.dir * (h.centre[a] - q[a]), h.bit);
    p[a] = h.centre[a];
    return p;
  });
  const sub = (x: V3, y: V3): V3 => [x[0] - y[0], x[1] - y[1], x[2] - y[2]];
  return { verts: [...mouth, ...mouth.map((p) => at(p, far, h.bit))], edges: [h.bit, sub(mouth[1]!, mouth[0]!), sub(mouth[3]!, mouth[0]!)] };
}

/** Two convex hulls meet (touching is meeting, holeFaults' rule): no separating axis among each hull's face normals (the
 *  cross products of its own edge pairs) and the cross products of one edge from each, with a gap above EPS. A degenerate
 *  axis (parallel edges, a zero-size edge) is skipped, which can only fail to separate: conservative. */
export function hullsMeet(A: Hull, B: Hull): boolean {
  const ea = A.edges.filter((e) => len(e) > EPS).map(unit);
  const eb = B.edges.filter((e) => len(e) > EPS).map(unit);
  const axes: V3[] = [];
  const pairs = (es: V3[]) => { for (let i = 0; i < es.length; i += 1) for (let j = i + 1; j < es.length; j += 1) axes.push(cross(es[i]!, es[j]!)); };
  pairs(ea);
  pairs(eb);
  for (const x of ea) for (const y of eb) axes.push(cross(x, y));
  for (const n0 of axes) {
    if (len(n0) < 1e-9) continue;
    const n = unit(n0);
    const pa = A.verts.map((p) => dot(p, n));
    const pb = B.verts.map((p) => dot(p, n));
    if (Math.max(...pa) < Math.min(...pb) - EPS || Math.max(...pb) < Math.min(...pa) - EPS) return false;
  }
  return true;
}

/** `mortisePrism`'s construction for any CONVEX prism given by its mouth and bottom rings (each bottom vertex a mouth vertex + the
 *  same vector along the axis): one side plane per ring edge, then the mouth's cap, then the bottom's — N sides and two caps (a
 *  quadrilateral's four sides, exactly as before; a round-ended mortise's stadium, fu 898). The caps are pushed OUT by `push`
 *  (PRISM_EPS by default; `0`, the exact prism, for `throughSlotPieces`). A TAPERED one (a flared mortise, whose rings differ): each side
 *  plane holds its own ring edge and that edge's own generator; a straight prism is computed as it always was, to the bit. */
export function prismPlanes(mouth: readonly V3[], bottom: readonly V3[], push = PRISM_EPS): Plane[] {
  const n = mouth.length;
  const c: V3 = [0, 0, 0];
  for (const p of [...mouth, ...bottom]) for (let i = 0; i < 3; i += 1) c[i] += p[i]! / (2 * n);
  const axis = unit([bottom[0]![0] - mouth[0]![0], bottom[0]![1] - mouth[0]![1], bottom[0]![2] - mouth[0]![2]]);
  const generator = (i: number): V3 => [bottom[i]![0] - mouth[i]![0], bottom[i]![1] - mouth[i]![1], bottom[i]![2] - mouth[i]![2]];
  const g0 = generator(0);
  const tapered = mouth.some((_, i) => len(at(generator(i), -1, g0)) > EPS);
  const inward = (n: V3, p: V3, push: number): Plane => {
    const u = unit(n);
    const k = dot(u, c) - dot(u, p) < 0 ? -1 : 1;
    const nn: V3 = [k * u[0], k * u[1], k * u[2]];
    return { n: nn, d: -dot(nn, p) + push };
  };
  const out: Plane[] = [];
  for (let i = 0; i < n; i += 1) {
    const a = mouth[i]!, b = mouth[(i + 1) % n]!;
    out.push(inward(cross([b[0] - a[0], b[1] - a[1], b[2] - a[2]], tapered ? generator(i) : axis), a, 0));
  }
  // The caps: the mouth's and the bottom's planes are parallel (the bottom is parallel to the face).
  const [m0, m1, ml] = [mouth[0]!, mouth[1]!, mouth[n - 1]!];
  const fn = cross([m1[0] - m0[0], m1[1] - m0[1], m1[2] - m0[2]], [ml[0] - m0[0], ml[1] - m0[1], ml[2] - m0[2]]);
  out.push(inward(fn, m0, push));
  out.push(inward(fn, bottom[0]!, push));
  return out;
}

/** A segment clipped to the half-spaces' intersection (closed, EPS), or null when nothing of it is left. */
export function clipSegment(planes: readonly Plane[], A: V3, E: V3): [V3, V3] | null {
  let t0 = 0, t1 = 1;
  for (const q of planes) {
    const ga = dot(q.n, A) + q.d, ge = dot(q.n, E) + q.d;
    if (ga < -EPS && ge < -EPS) return null;
    if (ga < -EPS) t0 = Math.max(t0, ga / (ga - ge));
    else if (ge < -EPS) t1 = Math.min(t1, ga / (ga - ge));
  }
  if (t1 - t0 <= EPS) return null;
  const at = (t: number): V3 => (t === 0 ? A : t === 1 ? E : [A[0] + t * (E[0] - A[0]), A[1] + t * (E[1] - A[1]), A[2] + t * (E[2] - A[2])]);
  return [at(t0), at(t1)];
}

/*
 * ---- Convex pieces (through splines spec §4a) ----
 */

/** A convex polytope as half-spaces (`n·x + d ≥ 0` inside, unit n), its vertices and its volume. `seams` (fu 804, an eased key's
 *  pieces, `keySolids.ts`): the planes of its faces that lie whole against another piece of the same solid, never drawn. */
export interface ConvexPiece { planes: Plane[]; verts: V3[]; volume: number; seams?: Plane[] }

/** A vertex satisfies every plane to this (the brief's 1e-12); two vertices closer than VERT_TOL are one; a piece of at most
 *  VOL_EPS cubic inches is empty (a sliver left where a region's face lies on one of the piece's own). */
const SAT = 1e-12;
const VERT_TOL = 1e-10;
const ON_FACE = 1e-9;
const VOL_EPS = 1e-12;

/** The planes with coincident duplicates dropped (same unit normal and offset): a duplicate would count its face twice. */
function uniquePlanes(planes: readonly Plane[]): Plane[] {
  const out: Plane[] = [];
  for (const q of planes) if (!out.some((p) => dot(p.n, q.n) > 1 - 1e-12 && Math.abs(p.d - q.d) <= VERT_TOL)) out.push(q);
  return out;
}

/**
 * The convex piece the planes bound, or null when it is empty (fewer than four vertices, or volume ≤ VOL_EPS). Its vertices
 * are the intersection points of every three planes that satisfy all of them (to SAT), deduplicated. Its volume is the hull's,
 * summed as pyramids from the vertices' centroid over each face (each face fanned into triangles: tetrahedra from the centroid).
 */
export function convexPiece(planes: readonly Plane[]): ConvexPiece | null {
  const ps = uniquePlanes(planes);
  const verts: V3[] = [];
  for (let i = 0; i < ps.length; i += 1) for (let j = i + 1; j < ps.length; j += 1) for (let k = j + 1; k < ps.length; k += 1) {
    const [a, b, c] = [ps[i]!, ps[j]!, ps[k]!];
    const bc = cross(b.n, c.n);
    const det = dot(a.n, bc);
    if (!(Math.abs(det) > 1e-12)) continue;
    // n_a·x = −d_a etc.: Cramer's rule in cross-product form.
    const ca = cross(c.n, a.n), ab = cross(a.n, b.n);
    const x: V3 = [0, 1, 2].map((m) => (-a.d * bc[m]! - b.d * ca[m]! - c.d * ab[m]!) / det) as V3;
    if (!ps.every((q) => dot(q.n, x) + q.d >= -SAT)) continue;
    if (!verts.some((v) => len([v[0] - x[0], v[1] - x[1], v[2] - x[2]]) <= VERT_TOL)) verts.push(x);
  }
  if (verts.length < 4) return null;
  const c: V3 = [0, 0, 0];
  for (const v of verts) for (let m = 0; m < 3; m += 1) c[m] += v[m]! / verts.length;
  let volume = 0;
  for (const q of ps) {
    const on = verts.filter((v) => Math.abs(dot(q.n, v) + q.d) <= ON_FACE);
    if (on.length < 3) continue;
    // Order the face's vertices about its centroid, in the plane's own basis, and sum the fan's areas.
    const fc: V3 = [0, 0, 0];
    for (const v of on) for (let m = 0; m < 3; m += 1) fc[m] += v[m]! / on.length;
    const e1 = unit(Math.abs(q.n[0]) < 0.9 ? cross(q.n, [1, 0, 0]) : cross(q.n, [0, 1, 0]));
    const e2 = cross(q.n, e1);
    const ang = (v: V3) => { const r: V3 = [v[0] - fc[0], v[1] - fc[1], v[2] - fc[2]]; return Math.atan2(dot(r, e2), dot(r, e1)); };
    const ring = [...on].sort((x, y) => ang(x) - ang(y));
    let area = 0;
    for (let m = 0; m < ring.length; m += 1) {
      const p0 = ring[m]!, p1 = ring[(m + 1) % ring.length]!;
      area += dot(cross([p0[0] - fc[0], p0[1] - fc[1], p0[2] - fc[2]], [p1[0] - fc[0], p1[1] - fc[1], p1[2] - fc[2]]), q.n) / 2;
    }
    volume += (Math.abs(area) * (dot(q.n, c) + q.d)) / 3;
  }
  if (!(volume > VOL_EPS)) return null;
  return { planes: ps, verts, volume };
}

/** The box's six faces as planes facing INTO it, in DIMENSION_ORDER, min face then max face. */
function boxFaces(r: Region): Plane[] {
  const out: Plane[] = [];
  DIMENSION_ORDER.forEach((d, i) => {
    const lo: V3 = [0, 0, 0]; lo[i] = 1;
    const hi: V3 = [0, 0, 0]; hi[i] = -1;
    out.push({ n: lo, d: -r[d][0] }, { n: hi, d: r[d][1] });
  });
  return out;
}
const flipPlane = (q: Plane): Plane => ({ n: [-q.n[0] + 0, -q.n[1] + 0, -q.n[2] + 0], d: -q.d + 0 });

/**
 * Convex pieces minus an axis-aligned box (spec §4a): each piece P is replaced by `P ∩ outside(face i) ∩ inside(faces 1..i−1)`
 * over the box's six faces i, so the new pieces are convex, disjoint but for shared faces, and their union is P minus the box's
 * open interior. Empty pieces are dropped.
 */
export function piecesMinusBox(pieces: readonly ConvexPiece[], r: Region): ConvexPiece[] {
  const faces = boxFaces(r);
  return pieces.flatMap((p) => faces.flatMap((f, i) => {
    const q = convexPiece([...p.planes, flipPlane(f), ...faces.slice(0, i)]);
    return q ? [q] : [];
  }));
}

/**
 * The stadium inside a rectangular mortise's mouth and bottom (round-ended mortises spec §4, fu 898; a round cut tenon's section too, fu 926): the ONE builder. Lives here, beside `prismPlanes`, so `rectTenons.ts` can read it without an import cycle through `mortises.ts`. The ends of
 * the LONGER section side are half circles of radius `min(L, S) / 2` (`L` = edge 0→1, `S` = edge 0→3), each `perEnd` chords with every
 * vertex ON the arc (inscribed: the drawn air is never larger than the real air). The ring winds as the rectangle does (0 → 1 → 2 → 3)
 * and vertex i of `bottom` is the same section point on the bottom rectangle, so `prismPlanes(mouth, bottom)` is the stadium prism.
 * A square section (L == S within 1e-9 of the larger, decided before the orientation) is a circle of `2 · perEnd` vertices (the
 * arcs' shared ends emitted once); otherwise each
 * ring has `2 · (perEnd + 1)` vertices. Reads only the corners, so the rectangle must be a rectangle (a tilted mortise is never
 * round-ended, C10).
 */
export function stadiumRings(mouth: readonly V3[], bottom: readonly V3[], perEnd: number): { mouth: V3[]; bottom: V3[] } {
  const L = len(sub3(mouth[1]!, mouth[0]!));
  const S = len(sub3(mouth[3]!, mouth[0]!));
  // Section points as fractions (a along 0→1, b along 0→3) of a rectangle, so the bottom ring reuses them on its own corners.
  const pts: [number, number][] = [];
  const arc = (ca: number, cb: number, r: number, from: number, skipEnds: boolean) => {
    for (let k = skipEnds ? 1 : 0; k <= (skipEnds ? perEnd - 1 : perEnd); k += 1) {
      const t = from + (k * Math.PI) / perEnd;
      pts.push([ca + r * Math.cos(t), cb + r * Math.sin(t)]);
    }
  };
  // A square section is a CIRCLE, decided ONCE with a relative tolerance and before the orientation: the corners are computed, so
  // a stored `long == short` can come out a ULP apart either way, and a stadium with ~0-length straight sides would make a noise or
  // NaN side plane (final review I1: open mesh edges, the centre not air).
  if (Math.abs(L - S) <= 1e-9 * Math.max(L, S)) {
    const r = Math.min(L, S) / 2;
    arc(r, r, r, -Math.PI / 2, false);
    arc(r, r, r, Math.PI / 2, true);
  } else if (L > S) {
    const r = S / 2;
    arc(L - r, r, r, -Math.PI / 2, false);
    arc(r, r, r, Math.PI / 2, false);
  } else {
    const r = L / 2;
    arc(r, S - r, r, 0, false);
    arc(r, r, r, Math.PI, false);
  }
  const on = (q: readonly V3[]) => {
    const eA = sub3(q[1]!, q[0]!), eB = sub3(q[3]!, q[0]!);
    return pts.map(([a, b]) => [0, 1, 2].map((i) => q[0]![i]! + (a / L) * eA[i]! + (b / S) * eB[i]!) as V3);
  };
  return { mouth: on(mouth), bottom: on(bottom) };
}
const sub3 = (p: V3, q: V3): V3 => [p[0] - q[0], p[1] - q[1], p[2] - q[2]];

/**
 * The TRUE outward normal of `stadiumRings`' stadium (fu 1101) at a point `p` on (or near) its side: in the section plane, away from
 * the segment joining the two arcs' centres: on a straight side the side's own normal, on an arc the radial from its centre, so
 * every ring vertex gets the surface's normal and a flat meets its first chord without a crease. `rect` the same four corners
 * `stadiumRings` reads (any of a prism's section rectangles: the normal is along the section, so `p`'s depth does not matter). Read at the point, so a vertex a clip adds mid-wall is right too. For shading
 * only: nothing judged reads it (its readers: `bodies.ts` `tenonSurfaceNormal`, `grainTiling.ts` `mortisesMesh`, and a round
 * loose tenon's drawn half, `viewport/halfGeometry.ts`, fu 1102).
 */
export function stadiumNormal(rect: readonly V3[], p: readonly number[]): V3 {
  const eA = sub3(rect[1]!, rect[0]!), eB = sub3(rect[3]!, rect[0]!);
  const L = len(eA), S = len(eB);
  const uA: V3 = [eA[0] / L, eA[1] / L, eA[2] / L], uB: V3 = [eB[0] / S, eB[1] / S, eB[2] / S];
  const d = [p[0]! - rect[0]![0], p[1]! - rect[0]![1], p[2]! - rect[0]![2]];
  const a = d[0]! * uA[0] + d[1]! * uA[1] + d[2]! * uA[2], b = d[0]! * uB[0] + d[1]! * uB[1] + d[2]! * uB[2];
  const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
  // The centres' segment along the longer side; a square section's collapses to its centre (a circle) in either branch, so no
  // tolerance is needed here.
  let ca: number, cb: number;
  if (L > S) { const r = S / 2; ca = clamp(a, r, L - r); cb = r; }
  else { const r = L / 2; ca = r; cb = clamp(b, r, S - r); }
  const da = a - ca, db = b - cb;
  const l = Math.hypot(da, db);
  return [(da * uA[0] + db * uB[0]) / l, (da * uA[1] + db * uB[1]) / l, (da * uA[2] + db * uB[2]) / l];
}
