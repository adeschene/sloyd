import { describe, expect, it } from 'vitest';
import { createBoard, createDocument, migrateDocument } from './document';
import { cutEntry, holeFaults } from './holeFaults';
import { HOLE_EPS, holeInstances, type Hole } from './holes';
import { angleCutRemovesNothing, chamferCut, endCutOf, keptHalfSpace, mirrorAngleCut, taperCut, type V3 } from './angleCuts';
import { mirrorHoleRow } from './holes';
import { mirrorDim, mirrorFeatures } from './frames';
import { stockChecks } from './holeFaults';
import { slotFace } from './miterSlots';
import type { AngleCut, Board, CutFrom, Dimension, HoleRow } from './types';
import snapshotRaw from './cutEntrySquare.snapshot.json?raw';
import { caseMiterPart, frameMiterPart, identityRecord, squareToMiterRow } from './dowelledMiterFixtures';

/*
 * The tilted entering bore (dowelled miters spec §3.1): a tilted, headless, blind, single-hole bore on the `length` face enters
 * through the end miter at its own end when its bit runs into the wood (n·bit > HOLE_EPS) and every generator line crosses the
 * plane strictly inside (HOLE_EPS, reach − HOLE_EPS), axially. The square branch is untouched (G4: the identity snapshot).
 */

const dot = (a: readonly number[], b: readonly number[]) => a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!;
const withRow = (b: Board, r: HoleRow): Board => ({ ...b, holes: [r] });
const hole = (b: Board, r: HoleRow): Hole => holeInstances(b, r)[0]!;
const entry = (b: Board, r: HoleRow) => cutEntry(withRow(b, r), hole(b, r));
const KINDS = [['frame', frameMiterPart], ['case', caseMiterPart]] as const;
const RATIOS = [1, Math.tan(Math.PI / 6), Math.tan(Math.PI / 8)];
const ENDS = ['min', 'max'] as const;
const mid = (b: Board, end: CutFrom, fu = 0.6, fv = 0.5) => ({ u: fu * slotFace(b, end)!.U, v: fv * slotFace(b, end)!.V });

/** Every generator line's axial crossing of the plane, SAMPLED (an oracle independent of the closed form): `k` generators on
 *  the rim of the disc square to the bit at the stored mouth. Their min and max bound the true range from inside. */
function crossings(h: Hole, n: V3, d: number, k = 3600): { lo: number; hi: number } {
  const L = Math.hypot(...h.bit);
  const b = h.bit.map((x) => x / L);
  const a0: V3 = Math.abs(b[0]!) < 0.9 ? [1, 0, 0] : [0, 1, 0];
  const w1 = (() => { const p = a0.map((x, i) => x - dot(a0, b) * b[i]!); const m = Math.hypot(...p); return p.map((x) => x / m); })();
  const w2 = [b[1]! * w1[2]! - b[2]! * w1[1]!, b[2]! * w1[0]! - b[0]! * w1[2]!, b[0]! * w1[1]! - b[1]! * w1[0]!];
  let lo = Infinity; let hi = -Infinity;
  for (let j = 0; j < k; j += 1) {
    const t = (2 * Math.PI * j) / k;
    const p = h.centre.map((c, i) => c + h.radius * (Math.cos(t) * w1[i]! + Math.sin(t) * w2[i]!));
    const s = -(dot(n, p) + d) / dot(n, h.bit);
    lo = Math.min(lo, s); hi = Math.max(hi, s);
  }
  return { lo, hi };
}

