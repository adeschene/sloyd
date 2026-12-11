import { describe, expect, it } from 'vitest';
import { createBoard } from './document';
import { endShoulder, runOf } from './shoulders';
import { miterCut, type MiterFields } from './angleCuts';
import { shoulderAt } from './roundTenons';
import type { Board, Cut, CutFrom, Dimension, RectTenon, RoundTenon } from './types';

let n = 0;
const cut = (face: Dimension, from: CutFrom, across: Dimension, offset: number, width: number, depth: number, stops: [number, number] = [0, 0]): Cut =>
  ({ id: `k${++n}`, face, from, across, offset, width, depth, stopMin: stops[0], stopMax: stops[1] });
const part = (length: number, cuts: Cut[], over: Partial<Board> = {}): Board =>
  ({ ...createBoard({ id: 'r', name: 'Rail', length, width: 3.5, thickness: 0.75, material: 'oak' }), cuts, ...over });
/** A joinery tenon's waste, in the shape `tenonBoxes` makes: two cheeks ((t - tenon)/2 deep, full width) and two shoulders
 *  (min(0.5, snap(w/4)) deep, full thickness), over [at, at + len]. */
const tenonWaste = (at: number, len: number, t = 0.75, tenon = 0.5, shoulder = 0.5): Cut[] => [
  cut('thickness', 'min', 'width', at, len, (t - tenon) / 2), cut('thickness', 'max', 'width', at, len, (t - tenon) / 2),
  cut('width', 'min', 'thickness', at, len, shoulder), cut('width', 'max', 'thickness', at, len, shoulder),
];
type CurveEdge = Parameters<typeof endShoulder>[3];
const W0: CurveEdge = { dim: 'width', side: 'min' };
const W1: CurveEdge = { dim: 'width', side: 'max' };
const rect = (end: 'min' | 'max', length: number): RectTenon => ({
  id: 't', end, length, width: 2, widthFrom: 'min', widthInset: 0.75, thickness: 0.5, thicknessFrom: 'min', thicknessInset: 0.125,
});
const round = (end: 'min' | 'max', length: number): RoundTenon => ({ id: 'r', end, diameter: 0.5, length });

