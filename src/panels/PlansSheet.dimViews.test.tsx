import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { createBoard } from '../document/document';
import type { PlacedDimension } from '../document/types';
import { IMPERIAL } from '../units/length';
import { PlanTrio, trioScale } from './PlanFigure';
import { labelWidth } from './diagramLabels';
import { DIM_BAND, PLAN_WIDTH } from './planLayout';

// Placed dimensions 2 on the sheet (fu 615, 617): the bands under and beside the plan and beside the side view, and slanted dimensions.
afterEach(cleanup);
type P = [number, number, number];
const box = (length = 30, width = 12, thickness = 20) => createBoard({ id: 'b', length, width, thickness });
const d = (id: string, axis: PlacedDimension['axis'], a: P, b: P, view?: PlacedDimension['view']): PlacedDimension => ({ id, axis, a: { at: a }, b: { at: b }, ...(view ? { view } : {}) });
function sheet(dims: PlacedDimension[], board = box()) {
  const { container } = render(<PlanTrio parts={[board]} units={IMPERIAL} label="t" placed={dims} />);
  const svg = container.querySelector('svg')!;
  const [, , W, H] = svg.getAttribute('viewBox')!.split(' ').map(Number) as [number, number, number, number];
  const extent = (els: Element[]) => {
    const n = els.flatMap((p) => [...p.getAttribute('d')!.matchAll(/(-?[\d.]+)[ ,](-?[\d.]+)/g)].map((m) => [Number(m[1]), Number(m[2])] as const));
    return { x0: Math.min(...n.map((q) => q[0])), x1: Math.max(...n.map((q) => q[0])), y0: Math.min(...n.map((q) => q[1])), y1: Math.max(...n.map((q) => q[1])) };
  };
  const paths = [...svg.querySelectorAll('path.plan-visible')];
  const [top, front, side] = paths.map((p) => extent([p])) as [ReturnType<typeof extent>, ReturnType<typeof extent>, ReturnType<typeof extent>];
  const marks = [...svg.querySelectorAll('.plan-dim-placed')].map((g) => {
    const l = g.querySelector('.plan-dim line')!;
    const [x1, y1, x2, y2] = (['x1', 'y1', 'x2', 'y2'] as const).map((k) => Number(l.getAttribute(k))) as [number, number, number, number];
    return { x1, y1, x2, y2, len: Math.hypot(x2 - x1, y2 - y1), text: g.querySelector('text')! };
  });
  return { W, H, top, front, side, marks, scale: trioScale([board], [], dims, IMPERIAL), notes: [...container.querySelectorAll('.plans-notes li')].map((x) => x.textContent) };
}

