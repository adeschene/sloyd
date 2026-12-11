import { describe, expect, it } from 'vitest';
import { createBoard } from './document';
import { archCurve, bowCurve, bowFields, cornerCurve, cornerFields, curveKindChoice, defaultBow, defaultCorner, defaultCorners } from './curves';
import { bowOnRun, bowPlace, cornerOnRun, cornerPlace, curveAsOnRun, defaultBowOnRun, defaultCornerOnRun, defaultCornersOnRun } from './curvePlace';
import { curveLines } from './curveText';
import { IMPERIAL } from '../units/length';
import { rebaseCurves } from './resizeEnd';
import type { Board, CurveCut, Cut, CutFrom, Dimension } from './types';

let n = 0;
const cut = (face: Dimension, from: CutFrom, across: Dimension, offset: number, width: number, depth: number): Cut =>
  ({ id: `k${++n}`, face, from, across, offset, width, depth, stopMin: 0, stopMax: 0 });
const tenonWaste = (at: number, len: number): Cut[] => [
  cut('thickness', 'min', 'width', at, len, 0.125), cut('thickness', 'max', 'width', at, len, 0.125),
  cut('width', 'min', 'thickness', at, len, 0.5), cut('width', 'max', 'thickness', at, len, 0.5),
];
const rail = (length: number, cuts: Cut[] = []): Board => ({ ...createBoard({ id: 'r', name: 'Rail', length, width: 3.5, thickness: 0.75, material: 'oak' }), cuts });
const BOW = { through: 'thickness', along: 'length', side: 'min', rise: 0.25 } as const;
const withBow = (b: Board, c: Omit<CurveCut, 'id'>): Board => ({ ...b, curves: [{ id: 'c1', ...c }] });

describe('the shape writers take start (fu 417)', () => {
  it('bowCurve with no start is the same literal as before', () => {
    expect(bowCurve({ ...BOW, span: 18 })).toEqual({ through: 'thickness', uFrom: 'min', vFrom: 'min', start: [0, 0],
      segments: [{ type: 'line', to: [0, 0.25] }, { type: 'arc', to: [18, 0.25], side: 'right', rise: 0.25 }, { type: 'line', to: [18, 0] }, { type: 'line', to: [0, 0] }] });
  });
  it('bowCurve and cornerCurve round-trip a start through their readers, on u and on v', () => {
    for (const through of ['thickness', 'width'] as const) {
      const along = through === 'thickness' ? 'length' : 'thickness';
      const f = { through, along, side: 'min', span: 17, rise: 0.25, start: 1 } as const;
      expect(bowFields(bowCurve(f), { length: 19, width: 3.5, thickness: 0.75 })).toEqual(f);
    }
    for (const dim of ['length', 'width'] as const) {
      const f = { through: 'thickness', uFrom: 'max', vFrom: 'min', radius: 0.5, start: { dim, at: 1 } } as const;
      expect(cornerFields(cornerCurve(f))).toEqual(f);
    }
  });
});