describe('cutEntry, tilted (spec §3.1)', () => {
  for (const [name, mk] of KINDS)
    for (const ratio of RATIOS)
      for (const end of ENDS)
        it(`${name} miter, ratio ${ratio}, ${end} end: a dowel square to the face enters`, () => {
          const b = mk({ width: 2.5, thickness: 0.75, ratio, end });
          const r = squareToMiterRow(b, end, mid(b, end), 0.25, 0.5);
          const board = { ...b, holes: [r] };
          const h = holeInstances(board, r)[0]!;
          const e = cutEntry(board, h);
          expect(e?.cut).toBe(b.angleCuts[0]!.id);
          // the mouth on the plane, axial run: centre + run·bit lies on n·x + d = 0
          const m = [0, 1, 2].map((i) => h.centre[i]! + e!.run * h.bit[i]!);
          expect(Math.abs(e!.n[0] * m[0]! + e!.n[1] * m[1]! + e!.n[2] * m[2]! + e!.d)).toBeLessThan(1e-12);
          // the plane is the miter's kept half-space, as stockChecks hands it (the same numbers)
          const k = keptHalfSpace(b, b.angleCuts[0]!)!;
          expect(e!.n).toEqual(k.n);
          expect(e!.d).toBe(k.d);
          // the run is AXIAL: the face component of the mouth's move is run exactly (|bit_length| = 1)
          expect(Math.abs(Math.abs(m[0]! - h.centre[0]!) - e!.run)).toBeLessThan(1e-12);
          // the wood past the plane is the row's woodDepth along the bit
          expect(Math.abs((h.reach - e!.run) * Math.hypot(...h.bit) - 0.5)).toBeLessThan(1e-12);
          // the row loads unchanged (station, inset ≥ 0: validateHoleRows drops a negative one)
          const doc = migrateDocument({ ...createDocument('t'), boards: [board] });
          expect((doc.boards[0] as Board).holes).toEqual([r]);
        });

  it('a dowel square to the face: the spread is below HOLE_EPS (norm form)', () => {
    // The wood run past the plane is ~1.5e-9 axially: above HOLE_EPS + the norm form's spread (~1e-17), below HOLE_EPS + the root
    // form's (r·√(1 − (n·b̂)²)/(n·bit), ~1e-9 when n·b̂ rounds to 0.9999999999999999). Only configurations where the root form
    // really is that large are judged; at least one must be (or the test could not tell the forms apart).
    let judged = 0;
    for (const [, mk] of KINDS) for (const ratio of RATIOS) for (const end of ENDS) {
      const b = mk({ width: 2.5, thickness: 0.75, ratio, end });
      const f = slotFace(b, end)!;
      const probe = squareToMiterRow(b, end, mid(b, end), 0.25, 0.5);
      const ph = hole(b, probe);
      const L = Math.hypot(...ph.bit);
      const nb = dot(f.n, ph.bit);
      const rootSpread = (ph.radius * Math.sqrt(Math.max(0, 1 - (nb / L) ** 2))) / nb;
      if (rootSpread < 0.8e-9) continue;
      judged += 1;
      const wood = 1.5e-9 * L; // along the bit: 1.5e-9 axially
      const r = squareToMiterRow(b, end, mid(b, end), 0.25, wood);
      const e = entry(b, r);
      expect(e, `${ratio} ${end}`).not.toBeNull();
      const h = hole(b, r);
      // the precondition really holds: wood past the plane, axially, within (HOLE_EPS + norm, HOLE_EPS + root)
      expect(h.reach - e!.run).toBeGreaterThan(HOLE_EPS + 1e-12);
      expect(h.reach - e!.run).toBeLessThan(HOLE_EPS + rootSpread);
    }
    expect(judged).toBeGreaterThan(0);
  });

  it('an off-face stored mouth (u past the middle of a 45° frame miter) still enters', () => {
    for (const end of ENDS) {
      const b = frameMiterPart({ width: 2.5, thickness: 0.75, ratio: 1, end });
      const r = squareToMiterRow(b, end, mid(b, end, 0.8), 0.25, 0.5);
      const h = hole(b, r);
      // the stored mouth lies past the width max edge (in air)
      expect(h.centre[1]).toBeGreaterThan(b.width + 0.5);
      expect(entry(b, r)?.cut).toBe('m');
      const doc = migrateDocument({ ...createDocument('t'), boards: [withRow(b, r)] });
      expect((doc.boards[0] as Board).holes).toEqual([r]);
    }
  });

  it('an off-face mouth on the NEGATIVE side is measured from the far side (inset ≥ 0) and enters, and loads', () => {
    for (const end of ENDS) {
      const b = caseMiterPart({ width: 2.5, thickness: 0.75, ratio: 1, end, longSide: 'max' });
      const r = squareToMiterRow(b, end, mid(b, end, 0.5, 0.1), 0.25, 0.5);
      expect(r.acrossFrom).toBe('max');
      expect(r.inset).toBeGreaterThan(b.thickness);
      expect(hole(b, r).centre[2]).toBeLessThan(0);
      expect(entry(b, r)?.cut).toBe('m');
      const doc = migrateDocument({ ...createDocument('t'), boards: [withRow(b, r)] });
      expect((doc.boards[0] as Board).holes).toEqual([r]);
    }
  });

  it('a chamfer on the sight edge the wood clears does not block entry (C10)', () => {
    for (const end of ENDS) {
      const b = frameMiterPart({ width: 2.5, thickness: 0.75, ratio: 1, end, chamferSight: true });
      const chamfer = b.angleCuts.find((c) => c.kind === 'chamfer')!;
      // the stored mouth disc's front rim (thickness max) lies on the chamfer's removed side: a "reached" count would refuse it
      const r = squareToMiterRow(b, end, mid(b, end, 0.6, 0.5), 0.25, 0.5);
      const h = hole(b, r);
      const k = keptHalfSpace(b, chamfer)!;
      const rim = [h.centre[0]!, h.centre[1]!, h.centre[2]! + h.radius];
      expect(dot(k.n, rim) + k.d).toBeLessThan(-0.1);
      expect(entry(b, r)?.cut).toBe('m');
    }
  });
});

