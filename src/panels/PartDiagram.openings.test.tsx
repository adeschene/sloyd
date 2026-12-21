import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { formatLengthBare, IMPERIAL } from '../units/length';
import { createBoard } from '../document/document';
import { buildDiagrams } from '../document/diagram';
import { cutoutCurve, type CutoutFields } from '../document/curves';
import type { CurveCut } from '../document/types';
import { PartDiagram } from './PartDiagram';

// fu 1154 (e) (opening dimensions spec D2, D3, D5, D7): an opening's leaders as drawn.
afterEach(cleanup);
const f = (n: number) => formatLengthBare(n, IMPERIAL);
const F: CutoutFields = { through: 'thickness', along: 'length', from: 'min', side: 'min', at: 5, inset: 2.5, length: 4, width: 2, radius: 0.25 };
const part = (c: Omit<CurveCut, 'id'> | null) =>
  createBoard({ id: 'e', name: 'Panel', length: 16, width: 6, thickness: 0.75, curves: c ? [{ ...c, id: 'h' }] : [] });
const viewOf = (c: Omit<CurveCut, 'id'>, from: 'min' | 'max') => buildDiagrams(part(c), IMPERIAL).find((v) => v.face === 'thickness' && v.from === from)!;
const texts = (g: Element) => [...g.querySelectorAll('text')].map((t) => t.textContent);
const rows = (el: Element) => [...el.querySelectorAll('g.cutlist-diagram-leader:not(.cutlist-diagram-leader-v)')];
const cols = (el: Element) => [...el.querySelectorAll('g.cutlist-diagram-leader-v')];

describe('an opening drawn with leaders', () => {
  it('one row and one column, edge to edge, with all three runs', () => {
    const { container } = render(<PartDiagram view={viewOf(cutoutCurve(F), 'min')} />);
    // The rows are each leader's plus the overall-length run, which comes last.
    const r = rows(container);
    expect(r).toHaveLength(2);
    expect(texts(r[0]!)).toEqual([f(3), f(4), f(9)]);
    expect(r[0]!.querySelectorAll('line')).toHaveLength(7);   // three runs, four ticks
    const c = cols(container);
    expect(c).toHaveLength(1);
    expect(texts(c[0]!).sort()).toEqual([f(1.5), f(2), f(2.5)].sort());
    expect(c[0]!.querySelectorAll('line')).toHaveLength(7);
  });

  it('on a vUp view the min end is drawn at the bottom, and its run is labelled there (D7)', () => {
    const v = viewOf(cutoutCurve(F), 'min');
    expect(v.vUp).toBe(true);
    const { container } = render(<PartDiagram view={v} />);
    const t = [...cols(container)[0]!.querySelectorAll('text')];
    const y = (s: string) => Number(t.find((e) => e.textContent === s)!.getAttribute('y'));
    expect(y(f(1.5))).toBeGreaterThan(y(f(2)));
    expect(y(f(2))).toBeGreaterThan(y(f(2.5)));
  });

  it('on an unflipped view the min end is at the top', () => {
    const pocket = { ...cutoutCurve(F), recess: { face: 'max' as const, depth: 0.25 } };
    const v = viewOf(pocket, 'max');
    expect(v.vUp).toBe(false);
    const { container } = render(<PartDiagram view={v} />);
    const t = [...cols(container)[0]!.querySelectorAll('text')];
    const y = (s: string) => Number(t.find((e) => e.textContent === s)!.getAttribute('y'));
    expect(y(f(1.5))).toBeLessThan(y(f(2)));
    expect(y(f(2))).toBeLessThan(y(f(2.5)));
    // D3: no depth on either leader (beside the far-edge run it read as one number); the bench line carries it.
    expect(texts(rows(container)[0]!)).toEqual([f(3), f(4), f(9)]);
    expect(texts(cols(container)[0]!)).toHaveLength(3);
  });

  it('comes after an existing cut\'s leader, which keeps its row (D5)', () => {
    const b = createBoard({ id: 'e', name: 'Panel', length: 16, width: 6, thickness: 0.75, curves: [{ ...cutoutCurve(F), id: 'h' }],
      cuts: [{ id: 'c1', face: 'thickness', from: 'min', across: 'width', offset: 12, width: 0.75, depth: 0.375, stopMin: 0, stopMax: 0 }] });
    const v = buildDiagrams(b, IMPERIAL).find((x) => x.face === 'thickness' && x.from === 'min')!;
    const { container } = render(<PartDiagram view={v} />);
    const r = rows(container);
    expect(texts(r[0]!)).toContain(f(0.75));
    expect(texts(r[1]!)).toEqual([f(3), f(4), f(9)]);
  });
});
