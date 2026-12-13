import { describe, expect, it } from 'vitest';
import type { Board, Mortise, RectTenon } from './types';
import { createBoard } from './document';
import { mirrorRectTenons, tenonPinAxis, tenonPinFaults, tenonPinHoles } from './rectTenons';
import { mirrorMortise, mortisePinAxis, mortisePinFaults, mortisePinHoles, pinBores } from './mortises';
import { geometryKey, partGeometry } from './bodies';

// A staggered pair of drawbore pins (spec 2026-12-13-sloyd-pin-stagger-design.md, fu 1064): the bores (G3) and the faults (G4).
// Fixtures as twoPins.test.ts' (a test file is never imported).

/** An apron 10 × 3 × 3/4 with a 1"-long 2 × 1/4 tenon at its max end: section width [0.5, 2.5], thickness [0.25, 0.5], shoulder x 9. */
const TENON: RectTenon = { id: 't', end: 'max', length: 1, width: 2, widthFrom: 'min', widthInset: 0.5, thickness: 0.25, thicknessFrom: 'min', thicknessInset: 0.25 };
const apron = (t: Partial<RectTenon> = {}) => {
  const tenon = { ...TENON, ...t };
  return { b: createBoard({ name: 'Apron', length: 10, width: 3, thickness: 0.75, rectTenons: [tenon] }), t: tenon };
};
const PIN = { pinDiameter: 0.25, pinAt: 0.5 };
/** A 20 × 1-1/2 × 1-1/2 leg with a 2 × 1/4 × 1 deep mortise in its width-min face, centred at length 10 (long span 9..11). */
const MORTISE: Mortise = { id: 'm', face: 'width', from: 'min', along: 'length', alongFrom: 'min', station: 10, acrossFrom: 'min', inset: 0.75, long: 2, short: 0.25, depth: 1 };
const MPIN = { pinDiameter: 0.25, pinAt: 0.5, pinFrom: 'min' as const };
const leg = (m: Partial<Mortise> = {}) => {
  const mortise = { ...MORTISE, ...m } as Mortise;
  return { b: createBoard({ name: 'Leg', length: 20, width: 1.5, thickness: 1.5, mortises: [mortise] }), m: mortise };
};

