import { describe, expect, it } from 'vitest';
import type { AngleCut } from './types';
import { compoundCut, compoundFields, deepestCorner, depthAtCross, keptHalfSpace, miterCut, miterFields, miterRatio, mirrorAngleCut, sawSettings, type CompoundFields } from './angleCuts';
import { createBoard, createDocument, migrateDocument } from './document';
import { worldParts } from './tree';

const part = (width = 3, thickness = 1.5) => createBoard({ id: 'p', name: 'Rail', length: 24, width, thickness });
const F: CompoundFields = { end: 'max', across: 'width', longSide: 'min', ratio: miterRatio(30), tilt: miterRatio(20), tiltLong: 'max', setIn: 0 };
const cut = (f: CompoundFields, b = part()): AngleCut => ({ id: 'c', ...compoundCut(f, b) });

describe('a typed compound miter (fu 470)', () => {
  it('is no cut at its long corner, and each slope\'s run at the others', () => {
    const b = part(), c = cut(F, b);
    // Measured from the long corner: the width min side, the thickness max side (where `across` measures from).
    expect(depthAtCross(c, b, 0, 0)).toBeCloseTo(0, 12);
    expect(depthAtCross(c, b, 3, 0)).toBeCloseTo(3 * Math.tan(Math.PI / 6), 12);
    expect(depthAtCross(c, b, 0, 1.5)).toBeCloseTo(1.5 * Math.tan(Math.PI / 9), 12);
    expect(deepestCorner(c, b)).toBeCloseTo(3 * Math.tan(Math.PI / 6) + 1.5 * Math.tan(Math.PI / 9), 12);
  });

  it('reads back what was typed, every end, side and dimension; mirrors read back mirrored', () => {
    const b = part();
    const sides = ['min', 'max'] as const;
    for (const end of sides) for (const across of ['width', 'thickness'] as const) for (const longSide of sides) for (const tiltLong of sides) for (const setIn of [0, 0.25, -0.125]) {
      const f: CompoundFields = { ...F, end, across, longSide, tiltLong, setIn };
      const back = compoundFields(cut(f, b), b)!;
      expect({ ...back, ratio: 0, tilt: 0, setIn: 0 }).toEqual({ ...f, ratio: 0, tilt: 0, setIn: 0 });
      expect([back.ratio, back.tilt, back.setIn]).toEqual([f.ratio, f.tilt, f.setIn].map((n) => expect.closeTo(n, 12)));
      const flip = (s: 'min' | 'max') => (s === 'min' ? 'max' : 'min');
      expect(compoundFields(mirrorAngleCut(cut(f, b), across), b)).toMatchObject({ end, longSide: flip(longSide), tiltLong });
      expect(compoundFields(mirrorAngleCut(cut(f, b), across === 'width' ? 'thickness' : 'width'), b)).toMatchObject({ end, longSide, tiltLong: flip(tiltLong) });
    }
  });

  it('with no tilt is the plain miter exactly, with no across key', () => {
    const b = part();
    const c = compoundCut({ ...F, tilt: 0 }, b);
    expect(c).toEqual(miterCut(F, b));
    expect('across' in c).toBe(false);
    expect(compoundFields({ id: 'c', ...c }, b)).toBeNull();
    expect(miterFields({ id: 'c', ...c }, b)).not.toBeNull();
  });

  it('an edit made and taken back leaves the same cut to the last bit, so two like parts share a cut list row', () => {
    const flip = (s: 'min' | 'max') => (s === 'min' ? 'max' : 'min');
    for (const [w, t] of [[3, 1.5], [5.5, 0.75], [2.25, 0.8125]] as const) for (const deg of [45, 30, 22.5, 31.6, 7.1]) for (const tilt of [45, 20, 3.7]) {
      const b = part(w, t);
      const c = cut({ ...F, ratio: miterRatio(deg), tilt: miterRatio(tilt) }, b);
      const once = cut({ ...compoundFields(c, b)!, end: 'min', longSide: flip(F.longSide) }, b);
      const back = cut({ ...compoundFields(once, b)!, end: 'max', longSide: F.longSide }, b);
      expect(back).toEqual(c);
      expect(compoundCut({ ...compoundFields(c, b)!, tilt: 0 }, b)).toEqual(miterCut({ ...F, ratio: miterRatio(deg) }, b));
    }
  });

  it('survives a save and a load, up to 45° of tilt', () => {
    const b = { ...part(), angleCuts: [cut({ ...F, tilt: miterRatio(45) })] };
    const doc = migrateDocument(JSON.parse(JSON.stringify({ ...createDocument('T'), boards: [b] })));
    expect(worldParts(doc)[0]!.angleCuts).toEqual(b.angleCuts);
  });

  it('after the thickness changes, says how far the long corner stands off the end', () => {
    const c = cut(F, part(3, 1.5));
    expect(compoundFields(c, part(3, 1.5))!.setIn).toBe(0);
    expect(compoundFields(c, part(3, 1))!.setIn).toBeCloseTo(0.25 * F.tilt, 12); // thinner: cut back
    expect(compoundFields(c, part(3, 2))!.setIn).toBeCloseTo(-0.25 * F.tilt, 12); // thicker: short of it
  });

  it('a cut level along its own dimension is no compound miter to edit', () => {
    expect(compoundFields({ ...cut(F), points: [[0, 0.5], [3, 0.5]] }, part())).toBeNull();
  });

  it('the saw settings turn the blade to the cut\'s own plane', () => {
    for (const [m, t] of [[30, 20], [45, 45], [12, 8], [5, 40]] as const) for (const across of ['width', 'thickness'] as const) {
      const f = { ...F, across, ratio: miterRatio(across === 'width' ? m : t), tilt: miterRatio(across === 'width' ? t : m) };
      const { n } = keptHalfSpace(part(), cut(f))!;
      const s = sawSettings(miterRatio(m), miterRatio(t));
      // The oracle is the plane: the gauge reads its line on the broad face, the blade its angle off that face's normal.
      expect(s.miter).toBeCloseTo((Math.atan(Math.abs(n[1] / n[0])) * 180) / Math.PI, 9);
      expect(s.blade).toBeCloseTo((Math.asin(Math.abs(n[2])) * 180) / Math.PI, 9);
    }
    // The published pair for a 45°/45° four-sided corner's plane: 45° on the gauge, 35.3° on the blade.
    expect(sawSettings(1, 1).blade).toBeCloseTo(35.264, 3);
  });
});