describe('shoulders', () => {
  it('a joinery tenon at length min gives L', () => {
    expect(endShoulder(part(19, tenonWaste(0, 1)), 'length', 'min', W0)).toBe(1);
  });
  it('a joinery tenon at length max gives length - L', () => {
    expect(endShoulder(part(19, tenonWaste(18, 1)), 'length', 'max', W0)).toBe(18);
  });
  it('a joinery tenon at both ends: runOf is [1, 18], shouldered', () => {
    const b = part(19, [...tenonWaste(0, 1), ...tenonWaste(18, 1)]);
    expect(runOf(b, 'length', W0)).toEqual({ lo: 1, hi: 18, shouldered: true });
  });
  it('a stopped-dado notch on the curve\'s edge gives its inner bound', () => {
    const b = part(19, [cut('width', 'min', 'thickness', 0, 1, 0.5)]);
    expect(endShoulder(b, 'length', 'min', W0)).toBe(1);
  });
  it('the same notch on the opposite edge gives null', () => {
    const b = part(19, [cut('width', 'min', 'thickness', 0, 1, 0.5)]);
    expect(endShoulder(b, 'length', 'min', W1)).toBeNull();
  });
  it('a plain (uncut) end gives null; runOf is the whole edge, not shouldered', () => {
    const b = part(19, []);
    expect(endShoulder(b, 'length', 'min', W0)).toBeNull();
    expect(runOf(b, 'length', W0)).toEqual({ lo: 0, hi: 19, shouldered: false });
  });
  it('box-joint sockets give null', () => {
    // three sockets across the width at the min end, 0.75 deep, leaving the fingers between them in pieces
    const fingers = part(19, [
      cut('length', 'min', 'thickness', 0, 0.5, 0.75), cut('length', 'min', 'thickness', 1.0, 0.5, 0.75), cut('length', 'min', 'thickness', 2.0, 0.5, 0.75),
    ]);
    expect(endShoulder(fingers, 'length', 'min', W0)).toBeNull();
  });
  it('a full-length rabbet along width-max gives null for a curve on width-min, and for a curve along width', () => {
    const b = part(19, [cut('width', 'max', 'length', 0, 0.5, 0.5)]);
    expect(endShoulder(b, 'length', 'min', W0)).toBeNull();
    expect(endShoulder(b, 'length', 'max', W0)).toBeNull();
    expect(endShoulder(b, 'width', 'min', { dim: 'length', side: 'min' })).toBeNull();
  });
  it('a whole-length rabbet on the curve\'s OWN edge is no end cut: null', () => {
    const own = part(19, [cut('width', 'min', 'length', 0, 0.5, 0.5)]);
    expect(endShoulder(own, 'length', 'min', W0)).toBeNull();
    expect(endShoulder(own, 'length', 'max', W0)).toBeNull();
  });
  it('a rabbet cutting into the tenon\'s own section gives null (the slab is no longer one box)', () => {
    // Whole length, so it joins neither set; but it takes a strip out of the tenon's stock, so what is left past the end is in pieces.
    const b = part(19, [...tenonWaste(0, 1), cut('thickness', 'min', 'length', 1, 0.5, 0.5)]);
    expect(endShoulder(b, 'length', 'min', W0)).toBeNull();
    expect(endShoulder(part(19, tenonWaste(0, 1)), 'length', 'min', W0)).toBe(1);
  });
  it('a tenon plus a full-length back rabbet on the opposite edge still gives the tenon\'s shoulder', () => {
    // The rabbet (width max, thickness max, 3/8 x 3/8, the whole length) is no end cut, so it does not disagree with the
    // tenon's bound. Past the shoulder it lies inside the shoulder waste (width [3, 3.5] full thickness), so the remainder is
    // still the one tenon box: the shoulder is 1, not null.
    const b = part(19, [...tenonWaste(0, 1), cut('width', 'max', 'length', 0.375, 0.375, 0.375)]);
    expect(endShoulder(b, 'length', 'min', W0)).toBe(1);
  });
  it('a single end rabbet on the curve\'s edge gives its bound (Review Focus 2: intended)', () => {
    const b = part(19, [cut('width', 'min', 'thickness', 18.25, 0.75, 0.5)]);
    expect(endShoulder(b, 'length', 'max', W0)).toBe(18.25);
  });
  it('two end cuts with different depths give null', () => {
    const b = part(19, [cut('width', 'min', 'thickness', 0, 1, 0.5), cut('width', 'max', 'thickness', 0, 1.5, 0.5)]);
    expect(endShoulder(b, 'length', 'min', W0)).toBeNull();
  });
  it('a rect tenon (faulted or not) gives length - tenon length', () => {
    const b = part(19, [], { rectTenons: [rect('max', 1.25)] });
    expect(endShoulder(b, 'length', 'max', W0)).toBe(19 - 1.25);
    expect(endShoulder(part(19, [], { rectTenons: [rect('min', 0.75)] }), 'length', 'min', W0)).toBe(0.75);
    // faulted: wider than the part's width
    expect(endShoulder(part(19, [], { rectTenons: [{ ...rect('max', 1), width: 9 }] }), 'length', 'max', W0)).toBe(18);
  });
  it('a rect tenon on an end with an angle cut gives nothing', () => {
    const b = part(19, [], {
      rectTenons: [rect('max', 1)],
      angleCuts: [{ id: 'a', ...miterCut({ end: 'max', across: 'width', longSide: 'min', ratio: 1 } as MiterFields, createBoard({ length: 19, width: 3.5, thickness: 0.75 })) }],
    });
    expect(endShoulder(b, 'length', 'max', W0)).toBeNull();
  });
  it('a round tenon gives shoulderAt', () => {
    const t = round('min', 1.5);
    const b = part(19, [], { tenons: [t] });
    expect(endShoulder(b, 'length', 'min', W0)).toBe(shoulderAt(b, t));
    expect(endShoulder(b, 'length', 'min', W0)).toBe(1.5);
  });
  it('a rect tenon and cuts that disagree give null', () => {
    const b = part(19, tenonWaste(0, 1), { rectTenons: [rect('min', 1.5)] });
    expect(endShoulder(b, 'length', 'min', W0)).toBeNull();
  });
  it('a rect tenon and cuts that agree give the shared value', () => {
    const b = part(19, tenonWaste(0, 1), { rectTenons: [rect('min', 1)] });
    expect(endShoulder(b, 'length', 'min', W0)).toBe(1);
  });
  it('only length has tenon sources: a width run ignores them', () => {
    expect(endShoulder(part(19, [], { rectTenons: [rect('min', 1)] }), 'width', 'min', { dim: 'length', side: 'min' })).toBeNull();
  });
  it('a metric rail (457 mm) tenoned 25 mm at both ends', () => {
    const L = 457 / 25.4, t = 25 / 25.4;
    const b = part(L, [...tenonWaste(0, t), ...tenonWaste(L - t, t)]);
    const r = runOf(b, 'length', W0);
    expect(Math.abs(r.lo - 25 / 25.4)).toBeLessThan(1e-9);
    expect(Math.abs(r.hi - (457 - 25) / 25.4)).toBeLessThan(1e-9);
    expect(r.shouldered).toBe(true);
  });
});
