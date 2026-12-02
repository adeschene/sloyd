import { describe, expect, it } from 'vitest';
import { createBoard } from './document';
import { drawnBottom, drawnMouth, inMortiseAir, mortiseLines, mortisePrism, mortiseShapes, onStock, withMortises } from './mortises';
import { stadiumRings } from './hulls';
import { HOLE_SEGMENTS } from './holes';
import type { V3 } from './angleCuts';
import type { Board, Mortise } from './types';

/*
 * Round-ended mortises Task 2 (spec §4, fu 898): the ONE stadium builder, `MortiseShape.round`, the DRAWN prism, the air probe and the
 * lines. A 2" × 1/4" mortise, 1" deep, centred at x 5, z 0.75 on the y-min face of a 30 × 3 × 1 1/2 part (mouth x 4..6, z 0.625..0.875).
 */
const M: Mortise = { id: 'm1', face: 'width', from: 'min', along: 'length', alongFrom: 'min', station: 5, acrossFrom: 'min', inset: 0.75, long: 2, short: 0.25, depth: 1 };
const part = (m: Partial<Mortise> = {}, b: Partial<Board> = {}) =>
  withMortises(createBoard({ id: 'b', name: 'S', length: 30, width: 3, thickness: 1.5, ...b }), [{ ...M, ...m }]);
const shapeOf = (b: Board) => mortiseShapes(b)[0]!;
const N = HOLE_SEGMENTS / 2;
const area = (q: readonly V3[]) => Math.abs(q.reduce((s, p, i) => { const r = q[(i + 1) % q.length]!; return s + p[0] * r[2] - r[0] * p[2]; }, 0)) / 2;
const signed = (q: readonly V3[]) => q.reduce((s, p, i) => { const r = q[(i + 1) % q.length]!; return s + p[0] * r[2] - r[0] * p[2]; }, 0);

describe('the stadium (stadiumRings, MortiseShape.round)', () => {
  it('a round mortise carries rings of 2(N+1) vertices, each on a straight side or on its end half circle', () => {
    const s = shapeOf(part({ ends: 'round' }));
    const r = s.round!;
    expect(r.mouth).toHaveLength(2 * (N + 1));
    expect(r.bottom).toHaveLength(2 * (N + 1));
    for (const p of r.mouth) {
      expect(p[1]).toBe(0);
      const cx = p[0] < 4.125 ? 4.125 : p[0] > 5.875 ? 5.875 : null;
      if (cx === null) expect(Math.min(Math.abs(p[2] - 0.625), Math.abs(p[2] - 0.875))).toBeLessThan(1e-12);
      else expect(Math.hypot(p[0] - cx, p[2] - 0.75)).toBeCloseTo(0.125, 12);
    }
    // The box is the rectangle's; the bottom is the mouth moved 1" along the axis.
    expect(Math.min(...r.mouth.map((p) => p[0]))).toBeCloseTo(4, 12);
    expect(Math.max(...r.mouth.map((p) => p[0]))).toBeCloseTo(6, 12);
    r.bottom.forEach((p, i) => { expect(p[0]).toBeCloseTo(r.mouth[i]![0], 12); expect(p[1]).toBeCloseTo(1, 12); expect(p[2]).toBeCloseTo(r.mouth[i]![2], 12); });
  });

  it('winds as the rectangle does, and its area is the inscribed stadium (just under the exact one)', () => {
    const s = shapeOf(part({ ends: 'round' }));
    expect(Math.sign(signed(s.round!.mouth))).toBe(Math.sign(signed(s.mouth)));
    const exact = (2 - 0.25) * 0.25 + Math.PI * 0.125 ** 2;
    const a = area(s.round!.mouth);
    expect(a).toBeLessThan(exact);
    // Inscribed: the straight run's rectangle plus a regular 2N-gon of radius r (two half circles of N chords each).
    expect(a).toBeCloseTo((2 - 0.25) * 0.25 + N * 0.125 ** 2 * Math.sin(Math.PI / N), 12);
  });

  it('long < short rounds the other pair of edges; long == short is a circle of 2N vertices', () => {
    const tall = stadiumRings(shapeOf(part({ long: 0.25, short: 2 })).mouth, shapeOf(part({ long: 0.25, short: 2 })).bottom, N).mouth;
    expect(Math.max(...tall.map((p) => p[0])) - Math.min(...tall.map((p) => p[0]))).toBeCloseTo(0.25, 12);
    expect(Math.max(...tall.map((p) => p[2])) - Math.min(...tall.map((p) => p[2]))).toBeCloseTo(2, 12);
    const sq = shapeOf(part({ long: 0.5, short: 0.5 }));
    const circle = stadiumRings(sq.mouth, sq.bottom, N).mouth;
    expect(circle).toHaveLength(2 * N);
    for (const p of circle) expect(Math.hypot(p[0] - 5, p[2] - 0.75)).toBeCloseTo(0.25, 12);
    // No two consecutive vertices coincide (a zero-length side would make a NaN plane).
    circle.forEach((p, i) => { const q = circle[(i + 1) % circle.length]!; expect(Math.hypot(p[0] - q[0], p[2] - q[2])).toBeGreaterThan(1e-6); });
  });

  it('a Domino is round; a tilted Domino and a square mortise carry no round key', () => {
    expect(shapeOf(part({ domino: '5x30' })).round).toBeDefined();
    expect('round' in shapeOf(part({ domino: '5x30', tiltAlong: 0.1 }))).toBe(false);
    expect('round' in shapeOf(part())).toBe(false);
  });
});

