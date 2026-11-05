import { describe, expect, it } from 'vitest';
import { BISCUIT_ARC_STEP, biscuitLens, slotFace, slotHull, slotPlanes, slotPrism } from './miterSlots';
import { miterCut, miterRatio, type MiterFields, type V3 } from './angleCuts';
import { cross, dot, hullsMeet, len, type Hull } from './hulls';
import { biscuitArcRadius, biscuitSpec } from './biscuitModel';
import { createBoard } from './document';
import { boxParts, stile } from './splineFixtures';
import type { AngleCut, Board, CutFrom, MiterSlot } from './types';

/*
 * Biscuits Task 2 (biscuits spec §3.1): the lens, DRAWN (inscribed: vertices on the arc) and JUDGED (circumscribed: tangent
 * intersections), and `slotHull` / `slotPlanes` reading the judged lens for a biscuit slot, byte for byte as before otherwise.
 */

const ENDS: CutFrom[] = ['min', 'max'];
const SIDES: CutFrom[] = ['min', 'max'];
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const TOL = 1e-9;

function mitered(dims: { length: number; width: number; thickness: number }, f: MiterFields): Board {
  const b = createBoard({ name: 'P', ...dims });
  return { ...b, angleCuts: [{ id: 'm', ...miterCut(f, b) } as AngleCut] };
}

const S10 = biscuitSpec('10');

/** A #10 slot planned at `biscuitSpec('10')`'s numbers, centred on the face (or at `inset` from the min side), min/min encoded. */
function slotOn(b: Board, end: CutFrom, o: { inset?: number } = {}): MiterSlot {
  const f = slotFace(b, end)!;
  return {
    id: 's', end, stationFrom: 'min', station: (f.U - S10.long) / 2, long: S10.long,
    insetFrom: 'min', inset: o.inset ?? (f.V - S10.short) / 2, short: S10.short, depth: S10.depth, biscuit: '10',
  };
}

/** Every part/end the lens is tested on: frame miters (across the width) and case miters (across the thickness), 45° and 30°,
 *  both ends, both long sides; the fixtures' stile and box front; centred and off-centre insets. */
function* cases(): Generator<{ label: string; b: Board; s: MiterSlot }> {
  for (const ratio of [1, miterRatio(30)]) {
    for (const end of ENDS) for (const longSide of SIDES) {
      const fr = mitered({ length: 20, width: 3, thickness: 0.75 }, { end, across: 'width', longSide, ratio });
      yield { label: `frame ${ratio} ${end} ${longSide}`, b: fr, s: slotOn(fr, end) };
      yield { label: `frame ${ratio} ${end} ${longSide} off`, b: fr, s: slotOn(fr, end, { inset: 0.1 }) };
      const cs = mitered({ length: 20, width: 10, thickness: 0.75 }, { end, across: 'thickness', longSide, ratio });
      yield { label: `case ${ratio} ${end} ${longSide}`, b: cs, s: slotOn(cs, end) };
    }
    for (const outer of [-1, 1] as const) {
      const st = stile('L', 'Left', 0, outer, { width: 2.5, ratio });
      for (const end of ENDS) yield { label: `stile ${ratio} ${outer} ${end}`, b: st, s: slotOn(st, end) };
    }
  }
  const front = boxParts(0.75)[0]!;
  for (const end of ENDS) yield { label: `box front ${end}`, b: front, s: slotOn(front, end) };
}

/** A point in the slot's (u, v, n) frame, from the mouth's first corner. */
function frameOf(b: Board, s: MiterSlot) {
  const f = slotFace(b, s.end)!;
  const m0 = slotPrism(b, s)!.mouth[0];
  return (p: V3): [number, number, number] => { const d = sub(p, m0); return [dot(d, f.u), dot(d, f.v), dot(d, f.n)]; };
}

/** The arc's centre, from the mouth and n independently of the code under test: the chord's midpoint, r − depth outside. */
function centreOf(b: Board, s: MiterSlot, near: boolean): V3 {
  const f = slotFace(b, s.end)!;
  const m = slotPrism(b, s)!.mouth;
  const [A, B] = near ? [m[0], m[1]] : [m[3], m[2]];
  const r = biscuitArcRadius(s.long!, s.depth);
  const mid: V3 = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2, (A[2] + B[2]) / 2];
  return [mid[0] - (r - s.depth) * f.n[0], mid[1] - (r - s.depth) * f.n[1], mid[2] - (r - s.depth) * f.n[2]];
}