describe('cutEntry, tilted: refusals (spec §3.1), each mutated', () => {
  const b = frameMiterPart({ width: 2.5, thickness: 0.75, ratio: 1, end: 'max' });
  const dowel = (over: Partial<HoleRow> = {}): HoleRow => ({ ...squareToMiterRow(b, 'max', mid(b, 'max'), 0.25, 0.5), ...over });

  it('the base dowel enters (every refusal below differs from it in one thing)', () => {
    expect(entry(b, dowel())?.cut).toBe('m');
  });

  it('a through bore does not enter', () => {
    expect(entry(b, dowel({ depth: 'through' }))).toBeNull();
  });

  it('a headed bore does not enter', () => {
    expect(entry(b, dowel({ head: 'counterbore', headDiameter: 0.375, headDepth: 0.1 }))).toBeNull();
  });

  it('a row of two does not enter (each alone does)', () => {
    const one = dowel();
    const two = dowel({ count: 2, pitch: 0.05 });
    expect(entry(b, { ...one, station: one.station + 0.05 })?.cut).toBe('m');
    const board = withRow(b, two);
    const hs = holeInstances(board, two);
    expect(hs).toHaveLength(2);
    for (const h of hs) expect(cutEntry(board, h)).toBeNull();
  });

  it('a bit leaving the wood (n·bit < 0: the stored mouth on the kept side, the bit heading into the waste) does not enter', () => {
    // max end, 45°, long point at width min: wood is x + w ≤ L. A mouth past the long point (w = −1, from the max side: 3.5)
    // is on the kept side (f0 > 0); the bit (−1, +2, 0) crosses the plane at axial 1 going OUT of the wood.
    const r: HoleRow = { id: 'd', face: 'length', from: 'max', diameter: 0.25, depth: 5, along: 'width', alongFrom: 'max', station: 3.5, count: 1, pitch: 0, acrossFrom: 'min', inset: 0.375, tiltAlong: -2 };
    const h = hole(b, r);
    const k = keptHalfSpace(b, b.angleCuts[0]!)!;
    expect(dot(k.n, h.centre) + k.d).toBeGreaterThan(0);
    expect(dot(k.n, h.bit)).toBeLessThan(0);
    expect(entry(b, r)).toBeNull();
  });

  it('a stored mouth ON the plane (run 0, the face point at the long point) does not enter: run must exceed HOLE_EPS', () => {
    const r = squareToMiterRow(b, 'max', { u: 0, v: 0.5 * slotFace(b, 'max')!.V }, 0.25, 0.5);
    expect(Math.abs(hole(b, r).centre[0]! - b.length)).toBeLessThan(1e-12);
    expect(entry(b, r)).toBeNull();
  });

  it('a generator crossing at or past reach − HOLE_EPS does not enter (square to the face: 0.5e-9 of wood)', () => {
    const L = Math.SQRT2;
    const r = squareToMiterRow(b, 'max', mid(b, 'max'), 0.25, 0.5e-9 * L);
    expect(entry(b, r)).toBeNull();
  });

  it('a generator past the bottom though the AXIS crosses inside does not enter (the spread is judged: a bit off square to the face)', () => {
    // A 12° miter, a bit tilted 0.1 along the width: the generators' crossings spread around the axis's (sampled).
    const T12 = Math.tan((12 * Math.PI) / 180);
    const m: AngleCut = { id: 'm', kind: 'miter', face: 'length', from: 'max', along: 'width', alongFrom: 'min', points: [[0, 0], [3, 3 * T12]] };
    const p = createBoard({ id: 'p', length: 20, width: 3, thickness: 0.75, posture: 'on-edge', angleCuts: [m] });
    const base: HoleRow = { id: 'h', face: 'length', from: 'max', diameter: 0.375, depth: 1, along: 'width', alongFrom: 'min', station: 1.5, count: 1, pitch: 0, acrossFrom: 'min', inset: 0.375, tiltAlong: 0.1 };
    const k = keptHalfSpace(p, m)!;
    const { lo, hi } = crossings(hole(p, base), k.n, k.d);
    expect(hi - lo).toBeGreaterThan(0.01);
    const L = Math.hypot(...hole(p, base).bit);
    const axis = (lo + hi) / 2;
    // the bottom between the axis's crossing and the far generator's: refused
    const straddle: HoleRow = { ...base, depth: ((axis + hi) / 2) * L };
    expect(hole(p, straddle).reach).toBeGreaterThan(axis);
    expect(entry(p, straddle)).toBeNull();
    // and clear of every generator: it enters, its run the axis's
    const clear: HoleRow = { ...base, depth: (hi + 0.01) * L };
    const e = entry(p, clear);
    expect(e?.cut).toBe('m');
    expect(Math.abs(e!.run - axis)).toBeLessThan(1e-6);
  });

  it('the same bit with its mouth disc straddling the plane (the near generator at or before it) does not enter', () => {
    const T12 = Math.tan((12 * Math.PI) / 180);
    const m: AngleCut = { id: 'm', kind: 'miter', face: 'length', from: 'max', along: 'width', alongFrom: 'min', points: [[0, 0], [3, 3 * T12]] };
    const p = createBoard({ id: 'p', length: 20, width: 3, thickness: 0.75, posture: 'on-edge', angleCuts: [m] });
    // near the long point (station 0.1): the miter's depth there is under the disc's spread, so a near generator is in the wood
    const r: HoleRow = { id: 'h', face: 'length', from: 'max', diameter: 0.375, depth: 2, along: 'width', alongFrom: 'min', station: 0.1, count: 1, pitch: 0, acrossFrom: 'min', inset: 0.375, tiltAlong: 0.1 };
    const k = keptHalfSpace(p, m)!;
    const { lo, hi } = crossings(hole(p, r), k.n, k.d);
    expect(lo).toBeLessThan(0);
    expect(hi).toBeGreaterThan(0);
    expect(entry(p, r)).toBeNull();
  });
});

