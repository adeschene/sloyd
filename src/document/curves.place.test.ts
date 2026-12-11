import { describe, expect, it } from 'vitest';
import { createBoard } from './document';
import { bowCurve, bowFields, cornerCurve, cornerFields, curveKindChoice, deriveCurveKind, mirrorCurveCut } from './curves';
import { bowPlace, cornerPlace } from './curvePlace';
import { rebaseCurves } from './resizeEnd';
import type { Board, CurveCut, Cut, CutFrom, Dimension } from './types';

let n = 0;
const cut = (face: Dimension, from: CutFrom, across: Dimension, offset: number, width: number, depth: number): Cut =>
  ({ id: `k${++n}`, face, from, across, offset, width, depth, stopMin: 0, stopMax: 0 });
/** A joinery tenon's waste (Task 1's hand tenon): two cheeks and two shoulders over [at, at + len]. */
const tenonWaste = (at: number, len: number): Cut[] => [
  cut('thickness', 'min', 'width', at, len, 0.125), cut('thickness', 'max', 'width', at, len, 0.125),
  cut('width', 'min', 'thickness', at, len, 0.5), cut('width', 'max', 'thickness', at, len, 0.5),
];
const rail = (cuts: Cut[] = []): Board => ({ ...createBoard({ id: 'r', name: 'Rail', length: 19, width: 3.5, thickness: 0.75, material: 'oak' }), cuts });
const withCurve = (b: Board, c: Omit<CurveCut, 'id'>): Board => ({ ...b, curves: [{ id: 'c1', ...c }] });
/** The curve after joinery grew the part by `amount` at `end` of the length (what `readJoints`' inverse does). */
const shifted = (b: Board, c: Omit<CurveCut, 'id'>, end: CutFrom, amount: number): { b: Board; c: CurveCut } => {
  const x = withCurve(b, c);
  rebaseCurves(x, 'length', end, amount);
  return { b: x, c: x.curves[0]! };
};
const bow = (span: number, from?: 'max') => bowCurve({ through: 'thickness', along: 'length', side: 'min', span, rise: 0.25, ...(from ? { from } : {}) });
const MIN_T = tenonWaste(0, 1);
const MAX_T = tenonWaste(18, 1);