/** p inside the closed convex polygon `poly` (2D, any winding), to TOL. */
function inPolygon(poly: [number, number][], p: [number, number]): boolean {
  let sign = 0;
  for (let i = 0; i < poly.length; i += 1) {
    const a = poly[i]!, c = poly[(i + 1) % poly.length]!;
    const e: [number, number] = [c[0] - a[0], c[1] - a[1]];
    const l = Math.hypot(e[0], e[1]);
    if (l === 0) continue;
    const z = (e[0] * (p[1] - a[1]) - e[1] * (p[0] - a[0])) / l;
    if (Math.abs(z) <= TOL) continue;
    const s = Math.sign(z);
    if (sign === 0) sign = s;
    else if (s !== sign) return false;
  }
  return true;
}

describe('biscuitLens (biscuits spec §3.1)', () => {
  it('BISCUIT_ARC_STEP is arcChords\' step for an arc of the blade at CURVE_TOLERANCE', () => {
    expect(BISCUIT_ARC_STEP).toBe(2 * Math.acos(1 - 0.005 / (50 / 25.4)));
  });

  it('is null on a slot with no biscuit, and on a biscuit slot with no usable miter', () => {
    const b = mitered({ length: 20, width: 3, thickness: 0.75 }, { end: 'max', across: 'width', longSide: 'min', ratio: 1 });
    const s = slotOn(b, 'max');
    const { biscuit: _drop, ...plain } = s;
    expect(biscuitLens(b, plain, 'drawn')).toBeNull();
    expect(biscuitLens(b, plain, 'judged')).toBeNull();
    expect(biscuitLens(b, { ...s, end: 'min' }, 'drawn')).toBeNull();
  });

  it('drawn: every vertex on the circle, the ends the mouth corners exactly, the deepest `depth` from the face', () => {
    for (const { label, b, s } of cases()) {
      const lens = biscuitLens(b, s, 'drawn')!;
      expect(lens, label).not.toBeNull();
      const m = slotPrism(b, s)!.mouth;
      expect(lens.mouth, label).toStrictEqual(m);
      const r = biscuitArcRadius(s.long!, s.depth);
      const toFrame = frameOf(b, s);
      for (const [poly, near] of [[lens.near, true], [lens.far, false]] as const) {
        const c = centreOf(b, s, near);
        for (const p of poly) expect(Math.abs(len(sub(p, c)) - r), label).toBeLessThanOrEqual(TOL);
        expect(poly[0], label).toStrictEqual(near ? m[0] : m[3]);
        expect(poly[poly.length - 1], label).toStrictEqual(near ? m[1] : m[2]);
        const deepest = Math.max(...poly.map((p) => toFrame(p)[2]));
        expect(Math.abs(deepest - s.depth), label).toBeLessThanOrEqual(TOL);
        // More than the chord: the arc is sampled, at a step no wider than BISCUIT_ARC_STEP.
        expect(poly.length, label).toBeGreaterThanOrEqual(4);
        for (let i = 1; i < poly.length; i += 1) {
          const a = sub(poly[i - 1]!, c), e = sub(poly[i]!, c);
          expect(Math.atan2(len(cross(a, e)), dot(a, e)), label).toBeLessThanOrEqual(BISCUIT_ARC_STEP + 1e-12);
        }
      }
    }
  });

  it('judged: every vertex at ≥ r from the centre, containing the drawn lens, its deepest within the sagitta bound', () => {
    for (const { label, b, s } of cases()) {
      const judged = biscuitLens(b, s, 'judged')!;
      const drawn = biscuitLens(b, s, 'drawn')!;
      expect(judged.mouth, label).toStrictEqual(slotPrism(b, s)!.mouth);
      const r = biscuitArcRadius(s.long!, s.depth);
      const toFrame = frameOf(b, s);
      for (const [jp, dp, near] of [[judged.near, drawn.near, true], [judged.far, drawn.far, false]] as const) {
        const c = centreOf(b, s, near);
        for (const p of jp) expect(len(sub(p, c)), label).toBeGreaterThanOrEqual(r - TOL);
        // Strictly outside the circle between the ends: the tangent intersections, not the arc's own points.
        for (const p of jp.slice(1, -1)) expect(len(sub(p, c)), label).toBeGreaterThan(r + 1e-12);
        const poly = jp.map((p) => { const q = toFrame(p); return [q[0], q[2]] as [number, number]; });
        for (const p of dp) { const q = toFrame(p); expect(inPolygon(poly, [q[0], q[2]]), label).toBe(true); }
        const deepest = Math.max(...jp.map((p) => toFrame(p)[2]));
        expect(deepest, label).toBeLessThanOrEqual(s.depth + r * (1 / Math.cos(BISCUIT_ARC_STEP / 2) - 1) + TOL);
        expect(jp[0], label).toStrictEqual(near ? judged.mouth[0] : judged.mouth[3]);
        expect(jp[jp.length - 1], label).toStrictEqual(near ? judged.mouth[1] : judged.mouth[2]);
      }
    }
  });

  it('judged: the TRUE arc, sampled densely (240 points a wall), lies inside the judged polygon, a major arc included', () => {
    // Containment between the drawn vertices, not only at them (Task 2 review). The major arc (depth 0.75·long, which `size`
    // faults) is the case where the lens leaves slotPrism's box: it must still contain the true segment.
    const wide = mitered({ length: 20, width: 8, thickness: 0.75 }, { end: 'max', across: 'width', longSide: 'min', ratio: 1 });
    const major = { ...slotOn(wide, 'max'), depth: 0.75 * S10.long };
    const all = [...cases(), { label: 'major arc', b: wide, s: major }];
    const K = 240;
    for (const { label, b, s } of all) {
      const judged = biscuitLens(b, s, 'judged')!;
      const r = biscuitArcRadius(s.long!, s.depth);
      const toFrame = frameOf(b, s);
      for (const [jp, near] of [[judged.near, true], [judged.far, false]] as const) {
        const c = toFrame(centreOf(b, s, near));
        const poly = jp.map((p) => { const q = toFrame(p); return [q[0], q[2]] as [number, number]; });
        // The arc's ends in the (u, n) plane from the centre: the chord's ends at n = 0, u = 0 and long.
        const a0 = Math.atan2(0 - c[0], 0 - c[2]), a1 = Math.atan2(s.long! - c[0], 0 - c[2]);
        for (let i = 0; i <= K; i += 1) {
          const phi = a0 + ((a1 - a0) * i) / K;
          const q: [number, number] = [c[0] + r * Math.sin(phi), c[2] + r * Math.cos(phi)];
          expect(inPolygon(poly, q), `${label} ${near ? 'near' : 'far'} ${i}`).toBe(true);
        }
      }
    }
  });

  it('both kinds lie inside slotPrism\'s box, near at v = 0 and far at v = short', () => {
    for (const { label, b, s } of cases()) {
      const toFrame = frameOf(b, s);
      for (const kind of ['drawn', 'judged'] as const) {
        const lens = biscuitLens(b, s, kind)!;
        for (const [poly, v] of [[lens.near, 0], [lens.far, s.short]] as const) for (const p of poly) {
          const [pu, pv, pn] = toFrame(p);
          expect(pu, label).toBeGreaterThanOrEqual(-TOL);
          expect(pu, label).toBeLessThanOrEqual(s.long! + TOL);
          expect(Math.abs(pv - v), label).toBeLessThanOrEqual(TOL);
          expect(pn, label).toBeGreaterThanOrEqual(-TOL);
          expect(pn, label).toBeLessThanOrEqual(s.depth + TOL);
        }
      }
    }
  });

  it('every encoding (stationFrom min/max × insetFrom min/max) gives the same points', () => {
    for (const { label, b, s } of cases()) {
      const f = slotFace(b, s.end)!;
      const st = { stationFrom: 'max' as const, station: f.U - s.station! - s.long! };
      const ins = { insetFrom: 'max' as const, inset: f.V - s.inset - s.short };
      for (const flipped of [{ ...s, ...st }, { ...s, ...ins }, { ...s, ...st, ...ins }] as MiterSlot[]) for (const kind of ['drawn', 'judged'] as const) {
        const a = biscuitLens(b, s, kind)!, c = biscuitLens(b, flipped, kind)!;
        for (const k of ['near', 'far'] as const) {
          expect(c[k].length, label).toBe(a[k].length);
          a[k].forEach((p, i) => expect(len(sub(p, c[k][i]!)), label).toBeLessThanOrEqual(TOL));
        }
      }
    }
  });
});

