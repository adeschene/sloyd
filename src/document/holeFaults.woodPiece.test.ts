import { describe, expect, it } from 'vitest';
import { holeInstances, tiltedHole, type Hole } from './holes';
import { keptHalfSpace, type V3 } from './angleCuts';
import { cutEntry, holeFaults, holeInStock, type HoleFaultKind } from './holeFaults';
import { slotFace } from './miterSlots';
import type { Board, Dimension, HoleRow } from './types';
import snapshotRaw from './holeFaultsIdentity.snapshot.json?raw';
import { frameMiterPart, identityCases, squareToMiterRow } from './dowelledMiterFixtures';

/*
 * The fault rules on a tilted entering bore (dowelled miters spec §4): each rule judges the WOOD PIECE P, the cylinder from
 * the miter plane's crossing curve E to the bottom disc D, never the stored mouth (which lies in the miter's waste, often off
 * the stock face, spec §3.2). Every bound below is computed by hand from the 45° (or 30°) frame's geometry, or read off a
 * SAMPLED E (`sampleE`, the true crossing curve point by point), never from the code under test (inv 23).
 */

const R2 = Math.SQRT2;
const dot = (a: readonly number[], b: readonly number[]) => a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!;
const withRows = (b: Board, ...rs: HoleRow[]): Board => ({ ...b, holes: rs });
const hole = (b: Board, r: HoleRow): Hole => holeInstances(b, r)[0]!;
const faults = (b: Board, r: HoleRow) => holeFaults(withRows(b, r), r);
const kinds = (b: Board, r: HoleRow): HoleFaultKind[] => faults(b, r).map((f) => f.kind);
/** The 2 1/2" × 3/4" frame rail, 45°, mitered at max, long point at width 0 (`frameMiterPart`'s default). */
const FRAME = (o: { chamferSight?: boolean } = {}) => frameMiterPart({ width: 2.5, thickness: 0.75, ratio: 1, end: 'max', ...o });
const R = 0.125; // a 1/4" dowel

/*
 * The 45° frame's miter face, by hand: wood is x + w ≤ 12 (x the length, w the width), n = (−1, −1, 0)/√2 into the wood. The
 * face frame (`slotFace`): o = (12, 0, 0) the long point, u = (−1, 1, 0)/√2 (toward +width), v = +thickness; U = 2.5·√2,
 * V = 0.75. A dowel square to the face at (u, v) has E the disc of radius r about p = (12 − u/√2, u/√2, v), so E's width
 * extent is (u ± r)/√2 and its thickness extent v ± r. D is that disc moved `wood` along n: width (u − wood ± r)/√2.
 */
const at = (u: number, v = 0.375) => ({ u, v });

