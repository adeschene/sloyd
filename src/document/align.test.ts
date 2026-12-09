import { describe, expect, it } from 'vitest';
import { alignDeltas, alignToDeltas, distributeDeltas, guideCoordinate, itemExtents, pitchDeltas, spacedDeltas, targetCoordinate, type AlignItem } from './align';
import type { Guide } from './types';
import { createBoard, createDocument, partBounds } from './document';
import type { Definition, Instance, SloydDocument } from './types';

const item = (id: string, min: number[], max: number[], name = id): AlignItem => ({ id, name, min, max });
const Z: [number, number, number] = [0, 0, 0];

describe('alignDeltas (align spec §3)', () => {
  const items = [item('a', [0, 0, 0], [2, 1, 1]), item('b', [5, 3, 4], [6, 4, 7]), item('c', [1.25, 0, 0], [1.5, 9, 1])];
  it('min X, centre Y, max Z, by hand; the anchor never moves', () => {
    expect(alignDeltas(items, 0, 'min')).toEqual([Z, [-5, 0, 0], [-1.25, 0, 0]]);
    expect(alignDeltas(items, 1, 'centre')).toEqual([Z, [0, -3, 0], [0, -4, 0]]);
    expect(alignDeltas(items, 2, 'max')).toEqual([Z, [0, 0, -6], Z]);
  });
  it('already aligned: every delta 0', () => {
    expect(alignDeltas([item('a', [0, 0, 0], [1, 1, 1]), item('b', [0, 5, 5], [3, 6, 6])], 0, 'min')).toEqual([Z, Z]);
  });
});

describe('distributeDeltas (align spec §4)', () => {
  const bottom = item('b', [0, 0, 0], [1, 0.75, 1], 'Bottom');
  const top = item('t', [0, 30, 0], [1, 30.75, 1], 'Top');
  const shelf = (id: string, y: number) => item(id, [0, y, 0], [1, y + 0.75, 1], id);
  it('five in a carcase: g = 6.75; shelves to 7.5, 15, 22.5; the outer two stay', () => {
    const d = distributeDeltas([bottom, shelf('s1', 3), shelf('s2', 4), shelf('s3', 20), top], 1);
    expect(d).toEqual([Z, [0, 4.5, 0], [0, 11, 0], [0, 2.5, 0], Z]);
  });
  it('the same deltas whatever the selection order (by item)', () => {
    const d = distributeDeltas([shelf('s3', 20), top, shelf('s1', 3), bottom, shelf('s2', 4)], 1) as number[][];
    expect(d).toEqual([[0, 2.5, 0], Z, [0, 4.5, 0], Z, [0, 11, 0]]);
  });
  it('ten 0.1 parts: equal gaps to 1e-12, the last placed from the first, not by a running sum', () => {
    const first = item('f', [0, 0, 0], [0.1, 1, 1]);
    const last = item('l', [1.7, 0, 0], [1.8, 1, 1]);
    const inner = Array.from({ length: 10 }, (_, i) => item(`i${i}`, [0.13 + i * 0.137, 0, 0], [0.23 + i * 0.137, 1, 1]));
    const all = [first, ...inner, last];
    const d = distributeDeltas(all, 0) as number[][];
    const g = (1.7 - 0.1 - 10 * 0.1) / 11;
    const moved = all.map((it, i) => ({ min: it.min[0]! + d[i]![0]!, max: it.max[0]! + d[i]![0]! }));
    for (let i = 1; i < moved.length; i += 1) expect(Math.abs(moved[i]!.min - moved[i - 1]!.max - g)).toBeLessThan(1e-12);
    expect(Math.abs(moved[11]!.min - moved[10]!.max - g)).toBeLessThan(1e-12);
    expect(d[0]).toEqual(Z);
    expect(d[11]).toEqual(Z);
    // Spec §4's formula, exactly: inner k's new min is first.max + k·g + Σ_{j<k} size_j — placed from the FIRST item, never
    // by a running position (whose last bits drift: the mutation that sums `pos += g; pos += size` fails here).
    let before = 0;
    inner.forEach((it, j) => {
      expect(d[j + 1]![0], `inner ${j}`).toBe(0.1 + (j + 1) * g + before - it.min[0]!);
      before += it.max[0]! - it.min[0]!;
    });
  });
  it('refuses when the inner parts do not fit, naming the outer two; a zero gap is allowed', () => {
    const big = item('x', [0, 2, 0], [1, 32, 1]); // 30 high in a 29.25 space
    expect(distributeDeltas([bottom, big, top], 1)).toEqual({ refused: "These parts don't fit between Bottom and Top along Y." });
    const exact = item('e', [0, 5, 0], [1, 5 + 29.25, 1]);
    expect(distributeDeltas([bottom, exact, top], 1)).toEqual([Z, [0, -4.25, 0], Z]);
  });
});