describe('a shifted Bow (fu 417)', () => {
  it('a Bow shifted by a min-end tenon reads as a Bow on the shoulders', () => {
    const { b, c } = shifted(rail(MIN_T), bow(18), 'min', 1);
    expect(bowFields(c, b)).toEqual({ through: 'thickness', along: 'length', side: 'min', span: 18, rise: 0.25, start: 1 });
    expect(bowPlace(bowFields(c, b)!, b)).toBe('shoulders');
  });
  it('far-end tenon: start absent, place shoulders', () => {
    const { b, c } = shifted(rail(MAX_T), bow(18), 'max', 1);
    const f = bowFields(c, b)!;
    expect(f).toEqual({ through: 'thickness', along: 'length', side: 'min', span: 18, rise: 0.25 });
    expect('start' in f).toBe(false);
    expect(bowPlace(f, b)).toBe('shoulders');
  });
  it('both ends', () => {
    const one = shifted(rail([...MIN_T, ...MAX_T]), bow(17), 'min', 1);
    const f = bowFields(one.c, one.b)!;
    expect(f).toMatchObject({ span: 17, start: 1 });
    expect(bowPlace(f, one.b)).toBe('shoulders');
  });
  it('a MAX-measured Bow joined at each end and both reads shoulders', () => {
    const m = (cuts: Cut[], span: number, at: number | null) => {
      const mirrored = mirrorCurveCut({ id: 'x', ...bow(span) }, 'length');
      const { id: _id, ...c } = mirrored;
      const s = at === null ? { b: withCurve(rail(cuts), c), c: withCurve(rail(cuts), c).curves[0]! } : shifted(rail(cuts), c, 'max', at);
      const f = bowFields(s.c, s.b)!;
      return { f, place: bowPlace(f, s.b) };
    };
    const max = m(MAX_T, 18, 1);
    expect(max.f).toMatchObject({ from: 'max', span: 18, start: 1 });
    expect(max.place).toBe('shoulders');
    const min = m(MIN_T, 18, null);
    expect(min.f).toMatchObject({ from: 'max', span: 18 });
    expect('start' in min.f).toBe(false);
    expect(min.place).toBe('shoulders');
    const both = m([...MIN_T, ...MAX_T], 17, 1);
    expect(both.f).toMatchObject({ from: 'max', span: 17, start: 1 });
    expect(both.place).toBe('shoulders');
  });
  it('a MAX-measured Bow short of the edge keeps from: max at any span', () => {
    const b = withCurve(rail(), mirrorCurveCut({ id: 'x', ...bow(10) }, 'length'));
    expect(bowFields(b.curves[0]!, b)).toMatchObject({ from: 'max', span: 10 });
    expect(bowPlace(bowFields(b.curves[0]!, b)!, b)).toBe('short');
  });
  it('a whole-edge Bow on a tenoned rail is across', () => {
    const b = withCurve(rail([...MIN_T, ...MAX_T]), bow(19));
    expect(bowPlace(bowFields(b.curves[0]!, b)!, b)).toBe('across');
  });
  it('a whole-edge Bow on a plain rail is the edge', () => {
    const b = withCurve(rail(), bow(19));
    expect(bowPlace(bowFields(b.curves[0]!, b)!, b)).toBe('edge');
  });
  it('a start-0 short Bow on a plain rail is short', () => {
    const b = withCurve(rail(), bow(10));
    expect(bowPlace(bowFields(b.curves[0]!, b)!, b)).toBe('short');
  });
  it('a Bow at start 2 on a plain rail is literal', () => {
    const { b, c } = shifted(rail(), bow(10), 'min', 2);
    expect(bowFields(c, b)).toMatchObject({ span: 10, start: 2 });
    expect(bowPlace(bowFields(c, b)!, b)).toBe('literal');
  });
  it('a Bow along width shifted on the width end reads its start too', () => {
    const c = bowCurve({ through: 'thickness', along: 'width', side: 'min', span: 2, rise: 0.1 });
    const x = withCurve(rail(), c);
    rebaseCurves(x, 'width', 'min', 0.5);
    expect(bowFields(x.curves[0]!, x)).toMatchObject({ along: 'width', span: 2, start: 0.5 });
  });
  it('a shifted Bow that is no Bow stays null', () => {
    const { b, c } = shifted(rail(), bow(10), 'min', 2);
    const broken: CurveCut = { ...c, segments: c.segments.map((g, i) => (i === 3 ? { ...g, to: [0, 0] as [number, number] } : g)) };
    expect(bowFields(broken, b)).toBeNull();
  });
  it('deriveCurveKind and curveKindChoice read a shifted Bow as bow', () => {
    const { b, c } = shifted(rail(MIN_T), bow(18), 'min', 1);
    expect(deriveCurveKind(c, b)).toBe('bow');
    expect(curveKindChoice(c, b)).toBe('bow');
  });
});