describe('breaks-out on the wood piece (spec §4)', () => {
  it('the frame and its face frame are as the hand numbers say', () => {
    const f = slotFace(FRAME(), 'max')!;
    expect(f.o).toEqual([12, 0, 0]);
    for (const [a, b] of [[f.u, [-1 / R2, 1 / R2, 0]], [f.v, [0, 0, 1]], [f.n, [-1 / R2, -1 / R2, 0]]] as const)
      for (let i = 0; i < 3; i += 1) expect(Math.abs(a[i]! - b[i]!)).toBeLessThan(1e-15);
    expect(Math.abs(f.U - 2.5 * R2)).toBeLessThan(1e-12);
  });

  it('a planned dowel whose stored mouth is off the face (past width 2.5) is clean', () => {
    const b = FRAME();
    const u = 0.6 * 2.5 * R2;
    const r = squareToMiterRow(b, 'max', at(u), 2 * R, 0.5);
    const h = hole(b, r);
    // the stored mouth: back along −n by u (to x = 12) — width 2u/√2 = 3.0, past the 2.5 face
    expect(Math.abs(h.centre[1] - 3)).toBeLessThan(1e-12);
    // the wood, by hand: E width (u ± r)/√2 ⊂ [1.41, 1.59]; D width (u − 0.5 ± r)/√2 ⊂ [1.05, 1.24]; thickness 0.375 ± r
    expect(cutEntry(withRows(b, r), h)?.cut).toBe('m');
    expect(faults(b, r)).toEqual([]);
  });

  it('the same dowel moved to u = r − 0.01 from the long point is breaks-out at width 0', () => {
    const b = FRAME();
    // E's width min (u − r)/√2 = −0.01/√2 < 0; it enters (run u/√2 ≈ 0.08, the spread ≈ 0)
    const r = squareToMiterRow(b, 'max', at(R - 0.01), 2 * R, 0.5);
    expect(cutEntry(withRows(b, r), hole(b, r))?.cut).toBe('m');
    expect(faults(b, r)[0]).toEqual({ index: 0, kind: 'breaks-out', edge: { dim: 'width', side: 'min' } });
  });

  it('E alone past the SIGHT edge is breaks-out; just inside it is clean (D lies deeper toward width 0)', () => {
    const b = FRAME();
    const U = 2.5 * R2;
    // E's width max (u + r)/√2: u = U − r + 0.01 puts it at 2.5 + 0.01/√2; D's max (u − 0.05 + r)/√2 = 2.5 − 0.04/√2, inside
    const out = squareToMiterRow(b, 'max', at(U - R + 0.01), 2 * R, 0.05);
    expect(cutEntry(withRows(b, out), hole(b, out))?.cut).toBe('m');
    expect(faults(b, out)).toEqual([{ index: 0, kind: 'breaks-out', edge: { dim: 'width', side: 'max' } }]);
    const inside = squareToMiterRow(b, 'max', at(U - R - 0.01), 2 * R, 0.05);
    expect(faults(b, inside)).toEqual([]);
  });

  it('the same dowel bored deep enough to put D past the outside edge (width 0) is breaks-out', () => {
    const b = FRAME();
    const u = 0.6 * 2.5 * R2;
    // D's width min (u − wood − r)/√2 < 0 once wood > u − r = 1.996; 2.1 gives −0.074. E stays inside.
    const r = squareToMiterRow(b, 'max', at(u), 2 * R, 2.1);
    expect(cutEntry(withRows(b, r), hole(b, r))?.cut).toBe('m');
    expect(faults(b, r)[0]).toEqual({ index: 0, kind: 'breaks-out', edge: { dim: 'width', side: 'min' } });
    // and 1.9 (D's min +0.068) is clean
    expect(faults(b, squareToMiterRow(b, 'max', at(u), 2 * R, 1.9))).toEqual([]);
  });

  it('P past the stock END (the length axis is judged too): a dowel at a short part\'s far end is breaks-out at length 0', () => {
    // A 2"-long rail: the face point at u = 0.6U has x = 2 − 1.5 = 0.5; D (wood 0.5 along n) has x = 0.5 − 0.5/√2 ± r/√2,
    // min 0.5 − 0.625/√2 = 0.058 — inside; wood 0.8 gives 0.5 − 0.925/√2 = −0.154, past x = 0. Widths stay inside
    // ((u − 0.8 ± r)/√2 ⊂ [0.84, 1.02]).
    const long = FRAME();
    const b: Board = { ...long, length: 2 };
    const u = 0.6 * 2.5 * R2;
    const ok = squareToMiterRow(b, 'max', at(u), 2 * R, 0.5);
    expect(cutEntry(withRows(b, ok), hole(b, ok))?.cut).toBe('m');
    expect(faults(b, ok)).toEqual([]);
    const past = squareToMiterRow(b, 'max', at(u), 2 * R, 0.8);
    expect(faults(b, past).find((f) => f.kind === 'breaks-out')).toEqual({ index: 0, kind: 'breaks-out', edge: { dim: 'length', side: 'min' } });
  });
});

/** The TRUE crossing curve E, sampled (an oracle independent of the closed form): `k` generators on the rim of the disc square
 *  to the bit, each slid along the bit onto the plane n·x + d = 0. */
function sampleE(h: Hole, n: V3, d: number, k = 7200): V3[] {
  const L = Math.hypot(...h.bit);
  const b = h.bit.map((x) => x / L);
  const a0 = [0, 0, 1];
  const w1 = (() => { const p = a0.map((x, i) => x - dot(a0, b) * b[i]!); const m = Math.hypot(...p); return p.map((x) => x / m); })();
  const w2 = [b[1]! * w1[2]! - b[2]! * w1[1]!, b[2]! * w1[0]! - b[0]! * w1[2]!, b[0]! * w1[1]! - b[1]! * w1[0]!];
  const out: V3[] = [];
  for (let j = 0; j < k; j += 1) {
    const t = (2 * Math.PI * j) / k;
    const p = h.centre.map((c, i) => c + h.radius * (Math.cos(t) * w1[i]! + Math.sin(t) * w2[i]!));
    const s = -(dot(n, p) + d) / dot(n, h.bit);
    out.push(p.map((x, i) => x + s * h.bit[i]!) as V3);
  }
  return out;
}