describe('cutEntry, tilted: not at the mitered end', () => {
  it('a tilted bore at the end with no cut does not enter', () => {
    const b = frameMiterPart({ width: 2.5, thickness: 0.75, ratio: 1, end: 'max' });
    const r: HoleRow = { ...squareToMiterRow(b, 'max', mid(b, 'max'), 0.25, 0.5), from: 'min' };
    expect(entry(b, r)).toBeNull();
  });

  it('a tilted bore on a width face (the miter beside it) does not enter', () => {
    const b = frameMiterPart({ width: 2.5, thickness: 0.75, ratio: 1, end: 'max' });
    // From the width max face near the max end, tilted toward the end: its bit runs into the miter's wood (n·bit > 0) from a
    // mouth in the waste, and crosses the plane inside its reach — only its face rules it out.
    const r: HoleRow = { id: 'w', face: 'width', from: 'max', diameter: 0.25, depth: 3, along: 'length', alongFrom: 'max', station: 0.5, count: 1, pitch: 0, acrossFrom: 'min', inset: 0.375, tiltAlong: 0.5 };
    const h = hole(b, r);
    const k = keptHalfSpace(b, b.angleCuts[0]!)!;
    const nb = dot(k.n, h.bit);
    expect(nb).toBeGreaterThan(0);
    const run = -(dot(k.n, h.centre) + k.d) / nb;
    expect(run).toBeGreaterThan(0.1);
    expect(run).toBeLessThan(h.reach - 0.1);
    expect(entry(b, r)).toBeNull();
  });

  it('a tilted bore from the OTHER end, crossing that end\'s steep miter into the wood, does not enter (the cut must be at its own end)', () => {
    // A short part (2 long) with a steep (ratio 2) miter at max: wood is x ≤ 2 − 2w. A bore from the MIN end at w = 1.5 (waste:
    // the max miter has taken it) tilted 45° toward width min crosses that plane at axial 1 into the wood.
    const b0 = createBoard({ id: 'p', length: 2, width: 2.5, thickness: 0.75, posture: 'on-edge' });
    const b: Board = { ...b0, angleCuts: [{ id: 'm', kind: 'miter', face: 'length', from: 'max', along: 'width', alongFrom: 'min', points: [[0, 0], [2.5, 5]] }] };
    const r: HoleRow = { id: 'd', face: 'length', from: 'min', diameter: 0.25, depth: 3 * Math.SQRT2, along: 'width', alongFrom: 'min', station: 1.5, count: 1, pitch: 0, acrossFrom: 'min', inset: 0.375, tiltAlong: -1 };
    const h = hole(b, r);
    const k = keptHalfSpace(b, b.angleCuts[0]!)!;
    expect(dot(k.n, h.centre) + k.d).toBeLessThan(0);
    expect(dot(k.n, h.bit)).toBeGreaterThan(0);
    expect(Math.abs(-(dot(k.n, h.centre) + k.d) / dot(k.n, h.bit) - 1)).toBeLessThan(1e-12);
    expect(entry(b, r)).toBeNull();
  });

  it('a tilted bore through an end BEVEL (not a miter) does not enter', () => {
    const b0 = frameMiterPart({ width: 2.5, thickness: 0.75, ratio: 1, end: 'max' });
    const r = squareToMiterRow(b0, 'max', mid(b0, 'max'), 0.25, 0.5);
    const b = { ...b0, angleCuts: [{ ...b0.angleCuts[0]!, kind: 'bevel' as const }] };
    expect(entry(b, r)).toBeNull();
  });

  it('an end with the miter and a second length-face cut at the same end does not enter (endCutOf: other)', () => {
    const b0 = frameMiterPart({ width: 2.5, thickness: 0.75, ratio: 1, end: 'max' });
    const r = squareToMiterRow(b0, 'max', mid(b0, 'max'), 0.25, 0.5);
    const second: AngleCut = { id: 'b2', kind: 'bevel', face: 'length', from: 'max', along: 'thickness', alongFrom: 'min', points: [[0, 0], [0.75, 0.05]] };
    const b = { ...b0, angleCuts: [...b0.angleCuts, second] };
    expect(entry(b, r)).toBeNull();
  });
});