describe('alignToDeltas / targetCoordinate (fu 534: align to the floor, a guide or a value)', () => {
  it('EVERY item moves, the first too: bottoms to Y 0; tops to Y 10; centres to 4.5', () => {
    const a = item('a', [0, 2, 0], [1, 3, 1]), b = item('b', [0, -1, 0], [1, 5, 1]);
    expect(alignToDeltas([a, b], 1, 'min', 0)).toEqual([[0, -2, 0], [0, 1, 0]]);
    expect(alignToDeltas([a, b], 1, 'max', 10)).toEqual([[0, 7, 0], [0, 5, 0]]);
    // a's centre 2.5 → 4.5: +2; b's 2 → 4.5: +2.5.
    expect(alignToDeltas([a, b], 1, 'centre', 4.5)).toEqual([[0, 2, 0], [0, 2.5, 0]]);
  });

  it('already there: every delta 0', () => {
    expect(alignToDeltas([item('a', [0, 0, 0], [1, 1, 1]), item('b', [3, 0, 0], [4, 2, 1])], 1, 'min', 0)).toEqual([Z, Z]);
  });

  it('a point has all three coordinates; an axis line its two fixed ones; an oblique line none', () => {
    const point: Guide = { id: 'p', at: [12, 0, 3] };
    const line: Guide = { id: 'l', at: [0, 4, 7], axis: 'x' };
    const ray: Guide = { id: 'r', at: [0, 0, 0], to: [1, 2, 3] };
    expect([0, 1, 2].map((a) => guideCoordinate(point, a as 0 | 1 | 2))).toEqual([12, 0, 3]);
    expect([0, 1, 2].map((a) => guideCoordinate(line, a as 0 | 1 | 2))).toEqual([null, 4, 7]);
    expect([0, 1, 2].map((a) => guideCoordinate(ray, a as 0 | 1 | 2))).toEqual([null, null, null]);
  });

  it('the floor is Y 0 and nothing on X or Z; a value is itself on every axis; a guide not among the given ones is none', () => {
    expect([0, 1, 2].map((a) => targetCoordinate({ kind: 'floor' }, a as 0 | 1 | 2, []))).toEqual([null, 0, null]);
    expect([0, 1, 2].map((a) => targetCoordinate({ kind: 'value', at: -2.5 }, a as 0 | 1 | 2, []))).toEqual([-2.5, -2.5, -2.5]);
    const g: Guide = { id: 'p', at: [12, 0, 3] };
    expect(targetCoordinate({ kind: 'guide', id: 'p' }, 2, [g])).toBe(3);
    expect(targetCoordinate({ kind: 'guide', id: 'p' }, 2, [])).toBeNull();
  });
});