describe('the drawn prism (mortisePrism) and the air probe', () => {
  it('byte for byte: a square mortise keeps its prism and rings exactly (captured before the change)', () => {
    const s = shapeOf(part());
    expect(JSON.parse(JSON.stringify(mortisePrism(s)))).toEqual([
      { n: [0, 0, -1], d: 0.875 }, { n: [-1, 0, 0], d: 6 }, { n: [0, 0, 1], d: -0.625 }, { n: [1, 0, 0], d: -4 },
      { n: [0, 1, 0], d: 1e-7 }, { n: [0, -1, 0], d: 1.0000001 },
    ]);
    expect(drawnMouth(s)).toBe(s.mouth);
    expect(drawnBottom(s)).toBe(s.bottom);
  });

  it('a round prism has 2(N+1) sides and two caps; drawnMouth is the ring', () => {
    const s = shapeOf(part({ ends: 'round' }));
    expect(mortisePrism(s)).toHaveLength(2 * (N + 1) + 2);
    expect(drawnMouth(s)).toBe(s.round!.mouth);
    expect(drawnBottom(s)).toBe(s.round!.bottom);
  });

  it("inMortiseAir: the rectangle's corner is wood on a round mortise, air on a square one; the centre is air on both", () => {
    const corner = [4 + 1e-3, 0.5, 0.625 + 1e-3];
    expect(inMortiseAir(shapeOf(part()), corner)).toBe(true);
    expect(inMortiseAir(shapeOf(part({ ends: 'round' })), corner)).toBe(false);
    for (const s of [shapeOf(part()), shapeOf(part({ ends: 'round' }))]) expect(inMortiseAir(s, [5, 0.5, 0.75])).toBe(true);
  });
});

describe('lines (mortiseLines)', () => {
  it('a round mortise draws its rims only: no wall lines', () => {
    const b = part({ ends: 'round' });
    const l = mortiseLines(b, shapeOf(b), true);
    expect(l.walls).toEqual([]);
    expect(l.mouth).toHaveLength(2 * (N + 1));
    expect(l.bottom).toHaveLength(2 * (N + 1));
    expect(l.exit).toEqual([]);
  });

  it('faulted round lines clip, no walls: a round mortise run past the end draws nothing off the stock', () => {
    const b = part({ ends: 'round', station: 0.5 });   // mouth x -0.5..1.5: off the min end
    const l = mortiseLines(b, shapeOf(b), false);
    expect(l.walls).toEqual([]);
    expect(l.mouth.length).toBeGreaterThan(0);
    for (const [A, E] of [...l.mouth, ...l.bottom]) { expect(onStock(b, A)).toBe(true); expect(onStock(b, E)).toBe(true); }
  });
});

describe('a square-section round mortise on a real board (final review I1)', () => {
  // The corners are computed, so `long == short` can come out a ULP apart either way: the circle must be decided with a tolerance,
  // in either orientation, never as a stadium with zero-length straight sides (a NaN or noise side plane).
  const post = (m: Partial<Mortise>) => withMortises(createBoard({ id: 'P', name: 'Post', length: 16, width: 1.5, thickness: 1.5, posture: 'upright' }),
    [{ id: 'q', face: 'width', from: 'min', along: 'length', alongFrom: 'min', station: 2.5, acrossFrom: 'min', inset: 0.75, long: 0.3, short: 0.3, depth: 0.5, ends: 'round', ...m }]);
  it.each([[0.3, 2.5], [0.7, 0.8], [0.55, 2.5], [0.8, 2.5]])('long = short = %d at station %d: a circle of 2N vertices, finite planes, centre air', (d, station) => {
    const s = shapeOf(post({ long: d, short: d, station }));
    expect(s.round!.mouth).toHaveLength(2 * N);
    const planes = mortisePrism(s);
    for (const q of planes) expect([...q.n, q.d].every(Number.isFinite)).toBe(true);
    const c = [0, 1, 2].map((k) => (s.mouth[0]![k]! + s.bottom[2]![k]!) / 2);
    expect(inMortiseAir(s, c)).toBe(true);
  });
});