describe('cutEntry, tilted: the end cut is endCutOf\'s (fix round 1)', () => {
  it('a length-face cut at the dowel\'s end that removes NOTHING does not stop entry', () => {
    const b0 = frameMiterPart({ width: 2.5, thickness: 0.75, ratio: 1, end: 'max' });
    const r = squareToMiterRow(b0, 'max', mid(b0, 'max'), 0.25, 0.5);
    // a bevel line wholly outside the part (negative depth everywhere): a kept half-space, but no stock removed
    const idle: AngleCut = { id: 'z', kind: 'bevel', face: 'length', from: 'max', along: 'thickness', alongFrom: 'min', points: [[0, -0.2], [0.75, -0.1]] };
    const b = { ...b0, angleCuts: [...b0.angleCuts, idle] };
    expect(angleCutRemovesNothing(b, idle)).toBe(true);
    expect(stockChecks(b).planes.some((p) => p.cut.id === 'z')).toBe(true);
    const e = entry(b, r);
    expect(e?.cut).toBe('m');
    expect(Math.abs(e!.run - entry(b0, r)!.run)).toBeLessThan(1e-12);
  });
});

describe('cutEntry, tilted: mirrored (inv 44 flag flips, spec §12)', () => {
  // Chiral parts: an off-centre dowel (0.6U, 0.3V) and, on the frame, a chamfer on one edge only; a mirror is a different part.
  const parts = (end: CutFrom): [string, Board][] => {
    const f = frameMiterPart({ width: 2.5, thickness: 0.75, ratio: 1, end, chamferSight: true });
    const c = caseMiterPart({ width: 2.5, thickness: 0.75, ratio: Math.tan(Math.PI / 6), end });
    return [['frame', { ...f, holes: [squareToMiterRow(f, end, mid(f, end, 0.6, 0.3), 0.25, 0.5)] }],
      ['case', { ...c, holes: [squareToMiterRow(c, end, mid(c, end, 0.6, 0.3), 0.25, 0.5)] }]];
  };
  const mirrorAlong = (b: Board, d: Dimension): Board =>
    ({ ...b, angleCuts: b.angleCuts.map((c) => mirrorAngleCut(c, d)), holes: b.holes.map((r) => mirrorHoleRow(r, d)) });
  const runOf = (b: Board) => cutEntry(b, holeInstances(b, b.holes[0]!)[0]!);

  for (const end of ENDS)
    for (const d of ['length', 'width', 'thickness'] as const)
      it(`along ${d}, ${end} end: the mirrored row still enters with the same axial run, and mirrors back exactly`, () => {
        for (const [name, b] of parts(end)) {
          const m = mirrorAlong(b, d);
          // chiral: the mirrored bore is elsewhere in the part
          const c0 = holeInstances(b, b.holes[0]!)[0]!.centre;
          const c1 = holeInstances(m, m.holes[0]!)[0]!.centre;
          expect(Math.hypot(c0[0] - c1[0], c0[1] - c1[1], c0[2] - c1[2]), name).toBeGreaterThan(1e-3);
          const e0 = runOf(b);
          const e1 = runOf(m);
          expect(e0?.cut, name).toBe('m');
          expect(e1?.cut, name).toBe('m');
          expect(Math.abs(e1!.run - e0!.run), name).toBeLessThan(1e-12);
          // the exact inverse: the flips are involutions
          const back = mirrorAlong(m, d);
          expect(back.holes, name).toEqual(b.holes);
          expect(back.angleCuts, name).toEqual(b.angleCuts);
        }
      });

  it('mirrorFeatures (the part\'s own mirror, along mirrorDim): enters with the same run; mirrored twice is the original row', () => {
    for (const end of ENDS) for (const [name, b] of parts(end)) {
      const m = mirrorFeatures(b);
      expect(m.holes[0], name).not.toEqual(b.holes[0]);
      expect(runOf(m)?.cut, `${name} ${mirrorDim(b)}`).toBe('m');
      expect(Math.abs(runOf(m)!.run - runOf(b)!.run), name).toBeLessThan(1e-12);
      expect(mirrorFeatures(m).holes, name).toEqual(b.holes);
    }
  });
});

