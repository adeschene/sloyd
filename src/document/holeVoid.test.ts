import { describe, expect, it } from 'vitest';
import { createBoard, cutHoleRims, holeVoid, partGeometry } from './document';
import { defaultCounterboredScrew, defaultCountersunkScrew, holePieces, holeRing, type Hole } from './holes';
import { camPart } from './camBoltFixtures';
import type { AngleCut, Board, HoleRow } from './types';
import type { V3 } from './angleCuts';

/*
 * fu 830: a hole's void as convex pieces, from the SAME ring helpers the rims (and the real bore walls) use, so the X-ray
 * ghost cannot drift from what is drawn.
 */
const ROW: HoleRow = {
  id: 'r', face: 'thickness', from: 'max', diameter: 0.5, depth: 0.5, along: 'length', alongFrom: 'min',
  station: 4, count: 1, pitch: 0, acrossFrom: 'min', inset: 2,
};
const withRows = (rows: HoleRow[], over: Partial<Board> = {}): Board =>
  ({ ...createBoard({ id: 'p', length: 12, width: 4, thickness: 1.75 }), ...over, holes: rows });
const T12 = Math.tan((12 * Math.PI) / 180);
const MITER: AngleCut = { id: 'm', kind: 'miter', face: 'length', from: 'max', along: 'width', alongFrom: 'min', points: [[0, 0], [3, 3 * T12]] };
const entering = (): Board => ({
  ...createBoard({ id: 'e', length: 20, width: 3, thickness: 0.75, posture: 'on-edge', angleCuts: [MITER] }),
  holes: [{ id: 'h', face: 'length', from: 'max', diameter: 0.375, depth: 1.5, along: 'width', alongFrom: 'min', station: 1.5, count: 1, pitch: 0, acrossFrom: 'min', inset: 0.375 }],
});
const headed = (head: 'counterbore' | 'countersink'): Board => {
  const b = withRows([]);
  const r = head === 'counterbore' ? defaultCounterboredScrew(b, false) : defaultCountersunkScrew(b, false);
  return withRows([{ ...r, id: 'r', depth: 1.25 }]);
};

const CASES: [string, () => Board][] = [
  ['blind square', () => withRows([ROW])],
  ['through', () => withRows([{ ...ROW, depth: 'through' }])],
  ['tilted blind', () => withRows([{ ...ROW, tiltAlong: 0.2 }])],
  ['counterbore', () => headed('counterbore')],
  ['countersink', () => headed('countersink')],
  ['entering', entering],
  ['cam pair', () => camPart()],
];

/** The rim segments as closed loops: consecutive segments, each loop ending where it started. */
function loops(segs: [V3, V3][]): V3[][] {
  const out: V3[][] = [];
  let cur: V3[] = [];
  for (const [a, b] of segs) {
    cur.push(a);
    if (b === cur[0] || (b[0] === cur[0]![0] && b[1] === cur[0]![1] && b[2] === cur[0]![2])) { out.push(cur); cur = []; }
  }
  expect(cur).toEqual([]);
  return out;
}
const ringsOf = (b: Board, h: Hole): (readonly V3[])[] => holeVoid(b, h).flatMap((p) => [
  p.walls[0], p.walls[1], ...p.caps.flatMap((c) => (c.inner ? [c.outer, c.inner] : [c.outer])),
]);

describe('holeVoid (fu 830)', () => {
  it.each(CASES)('every rim loop of a hole is a ring of its void: %s', (_, make) => {
    const b = make();
    const holes = partGeometry(b).holes;
    expect(holes.length).toBeGreaterThan(0);
    for (const h of holes) {
      const rings = ringsOf(b, h);
      for (const loop of loops(cutHoleRims(b, h))) {
        expect(rings.some((r) => r.length === loop.length && r.every((p, i) => p[0] === loop[i]![0] && p[1] === loop[i]![1] && p[2] === loop[i]![2]))).toBe(true);
      }
    }
  });

  it("the void's rings are the helpers' own arrays", () => {
    const b = withRows([ROW]);
    const h = partGeometry(b).holes[0]!;
    const [piece] = holeVoid(b, h);
    expect(piece!.walls[0]).toBe(holeRing(h, 0));
    expect(piece!.walls[1]).toBe(holeRing(h, h.depth));
  });

  it("a counterbore's step is an annulus", () => {
    const b = headed('counterbore');
    const h = partGeometry(b).holes[0]!;
    const [, bore] = holePieces(h) as [Hole, Hole];
    const pieces = holeVoid(b, h);
    expect(pieces.length).toBe(2);
    const annuli = pieces[0]!.caps.filter((c) => c.inner);
    expect(annuli.length).toBe(1);
    expect(annuli[0]!.inner).toBe(holeRing(bore, 0));
    // no disc across the bore at the step: no cap's outer ring is the bore's mouth ring
    expect(pieces.flatMap((p) => p.caps).some((c) => c.outer === holeRing(bore, 0))).toBe(false);
    // the bore piece is open at its mouth: one cap, the far one
    expect(pieces[1]!.caps.length).toBe(1);
  });

  it("a cam bolt's far end is open", () => {
    const b = camPart();
    const bolts = partGeometry(b).holes.filter((h) => h.mate?.role === 'cam');
    expect(bolts.length).toBe(2);
    for (const h of bolts) {
      const pieces = holeVoid(b, h);
      expect(pieces.length).toBe(1);
      expect(pieces[0]!.caps.length).toBe(1);
      expect(pieces[0]!.caps[0]!.outer).toBe(pieces[0]!.walls[0]);
    }
  });

  it('a countersink draws no cap where the cone meets the bore', () => {
    const b = headed('countersink');
    const h = partGeometry(b).holes[0]!;
    expect(holeVoid(b, h).flatMap((p) => p.caps).length).toBe(2);
  });
});
