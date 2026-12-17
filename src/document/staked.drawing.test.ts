import { describe, expect, it } from 'vitest';
import { createBoard } from './document';
import { holeDrawingTagged } from './holeDrawing';
import { roundPinHole } from './roundTenons';
import { fromWorld, toWorld } from './snapPoints';
import type { Board, RoundTenon } from './types';

// fu 1106 final review, Important 3: an OBLIQUE tenon pin's wall silhouettes run along its bore (its bit), from mouth to mouth on
// the round surface, never along `pinAcross` (a square pin's).
const T: RoundTenon = { id: 't', end: 'max', diameter: 1, length: 2, pinDiameter: 0.25, pinAt: 1, pinAcross: 'width', pinTilt: 20 };
const leg = (t: Partial<RoundTenon> = {}): Board => createBoard({ id: 'L', name: 'Leg', length: 20, width: 2, thickness: 2, tenons: [{ ...T, ...t }] });
const loc = (b: Board, p: readonly number[]) => { const q = fromWorld(b, p); return [q.length, q.width, q.thickness]; };
const walls = (b: Board, toward: readonly number[]) => holeDrawingTagged(b, toward).filter((l) => l.row === 'pin:t')
  .map((l) => [loc(b, l.A), loc(b, l.E)]).filter(([A, E]) => Math.hypot(A![0]! - E![0]!, A![1]! - E![1]!, A![2]! - E![2]!) > 0.3);

describe('an oblique pin\'s walls run along its bore (final review, Important 3)', () => {
  const b = leg();
  const h = roundPinHole(b, b.tenons![0]!)!;
  const bl = Math.hypot(...h.bit);
  const e = h.bit.map((x) => x / bl);
  // A world direction square to the bore's plane of tilt (the thickness), and one along pinAcross (the width).
  const thick = [0, 1, 2].map((i) => toWorld(b, { length: 0, width: 0, thickness: 1 })[i]! - toWorld(b, { length: 0, width: 0, thickness: 0 })[i]!);
  const across = [0, 1, 2].map((i) => toWorld(b, { length: 0, width: 1, thickness: 0 })[i]! - toWorld(b, { length: 0, width: 0, thickness: 0 })[i]!);

  it('seen across the tilt: two walls, each parallel to the bit, its ends on the tenon surface', () => {
    const ws = walls(b, thick);
    expect(ws).toHaveLength(2);
    for (const [A, E] of ws) {
      const d = [0, 1, 2].map((i) => E![i]! - A![i]!); const dl = Math.hypot(d[0]!, d[1]!, d[2]!);
      const c = [d[1]! * e[2]! - d[2]! * e[1]!, d[2]! * e[0]! - d[0]! * e[2]!, d[0]! * e[1]! - d[1]! * e[0]!];
      expect(Math.hypot(c[0]!, c[1]!, c[2]!) / dl).toBeLessThan(1e-9);
      for (const p of [A!, E!]) expect(Math.hypot(p[1]! - 1, p[2]! - 1)).toBeCloseTo(0.5, 9);
    }
  });

  it('seen along pinAcross it is not looking down the bore: the walls are drawn', () => {
    expect(walls(b, across)).toHaveLength(2);
  });

  it('a square pin: unchanged (seen along its bore, no walls)', () => {
    expect(walls(leg({ pinTilt: undefined }), across)).toHaveLength(0);
  });
});