describe('slotHull / slotPlanes on a biscuit slot (biscuits spec §3.1, C5)', () => {
  it('the hull is the judged lens: its vertices, the sweep and every side as edges', () => {
    for (const { label, b, s } of cases()) {
      const j = biscuitLens(b, s, 'judged')!;
      const h = slotHull(b, s)!;
      expect(h.verts, label).toStrictEqual([...j.near, ...j.far]);
      expect(h.edges[0], label).toStrictEqual(sub(j.far[0]!, j.near[0]!));
      expect(h.edges.length, label).toBe(1 + j.near.length);
    }
  });

  it('the planes contain the judged lens and exclude the box\'s floor corners (the lens, not the box)', () => {
    for (const { label, b, s } of cases()) {
      const j = biscuitLens(b, s, 'judged')!;
      const planes = slotPlanes(b, s)!;
      for (const q of planes) expect(Math.abs(len(q.n) - 1), label).toBeLessThanOrEqual(1e-12);
      for (const p of [...j.near, ...j.far]) for (const q of planes) expect(dot(q.n, p) + q.d, label).toBeGreaterThanOrEqual(-1e-12);
      const floor = slotPrism(b, s)!.floor;
      for (const p of floor) expect(planes.some((q) => dot(q.n, p) + q.d < -1e-6), label).toBe(true);
      // The mouth plane is pushed OUT (PRISM_EPS), so a point a hair outside the face, mid-mouth, is still inside.
      const f = slotFace(b, s.end)!;
      const m = slotPrism(b, s)!.mouth;
      const mid: V3 = [(m[0][0] + m[2][0]) / 2 - 1e-9 * f.n[0], (m[0][1] + m[2][1]) / 2 - 1e-9 * f.n[1], (m[0][2] + m[2][2]) / 2 - 1e-9 * f.n[2]];
      expect(planes.every((q) => dot(q.n, mid) + q.d >= 0), label).toBe(true);
    }
  });

  it('a speck in the box\'s floor corner meets the plain slot\'s hull and not the biscuit slot\'s', () => {
    for (const { label, b, s } of cases()) {
      const f = slotFace(b, s.end)!;
      const floor = slotPrism(b, s)!.floor;
      // Just inside the box's −u, −v floor corner: the arc is ~0 deep at the chord's end, so this is far outside the lens.
      const c = [0, 1, 2].map((i) => floor[0][i]! + 0.01 * f.u[i]! + 0.01 * f.v[i]! - 0.01 * f.n[i]!) as V3;
      const e = 0.001;
      const speck: Hull = { verts: [c, [c[0] + e, c[1], c[2]], [c[0], c[1] + e, c[2]], [c[0], c[1], c[2] + e]], edges: [[1, 0, 0], [0, 1, 0], [0, 0, 1]] };
      const { biscuit: _drop, ...plain } = s;
      expect(hullsMeet(slotHull(b, plain)!, speck), label).toBe(true);
      expect(hullsMeet(slotHull(b, s)!, speck), label).toBe(false);
    }
  });
});

