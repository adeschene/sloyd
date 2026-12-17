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

// fu 1099 (f): a tilted reamed bore's mouth and exit are drawn about the ellipse's own centre (`eh`, `ev`), the mark at (h, v).
describe('PartDiagram: a tilted reamed bore\'s ellipse (fu 1099 (f))', () => {
  const FAR = { id: 'far', face: 'thickness', from: 'min', diameter: 0.25, depth: 0.25, along: 'length', alongFrom: 'min', station: 2, count: 1, pitch: 0, acrossFrom: 'min', inset: 2 } as const;
  const ROW = { id: 'r1', face: 'thickness', from: 'max', diameter: 1, depth: 'through', along: 'length', alongFrom: 'min', station: 9, count: 1, pitch: 0, acrossFrom: 'max', inset: 6, taper: 6, tiltAlong: 0.2 } as const;
  // A compound tilt: the ellipse turned and its centre off the mark on both axes.
  const vs = buildDiagrams(createBoard({ id: 'S', length: 18, width: 12, thickness: 1.5, holes: [{ ...ROW, tiltAcross: 0.15 }, FAR] }), IMPERIAL);
  it.each(['thickness|max', 'thickness|min'])('%s: every path point on the board-inch ellipse about (eh, ev); the centre mark at (h, v)', (key) => {
    const view = vs.find((x) => x.key === key)!;
    const c = view.holes.find((x) => x.row === 'r1')!;
    expect(Math.abs(c.eh! - c.h)).toBeGreaterThan(1e-4);
    expect(Math.abs(c.ev! - c.v)).toBeGreaterThan(1e-4);
    const { container } = render(<PartDiagram view={view} />);
    const o = outlineOf(container);
    const sx = o.w / view.h, sy = o.h / view.v;
    const back = (x: number, y: number) => [(x - o.x) / sx, view.vUp ? view.v - (y - o.y) / sy : (y - o.y) / sy] as const;
    const paths = [...container.querySelectorAll('path.cutlist-diagram-hole')];
    const pts = paths.map((p) => p.getAttribute('d')!.replace(/^M|Z$/g, '').split('L').map((q) => q.split(' ').map(Number)))
      .find((ps) => ps.length > 8)!;
    const phi = (c.rot! * Math.PI) / 180;
    for (const [x, y] of pts) {
      const [h, v] = back(x!, y!);
      const dx = h - c.eh!, dy = v - c.ev!;
      const u = dx * Math.cos(phi) + dy * Math.sin(phi), w = -dx * Math.sin(phi) + dy * Math.cos(phi);
      expect((u / c.rx!) ** 2 + (w / c.ry!) ** 2).toBeCloseTo(1, 9);
    }
    const marks = [...container.querySelectorAll('path.cutlist-diagram-hole-centre')].map((p) => p.getAttribute('d')!);
    const [mx, my] = [o.x + c.h * sx, o.y + (view.vUp ? view.v - c.v : c.v) * sy];
    // `M{x−k} {y}H{x+k}M{x} {y−k}V{y+k}`: the first move's y and the second move's x are the mark's centre.
    const centre = (d: string) => { const [m1, m2] = d.split('M').slice(1); return [Number(m2!.split(' ')[0]), Number(m1!.split('H')[0]!.split(' ')[1])]; };
    expect(marks.some((d) => { const [x, y] = centre(d); return Math.abs(x! - mx) < 1e-6 && Math.abs(y! - my) < 1e-6; })).toBe(true);
  });
});