describe('spacedDeltas (fu 536: a typed gap or pitch)', () => {
  // By min: A [0,2], C [3,4], B [5,9]. Gap 0.5 from A's max: C's min to 2.5 (−0.5); B's to 2 + 2·0.5 + C's 1 = 4 (−1).
  it('a gap, by hand: each placed from the lowest, in min order; whatever the selection order', () => {
    const a = item('a', [0, 0, 0], [2, 1, 1]), b = item('b', [5, 0, 0], [9, 1, 1]), c = item('c', [3, 0, 0], [4, 1, 1]);
    expect(spacedDeltas([a, b, c], 0, 'gap', 0.5)).toEqual([Z, [-1, 0, 0], [-0.5, 0, 0]]);
    expect(spacedDeltas([b, c, a], 0, 'gap', 0.5)).toEqual([[-1, 0, 0], [-0.5, 0, 0], Z]);
  });

  it('a gap of 0 butts them; the LOWEST stays, not the item selected first', () => {
    // B [0,1] is lowest; A [10,12] to min 1 + 3 = 4: −6.
    expect(spacedDeltas([item('a', [10, 0, 0], [12, 1, 1]), item('b', [0, 0, 0], [1, 1, 1])], 0, 'gap', 3)).toEqual([[-6, 0, 0], Z]);
    expect(spacedDeltas([item('a', [0, 0, 0], [2, 1, 1]), item('b', [7, 0, 0], [8, 1, 1])], 0, 'gap', 0)).toEqual([Z, [-5, 0, 0]]);
  });

  // Centres 1 (A [0,2]), 6 (B [3,9]), 22 (C [20,24]). Pitch 8: B to centre 9 (+3, [6,12]); C to 17 (−5, [15,19]).
  it('a pitch, by hand: centres at the lowest\'s + j·p', () => {
    const its = [item('a', [0, 0, 0], [2, 1, 1]), item('b', [3, 0, 0], [9, 1, 1]), item('c', [20, 0, 0], [24, 1, 1])];
    expect(spacedDeltas(its, 0, 'pitch', 8)).toEqual([Z, [3, 0, 0], [-5, 0, 0]]);
  });

  it('a gap orders by MIN, a pitch by CENTRE: a wide W [0,10] and a narrow N [1,2] (centre 1.5) differ', () => {
    const w = item('w', [0, 0, 0], [10, 1, 1]), n = item('n', [1, 0, 0], [2, 1, 1]);
    // Gap 1: W lowest by min; N's min to 11 (+10).
    expect(spacedDeltas([w, n], 0, 'gap', 1)).toEqual([Z, [10, 0, 0]]);
    // Pitch 6: N lowest by centre; W's centre to 7.5 (+2.5, [2.5,12.5], clear of N's 2).
    expect(spacedDeltas([w, n], 0, 'pitch', 6)).toEqual([[2.5, 0, 0], Z]);
  });

  it('the overlap test reads each neighbour where it is PLACED, not where it was', () => {
    // A [0,2] c1, B [10,14] c12, C [15,17] c16; pitch 5: B to c6 [4,8] (−6), C to c11 [10,12] (−5): clear of B's NEW max 8.
    expect(spacedDeltas([item('a', [0, 0, 0], [2, 1, 1]), item('b', [10, 0, 0], [14, 1, 1]), item('c', [15, 0, 0], [17, 1, 1])], 0, 'pitch', 5))
      .toEqual([Z, [-6, 0, 0], [-5, 0, 0]]);
  });

  it('a pitch that would overlap neighbours is refused (pitch 4: B [2,8], C [7,11]); touching is allowed', () => {
    const its = [item('a', [0, 0, 0], [2, 1, 1]), item('b', [3, 0, 0], [9, 1, 1]), item('c', [20, 0, 0], [24, 1, 1])];
    expect(spacedDeltas(its, 0, 'pitch', 4)).toEqual({ refused: 'These parts would overlap with equal centres along X.' });
    // Pitch 4 with B 4 wide [3,7]: B to [3,7] (c 5), C to c 9 [7,11]: touching B, allowed.
    expect(spacedDeltas([its[0]!, item('b', [3, 0, 0], [7, 1, 1]), its[2]!], 0, 'pitch', 4)).toEqual([Z, Z, [-13, 0, 0]]);
  });
});