/** A single dowel through the max-end miter of `b` along `q` (into the wood, not unit) from the face point `p`: the stored row
 *  is the axis taken back along the bit to the end plane, as `squareToMiterRow` does for q = n. */
function rowAlong(b: Board, p: V3, q: V3, wood: number, id = 'd'): HoleRow {
  const bit = q.map((x) => x / Math.abs(q[0]!));
  const s = (p[0] - b.length) / bit[0]!; // axial, > 0
  const m = p.map((x, i) => x - s * bit[i]!);
  const side = (i: 1 | 2, dim: Dimension) => (m[i]! >= 0 ? { from: 'min' as const, at: m[i]!, sign: 1 } : { from: 'max' as const, at: b[dim] - m[i]!, sign: -1 });
  const w = side(1, 'width');
  const t = side(2, 'thickness');
  const tiltAlong = bit[1]! * w.sign;
  const tiltAcross = bit[2]! * t.sign;
  return {
    id, face: 'length', from: 'max', diameter: 2 * R, depth: s * Math.hypot(...bit) + wood, along: 'width', alongFrom: w.from, station: w.at,
    count: 1, pitch: 0, acrossFrom: t.from, inset: t.at, ...(tiltAlong !== 0 ? { tiltAlong } : {}), ...(tiltAcross !== 0 ? { tiltAcross } : {}),
  };
}

describe('breaks-out: E\'s extent with a bit OFF the miter normal (E an ellipse; the closed form\'s sign is judged)', () => {
  // A 30° frame miter (wood x + w·tan 30° ≤ 12) and a bit leaned 0.2 along the face's u from the normal: E is an ellipse whose
  // width half-extent (sampled) differs by ~0.016 from the one a flipped n·(g·b̂)/(n·b̂) term gives. E's width max is put 0.005
  // either side of the 2.5 edge; D runs toward width 0 and stays inside.
  const b = frameMiterPart({ width: 2.5, thickness: 0.75, ratio: Math.tan(Math.PI / 6), end: 'max' });
  const f = slotFace(b, 'max')!;
  const k = keptHalfSpace(b, b.angleCuts[0]!)!;
  const q: V3 = [0, 1, 2].map((i) => f.n[i]! + 0.2 * f.u[i]!) as V3;
  const placed = (edgeGap: number): HoleRow => {
    // E's shape does not depend on where it sits: measure its width half-extent once (a probe at mid-face), then place p
    const probe = rowAlong(b, [0, 1, 2].map((i) => f.o[i]! + 0.5 * f.U * f.u[i]! + 0.5 * f.V * f.v[i]!) as V3, q, 0.3);
    const ph = hole(b, probe);
    const e = sampleE(ph, k.n, k.d);
    const pw = e.reduce((s, x) => s + x[1], 0) / e.length;
    const half = Math.max(...e.map((x) => x[1])) - pw;
    const u = (2.5 - edgeGap - half) / f.u[1]!;
    return rowAlong(b, [0, 1, 2].map((i) => f.o[i]! + u * f.u[i]! + 0.5 * f.V * f.v[i]!) as V3, q, 0.3);
  };

  it('the fixture: an ellipse (E\'s width half-extent off the circle\'s), entering, E\'s sampled width max as placed', () => {
    for (const gap of [0.005, -0.005]) {
      const r = placed(gap);
      const h = hole(b, r);
      expect(tiltedHole(h)).toBe(true);
      expect(cutEntry(withRows(b, r), h)?.cut).toBe('m');
      const e = sampleE(h, k.n, k.d);
      expect(Math.abs(Math.max(...e.map((x) => x[1])) - (2.5 - gap))).toBeLessThan(1e-6);
      // D's width max (its centre ± r·√(1 − b̂_w²)) well inside
      const L = Math.hypot(...h.bit);
      const far = h.centre[1] + h.reach * h.bit[1];
      expect(far + h.radius * Math.sqrt(1 - (h.bit[1] / L) ** 2)).toBeLessThan(2.5 - 0.05);
    }
  });

  it('E just inside the sight edge is clean; just past it is breaks-out at width max', () => {
    expect(faults(b, placed(0.005))).toEqual([]);
    expect(faults(b, placed(-0.005))).toEqual([{ index: 0, kind: 'breaks-out', edge: { dim: 'width', side: 'max' } }]);
  });
});

