import type { Board, RoundTenon } from './types';
import type { Vec3 } from './lineModel';
import { builtRectTenons, shoulderPlane, tenonSectionRing } from './rectTenons';
import { fromWorld, toWorld } from './snapPoints';
import { endCutOf, shoulderAt, slopedShoulder, bodyTenons, tenonSlope } from './roundTenons';
import { coneGenerators } from './holes';
import { keptHalfSpace, type V3 } from './angleCuts';

/** Inches: the hidden-line probe's step off the wood, 4 × drawing.ts' DRAW_EPS (curveDrawing.ts' PROBE, not imported: drawing.ts
 *  imports this file). */
const PROBE = 4e-6;

/**
 * A ROUND rect tenon's SILHOUETTE generators on paper (round-edged cut tenons spec §7, fu 926; the round mortise's rule,
 * `holeDrawing.ts`, fu 898 C11): its edges draw no facet lines (inv 16, `rectTenonSmoothPair`), so the outline's sides along the
 * tenon come from its own stadium. Ring vertex i (`tenonSectionRing`), from the shoulder to the tip, is a generator where the two
 * side facets meeting there face opposite ways to the view, or where a run of facets square to the view begins (a flat seen
 * edge-on is the outline's side, drawn once at its first vertex). Down the axis every facet is square to the view: none. World
 * points, each tagged with its tenon's id. Empty for a part with no built round tenon (every other drawing is unchanged).
 */
export function rectTenonSilhouettes(b: Board, toward: readonly number[]): { A: Vec3; E: Vec3; lift: Vec3; id: string }[] {
  if (!b.rectTenons) return [];
  const out: { A: Vec3; E: Vec3; lift: Vec3; id: string }[] = [];
  for (const t of builtRectTenons(b)) {
    if (t.ends !== 'round') continue;
    const sh = shoulderPlane(b, t);
    if (!sh) continue;
    const k = t.end === 'max' ? t.length : -t.length;
    const ring = tenonSectionRing(b, t);
    const at = (y: number, z: number, tip: boolean): Vec3 => {
      const x = -(sh.n[1] * y + sh.n[2] * z + sh.d) / sh.n[0];
      return toWorld(b, { length: x + (tip ? k : 0), width: y, thickness: z }) as Vec3;
    };
    const A = ring.map(([y, z]) => at(y, z, false));
    const E = ring.map(([y, z]) => at(y, z, true));
    const n = ring.length;
    const minus = (p: Vec3, q: Vec3): Vec3 => [p[0] - q[0], p[1] - q[1], p[2] - q[2]];
    const axis = minus(E[0]!, A[0]!);
    const facing = (i: number) => {
      const e = minus(A[(i + 1) % n]!, A[i]!);
      const c: Vec3 = [e[1] * axis[2] - e[2] * axis[1], e[2] * axis[0] - e[0] * axis[2], e[0] * axis[1] - e[1] * axis[0]];
      const d = c[0] * toward[0]! + c[1] * toward[1]! + c[2] * toward[2]!;
      return Math.abs(d) <= 1e-9 * Math.hypot(...e) * Math.hypot(...axis) * Math.hypot(toward[0]!, toward[1]!, toward[2]!) ? 0 : Math.sign(d);
    };
    const f = A.map((_, i) => facing(i));
    // Each facet's WORLD outward normal (away from the section's centre), for the probe lift below.
    const c = A.reduce((s, p) => [s[0] + p[0] / n, s[1] + p[1] / n, s[2] + p[2] / n] as Vec3, [0, 0, 0] as Vec3);
    const outward = A.map((p, i): Vec3 => {
      const q = A[(i + 1) % n]!, e = minus(q, p);
      const x: Vec3 = [e[1] * axis[2] - e[2] * axis[1], e[2] * axis[0] - e[0] * axis[2], e[0] * axis[1] - e[1] * axis[0]];
      const l = Math.hypot(...x);
      const m: Vec3 = [(p[0] + q[0]) / 2 - c[0], (p[1] + q[1]) / 2 - c[1], (p[2] + q[2]) / 2 - c[2]];
      const s = (x[0] * m[0] + x[1] * m[1] + x[2] * m[2]) < 0 ? -1 : 1;
      return [s * x[0] / l, s * x[1] / l, s * x[2] / l];
    });
    // The hidden-line PROBE lift (final review C1; `curveDrawing.ts`' `liftOff` rule): the line lies exactly on the tenon's convex
    // body, so drawView's occluders (grown by DRAW_EPS / 2) would read it as hidden by its own wood; stepping the probe PROBE out
    // along each viewer-facing adjacent facet's outward normal clears that. The drawn position is never moved.
    const lift = (i: number): Vec3 => {
      const out3: Vec3 = [0, 0, 0];
      for (const nn of [outward[(i + n - 1) % n]!, outward[i]!]) {
        if (nn[0] * toward[0]! + nn[1] * toward[1]! + nn[2] * toward[2]! <= 1e-9) continue;   // edge-on or facing away
        for (let j = 0; j < 3; j += 1) out3[j] = out3[j]! + PROBE * nn[j]!;
      }
      return out3;
    };
    for (let i = 0; i < n; i += 1) {
      const before = f[(i + n - 1) % n]!, after = f[i]!;
      if ((before !== 0 && after !== 0 && before !== after) || (before !== 0 && after === 0)) out.push({ A: A[i]!, E: E[i]!, lift: lift(i), id: t.id });
    }
  }
  return out;
}

