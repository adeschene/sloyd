import { describe, expect, it } from 'vitest';
import { createBoard } from './document';
import { roundMouthOnSurface, roundPinFaults, roundPinHole } from './roundTenons';
import type { AngleCut, Board, RoundTenon } from './types';

// fu 1106 (staked pins spec K3, K5, K7; plan Task 3): the leg's half — an oblique bore through a round tenon.
// A 20 × 2 × 2 leg, a 1" × 2" tenon at its max end (shoulder at 18), pinned 1" from the shoulder.
const T: RoundTenon = { id: 't', end: 'max', diameter: 1, length: 2, pinDiameter: 0.25, pinAt: 1, pinAcross: 'width' };
const leg = (t: Partial<RoundTenon> = {}): Board =>
  createBoard({ id: 'leg', name: 'Leg', length: 20, width: 2, thickness: 2, position: [0, 0, 0], tenons: [{ ...T, ...t }] });
const rad = (deg: number) => (deg * Math.PI) / 180;
const A = [19, 1, 1]; // the axis point the pin crosses: shoulder 18 + pinAt 1, the section centre
/** The pin's unit direction as the bore carries it (`roundPinHole`'s bit, normalised), read through the production reader. */
const tenonPinDir = (t: Partial<RoundTenon>): number[] => {
  const b = leg(t); const h = roundPinHole(b, b.tenons![0]!)!;
  const l = Math.hypot(h.bit[0], h.bit[1], h.bit[2]); return h.bit.map((x) => x / l);
};

describe('the pin\'s direction (K3), read off the bore', () => {
  it('square: along pinAcross', () => {
    expect(tenonPinDir({ ...T })).toEqual([0, 1, 0]);
    expect(tenonPinDir({ ...T, pinAcross: 'thickness' })).toEqual([0, 0, 1]);
  });

  it('a tilt leans toward the tip (+length at a max end, −length at a min end)', () => {
    const p = tenonPinDir({ ...T, pinTilt: 10 });
    expect(p[0]).toBeCloseTo(Math.sin(rad(10)), 12);
    expect(p[1]).toBeCloseTo(Math.cos(rad(10)), 12);
    expect(tenonPinDir({ ...T, end: 'min', pinTilt: 10 })[0]).toBeCloseTo(-Math.sin(rad(10)), 12);
  });

  it('a turn swings width toward thickness, thickness toward −width', () => {
    const p = tenonPinDir({ ...T, pinTurn: 30 });
    expect(p[1]).toBeCloseTo(Math.cos(rad(30)), 12);
    expect(p[2]).toBeCloseTo(Math.sin(rad(30)), 12);
    const q = tenonPinDir({ ...T, pinAcross: 'thickness', pinTurn: 30 });
    expect(q[1]).toBeCloseTo(-Math.sin(rad(30)), 12);
    expect(q[2]).toBeCloseTo(Math.cos(rad(30)), 12);
  });
});

describe('the oblique bore (K5)', () => {
  it('a square pin is exactly today\'s', () => {
    const h = roundPinHole(leg(), leg().tenons![0]!)!;
    expect(h).toEqual({ row: 'pin:t', index: 0, axis: 'width', dir: 1, centre: [19, 0.5, 1], radius: 0.125, depth: 1, through: true, bit: [0, 1, 0], reach: 1, roundMouths: true });
  });

  it('crosses the axis at pinAt, entering and leaving through the bounding square\'s planes', () => {
    const b = leg({ pinTurn: 20, pinTilt: 12 });
    const h = roundPinHole(b, b.tenons![0]!)!;
    expect(h.axis).toBe('width');
    expect(h.bit[1]).toBe(1);
    const p = tenonPinDir(b.tenons![0]!);
    // bit ∥ p
    for (const i of [0, 2]) expect(h.bit[i]).toBeCloseTo(p[i]! / p[1]!, 12);
    // the centre is A − R·bit: on the plane width = 1 − 0.5, the line through A
    expect(h.centre[1]).toBeCloseTo(0.5, 12);
    for (const i of [0, 1, 2]) expect(h.centre[i]! + 0.5 * h.bit[i]!).toBeCloseTo(A[i]!, 12);
    expect(h.depth).toBe(1);
    expect(h.reach).toBe(1);
  });

  it('its mouths are carried ALONG THE BORE onto the tenon\'s round surface', () => {
    const b = leg({ pinTurn: 20, pinTilt: 12 });
    const h = roundPinHole(b, b.tenons![0]!)!;
    const onto = roundMouthOnSurface(b, h)!;
    const p = tenonPinDir(b.tenons![0]!);
    for (const s of [0, 1]) {
      // A rim point: the mouth (s = 0) or the far end (s = 1), offset across the bore by its radius.
      const c = [0, 1, 2].map((i) => h.centre[i]! + s * h.bit[i]!);
      const off = [0, 0.125 * Math.cos(rad(20)) * 0, 0.125]; // a point on the rim (not exact: any point off the line)
      const q = c.map((x, i) => x + off[i]!);
      const m = onto(q as [number, number, number]);
      expect(Math.hypot(m[1] - 1, m[2] - 1)).toBeCloseTo(0.5, 9);
      // m − q is parallel to the bore
      const d = m.map((x, i) => x - q[i]!);
      const cr = [d[1]! * p[2]! - d[2]! * p[1]!, d[2]! * p[0]! - d[0]! * p[2]!, d[0]! * p[1]! - d[1]! * p[0]!];
      expect(Math.hypot(...cr)).toBeLessThan(1e-9);
    }
  });
});