describe('bowOnRun (fu 417)', () => {
  it('a Rise edit on a far-end-tenoned Bow ends at the far shoulder', () => {
    const plain = withBow(rail(18), bowCurve({ ...BOW, span: 18 }));
    const f = bowFields(plain.curves[0]!, plain)!;
    const b: Board = { ...plain, length: 19, cuts: tenonWaste(18, 1) };
    expect(bowPlace(f, b)).toBe('shoulders');   // the far end does not shift a min-measured Bow
    const next = bowOnRun({ ...f, rise: 0.75 }, b);
    expect(bowFields(next, b)).toEqual({ ...BOW, rise: 0.75, span: 18 });
    expect(next.segments[2]!.to[0]).toBe(18);
  });
  it('a Rise edit on a both-ends Bow keeps [1, 18]', () => {
    const b0 = rail(19, [...tenonWaste(0, 1), ...tenonWaste(18, 1)]);
    const x = withBow(b0, bowCurve({ ...BOW, span: 17, start: 1 }));
    const f = bowFields(x.curves[0]!, x)!;
    expect(bowPlace(f, x)).toBe('shoulders');
    expect(bowFields(bowOnRun({ ...f, rise: 0.5 }, x), x)).toEqual({ ...f, rise: 0.5 });
  });
  it('re-writing the same rise returns the stored curve exactly (ulp-awkward numbers)', () => {
    const b0 = rail(19.3, [...tenonWaste(0, 0.7), ...tenonWaste(18.6, 0.7)]);
    const stored = bowCurve({ ...BOW, rise: 0.3, span: 18.6 - 0.7 + 1e-12, start: 0.7 });
    const x = withBow(b0, stored);
    const f = bowFields(stored, x)!;
    expect(bowPlace(f, x)).toBe('shoulders');
    expect(bowOnRun({ ...f, rise: 0.3 }, x)).toEqual(stored);
  });
  it('an across Bow (whole edge on a tenoned rail) moves onto the run at its next edit', () => {
    const b = withBow(rail(19, tenonWaste(0, 1)), bowCurve({ ...BOW, span: 19 }));
    const f = bowFields(b.curves[0]!, b)!;
    expect(bowPlace(f, b)).toBe('across');
    const next = bowOnRun({ ...f, rise: 0.4 }, b);
    expect(bowFields(next, b)).toEqual({ ...BOW, rise: 0.4, span: 18, start: 1 });
    expect(bowPlace(bowFields(next, b)!, b)).toBe('shoulders');
  });
  it("a literal Bow's Rise edit keeps start and span", () => {
    const b = withBow(rail(19, tenonWaste(0, 1)), bowCurve({ ...BOW, span: 10, start: 4 }));
    const f = bowFields(b.curves[0]!, b)!;
    expect(bowPlace(f, b)).toBe('literal');
    expect(bowOnRun({ ...f, rise: 0.4 }, b)).toEqual(bowCurve({ ...f, rise: 0.4 }));
  });
  it('a Side edit judges the place on the stored fields, not the edited ones', () => {
    const b = withBow(rail(19, tenonWaste(0, 1)), bowCurve({ ...BOW, span: 18, start: 1 }));
    const f = bowFields(b.curves[0]!, b)!;
    expect(bowFields(bowOnRun({ ...f, side: 'max' }, b, f), b)).toMatchObject({ side: 'max', span: 18, start: 1 });
  });
  it('a MAX-measured Bow on the run, re-written, keeps from max and its numbers', () => {
    const b0 = rail(19, tenonWaste(0, 1));
    // min-end tenon, Bow measured from max: extent [1, 19] = start 0, span 18 from max.
    const stored = bowCurve({ ...BOW, span: 18, from: 'max' });
    const x = withBow(b0, stored);
    const f = bowFields(stored, x)!;
    expect(bowPlace(f, x)).toBe('shoulders');
    expect(bowOnRun({ ...f, rise: 0.25 }, x)).toEqual(stored);
    const both = withBow(rail(19, [...tenonWaste(0, 1), ...tenonWaste(18, 1)]), bowCurve({ ...BOW, span: 19, from: 'max' }));
    const g = bowFields(both.curves[0]!, both)!;
    const next = bowOnRun({ ...g, rise: 0.5 }, both);
    expect(bowFields(next, both)).toEqual({ ...BOW, rise: 0.5, span: 17, from: 'max', start: 1 });
  });
  it('a part with no shoulder: byte-identical to the whole-edge refit', () => {
    const b = rail(18);
    const f = { ...BOW, span: 12, from: 'max' as const };
    expect(bowOnRun(f, b)).toEqual(bowCurve({ ...f, span: 18 }));
  });
});