describe('cutEntry, square, beside another angle cut (fu 828)', () => {
  // By hand: a 12" rail, 2 1/2" × 3/4", a 45° frame miter at the max end (long point at width min: the waste at width w runs w
  // in from the end), and a taper on the thickness max face deepest at the max end: `amount` at the end, 0 at 6" in. A 1/4"
  // square bore from the max end at width 1, its centre 0.44 up the thickness, so its top rim is at 0.565. Its wood begins
  // where its nearest generator crosses the miter, axial 1 − 0.125 = 0.875.
  const rail = (amount: number): Board => {
    const b = frameMiterPart({ width: 2.5, thickness: 0.75, ratio: 1, end: 'max' });
    return { ...b, angleCuts: [...b.angleCuts, { id: 't', ...taperCut({ face: 'thickness', from: 'max', end: 'max', amount, start: 6 }) }] };
  };
  const bore: HoleRow = { id: 'h', face: 'length', from: 'max', diameter: 0.25, depth: 2, along: 'width', alongFrom: 'min', station: 1, count: 1, pitch: 0, acrossFrom: 'min', inset: 0.44 };

  it('a taper the air run reaches but the wood clears: the bore enters and nothing faults (mutated: the count rule back, or the taper judged over the whole stored bore: red)', () => {
    // 0.2 deep: the waste starts at 0.75 − 0.2 = 0.55 at the end (the rim, 0.565, is in it) and at 0.75 − 0.2·(1 − 0.875/6) =
    // 0.579 where the wood begins (the rim clears it).
    const b = withRow(rail(0.2), bore);
    expect(cutEntry(b, hole(b, bore))?.cut).toBe('m');
    expect(holeFaults(b, bore)).toEqual([]);
  });

  it('a taper that reaches the wood still faults off-flat (never under-reported), and the bore still enters', () => {
    // 0.3 deep: the waste starts at 0.75 − 0.3·(1 − 0.875/6) = 0.494 where the wood begins, below the rim.
    const b = withRow(rail(0.3), bore);
    expect(cutEntry(b, hole(b, bore))?.cut).toBe('m');
    expect(holeFaults(b, bore)).toEqual([{ index: 0, kind: 'off-flat' }]);
  });

  it('an end with a SECOND length-face cut (no single end miter) keeps the old count rule: a bore reaching only the miter still enters (mutated: the fallback dropped, red)', () => {
    // A 1/8" chamfer on the end's thickness max edge beside the miter: `endCutOf` is 'other'. The bore's rim tops out at
    // 0.375 + 0.125 = 0.5, below the chamfer's 0.625, so the miter is the one plane it reaches, as before fu 828.
    const b0 = frameMiterPart({ width: 2.5, thickness: 0.75, ratio: 1, end: 'max' });
    const b1 = { ...b0, angleCuts: [...b0.angleCuts, { id: 'e', ...chamferCut({ face: 'length', from: 'max', along: 'thickness', alongFrom: 'max', legFace: 0.125, legAlong: 0.125 }, b0) }] };
    expect(angleCutRemovesNothing(b1, b1.angleCuts[1]!)).toBe(false);
    expect(endCutOf(b1, 'max')).toBe('other');
    const centred: HoleRow = { ...bore, inset: 0.375 };
    const b = withRow(b1, centred);
    expect(cutEntry(b, hole(b, centred))?.cut).toBe('m');
    expect(holeFaults(b, centred)).toEqual([]);
  });

  it('the miter alone: the same bore enters, fault-free (the base case)', () => {
    const b = withRow(frameMiterPart({ width: 2.5, thickness: 0.75, ratio: 1, end: 'max' }), bore);
    expect(cutEntry(b, hole(b, bore))?.cut).toBe('m');
    expect(holeFaults(b, bore)).toEqual([]);
  });
});