/**
 * A TAPERED round tenon's SILHOUETTE generators on paper (fu 449, tapered sockets spec §5): its cone facets draw no lines between
 * them (`tenonSmoothPair`, inv 16), so its sides come from the true cone, `coneGenerators`' rule (the reamed bore's), each from the
 * shoulder (σ = 0) to where it leaves the wood: the end face (σ = the tenon's run to it) or, nearer, the end's miter plane. World
 * points, each lifted by PROBE along the cone's outward normal (the round rect tenon's hidden-line rule), tagged with the tenon's
 * id. Empty for a part with no built tapered tenon.
 */
export function taperedTenonSilhouettes(b: Board, toward: readonly number[]): { A: Vec3; E: Vec3; lift: Vec3; id: string }[] {
  if (!b.tenons) return [];
  const out: { A: Vec3; E: Vec3; lift: Vec3; id: string }[] = [];
  const o = fromWorld(b, [0, 0, 0]);
  const tw = fromWorld(b, [toward[0]!, toward[1]!, toward[2]!]);
  const d = [tw.length - o.length, tw.width - o.width, tw.thickness - o.thickness];
  for (const t of bodyTenons(b)) {
    const u = t.end === 'max' ? 1 : -1;
    const k = tenonSlope(t);
    const s = shoulderAt(b, t);
    const axis: V3 = [u, 0, 0];
    const X = (rho: V3, sg: number): V3 => [s + u * sg, b.width / 2 + (t.diameter / 2 - k * sg) * rho[1], b.thickness / 2 + (t.diameter / 2 - k * sg) * rho[2]];
    const c = endCutOf(b, t.end);
    const h = c && c !== 'other' ? keptHalfSpace(b, c) : null;
    for (const rho of coneGenerators(axis, k, d)) {
      let run = t.end === 'max' ? b.length - s : s;
      if (h) {
        // h(X(σ)) is linear in σ: its root, when it falls short of the end face, is where the miter takes the generator.
        const g = (p: V3) => h.n[0] * p[0] + h.n[1] * p[1] + h.n[2] * p[2] + h.d;
        const g0 = g(X(rho, 0)), g1 = g(X(rho, run));
        if (g1 < 0 && g0 > g1) run = (run * g0) / (g0 - g1);
      }
      const nl = Math.hypot(1, k);
      const n: V3 = [(k * u) / nl, rho[1] / nl, rho[2] / nl];
      // A sloped shoulder (fu 478): the generator starts where it meets the shoulder's plane, u·σ = m·(r − k·σ), m its rise along ρ.
      const m = slopedShoulder(t) ? (t.slopeWidth ?? 0) * rho[1] + (t.slopeThickness ?? 0) * rho[2] : 0;
      const A = X(rho, m === 0 ? 0 : (m * t.diameter) / 2 / (u + k * m)), E = X(rho, run);
      const W = (p: V3) => toWorld(b, { length: p[0], width: p[1], thickness: p[2] }) as Vec3;
      const wA = W(A), wn = W([A[0] + n[0], A[1] + n[1], A[2] + n[2]]);
      out.push({ A: wA, E: W(E), lift: [PROBE * (wn[0] - wA[0]), PROBE * (wn[1] - wA[1]), PROBE * (wn[2] - wA[2])], id: t.id });
    }
  }
  return out;
}

/**
 * The hidden-line probe lift for an edge on a TAPERED tenon `t` (fu 449; the silhouettes' rule above): PROBE along the cone's world
 * outward normal at the edge's midpoint, so an edge on a near-edge-on facet (the tip ring's ends) is not grazed hidden in its own
 * wood. The drawn position is never moved. `p`, `q` board-local.
 */
export function taperedEdgeLift(b: Board, t: RoundTenon, p: readonly number[], q: readonly number[]): Vec3 {
  const u = t.end === 'max' ? 1 : -1;
  const k = tenonSlope(t);
  const ry = (p[1]! + q[1]!) / 2 - b.width / 2, rz = (p[2]! + q[2]!) / 2 - b.thickness / 2;
  const r = Math.hypot(ry, rz), nl = Math.hypot(1, k);
  const n: V3 = r <= 1e-12 ? [u, 0, 0] : [(k * u) / nl, ry / r / nl, rz / r / nl];
  const W = (x: readonly number[]) => toWorld(b, { length: x[0]!, width: x[1]!, thickness: x[2]! }) as Vec3;
  const a = W(p), e = W([p[0]! + n[0], p[1]! + n[1], p[2]! + n[2]]);
  return [PROBE * (e[0] - a[0]), PROBE * (e[1] - a[1]), PROBE * (e[2] - a[2])];
}