describe('the presets over the run (fu 417)', () => {
  it('defaultBow on a tenoned rail spans the run; on a plain rail it is byte-identical to today', () => {
    const plain = rail(30);
    expect(defaultBowOnRun(plain)).toEqual(defaultBow(plain));
    expect(defaultBowOnRun(plain)).toEqual({ through: 'thickness', uFrom: 'min', vFrom: 'min', start: [0, 0],
      segments: [{ type: 'line', to: [0, 0.5] }, { type: 'arc', to: [30, 0.5], side: 'right', rise: 0.5 }, { type: 'line', to: [30, 0] }, { type: 'line', to: [0, 0] }] });
    const t = rail(19, [...tenonWaste(0, 1), ...tenonWaste(18, 1)]);
    expect(bowFields(defaultBowOnRun(t), t)).toMatchObject({ span: 17, start: 1, rise: 0.5 });
  });
  it('defaultCorner on a min-tenoned rail sits at the shoulder; plain is as before', () => {
    expect(defaultCornerOnRun(rail(30))).toEqual(defaultCorner(rail(30)));
    const t = rail(19, tenonWaste(0, 1));
    const c = defaultCornerOnRun(t);
    expect(cornerFields(c)).toMatchObject({ uFrom: 'min', vFrom: 'min', start: { dim: 'length', at: 1 } });
    expect(cornerPlace(cornerFields(c)!, t)).toBe('shoulder');
  });
  it('defaultCorners: each length end at its own shoulder', () => {
    expect(defaultCornersOnRun(rail(30))).toEqual(defaultCorners(rail(30)));
    const t = rail(19, tenonWaste(18, 1));
    const cs = defaultCornersOnRun(t).map((c) => cornerFields(c)!);
    for (const c of cs) {
      if (c.uFrom === 'max') { expect(c.start).toEqual({ dim: 'length', at: 1 }); expect(cornerPlace(c, t)).toBe('shoulder'); } else expect(c.start).toBeUndefined();
    }
  });
  it("curveAs('bow') from an Arch on a tenoned rail lands on the run; corner likewise", () => {
    const t = rail(19, [...tenonWaste(0, 1), ...tenonWaste(18, 1)]);
    const arch = archCurve({ through: 'thickness', along: 'length', side: 'min', from: 'min', start: 3, span: 8, rise: 1 });
    expect(curveKindChoice(arch, t)).toBe('arch');
    const bow = curveAsOnRun('bow', arch, t)!;
    expect(bowFields(bow, t)).toMatchObject({ span: 17, start: 1 });
    const corner = curveAsOnRun('corner', arch, t)!;
    expect(cornerFields(corner)).toMatchObject({ start: { dim: 'length', at: 1 } });
    expect(curveAsOnRun('arch', arch, t)).toBe(arch);
    const p = rail(30);
    expect(curveAsOnRun('bow', arch, p)).toEqual(bowCurve({ ...BOW, rise: 0.5, span: 30 }));
  });
});