describe('square bores: the identity snapshot (G4)', () => {
  /** The tilted holes the ruled change (spec §8) turns into entering bores, and the square bore fu 828 turns into one (a bevel
   *  beside the miter, reached in its wood too: it still faults off-flat): named, never re-recorded. */
  const RULED = new Set(['end cut: tilted through the miter | Board | row 0#0', 'end cut: tilted across, through the miter | Board | row 0#0']);
  const RULED_828 = 'end cut: miter and bevel | Board | row 0#0';
  const before = JSON.parse(snapshotRaw) as { key: string; tilted: boolean; value: string }[];

  it('every existing apron/leg-socket/angled-hole fixture gives the same cutEntry, cutMouthT and holeInStock as before', () => {
    const now = identityRecord();
    expect(now.map((x) => x.key)).toEqual(before.map((x) => x.key));
    expect(before.filter((x) => !x.tilted).length).toBeGreaterThan(50);
    expect(before.filter((x) => !x.tilted && !x.value.startsWith('{"entry":null')).length).toBeGreaterThan(10);
    for (let i = 0; i < now.length; i += 1) {
      const [a, b] = [now[i]!, before[i]!];
      expect(a.tilted, a.key).toBe(b.tilted);
      if (RULED.has(a.key) || a.key === RULED_828) continue;
      expect(a.value, a.key).toBe(b.value);
    }
  });

  it('the ruled change: exactly the named tilted bores through the miter now enter', () => {
    const now = new Map(identityRecord().map((x) => [x.key, x]));
    for (const k of RULED) {
      expect(before.find((x) => x.key === k)!.value.startsWith('{"entry":null')).toBe(true);
      expect(now.get(k)!.tilted).toBe(true);
      expect(now.get(k)!.value.startsWith('{"entry":{"cut":"angleCuts[0]"')).toBe(true);
    }
  });

  it('fu 828: the square bore beside a bevel now enters through the miter (angleCuts[0]); holeInStock stays false', () => {
    const was = before.find((x) => x.key === RULED_828)!;
    const is = new Map(identityRecord().map((x) => [x.key, x])).get(RULED_828)!;
    expect(was.tilted).toBe(false);
    expect(was.value).toBe('{"entry":null,"mouthT":0,"inStock":false}');
    expect(is.value.startsWith('{"entry":{"cut":"angleCuts[0]"')).toBe(true);
    expect(is.value.endsWith('"inStock":false}')).toBe(true);
  });
});
