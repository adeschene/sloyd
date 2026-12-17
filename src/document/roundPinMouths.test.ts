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

describe('the saddle, not a chord (fu 1110 (a), final review)', () => {
  it('seen along the width (square to the pin and the tenon), the mouth is the saddle curve (a guard: already so before the fix)', () => {
    const lines = holeDrawingTagged(leg, [0, 1, 0]).filter((l) => l.row === 'pin:t');
    // The mouth as the saddle curve it projects to: points between the pin's centre (length 18) and its sides, each at the depth the
    // cylinder sets there (a chord across the mouth has only its two ends).
    const pts = lines.flatMap((l) => [l.A, l.E]).map((v) => fromWorld(leg, v)).filter((p) => Math.abs(Math.abs(p.length - 18) - 0.06) < 0.03);
    expect(pts.length).toBeGreaterThan(0);
    for (const p of pts) expect(Math.abs(p.thickness - 1)).toBeCloseTo(Math.sqrt(0.25 - (1 / 64 - (p.length - 18) ** 2)), 9);
  });
  it('seen along the tenon, the mouth lies on the tenon\'s circle (no chord inside it)', () => {
    const lines = holeDrawingTagged(leg, [1, 0, 0]).filter((l) => l.row === 'pin:t');
    for (const l of lines) {
      const a = fromWorld(leg, l.A), e = fromWorld(leg, l.E);
      if (Math.abs(a.thickness - e.thickness) > 0.5) continue;   // a wall generator, along the pin through the tenon (hidden)
      // A rim chord's midpoint sits within the 96-gon's sag of the surface; a straight line across the mouth does not.
      expect(off({ width: (a.width + e.width) / 2, thickness: (a.thickness + e.thickness) / 2 })).toBeGreaterThan(0.5 - 1e-3);
    }
  });
  it('a tapered tenon: every point on the cone at its own station', () => {
    const taper = 4;
    const b = createBoard({ id: 'leg', name: 'Leg', length: 20, width: 2, thickness: 2, tenons: [{ ...T, taper }] });
    const slope = Math.tan((taper * Math.PI) / 360);
    for (const toward of [[0, 1, 0], [0, 0, 1], [0.6, 0.6, 0.53]]) {
      for (const l of holeDrawingTagged(b, toward).filter((x) => x.row === 'pin:t')) {
        for (const v of [l.A, l.E]) {
          const p = fromWorld(b, v);
          expect(off(p)).toBeCloseTo(0.5 - slope * (p.length - 17), 9);
        }
      }
    }
  });
});
