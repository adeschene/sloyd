import { describe, expect, it } from 'vitest';
import { createBoard } from './document';
import { roundPinFaults, roundPinHole, tenonFaults, tenonSlope } from './roundTenons';
import type { AngleCut, Board, RoundTenon } from './types';

// fu 1099 (d), round pins spec R2, R5: the tenon half. A 20 x 2 x 2 leg, a 1" tenon 3" long at its max end (shoulder 17).
const T: RoundTenon = { id: 't', end: 'max', diameter: 1, length: 3 };
const PIN = { pinDiameter: 0.25, pinAt: 1, pinAcross: 'thickness' } as const;
const leg = (t: Partial<RoundTenon> = {}, extra: Partial<Board> = {}): Board =>
  createBoard({ id: 'leg', name: 'Leg', length: 20, width: 2, thickness: 2, tenons: [{ ...T, ...PIN, ...t }], ...extra });
const tenon = (b: Board) => b.tenons![0]!;
const faults = (t: Partial<RoundTenon> = {}, extra: Partial<Board> = {}) => { const b = leg(t, extra); return roundPinFaults(b, tenon(b)); };
// A 45° miter on the max end, along the width: its depth into the length is the width coordinate (depth 1 at the axis).
const steep: AngleCut = { id: 'm', kind: 'miter', face: 'length', from: 'max', along: 'width', alongFrom: 'min', points: [[0, 0], [2, 2]] } as AngleCut;

describe('the tenon pin (round pins spec R2)', () => {
  it('a bore across the thickness, its mouth on the tenon surface, pinAt from the shoulder', () => {
    const b = leg();
    expect(roundPinHole(b, tenon(b))).toEqual({
      row: 'pin:t', index: 0, axis: 'thickness', dir: 1, centre: [18, 1, 0.5], radius: 0.125, depth: 1, through: true,
      bit: [0, 0, 1], reach: 1, roundMouths: true,
    });
    expect(faults()).toEqual([]);
  });

  it('across the width, and at the min end measured the other way', () => {
    const b = leg({ pinAcross: 'width' });
    expect(roundPinHole(b, tenon(b))).toMatchObject({ axis: 'width', centre: [18, 0.5, 1], bit: [0, 1, 0] });
    const m = leg({ end: 'min' });
    expect(roundPinHole(m, tenon(m))).toMatchObject({ centre: [2, 1, 0.5] });
  });

  it('no pin, no bore', () => {
    const b = createBoard({ id: 'leg', name: 'Leg', length: 20, width: 2, thickness: 2, tenons: [T] });
    expect(roundPinHole(b, tenon(b))).toBeNull();
    expect(roundPinFaults(b, tenon(b))).toEqual([]);
  });

  it('a tapered tenon: the bore is the diameter at pinAt, its mouths on the cone', () => {
    const b = leg({ taper: 6 });
    const D = 1 - 2 * tenonSlope({ taper: 6 });
    expect(roundPinHole(b, tenon(b))).toMatchObject({ centre: [18, 1, 1 - D / 2], depth: D, reach: D });
  });
});

describe('roundPinFaults (spec R5)', () => {
  it('leaves-tenon at either end of the tenon', () => {
    expect(faults({ pinAt: 0.125 })).toEqual(['leaves-tenon']);
    expect(faults({ pinAt: 2.875 })).toEqual(['leaves-tenon']);
    expect(faults({ pinAt: 0.13 })).toEqual([]);
    expect(faults({ pinAt: 2.87 })).toEqual([]);
  });

  it('a pin number not finite and positive leaves the tenon', () => {
    expect(faults({ pinAt: Number.NaN })).toEqual(['leaves-tenon']);
    expect(faults({ pinDiameter: -1 })).toContain('leaves-tenon');
  });

  it('a wedged tenon: the pin stops short of the kerf', () => {
    expect(faults({ wedges: 1, wedgeDepth: 2, wedgeKerf: 1 / 16, wedgeSpread: 'width', pinAt: 0.9 })).toEqual(['leaves-tenon']);
    expect(faults({ wedges: 1, wedgeDepth: 2, wedgeKerf: 1 / 16, wedgeSpread: 'width', pinAt: 0.85 })).toEqual([]);
  });

  it('a mitered tip is judged at the bore\'s mouths, not at the axis (builder check Q5)', () => {
    // Shoulder 20 − 1 − 3 = 16. Across the width the mouths sit at width 0.5 and 1.5; the tip at width 1.5 is 18.5, 2.5 from
    // the shoulder: 2.4 + 1/8 passes the axis (3) but not that mouth.
    expect(faults({ pinAcross: 'width', pinAt: 2.4 }, { angleCuts: [steep] })).toEqual(['leaves-tenon']);
    expect(faults({ pinAcross: 'width', pinAt: 1.5 }, { angleCuts: [steep] })).toEqual([]);
    // Across the thickness both mouths sit on width 1, where the tip is 3 from the shoulder.
    expect(faults({ pinAcross: 'thickness', pinAt: 2.4 }, { angleCuts: [steep] })).toEqual([]);
  });

  it('a miter sloping square to the pin: the bore\'s round wall reaches r·√(1+k²) toward it, not r (final review #1)', () => {
    // Across the thickness, the 45° miter along the width slopes square to the pin and to the axis: the wall's farthest point
    // toward the plane is r·√2 along the axis from the centre line, so the limit is 3 − (1/8)·√2 ≈ 2.823, not 3 − 1/8.
    expect(faults({ pinAcross: 'thickness', pinAt: 2.84 }, { angleCuts: [steep] })).toEqual(['leaves-tenon']);
    expect(faults({ pinAcross: 'thickness', pinAt: 2.81 }, { angleCuts: [steep] })).toEqual([]);
  });

  it('too-wide against the tenon\'s diameter, read at the narrow side on a taper', () => {
    expect(faults({ pinDiameter: 1 })).toContain('too-wide');
    expect(faults({ pinDiameter: 0.99 })).not.toContain('too-wide');
    // d ≥ D(at + d/2) = 1 − 2k(at + d/2), so the threshold is d* = (1 − 2k·at)/(1 + k).
    const at = 1, k = tenonSlope({ taper: 6 });
    const narrow = (1 - 2 * k * at) / (1 + k);
    expect(faults({ taper: 6, pinAt: at, pinDiameter: narrow + 1e-6 })).toContain('too-wide');
    expect(faults({ taper: 6, pinAt: at, pinDiameter: narrow - 1e-3 })).not.toContain('too-wide');
  });

  it('a pin is never a tenon fault (spec R5 anti-goal)', () => {
    const b = leg({ pinAt: 2.95 });
    expect(roundPinFaults(b, tenon(b))).toEqual(['leaves-tenon']);
    expect(tenonFaults(b, tenon(b))).toEqual([]);
  });
});