describe('off-flat on the wood piece (spec §4)', () => {
  it('a sight-edge chamfer only the AIR run reaches is clean (the stored mouth\'s rim is on its removed side)', () => {
    const b = FRAME({ chamferSight: true });
    const u = 0.6 * 2.5 * R2;
    const r = squareToMiterRow(b, 'max', at(u), 2 * R, 0.5);
    const h = hole(b, r);
    const chamfer = keptHalfSpace(b, b.angleCuts.find((c) => c.kind === 'chamfer')!)!;
    // the stored mouth is in the chamfer's waste (today's off-flat)
    expect(dot(chamfer.n, h.centre) + chamfer.d).toBeLessThan(-0.1);
    // the chamfer keeps (2.5 − w) + (0.75 − t) ≥ 1/8. Over E, w + t peaks at (u/√2 + 0.375) + r·√(1/2 + 1) = 2.03, far under
    // 3.125; D is deeper toward width 0.
    expect(faults(b, r)).toEqual([]);
  });

  it('a sight-edge chamfer E reaches is off-flat', () => {
    const b = FRAME({ chamferSight: true });
    const U = 2.5 * R2;
    // u = U − r − 0.01, v = 0.75 − r − 0.01: E stays inside the box (width max 2.5 − 0.01/√2, thickness max 0.74), and
    // w + t over E peaks at u/√2 + v + r·√1.5 = 3.0195 + 0.1531 = 3.1726 > 3.125: 0.048 into the chamfer's waste.
    const r = squareToMiterRow(b, 'max', at(U - R - 0.01, 0.75 - R - 0.01), 2 * R, 0.5);
    expect(cutEntry(withRows(b, r), hole(b, r))?.cut).toBe('m');
    expect(faults(b, r)).toEqual([{ index: 0, kind: 'off-flat' }]);
    // and without the chamfer it is clean (the off-flat is the chamfer's)
    expect(faults(FRAME(), r)).toEqual([]);
  });

  it('a rabbet whose region P\'s box touches is off-flat', () => {
    // P's thickness extent is 0.375 ± r = [0.25, 0.5] (the bit has no thickness component); its width [1.058, 1.588]. A rabbet
    // in the back face (thickness 0 to 0.26) over width [1.2, 2.5] reaches 0.01 into it.
    const b0 = FRAME();
    const rabbet = { id: 'r', face: 'thickness' as const, from: 'min' as const, across: 'length' as const, offset: 1.2, width: 1.3, stopMin: 0, stopMax: 0 };
    const r = squareToMiterRow(b0, 'max', at(0.6 * 2.5 * R2), 2 * R, 0.5);
    expect(faults({ ...b0, cuts: [{ ...rabbet, depth: 0.26 }] }, r)).toEqual([{ index: 0, kind: 'off-flat' }]);
    // 0.24 deep: 0.01 short of P's box — clean
    expect(faults({ ...b0, cuts: [{ ...rabbet, depth: 0.24 }] }, r)).toEqual([]);
  });

  it('a notch only the AIR run\'s box touches (the sight-edge corner of the end, in the miter\'s waste) is clean', () => {
    // The notch: x ∈ [11.5, 12], width [2.2, 2.5]. The air run (stored mouth x 12, width 3.0, to E at x ≈ 10.5, width 1.5) runs
    // through it; P's box (x ≤ 12 − 1.411 + …, width ≤ 1.588) does not reach width 2.2.
    const b0 = FRAME();
    const notch = { id: 'n', face: 'width' as const, from: 'max' as const, across: 'thickness' as const, offset: 11.5, width: 0.5, depth: 0.3, stopMin: 0, stopMax: 0 };
    const r = squareToMiterRow(b0, 'max', at(0.6 * 2.5 * R2), 2 * R, 0.5);
    expect(faults({ ...b0, cuts: [notch] }, r)).toEqual([]);
  });
});

