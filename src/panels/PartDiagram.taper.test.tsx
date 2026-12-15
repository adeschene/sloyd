import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { PartDiagram } from './PartDiagram';
import { buildDiagrams } from '../document/diagram';
import { createBoard } from '../document/document';
import { IMPERIAL } from '../units/length';

// fu 449: a tapered tenon in the cut-list diagram. A 2 x 2 x 20 leg, a 1" tenon 3" long, 6° taper, at its max end.
const k = Math.tan((6 * Math.PI) / 360);
const tip = 1 - 6 * k;
const views = (end: 'min' | 'max' = 'max') =>
  buildDiagrams(createBoard({ length: 20, width: 2, thickness: 2, tenons: [{ id: 't', end, diameter: 1, length: 3, taper: 6 }] }), IMPERIAL);
const n = (e: Element, a: string) => Number(e.getAttribute(a));
const outlineOf = (c: HTMLElement) => {
  const o = c.querySelector('rect.cutlist-diagram-outline')!;
  return { x: n(o, 'x'), y: n(o, 'y'), w: n(o, 'width'), h: n(o, 'height') };
};
afterEach(cleanup);

describe('PartDiagram: a tapered tenon (fu 449)', () => {
  it('the end view: the tip\'s circle inside the shoulder\'s', () => {
    const { container } = render(<PartDiagram view={views().find((x) => x.key === 'length|max')!} />);
    const o = outlineOf(container);
    const rx = [...container.querySelectorAll('ellipse.cutlist-diagram-tenon')].map((e) => n(e, 'rx')).sort((a, b) => a - b);
    expect(rx).toHaveLength(2);
    expect(rx[0]).toBeCloseTo((tip / 2 / 2) * o.w, 6);
    expect(rx[1]).toBeCloseTo((0.5 / 2) * o.w, 6);
  });
  it.each(['max', 'min'] as const)('a side view (%s end): each side narrows from ±D/2 at the shoulder to ±tip/2 at the end', (end) => {
    const view = views(end).find((x) => x.key === 'thickness|min')!;
    const { container } = render(<PartDiagram view={view} />);
    const o = outlineOf(container);
    const X = (h: number) => o.x + (h / 20) * o.w;
    const Y = (v: number) => o.y + ((view.vUp ? 2 - v : v) / 2) * o.h;
    const [s, e] = end === 'max' ? [17, 20] : [3, 0];
    const lines = [...container.querySelectorAll('line.cutlist-diagram-tenon')].map((l) => [n(l, 'x1'), n(l, 'y1'), n(l, 'x2'), n(l, 'y2')]);
    const want = [[X(s), Y(0), X(s), Y(2)], [X(s), Y(0.5), X(e), Y(1 - tip / 2)], [X(s), Y(1.5), X(e), Y(1 + tip / 2)]];
    expect(lines).toHaveLength(3);
    want.forEach((w, i) => w.forEach((c, j) => expect(lines[i]![j], `line ${i}`).toBeCloseTo(c, 6)));
  });
});
