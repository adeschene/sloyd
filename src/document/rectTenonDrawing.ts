import type { Board } from './types';
import type { Vec3 } from './lineModel';
import { builtRectTenons, shoulderPlane, tenonSectionRing } from './rectTenons';
import { toWorld } from './snapPoints';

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