describe('the picked view (fu 615)', () => {
  it('X in Plan: a row between the plan and the front, true to scale, the views still in line', () => {
    const s = sheet([d('x', 'x', [5, 0, 0], [25, 0, 0], 'top')]);
    const [m] = s.marks;
    expect(m!.len).toBeCloseTo(20 * s.scale, 6);
    expect(m!.y1).toBe(m!.y2);
    expect(m!.y1).toBeGreaterThan(s.top.y1);
    expect(m!.y1).toBeLessThan(s.front.y0);
    expect([s.top.x0, s.top.x1]).toEqual([s.front.x0, s.front.x1]);
  });
  it('Z in Plan: a column beside the plan, above the side view', () => {
    const s = sheet([d('z', 'z', [30, 0, 2], [30, 0, 10], 'top')]);
    const [m] = s.marks;
    expect(m!.len).toBeCloseTo(8 * s.scale, 6);
    expect(m!.x1).toBe(m!.x2);
    expect(m!.x1).toBeGreaterThan(s.top.x1);
    expect(Math.max(m!.y1, m!.y2)).toBeLessThanOrEqual(s.top.y1 + 1e-6);
  });
  it('Y in Side: a column right of the side view, inside the paper', () => {
    const s = sheet([d('y', 'y', [30, 3, 0], [30, 17, 0], 'side')]);
    const [m] = s.marks;
    expect(m!.len).toBeCloseTo(14 * s.scale, 6);
    expect(m!.x1).toBeGreaterThan(s.side.x1);
    expect(m!.x1).toBeLessThan(s.W);
  });
  it('every band full, wide and tall pieces: inside the paper, a positive scale, what has no room named', () => {
    const dims = (['front', 'top'] as const).flatMap((v) => Array.from({ length: 8 }, (_, i) => d(`x${v}${i}`, 'x', [0.5 + i * 0.1, 0, 0], [28 + i * 0.1, 0, 0], v)))
      .concat((['front', 'side'] as const).flatMap((v) => Array.from({ length: 8 }, (_, i) => d(`y${v}${i}`, 'y', [0, 0.5 + i * 0.1, 0], [0, 18 + i * 0.1, 0], v))))
      .concat((['side', 'top'] as const).flatMap((v) => Array.from({ length: 8 }, (_, i) => d(`z${v}${i}`, 'z', [0, 0, 0.5 + i * 0.1], [0, 0, 10 + i * 0.1], v))));
    for (const b of [box(), box(90, 12, 20), box(30, 12, 90), box(30, 60, 20)]) {
      const s = sheet(dims, b);
      expect(s.scale).toBeGreaterThan(0);
      for (const m of s.marks) for (const [x, y] of [[m.x1, m.y1], [m.x2, m.y2]] as const) {
        expect(x).toBeGreaterThanOrEqual(0); expect(x).toBeLessThanOrEqual(s.W);
        expect(y).toBeGreaterThanOrEqual(0); expect(y).toBeLessThanOrEqual(s.H);
      }
      cleanup();
    }
  });
  /** Every placed label's box on the paper, from its own attributes (upright text, or turned a quarter). */
  const labels = (s: ReturnType<typeof sheet>) => s.marks.map(({ text: t }) => {
    const [x, y, w] = [Number(t.getAttribute('x')), Number(t.getAttribute('y')), labelWidth(t.textContent!)];
    const from = { start: 0, middle: -w / 2, end: -w }[t.getAttribute('textAnchor') ?? t.getAttribute('text-anchor') ?? 'start']!;
    return t.getAttribute('transform') ? { x0: x - 14, x1: x, y0: y - from - w, y1: y - from } : { x0: x + from, x1: x + from + w, y0: y - 14, y1: y };
  });
  it('each new band clear of the next thing, its labels on the paper and off each other: narrow, shallow and long pieces', () => {
    const spans = (n: number) => Array.from({ length: n }, (_, i) => i);
    const cases: [string, ReturnType<typeof box>, PlacedDimension[]][] = [
      ['shallow and long: the plan\'s column is wider than the side view', box(90, 2, 5), spans(6).map((i) => d(`z${i}`, 'z', [90, 0, 0], [90, 0, 2 - i * 0.1], 'top'))],
      ['short depths at the plan\'s top edge: labels past it', box(30, 12, 20), spans(4).map((i) => d(`z${i}`, 'z', [30, 0, 0], [30, 0, 0.3 + i * 0.05], 'top'))],
      ['rows under the plan, short heights at the front\'s top', box(30, 12, 20), [...spans(5).map((i) => d(`x${i}`, 'x', [0, 0, 0], [30 - i, 0, 0], 'top')), ...spans(3).map((i) => d(`y${i}`, 'y', [30, 20, 0], [30, 19.8 - i * 0.05, 0]))]],
      ['short widths at the plan\'s right end', box(30, 12, 20), [...spans(3).map((i) => d(`x${i}`, 'x', [30, 0, 0], [29.8 - i * 0.05, 0, 0], 'top')), ...spans(3).map((i) => d(`y${i}`, 'y', [30, 20, 0], [30, 19.8 - i * 0.05, 0]))]],
    ];
    for (const [name, b, dims] of cases) {
      const s = sheet(dims, b);
      expect(s.notes, name).toEqual([]);
      expect(s.W, name).toBeLessThanOrEqual(PLAN_WIDTH + 1e-6);
      const ls = labels(s);
      expect(ls.length, name).toBe(dims.length);
      for (const l of ls) {
        expect(l.x0, name).toBeGreaterThanOrEqual(0); expect(l.x1, name).toBeLessThanOrEqual(s.W);
        expect(l.y0, name).toBeGreaterThanOrEqual(0); expect(l.y1, name).toBeLessThanOrEqual(s.H);
      }
      ls.forEach((p, i) => ls.slice(i + 1).forEach((q) => expect(p.x1 <= q.x0 || q.x1 <= p.x0 || p.y1 <= q.y0 || q.y1 <= p.y0, `${name}: ${JSON.stringify([p, q])}`).toBe(true)));
      // Rows under the plan leave the front view's own band above it alone.
      dims.forEach((x, i) => { if (x.axis === 'x') expect(s.marks[i]!.y1, name).toBeLessThanOrEqual(s.front.y0 - DIM_BAND); });
      cleanup();
    }
  });
  it('a seeded sweep of dimensions in all six bands: never past the page, every label on the paper and off every other', () => {
    let seed = 11;
    const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let n = 0; n < 160; n++) {
      // The last 40: a very long piece, whose small scale makes every label wide for its span.
      const [L, W, T] = [n < 120 ? 6 + r() * 60 : 150 + r() * 120, 2 + r() * 40, 2 + r() * 40];
      const b = box(L, W, T);
      const size = { x: L, y: T, z: W };
      const dims = Array.from({ length: 2 + Math.floor(r() * 8) }, (_, i) => {
        const axis = (['x', 'y', 'z'] as const)[Math.floor(r() * 3)]!;
        const [near, len] = [r() < 0.5, r() < 0.6 ? 0.2 + r() * 0.5 : r() * size[axis]];
        // One in five runs off the piece (fu 624's paper).
        const past = r() < 0.2 ? 0.3 * size[axis] : 0;
        const [p, q] = past ? (near ? [-past, len] : [size[axis] - len, size[axis] + past]) : near ? [0, len] : [size[axis] - len, size[axis]];
        const pt = (v: number): P => [axis === 'x' ? v : L, axis === 'y' ? v : 0, axis === 'z' ? v : 0];
        return d(`d${i}`, axis, pt(p!), pt(q!), r() < 0.6 ? ({ x: 'top', y: 'side', z: 'top' } as const)[axis] : undefined);
      });
      const s = sheet(dims, b);
      expect(s.W, `case ${n}`).toBeLessThanOrEqual(PLAN_WIDTH + 1e-6);
      const ls = labels(s);
      for (const l of ls) expect(l.x0 >= 0 && l.x1 <= s.W && l.y0 >= 0 && l.y1 <= s.H, `case ${n}: ${JSON.stringify(l)}`).toBe(true);
      ls.forEach((p, i) => ls.slice(i + 1).forEach((q) => expect(p.x1 <= q.x0 || q.x1 <= p.x0 || p.y1 <= q.y0 || q.y1 <= p.y0, `case ${n}: ${JSON.stringify([p, q, dims])}`).toBe(true)));
      cleanup();
    }
  });
  it('a point off the piece in Plan gets paper, and one across the room is said, by its view', () => {
    const near = sheet([d('x', 'x', [-10, 0, 0], [0, 0, 0], 'top')]);
    expect(near.notes).toEqual([]);
    expect(near.marks[0]!.len).toBeCloseTo(10 * near.scale, 6);
    expect(Math.min(near.marks[0]!.x1, near.marks[0]!.x2)).toBeGreaterThan(0);
    expect([near.top.x0, near.top.x1]).toEqual([near.front.x0, near.front.x1]);
    cleanup();
    expect(sheet([d('x', 'x', [-900, 0, 0], [0, 0, 0], 'top')]).notes).toEqual(['Plan: 1 placed dimension not drawn — it reaches too far from the piece (X 900")']);
  });
});