describe('G3: a staggered pair\'s bores sit at pinAt ∓ s/2, the + bore (away from the from-flag) the farther; the axis at the midpoint', () => {
  it('pinBores: one pin ignores a stagger; an in-line pair is at pinAt; a staggered pair at pinAt ∓ s/2, index 1 (+) the farther', () => {
    expect(pinBores({ pinAt: 0.5, pinStagger: 0.25 })).toEqual([{ offset: 0, at: 0.5 }]);
    expect(pinBores({ pinAt: 0.5, pinSpacing: 1 })).toEqual([{ offset: -0.5, at: 0.5 }, { offset: 0.5, at: 0.5 }]);
    expect(pinBores({ pinAt: 0.5, pinSpacing: 1, pinStagger: 0.25 })).toEqual([{ offset: -0.5, at: 0.375 }, { offset: 0.5, at: 0.625 }]);
    expect(pinBores({ pinAt: 0.5, pinSpacing: 1, pinStagger: -0.25, pinOffset: 0.125 })).toEqual([{ offset: -0.375, at: 0.625 }, { offset: 0.625, at: 0.375 }]);
  });

  it('a tenon: each bore moves along the length by its own ∓ s/2; the axis bore stays at pinAt; mirrorRectTenons keeps the number, the bores follow', () => {
    const { b, t } = apron({ ...PIN, pinSpacing: 1, pinStagger: 0.25 });
    expect(tenonPinHoles(b, t).map((h) => [h.index, h.centre])).toEqual([[0, [9.375, 1, 0.25]], [1, [9.625, 2, 0.25]]]);
    expect(tenonPinAxis(b, t)!.centre).toEqual([9.5, 1.5, 0.25]);
    // widthFrom max: + runs toward width min, so the farther bore is the LOWER y.
    const f = apron({ ...PIN, pinSpacing: 1, pinStagger: 0.25, widthFrom: 'max' });
    expect(tenonPinHoles(f.b, f.t).map((h) => [h.index, h.centre[0], h.centre[1]])).toEqual([[0, 9.375, 2], [1, 9.625, 1]]);
    // The mirror across the width keeps the stored number; the drawn bores are the original's mirrored (y → 3 − y).
    const mt = mirrorRectTenons([t], 'width')[0]!;
    expect(mt.pinStagger).toBe(0.25);
    const mb = createBoard({ name: 'Apron', length: 10, width: 3, thickness: 0.75, rectTenons: [mt] });
    const mirrored = tenonPinHoles(mb, mt).map((h) => [h.centre[0], h.centre[1]]).sort((p, q) => p[1]! - q[1]!);
    expect(mirrored).toEqual(tenonPinHoles(b, t).map((h) => [h.centre[0], 3 - h.centre[1]]).sort((p, q) => p[1]! - q[1]!));
    // The draw is a property of pinAt alone: a stagger changes neither the axis bore nor its depth.
    expect(tenonPinAxis(b, t)).toEqual(tenonPinAxis(apron({ ...PIN, pinSpacing: 1 }).b, { ...TENON, ...PIN, pinSpacing: 1 }));
  });

  it('a mortise: each bore moves along the axis by its own ∓ s/2; the axis bore at pinAt; mirrorMortise keeps the number, the bores follow', () => {
    const { b, m } = leg({ ...MPIN, pinSpacing: 1, pinStagger: 0.25 });
    expect(mortisePinHoles(b, m).map((h) => [h.index, h.centre])).toEqual([[0, [9.5, 0.375, 0]], [1, [10.5, 0.625, 0]]]);
    expect(mortisePinAxis(b, m)!.centre).toEqual([10, 0.5, 0]);
    const mm = mirrorMortise(m, 'length');
    expect(mm.pinStagger).toBe(0.25);
    // The mirror about the length (20 long): the + bore was at x 10.5, 5/8" in; mirrored it is at 9.5, still 5/8" in.
    const set = (hs: { centre: readonly number[] }[]) => new Set(hs.map((h) => `${h.centre[0]}@${h.centre[1]}`));
    expect(set(mortisePinHoles(b, mm))).toEqual(new Set(['10.5@0.375', '9.5@0.625']));
  });

  it('partGeometry draws a clean staggered pair; geometryKey carries the stagger and its sign', () => {
    const l = leg({ ...MPIN, pinSpacing: 1, pinStagger: 0.25 }).b;
    expect(partGeometry(l).holes.map((h) => [h.row, h.index, h.centre[1]])).toEqual([['pin:m', 0, 0.375], ['pin:m', 1, 0.625]]);
    expect(geometryKey(l)).not.toBe(geometryKey(leg({ ...MPIN, pinSpacing: 1 }).b));
    expect(geometryKey(l)).not.toBe(geometryKey(leg({ ...MPIN, pinSpacing: 1, pinStagger: -0.25 }).b));
    const a = apron({ ...PIN, pinSpacing: 1, pinStagger: 0.25 }).b;
    expect(geometryKey(a)).not.toBe(geometryKey(apron({ ...PIN, pinSpacing: 1 }).b));
  });
});