describe('pitchDeltas (fu 535: equal centres)', () => {
  // A [0,2] (c 1), B [3,9] (c 6), C [20,24] (c 22): pitch (22 − 1)/2 = 10.5, so B's centre goes to 11.5: +5.5.
  it('three of different sizes, by hand: the middle centre to 11.5; the outer two stay', () => {
    expect(pitchDeltas([item('a', [0, 0, 0], [2, 1, 1]), item('b', [3, 0, 0], [9, 1, 1]), item('c', [20, 0, 0], [24, 1, 1])], 0))
      .toEqual([Z, [5.5, 0, 0], Z]);
  });

  it('the same deltas whatever the selection order; ordered by centre, not by min', () => {
    // W [0,10] (c 5, min 0); N [1,2] (c 1.5, min 1): by min W is first, by centre N is.
    const w = item('w', [0, 0, 0], [10, 1, 1]), n = item('n', [1, 0, 0], [2, 1, 1]), e = item('e', [30, 0, 0], [31, 1, 1]);
    // Centres 1.5 (N), 5 (W), 30.5 (E): pitch 14.5, W's centre to 16: +11. W [11,21] clears N's 2 and E's 30.
    expect(pitchDeltas([w, n, e], 0)).toEqual([[11, 0, 0], Z, Z]);
    expect(pitchDeltas([e, w, n], 0)).toEqual([Z, [11, 0, 0], Z]);
  });

  it('ten parts: each centre placed from the first, exactly c0 + j × pitch, never by a running sum', () => {
    const its = Array.from({ length: 10 }, (_, j) => item(`p${j}`, [j * 0.37 + (j % 3) * 0.01, 0, 0], [j * 0.37 + (j % 3) * 0.01 + 0.1 + 0.01 * j, 1, 1]));
    const d = pitchDeltas(its, 0) as number[][];
    const c = (k: number) => (its[k]!.min[0]! + its[k]!.max[0]!) / 2;
    const pitch = (c(9) - c(0)) / 9;
    for (let j = 1; j < 9; j += 1) expect(c(j) + d[j]![0]!).toBeCloseTo(c(0) + j * pitch, 12);
  });

  it('refuses when two neighbours would overlap; a zero gap is allowed', () => {
    // A [0,2] (c 1), C [12,14] (c 13): pitch 6. B [1.5,14.5] (c 8) to centre 7: [0.5,13.5], over A: refused.
    const a = item('a', [0, 0, 0], [2, 1, 1]), c = item('c', [12, 0, 0], [14, 1, 1]);
    expect(pitchDeltas([a, item('b', [1.5, 0, 0], [14.5, 1, 1]), c], 0)).toEqual({ refused: 'These parts would overlap with equal centres along X.' });
    // B [3,13] (c 8) to centre 7: [2,12], touching both: allowed.
    expect(pitchDeltas([a, item('b', [3, 0, 0], [13, 1, 1]), c], 0)).toEqual([Z, [-1, 0, 0], Z]);
  });

  it('already at equal centres: every delta 0 (no undo entry upstream)', () => {
    expect(pitchDeltas([item('a', [0, 0, 0], [2, 1, 1]), item('b', [4.5, 0, 0], [8.5, 1, 1]), item('c', [11, 0, 0], [13, 1, 1])], 0)).toEqual([Z, Z, Z]); // centres 1, 6.5, 12
  });
});

describe('itemExtents (align spec §2)', () => {
  it('a leaning leg by its leaned bounds; a turned part by its world size; an assembly by its parts', () => {
    const leg = createBoard({ id: 'leg', name: 'Leg', posture: 'upright', length: 18, width: 1.5, thickness: 1.5, lean: { x: 0.1, z: 0, face: 'width' } } as never);
    const turned = createBoard({ id: 'r', name: 'Rail', length: 20, width: 3, thickness: 0.75, rotation: 90 });
    const p1 = createBoard({ id: 'p1', name: 'A', length: 10, width: 2, thickness: 1, position: [0, 0, 0] });
    const p2 = createBoard({ id: 'p2', name: 'B', length: 10, width: 2, thickness: 1, position: [0, 5, 0] });
    const d1: Definition = { id: 'd1', boards: [p1, p2], instances: [], hardware: [] };
    const i1: Instance = { id: 'i1', name: 'Frame', definition: 'd1', position: [3, 0, 0], rotation: 0 };
    const doc = { ...createDocument('T'), boards: [leg, turned], definitions: [d1], instances: [i1] } as unknown as SloydDocument;
    const [L, R, F] = itemExtents(doc, ['leg', 'r', 'i1']);
    const lb = partBounds(leg);
    expect(L).toMatchObject({ id: 'leg', name: 'Leg', min: lb.min, max: lb.max });
    expect(R!.max[0]! - R!.min[0]!).toBe(3);
    expect(F).toMatchObject({ id: 'i1', name: 'Frame' });
    expect(F!.min[1]).toBe(0);
    expect(F!.max[1]! - F!.min[1]!).toBeGreaterThan(5);
  });
});