describe('straight dimensions (fu 617)', () => {
  it('a diagonal: true length, parallel to its points, off to the side away from the middle, its label along it and never upside down', () => {
    for (const [a, b] of [[[0, 0, 0], [15, 20, 0]], [[15, 20, 0], [0, 0, 0]], [[30, 0, 0], [15, 20, 0]], [[15, 0, 0], [30, 20, 0]], [[15, 0, 0], [0, 20, 0]]] as [P, P][]) {
      const s = sheet([d('s', 'aligned', a, b)]);
      const [m] = s.marks;
      expect(m!.len).toBeCloseTo(25 * s.scale, 6);
      const deg = Number(/rotate\((-?[\d.]+)/.exec(m!.text.getAttribute('transform')!)![1]);
      expect(Math.abs(deg)).toBeCloseTo((Math.atan2(20, 15) * 180) / Math.PI, 6);
      expect(m!.text.textContent).toBe('25"');
      // Farther from the drawing's middle than the measured line is.
      const c = [(s.front.x0 + s.front.x1) / 2, (s.front.y0 + s.front.y1) / 2] as const;
      const dist = Math.abs((m!.x2 - m!.x1) * (c[1] - m!.y1) - (m!.y2 - m!.y1) * (c[0] - m!.x1)) / m!.len;
      expect(dist).toBeCloseTo((s.scale * 15 * 20) / 2 / 25 + 24, 1);
      cleanup();
    }
  });
  it('a short one at a corner keeps its label on the paper', () => {
    const s = sheet([d('s', 'aligned', [29, 20, 0], [30, 19, 0])]);
    const t = s.marks[0]!.text;
    const half = (labelWidth(t.textContent!) / 2) * Math.SQRT1_2;
    expect(Number(t.getAttribute('x')) + half).toBeLessThan(s.W);
    expect(Number(t.getAttribute('y')) - half).toBeGreaterThan(0);
  });
  it('level and upright ones take a row, and one that slants out of every view is said', () => {
    const s = sheet([d('h', 'aligned', [0, 0, 0], [30, 0, 0]), d('v', 'aligned', [0, 0, 0], [0, 20, 0]), d('k', 'aligned', [0, 0, 0], [1, 2, 2])]);
    expect(s.marks.map((m) => m.text.textContent)).toEqual(['30"', '20"']);
    expect(s.notes).toEqual(['1 straight dimension not drawn: it slants out of all three views (3")']);
  });
});