describe('a shifted corner (fu 417)', () => {
  const corner = (uFrom: CutFrom) => cornerCurve({ through: 'thickness', uFrom, vFrom: 'min', radius: 1 });
  it('a corner shifted by a min-end tenon is at the shoulder', () => {
    const { b, c } = shifted(rail(MIN_T), corner('min'), 'min', 1);
    const f = cornerFields(c)!;
    expect(f).toEqual({ through: 'thickness', uFrom: 'min', vFrom: 'min', radius: 1, start: { dim: 'length', at: 1 } });
    expect(cornerPlace(f, b)).toBe('shoulder');
    expect(deriveCurveKind(c, b)).toBe('corner');
    expect(curveKindChoice(c, b)).toBe('corner');
  });
  it('a corner measured from the max end, shifted by a max-end tenon, is at the shoulder', () => {
    const { b, c } = shifted(rail(MAX_T), corner('max'), 'max', 1);
    const f = cornerFields(c)!;
    expect(f.start).toEqual({ dim: 'length', at: 1 });
    expect(cornerPlace(f, b)).toBe('shoulder');
  });
  it('a corner at an offset no shoulder explains is literal', () => {
    const { b, c } = shifted(rail(MIN_T), corner('min'), 'min', 2);
    expect(cornerPlace(cornerFields(c)!, b)).toBe('literal');
  });
  it('a corner shifted on a plain rail is literal; an unshifted one is a corner', () => {
    const s = shifted(rail(), corner('min'), 'min', 1);
    expect(cornerPlace(cornerFields(s.c)!, s.b)).toBe('literal');
    const b = withCurve(rail(MIN_T), corner('min'));
    const f = cornerFields(b.curves[0]!)!;
    expect('start' in f).toBe(false);
    expect(cornerPlace(f, b)).toBe('corner');
  });
  it('a corner shifted along v reads its start on v', () => {
    const c = cornerCurve({ through: 'thickness', uFrom: 'min', vFrom: 'min', radius: 0.5 });
    const x = withCurve(rail(), c);
    rebaseCurves(x, 'width', 'min', 2);
    expect(cornerFields(x.curves[0]!)).toEqual({ through: 'thickness', uFrom: 'min', vFrom: 'min', radius: 0.5, start: { dim: 'width', at: 2 } });
  });
  it('a corner moved on both coordinates is not read', () => {
    const c = cornerCurve({ through: 'thickness', uFrom: 'min', vFrom: 'min', radius: 0.5 });
    const x = withCurve(rail(), c);
    rebaseCurves(x, 'width', 'min', 2);
    rebaseCurves(x, 'length', 'min', 1);
    expect(cornerFields(x.curves[0]!)).toBeNull();
  });
});

