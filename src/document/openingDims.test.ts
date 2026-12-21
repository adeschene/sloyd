import { describe, expect, it } from 'vitest';
import { createBoard } from './document';
import type { Board, CurveCut, Dimension } from './types';
import { cutoutCurve, handholdCurve, uvDims, type CutoutFields, type HandholdFields } from './curves';
import { buildDiagrams, type DiagramView } from './diagram';
import { formatLengthBare, IMPERIAL } from '../units/length';

// fu 1154 (e), 1150 (f), 1152 (e) (opening dimensions spec D1–D8): the part diagram dimensions an opening's place and size.
const f = (n: number) => formatLengthBare(n, IMPERIAL);
const part = (c: Omit<CurveCut, 'id'> | null, more: Partial<Board> = {}) =>
  createBoard({ id: 'e', name: 'Panel', length: 16, width: 6, thickness: 0.75, ...more, curves: c ? [{ ...c, id: 'h' }] : [] });
const F: CutoutFields = { through: 'thickness', along: 'length', from: 'min', side: 'min', at: 5, inset: 2.5, length: 4, width: 2, radius: 0.25 };
const viewsOf = (b: Board) => buildDiagrams(b, IMPERIAL);
const through = (b: Board, d: Dimension) => viewsOf(b).filter((v) => v.face === d);
const box = (v: DiagramView, id: string) => {
  const poly = v.curves.find((c) => c.id === id)!.poly;
  const hs = poly.map((p) => p[0]), vs = poly.map((p) => p[1]);
  return { h: [Math.min(...hs), Math.max(...hs)], v: [Math.min(...vs), Math.max(...vs)] };
};

describe('a cut-out dimensioned (D2)', () => {
  it('runs edge to opening, the opening, opening to edge, along both axes', () => {
    const [v] = through(part(cutoutCurve(F)), 'thickness');
    expect(v!.openings).toEqual([{ id: 'h', h: [3, 7], v: [1.5, 3.5],
      hLabels: [f(3), f(4), f(9)], vLabels: [f(1.5), f(2), f(2.5)] }]);
  });

  it('measures from the max ends as the row does (from, side)', () => {
    const [v] = through(part(cutoutCurve({ ...F, from: 'max', side: 'max' })), 'thickness');
    expect(v!.openings).toEqual([{ id: 'h', h: [9, 13], v: [2.5, 4.5],
      hLabels: [f(9), f(4), f(3)], vLabels: [f(2.5), f(2), f(1.5)] }]);
  });

  it('square corners alike (radius 0)', () => {
    const [v] = through(part(cutoutCurve({ ...F, radius: 0 })), 'thickness');
    expect(v!.openings![0]!.hLabels).toEqual([f(3), f(4), f(9)]);
  });

  it('a handhold: its length end to end over the round ends', () => {
    const H: HandholdFields = { through: 'thickness', along: 'length', from: 'min', side: 'min', at: 8, inset: 3, length: 5, width: 1.5 };
    const [v] = through(part(handholdCurve(H)), 'thickness');
    expect(v!.openings).toEqual([{ id: 'h', h: [5.5, 10.5], v: [2.25, 3.75],
      hLabels: [f(5.5), f(5), f(5.5)], vLabels: [f(2.25), f(1.5), f(2.25)] }]);
  });

  // The oracle: the leaders' spans are the drawn waste's box, on every through, along, from and side.
  const B = { length: 16, width: 10, thickness: 8 } as const;
  for (const t of ['thickness', 'width', 'length'] as Dimension[]) for (const along of uvDims(t)) for (const from of ['min', 'max'] as const) for (const side of ['min', 'max'] as const) {
    it(`matches the drawn outline: through ${t}, along ${along}, from ${from}, side ${side}`, () => {
      const other = uvDims(t).find((d) => d !== along)!;
      const fl: CutoutFields = { through: t, along, from, side, at: B[along] / 2 - 1.25, inset: B[other] / 2 + 0.75, length: 3, width: 2, radius: 0.5 };
      const views = through(part(cutoutCurve(fl), B), t);
      expect(views.length).toBeGreaterThan(0);
      for (const v of views) {
        const o = v.openings![0]!;
        const want = box(v, 'h');
        expect(o.h[0]).toBeCloseTo(want.h[0]!, 9); expect(o.h[1]).toBeCloseTo(want.h[1]!, 9);
        expect(o.v[0]).toBeCloseTo(want.v[0]!, 9); expect(o.v[1]).toBeCloseTo(want.v[1]!, 9);
        expect(o.hLabels).toEqual([f(o.h[0]), f(o.h[1] - o.h[0]), f(v.h - o.h[1])]);
        expect(o.vLabels).toEqual([f(o.v[0]), f(o.v[1] - o.v[0]), f(v.v - o.v[1])]);
      }
    });
  }
});

describe('a pocket (D3)', () => {
  const pocket = { ...cutoutCurve(F), recess: { face: 'max' as const, depth: 0.25 } };
  it('is dimensioned in its own face view only, its depth left to its bench line', () => {
    const b = part(pocket);
    const views = through(b, 'thickness');
    const mine = views.filter((v) => v.openings);
    expect(mine.map((v) => v.from)).toEqual(['max']);
    expect(mine[0]!.openings).toEqual([{ id: 'h', h: [3, 7], v: [1.5, 3.5], hLabels: [f(3), f(4), f(9)], vLabels: [f(1.5), f(2), f(2.5)] }]);
    expect(mine[0]!.curveNotes.map((n) => n.text).join()).toContain(`${f(0.25)} deep`);
  });
});

describe('nothing else moves (D5, D6)', () => {
  it('a part with no opening has no openings key on any view', () => {
    for (const v of viewsOf(part(null))) expect(v).not.toHaveProperty('openings');
  });
  it('an opening running off the face gets no leaders', () => {
    const b = part(cutoutCurve({ ...F, at: 1 }));   // 4" long centred 1" from the end: runs off it
    for (const v of viewsOf(b)) expect(v.openings ?? []).toEqual([]);
  });
  it('a curve that is no opening (an arch on an edge) gets none', () => {
    const arch: Omit<CurveCut, 'id'> = { through: 'thickness', uFrom: 'min', vFrom: 'min', start: [4, 0], segments: [{ type: 'arc', to: [12, 0], side: 'left', rise: 1 }] };
    for (const v of viewsOf(part(arch))) expect(v).not.toHaveProperty('openings');
  });
});
