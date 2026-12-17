import { describe, expect, it } from 'vitest';
import { createBoard } from './document';
import { holeDrawingTagged } from './holeDrawing';
import { fromWorld } from './snapPoints';
import type { RoundTenon } from './types';

// fu 1110 (a): on Plans a round tenon's pin bore is drawn on the tenon's ROUND surface (its true saddle-shaped mouths), never as
// flat rings on the tenon's bounding square. A 20 × 2 × 2 leg, a 1" tenon 3" long at its max end, a 1/4" pin.
const T: RoundTenon = { id: 't', end: 'max', diameter: 1, length: 3, pinDiameter: 0.25, pinAt: 1, pinAcross: 'thickness' };
const leg = createBoard({ id: 'leg', name: 'Leg', length: 20, width: 2, thickness: 2, tenons: [T] });
const off = (p: { width: number; thickness: number }) => Math.hypot(p.width - 1, p.thickness - 1);

describe('the tenon pin on Plans (fu 1110 (a))', () => {
  for (const toward of [[0, 1, 0], [0, 0, 1], [1, 0, 0], [0.6, 0.6, 0.53]] as const) {
    it(`every line of the pin lies on or inside the tenon, its rims ON the round surface (toward ${toward.join(',')})`, () => {
      const lines = holeDrawingTagged(leg, toward).filter((l) => l.row === 'pin:t');
      expect(lines.length).toBeGreaterThan(0);
      for (const l of lines) for (const v of [l.A, l.E]) expect(off(fromWorld(leg, v))).toBeLessThanOrEqual(0.5 + 1e-9);
      // The mouths: every endpoint off the pin's axis plane sits on the surface (radius 1/2) or is a wall end (also on it).
      const ends = lines.flatMap((l) => [l.A, l.E]).map((v) => off(fromWorld(leg, v)));
      expect(Math.max(...ends)).toBeCloseTo(0.5, 9);
      expect(ends.every((r) => Math.abs(r - 0.5) < 1e-9)).toBe(true);
    });
  }
});