describe('into a curve on the wood piece (spec §4)', () => {
  // Curves through the thickness, (u, v) = (length, width), both from min: a waste rectangle of lines. The planned dowel at
  // u = 0.6U: P's box is x ∈ [10.058, 10.588], width [1.058, 1.588] (E: x = 12 − w, width (u ± r)/√2; D: E's centre moved
  // 0.5/√2 down both, ± r/√2); the AIR run's box runs from the stored mouth (x 12, width 3.0) to E.
  const rect = (x0: number, x1: number, w0: number, w1: number) => ({
    id: 'k', through: 'thickness' as const, uFrom: 'min' as const, vFrom: 'min' as const, start: [x0, w0] as [number, number],
    segments: [{ type: 'line' as const, to: [x1, w0] as [number, number] }, { type: 'line' as const, to: [x1, w1] as [number, number] },
      { type: 'line' as const, to: [x0, w1] as [number, number] }, { type: 'line' as const, to: [x0, w0] as [number, number] }],
  });
  const r = squareToMiterRow(FRAME(), 'max', at(0.6 * 2.5 * R2), 2 * R, 0.5);

  it('a curve\'s waste only the AIR run\'s box reaches (x [11.5, 12], width [2.2, 2.5]) is clean', () => {
    // P's box: width ≤ 1.588 < 2.2. The air run's axis passes x 11.5–12 at width 2.5–3.0, so its box covers the corner.
    const b: Board = { ...FRAME(), curves: [rect(11.5, 12, 2.2, 2.5)] };
    expect(faults(b, r)).toEqual([]);
  });

  it('a curve\'s waste P reaches (D\'s centre x 10.146, width 1.146 inside x [10, 10.3], width [1, 1.15]) is breaks-out on the curve', () => {
    const b: Board = { ...FRAME(), curves: [rect(10, 10.3, 1, 1.15)] };
    // fu 1154 (a) (square corners spec S1): a closed four-line rectangle in the writer's order now reads as a square cut-out.
    expect(faults(b, r)).toEqual([{ index: 0, kind: 'breaks-out', curve: { id: 'k', kind: 'cutout' } }]);
  });
});

describe('meets-hole on the wood piece (spec §4)', () => {
  it('two dowels whose wood pieces meet (parallel, square to the face, axes 0.2 apart < 2r) are faulted', () => {
    const b = FRAME();
    const u = 0.6 * 2.5 * R2;
    const a = { ...squareToMiterRow(b, 'max', at(u - 0.1), 2 * R, 0.5), id: 'a' };
    const c = { ...squareToMiterRow(b, 'max', at(u + 0.1), 2 * R, 0.5), id: 'c' };
    const board = withRows(b, a, c);
    for (const r of [a, c]) expect(cutEntry(board, hole(board, r))?.cut).toBe('m');
    expect(holeFaults(board, a)).toEqual([{ index: 0, kind: 'meets-hole', other: { row: 'c', index: 0 } }]);
    // 0.26 apart: clear
    const c2 = { ...squareToMiterRow(b, 'max', at(u + 0.16), 2 * R, 0.5), id: 'c' };
    expect(holeFaults(withRows(b, a, c2), a)).toEqual([]);
  });

  it('two dowels whose AIR runs alone would meet (converging in the waste, diverging into the wood) are clean', () => {
    // A 30° frame. Face points 0.4 apart along u at mid-face, bits n ± 0.2·u: back along the bits they close by 0.4 per unit
    // run along n and meet 1 behind the face; the end plane is ~0.9 behind (the air runs: today's capsules come within
    // 0.04 < 2r). Into the wood they part: the wood pieces start ≥ 0.39 apart.
    const b = frameMiterPart({ width: 2.5, thickness: 0.75, ratio: Math.tan(Math.PI / 6), end: 'max' });
    const f = slotFace(b, 'max')!;
    const pt = (u: number): V3 => [0, 1, 2].map((i) => f.o[i]! + u * f.u[i]! + 0.5 * f.V * f.v[i]!) as V3;
    const qq = (s: number): V3 => [0, 1, 2].map((i) => f.n[i]! + s * f.u[i]!) as V3;
    const uc = 0.6 * f.U;
    const a = rowAlong(b, pt(uc + 0.2), qq(0.2), 0.3, 'a');
    const c = rowAlong(b, pt(uc - 0.2), qq(-0.2), 0.3, 'c');
    const board = withRows(b, a, c);
    const [ha, hc] = [hole(board, a), hole(board, c)];
    for (const h of [ha, hc]) expect(cutEntry(board, h)?.cut).toBe('m');
    // the AIR runs come within 2r: the two axes at equal run back from their face points (sampled, 0..0.85 of the way back)
    let closest = Infinity;
    for (let j = 0; j <= 1000; j += 1) {
      const t = (0.85 * j) / 1000;
      const pa = pt(uc + 0.2).map((x, i) => x - t * qq(0.2)[i]!);
      const pc = pt(uc - 0.2).map((x, i) => x - t * qq(-0.2)[i]!);
      closest = Math.min(closest, Math.hypot(pa[0]! - pc[0]!, pa[1]! - pc[1]!, pa[2]! - pc[2]!));
    }
    expect(closest).toBeLessThan(2 * R - 0.1);
    // and both stored mouths are behind that stretch: on the end plane, beyond 0.85 of the run back along q
    for (const [h, p, qv] of [[ha, pt(uc + 0.2), qq(0.2)], [hc, pt(uc - 0.2), qq(-0.2)]] as const) {
      expect(h.centre[0]).toBe(12);
      expect(p[0] - 0.85 * qv[0]).toBeLessThan(12);
    }
    expect(holeFaults(board, a)).toEqual([]);
    expect(holeFaults(board, c)).toEqual([]);
  });
});

