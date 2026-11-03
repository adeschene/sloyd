import type { Dimension } from './types';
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

/** `mortisePrism`'s construction for any prism given by its mouth and bottom corners (each a mouth corner + depth along the
 *  axis). */
export function prismPlanes(mouth: Quad, bottom: Quad): Plane[] {
  const c: V3 = [0, 0, 0];
  for (const p of [...mouth, ...bottom]) for (let i = 0; i < 3; i += 1) c[i] += p[i]! / 8;
  const axis = unit([bottom[0][0] - mouth[0][0], bottom[0][1] - mouth[0][1], bottom[0][2] - mouth[0][2]]);
  const inward = (n: V3, p: V3, push: number): Plane => {
    const u = unit(n);
    const k = dot(u, c) - dot(u, p) < 0 ? -1 : 1;
    const nn: V3 = [k * u[0], k * u[1], k * u[2]];
    return { n: nn, d: -dot(nn, p) + push };
  };
  const out: Plane[] = [];
  for (let i = 0; i < 4; i += 1) {
    const a = mouth[i]!, b = mouth[(i + 1) % 4]!;
    out.push(inward(cross([b[0] - a[0], b[1] - a[1], b[2] - a[2]], axis), a, 0));
  }
  // The caps: the mouth's and the bottom's planes are parallel (the bottom is parallel to the face).
  const fn = cross([mouth[1][0] - mouth[0][0], mouth[1][1] - mouth[0][1], mouth[1][2] - mouth[0][2]],
    [mouth[3][0] - mouth[0][0], mouth[3][1] - mouth[0][1], mouth[3][2] - mouth[0][2]]);
  out.push(inward(fn, mouth[0], PRISM_EPS));
  out.push(inward(fn, bottom[0], PRISM_EPS));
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