describe('faults by extent (K7)', () => {
  // Extent along the axis, worked in the plane of the axis and the pin: the bore's edge line s·(sin t, cos t) + r·(cos t, −sin t)
  // meets the tenon surface (section coordinate R) at s = (R + r·sin t) / cos t, so its axial reach is R·tan t + r / cos t
  // (final review, Important 2: r·cos t under-counted it).
  const ext = (t: number) => 0.5 * Math.tan(rad(t)) + 0.125 / Math.cos(rad(t));

  it('leaves-tenon at the shoulder by the tilted extent', () => {
    const at = ext(15);
    expect(roundPinFaults(leg({ pinTilt: 15, pinAt: at + 1e-6 }), leg({ pinTilt: 15, pinAt: at + 1e-6 }).tenons![0]!)).toEqual([]);
    expect(roundPinFaults(leg({ pinTilt: 15, pinAt: at - 1e-6 }), leg({ pinTilt: 15, pinAt: at - 1e-6 }).tenons![0]!)).toEqual(['leaves-tenon']);
    // The same place is clean for a square pin (its extent is r).
    expect(roundPinFaults(leg({ pinAt: at - 1e-6 }), leg({ pinAt: at - 1e-6 }).tenons![0]!)).toEqual([]);
  });

  it('leaves-tenon at the tip by the tilted extent', () => {
    const at = 2 - ext(15);
    expect(roundPinFaults(leg({ pinTilt: 15, pinAt: at - 1e-6 }), leg({ pinTilt: 15, pinAt: at - 1e-6 }).tenons![0]!)).toEqual([]);
    expect(roundPinFaults(leg({ pinTilt: 15, pinAt: at + 1e-6 }), leg({ pinTilt: 15, pinAt: at + 1e-6 }).tenons![0]!)).toEqual(['leaves-tenon']);
  });

  it('too-wide is the pin\'s width against the tenon\'s, whatever the angle', () => {
    expect(roundPinFaults(leg({ pinTilt: 15, pinDiameter: 0.99 }), leg({ pinTilt: 15, pinDiameter: 0.99 }).tenons![0]!)).not.toContain('too-wide');
    expect(roundPinFaults(leg({ pinTilt: 15, pinDiameter: 1 }), leg({ pinTilt: 15, pinDiameter: 1 }).tenons![0]!)).toContain('too-wide');
  });
});

describe('an oblique pin at a mitered tip (final review, Important 2): judged on its true mouth', () => {
  // A 20 × 2 × 2 leg, a 1" × 3" tenon at its max end (shoulder 16), a 45° miter along the width: the tip plane x + y = 20
  // (x the length, y the width). A 1/4" pin across the thickness, tilted 15° toward the tip.
  const steep = { id: 'm', kind: 'miter', face: 'length', from: 'max', along: 'width', alongFrom: 'min', points: [[0, 0], [2, 2]] } as AngleCut;
  const mk = (pinAt: number): Board => createBoard({ id: 'leg', name: 'Leg', length: 20, width: 2, thickness: 2, angleCuts: [steep],
    tenons: [{ id: 't', end: 'max', diameter: 1, length: 3, pinDiameter: 0.25, pinAt, pinAcross: 'thickness', pinTilt: 15 }] });
  // Worked here: a wall point is s·p + η·ŷ + ζ·q (p = (sin t, 0, cos t), q = (cos t, 0, −sin t), η² + ζ² = r²) on the tenon
  // surface where η² + (s·cos t − ζ·sin t)² = R²; its x + y past the crossing is √(R² − η²)·tan t + ζ / cos t + η. The pin
  // stays in the wood while pinAt + that max < 3.
  const t = rad(15), R = 0.5, r = 0.125;
  let worst = -Infinity;
  for (let i = 0; i < 3600; i++) {
    const f = (i / 3600) * 2 * Math.PI, eta = r * Math.sin(f), zeta = r * Math.cos(f);
    worst = Math.max(worst, Math.sqrt(R * R - eta * eta) * Math.tan(t) + zeta / Math.cos(t) + eta);
  }
  const limit = 3 - worst;

  it('clean just inside the limit, leaves-tenon just past it', () => {
    expect(roundPinFaults(mk(limit - 2e-3), mk(limit - 2e-3).tenons![0]!)).toEqual([]);
    expect(roundPinFaults(mk(limit + 2e-3), mk(limit + 2e-3).tenons![0]!)).toEqual(['leaves-tenon']);
  });
});