describe('too-shallow and too-deep (spec §4)', () => {
  it('too-shallow is not reported for an entering bore (today\'s depth ≤ r·tan θ trips on its air run)', () => {
    const b = FRAME();
    // u = r − 0.05: the run back to the end is u (along n), so depth = u + 0.01 = 0.085 ≤ r·tan 45° = 0.125: today's
    // too-shallow. It enters (run 0.053 axial, wood 0.01/√2), and breaks out at width 0 (E's min (u − r)/√2 < 0).
    const r = squareToMiterRow(b, 'max', at(R - 0.05), 2 * R, 0.01);
    expect(r.depth).toBeLessThan(R);
    expect(cutEntry(withRows(b, r), hole(b, r))?.cut).toBe('m');
    expect(kinds(b, r)).not.toContain('too-shallow');
    expect(kinds(b, r)).toContain('breaks-out');
  });

  it('too-deep is unchanged: the bottom disc\'s deepest axial point at or past the far face', () => {
    // A 2"-long rail, a face point at x = 0.5 (u = 0.6U): D's deepest x is 0.5 − (wood + r)/√2. wood 0.5: 0.058, not too deep;
    // wood 0.8: −0.154, too deep.
    const b: Board = { ...FRAME(), length: 2 };
    const u = 0.6 * 2.5 * R2;
    expect(kinds(b, squareToMiterRow(b, 'max', at(u), 2 * R, 0.5))).not.toContain('too-deep');
    expect(kinds(b, squareToMiterRow(b, 'max', at(u), 2 * R, 0.8))).toContain('too-deep');
  });
});

describe('holeInStock (spec §4)', () => {
  it('is false for an entering tilted bore, clean as it is (the wall takes the clipped path)', () => {
    const b = FRAME();
    const r = squareToMiterRow(b, 'max', at(0.6 * 2.5 * R2), 2 * R, 0.5);
    const board = withRows(b, r);
    expect(faults(b, r)).toEqual([]);
    expect(holeInStock(board, hole(board, r))).toBe(false);
  });
});

describe('the rules for every hole that is NOT a tilted entering bore are unchanged (G4)', () => {
  const before = JSON.parse(snapshotRaw) as { key: string; value: string }[];
  it('holeFaults on every identity fixture (square, tilted non-entering) is as recorded before the change', () => {
    const now: { key: string; value: string; entering: boolean }[] = [];
    for (const c of identityCases()) for (const b of c.parts) for (const [i, r] of b.holes.entries()) {
      const entering = holeInstances(b, r).some((h) => tiltedHole(h) && cutEntry(b, h) !== null);
      now.push({ key: `${c.name} | ${b.name} | row ${i}`, value: JSON.stringify(holeFaults(b, r)), entering });
    }
    expect(now.map((x) => x.key)).toEqual(before.map((x) => x.key));
    // exactly the two ruled tilted bores through the miter (spec §8) enter
    expect(now.filter((x) => x.entering).map((x) => x.key)).toEqual([
      'end cut: tilted through the miter | Board | row 0', 'end cut: tilted across, through the miter | Board | row 0']);
    expect(before.filter((x) => x.value !== '[]').length).toBeGreaterThan(10);
    for (let i = 0; i < now.length; i += 1) if (!now[i]!.entering) expect(now[i]!.value, now[i]!.key).toBe(before[i]!.value);
  });
});