type Row = { curve: Omit<CurveCut, 'id'>; board: { length: number; width: number; thickness: number }; bow: unknown; corner: unknown };
/** Every curve of curveFixtures.ts and sweepFixtures.ts, as the readers returned them BEFORE fu 417 (captured as literals). */
const BEFORE: Row[] = [
  { curve: {"through": "thickness", "uFrom": "min", "vFrom": "min", "start": [3, 0], "segments": [{"type": "arc", "to": [27, 0], "side": "left", "rise": 1.5}, {"type": "line", "to": [3, 0]}]}, board: {"length": 30, "width": 5, "thickness": 0.75}, bow: null, corner: null },
  { curve: {"through": "thickness", "uFrom": "max", "vFrom": "min", "start": [0, 0], "segments": [{"type": "line", "to": [2, 0]}, {"type": "arc", "to": [0, 2], "side": "left", "radius": 2}, {"type": "line", "to": [0, 0]}]}, board: {"length": 30, "width": 5, "thickness": 0.75}, bow: null, corner: {"through": "thickness", "uFrom": "max", "vFrom": "min", "radius": 2} },
  { curve: {"through": "thickness", "uFrom": "min", "vFrom": "min", "start": [3, 0], "segments": [{"type": "arc", "to": [27, 0], "side": "left", "rise": 1.5}, {"type": "line", "to": [15, 0]}, {"type": "line", "to": [3, 0]}]}, board: {"length": 30, "width": 5, "thickness": 0.75}, bow: null, corner: null },
  { curve: {"through": "thickness", "uFrom": "min", "vFrom": "min", "start": [3, 0], "segments": [{"type": "arc", "to": [27, 0], "side": "left", "rise": 1.25}, {"type": "line", "to": [3, 0]}]}, board: {"length": 30, "width": 5, "thickness": 0.75}, bow: null, corner: null },
  { curve: {"through": "thickness", "uFrom": "min", "vFrom": "min", "start": [14, 0], "segments": [{"type": "arc", "to": [16, 0], "side": "left", "rise": 1}, {"type": "line", "to": [14, 0]}]}, board: {"length": 30, "width": 5, "thickness": 0.75}, bow: null, corner: null },
  { curve: {"through": "thickness", "uFrom": "min", "vFrom": "min", "start": [0, 0], "segments": [{"type": "line", "to": [2, 0]}, {"type": "arc", "to": [0, 2], "side": "left", "radius": 2}, {"type": "line", "to": [0, 0]}]}, board: {"length": 36, "width": 20, "thickness": 0.75}, bow: null, corner: {"through": "thickness", "uFrom": "min", "vFrom": "min", "radius": 2} },
  { curve: {"through": "thickness", "uFrom": "min", "vFrom": "max", "start": [0, 0], "segments": [{"type": "line", "to": [2, 0]}, {"type": "arc", "to": [0, 2], "side": "left", "radius": 2}, {"type": "line", "to": [0, 0]}]}, board: {"length": 36, "width": 20, "thickness": 0.75}, bow: null, corner: {"through": "thickness", "uFrom": "min", "vFrom": "max", "radius": 2} },
  { curve: {"through": "thickness", "uFrom": "max", "vFrom": "min", "start": [0, 0], "segments": [{"type": "line", "to": [2, 0]}, {"type": "arc", "to": [0, 2], "side": "left", "radius": 2}, {"type": "line", "to": [0, 0]}]}, board: {"length": 36, "width": 20, "thickness": 0.75}, bow: null, corner: {"through": "thickness", "uFrom": "max", "vFrom": "min", "radius": 2} },
  { curve: {"through": "thickness", "uFrom": "max", "vFrom": "max", "start": [0, 0], "segments": [{"type": "line", "to": [2, 0]}, {"type": "arc", "to": [0, 2], "side": "left", "radius": 2}, {"type": "line", "to": [0, 0]}]}, board: {"length": 36, "width": 20, "thickness": 0.75}, bow: null, corner: {"through": "thickness", "uFrom": "max", "vFrom": "max", "radius": 2} },
  { curve: {"through": "thickness", "uFrom": "min", "vFrom": "min", "start": [0, 0], "segments": [{"type": "line", "to": [0, 0.5]}, {"type": "arc", "to": [30, 0.5], "side": "right", "rise": 0.5}, {"type": "line", "to": [30, 0]}, {"type": "line", "to": [0, 0]}]}, board: {"length": 30, "width": 5, "thickness": 0.75}, bow: {"through": "thickness", "along": "length", "side": "min", "span": 30, "rise": 0.5}, corner: null },
  { curve: {"through": "thickness", "uFrom": "min", "vFrom": "min", "start": [2, 0], "segments": [{"type": "arc", "to": [7, 0], "side": "left", "rise": 0.75}, {"type": "line", "to": [2, 0]}]}, board: {"length": 20, "width": 6, "thickness": 1.5}, bow: null, corner: null },
  { curve: {"through": "thickness", "uFrom": "max", "vFrom": "max", "start": [0, 0], "segments": [{"type": "line", "to": [1, 0]}, {"type": "arc", "to": [0, 1], "side": "left", "radius": 1}, {"type": "line", "to": [0, 0]}]}, board: {"length": 20, "width": 6, "thickness": 1.5}, bow: null, corner: {"through": "thickness", "uFrom": "max", "vFrom": "max", "radius": 1} },
];
describe('the widened readers are byte for byte on every existing curve', () => {
  it.each(BEFORE.map((r, i) => [i, r] as const))('fixture curve %i', (_i, r) => {
    const b = createBoard({ ...r.board });
    expect(bowFields(r.curve, b)).toEqual(r.bow);
    expect(cornerFields(r.curve)).toEqual(r.corner);
    for (const f of [bowFields(r.curve, b), cornerFields(r.curve)]) if (f) expect('start' in f).toBe(false);
  });
});