describe('cornerOnRun (fu 417)', () => {
  const t = rail(19, [...tenonWaste(0, 1), ...tenonWaste(18, 1)]);
  const at = (uFrom: CutFrom) => cornerFields(cornerCurve({ through: 'thickness', uFrom, vFrom: 'min', radius: 0.5, start: { dim: 'length', at: 1 } }))!;
  it('the Corner select moves a shoulder corner to the other end shoulder', () => {
    const was = at('min');
    expect(cornerFields(cornerOnRun({ ...was, uFrom: 'max' }, t, was))).toMatchObject({ uFrom: 'max', start: { dim: 'length', at: 1 } });
  });
  it('a Radius edit keeps the stored offset exactly', () => {
    const was = at('min');
    expect(cornerOnRun({ ...was, radius: 0.25 }, t, was)).toEqual(cornerCurve({ ...was, radius: 0.25 }));
  });
  it('R10: a Radius edit keeps a no-start corner on a tenoned end as it is stored (no start), while the Corner select still lands it on the shoulder', () => {
    const was = cornerFields(cornerCurve({ through: 'thickness', uFrom: 'min', vFrom: 'min', radius: 0.5 }))!;
    expect(cornerPlace(was, t)).toBe('corner');
    const edited = cornerOnRun({ ...was, radius: 0.25 }, t, was);
    expect(cornerFields(edited)!.start).toBeUndefined();
    expect(edited).toEqual(cornerCurve({ ...was, radius: 0.25 }));
    expect(cornerFields(cornerOnRun({ ...was, uFrom: 'max' }, t, was))).toMatchObject({ uFrom: 'max', start: { dim: 'length', at: 1 } });
  });
  it('R10: a Radius edit keeps a literal corner and a shoulder corner exactly as stored too', () => {
    const lit = cornerFields(cornerCurve({ through: 'thickness', uFrom: 'min', vFrom: 'min', radius: 0.5, start: { dim: 'length', at: 4 } }))!;
    expect(cornerOnRun({ ...lit, radius: 0.25 }, t, lit)).toEqual(cornerCurve({ ...lit, radius: 0.25 }));
  });
  it('R11: a corner with a start never joins the collapse: four default corners on a rail tenoned at BOTH ends are four lines', () => {
    const b = { ...rail(19, [...tenonWaste(0, 1), ...tenonWaste(18, 1)]) };
    const four = defaultCornersOnRun(b);
    expect(four.every((c) => cornerFields(c)!.start !== undefined)).toBe(true);
    const lines = curveLines({ ...b, curves: four.map((c, i) => ({ id: `c${i}`, ...c })) }, IMPERIAL);
    expect(lines).toHaveLength(4);
    expect(lines.some((l) => l.startsWith('Round all four'))).toBe(false);
  });
  it('a literal corner keeps its start through any edit', () => {
    const was = cornerFields(cornerCurve({ through: 'thickness', uFrom: 'min', vFrom: 'min', radius: 0.5, start: { dim: 'length', at: 4 } }))!;
    expect(cornerPlace(was, t)).toBe('literal');
    expect(cornerOnRun({ ...was, vFrom: 'max' }, t, was)).toEqual(cornerCurve({ ...was, vFrom: 'max' }));
  });
  it('a stored corner (no start) on a part with no shoulder is as before', () => {
    const was = cornerFields(cornerCurve({ through: 'thickness', uFrom: 'min', vFrom: 'min', radius: 0.5 }))!;
    expect(cornerOnRun({ ...was, radius: 1 }, rail(30), was)).toEqual(cornerCurve({ ...was, radius: 1 }));
  });
});

describe('R9: bowPlace short vs across (fu 417)', () => {
  const tenoned = (cuts: Cut[]) => rail(19, cuts);
  it('a start-0 Bow inside a one-shoulder run is short, and its next edit refits it onto the run', () => {
    const b = tenoned(tenonWaste(18, 1));
    const f = bowFields(bowCurve({ ...BOW, span: 10 }), b)!;
    expect(bowPlace(f, b)).toBe('short');
    expect(bowFields(bowOnRun({ ...f, rise: 0.3 }, b, f), b)).toMatchObject({ rise: 0.3, span: 18 });
  });
  it('a whole-edge Bow on a tenoned rail is still across', () => {
    const b = tenoned([...tenonWaste(0, 1), ...tenonWaste(18, 1)]);
    expect(bowPlace(bowFields(bowCurve({ ...BOW, span: 19 }), b)!, b)).toBe('across');
  });
});

describe('a shifted Bow survives a rebase, then a Rise edit refits it (Review Focus 1)', () => {
  it('Bow added before joinery, far tenon, Rise edit ends at the far shoulder', () => {
    const x = withBow(rail(18), bowCurve({ ...BOW, span: 18 }));
    const g: Board = { ...x, length: 19, cuts: tenonWaste(18, 1) };
    rebaseCurves(g, 'length', 'max', 1);
    const f = bowFields(g.curves[0]!, g)!;
    expect(bowFields(bowOnRun({ ...f, rise: 0.75 }, g), g)).toEqual({ ...BOW, rise: 0.75, span: 18 });
  });
});