describe('slotHull / slotPlanes without biscuit: byte for byte as before (G5)', () => {
  // Pinned from the code BEFORE biscuits Task 2 (commit 99c4f51d), printed with −0 told apart.
  const b = stile('L', 'Left', 0, -1, { width: 2.5 });
  const s: MiterSlot = { id: 's', end: 'max', stationFrom: 'min', station: 0.75, long: 1.5, insetFrom: 'min', inset: 0.25, short: 0.125, depth: 0.375 };

  it('slotHull', () => {
    expect(slotHull(b, s)).toStrictEqual({
      verts: [
        [11.469669914110089, 0.5303300858899106, 0.24999999999999994], [10.409009742330268, 1.590990257669732, 0.24999999999999994],
        [10.409009742330268, 1.590990257669732, 0.3749999999999999], [11.469669914110089, 0.5303300858899106, 0.3749999999999999],
        [11.204504871165133, 0.2651650429449553, 0.24999999999999994], [10.143844699385312, 1.3258252147247767, 0.24999999999999994],
        [10.143844699385312, 1.3258252147247767, 0.3749999999999999], [11.204504871165133, 0.2651650429449553, 0.3749999999999999],
      ],
      edges: [[-0.2651650429449557, -0.2651650429449553, 0], [-1.060660171779821, 1.0606601717798214, 0], [0, 0, 0.12499999999999994]],
    });
  });

  it('slotPlanes', () => {
    expect(slotPlanes(b, s)).toStrictEqual([
      { n: [0, 0, 1], d: -0.24999999999999994 },
      { n: [0.7071067811865469, -0.707106781186548, 0], d: -6.235281374238562 },
      { n: [0, 0, -1], d: 0.3749999999999999 },
      { n: [-0.7071067811865469, 0.707106781186548, 0], d: 7.735281374238562 },
      { n: [-0.7071067811865477, -0.7071067811865475, -0], d: 8.48528147423857 },
      { n: [0.7071067811865477, 0.7071067811865475, 0], d: -8.110281274238572 },
    ]);
  });
});