describe('G4: leaves-tenon / leaves-mortise judged on EACH bore\'s own at (the nearer against the shoulder or mouth, the farther against the tip or bottom)', () => {
  const tf = (over: Partial<RectTenon>) => { const { b, t } = apron({ ...PIN, pinSpacing: 1, ...over }); return tenonPinFaults(b, t); };
  const mf = (over: Partial<Mortise>) => { const { b, m } = leg({ ...MPIN, pinSpacing: 1, ...over }); return mortisePinFaults(b, m); };

  it('the FARTHER bore alone: pinAt 0.6, r 1/8, length / depth 1: in line clean; a stagger of 0.55 puts the + bore\'s far edge on 1', () => {
    for (const f of [(o: Partial<RectTenon & Mortise>) => tf(o), (o: Partial<RectTenon & Mortise>) => mf(o)]) {
      expect(f({ pinAt: 0.6 })).toEqual([]);
      expect(f({ pinAt: 0.6, pinStagger: 0.5 })).toEqual([]);
      expect(f({ pinAt: 0.6, pinStagger: 0.55 })[0]).toMatch(/^leaves-/);
      // The sign picks WHICH bore is farther, never whether it leaves: −0.55 pushes the − bore out instead.
      expect(f({ pinAt: 0.6, pinStagger: -0.55 })[0]).toMatch(/^leaves-/);
    }
  });

  it('the NEARER bore alone: pinAt 0.4: in line clean; a stagger of 0.55 puts the − bore\'s near edge on 0 (the shoulder, the mouth)', () => {
    for (const f of [(o: Partial<RectTenon & Mortise>) => tf(o), (o: Partial<RectTenon & Mortise>) => mf(o)]) {
      expect(f({ pinAt: 0.4 })).toEqual([]);
      expect(f({ pinAt: 0.4, pinStagger: 0.5 })).toEqual([]);
      expect(f({ pinAt: 0.4, pinStagger: 0.55 })[0]).toMatch(/^leaves-/);
    }
  });

  it('a stagger is ignored by the other kinds: crowded on the spacing alone, too-wide and off-centre on the offsets alone', () => {
    // 0.3125 = d + 1/16 is the crowded bound: a stagger as big as the bores does not uncrowd a crowded pair (G4, Claude's call).
    expect(tf({ pinSpacing: 0.3, pinStagger: 0.25 })).toEqual(['crowded']);
    expect(mf({ pinSpacing: 0.3, pinStagger: 0.25 })).toEqual(['crowded']);
    expect(mf({ pinSpacing: 1.75, pinStagger: 0.125 })).toEqual(['too-wide']);
    expect(tf({ pinOffset: 0.375, pinStagger: 0.125 })).toEqual(['off-centre']);
  });

  it('a malformed stagger leaves nothing to judge (a hand-built object; the loader never makes one)', () => {
    expect(tf({ pinStagger: NaN })).toContain('leaves-tenon');
    expect(mf({ pinStagger: Infinity })).toContain('leaves-mortise');
    expect(mf({ pinStagger: NaN })).toContain('leaves-mortise');
    expect(tf({ pinStagger: -Infinity })).toContain('leaves-tenon');
  });

  it('meets is per bore: a stagger that moves the + bore onto a hole\'s line meets it where the in-line pair did not', () => {
    // A stored 1/8" hole along the thickness (parallel to the pin bores) at the + bore's x 10.5 but deeper, y 0.875: the in-line + bore
    // (y 0.5, r 1/8) clears it; staggered 1/2 the + bore sits at y 0.75 and its edge (0.875) passes the hole's (0.8125).
    const m = { ...MORTISE, ...MPIN, pinSpacing: 1 } as Mortise;
    const hole = { id: 'h', face: 'thickness' as const, from: 'min' as const, diameter: 0.125, depth: 1.5, along: 'length' as const, alongFrom: 'min' as const,
      station: 10.5, count: 1, pitch: 0, acrossFrom: 'min' as const, inset: 0.875 };
    const b = (mm: Mortise): Board => createBoard({ name: 'Leg', length: 20, width: 1.5, thickness: 1.5, mortises: [mm], holes: [hole] });
    expect(mortisePinFaults(b(m), m)).toEqual([]);
    const staggered = { ...m, pinStagger: 0.5 };
    expect(mortisePinFaults(b(staggered), staggered)).toEqual(['meets']);
  });
});
