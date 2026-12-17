import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { PartDiagram } from './PartDiagram';
import { buildDiagrams } from '../document/diagram';
import { createBoard } from '../document/document';
import type { Board, HoleRow, RectTenon } from '../document/types';
import { IMPERIAL } from '../units/length';

// fu 1104: a rect tenon drawn on the part diagram. A 20 x 5 x 1 apron, a wedged 3 x 1/2 tenon 1-1/2" long at its max end.
const T: RectTenon = { id: 't', end: 'max', length: 1.5, width: 3, widthFrom: 'min', widthInset: 1, thickness: 0.5, thicknessFrom: 'min', thicknessInset: 0.25,
  wedges: 2, wedgeDepth: 1, wedgeKerf: 1 / 8 };
const bore = (from: 'min' | 'max'): HoleRow => ({ id: `h${from}`, face: 'width', from, diameter: 0.25, depth: 6, along: 'length', alongFrom: 'min',
  station: 8, count: 1, pitch: 0, acrossFrom: 'min', inset: 0.5 });
const apron = (extra: Partial<Board> = {}) => createBoard({ length: 20, width: 5, thickness: 1, rectTenons: [{ ...T }], ...extra });
const n = (e: Element, a: string) => Number(e.getAttribute(a));
const outlineOf = (c: HTMLElement) => {
  const o = c.querySelector('rect.cutlist-diagram-outline')!;
  return { x: n(o, 'x'), y: n(o, 'y'), w: n(o, 'width'), h: n(o, 'height') };
};
const pointsOf = (e: Element) => e.getAttribute('points')!.trim().split(/\s+/).map((p) => p.split(',').map(Number));
const count = (c: HTMLElement, sel: string) => c.querySelectorAll(sel).length;
afterEach(cleanup);

describe('PartDiagram: a rect tenon (fu 1104)', () => {
  it('end view: the ring and four kerf walls, solid; nothing dashed', () => {
    const { container } = render(<PartDiagram view={buildDiagrams(apron(), IMPERIAL).find((x) => x.key === 'length|max')!} />);
    expect(count(container, 'polyline.cutlist-diagram-tenon')).toBe(5);
    expect(count(container, 'polyline.cutlist-diagram-kerf')).toBe(0);
  });

  it('thickness view: shoulder, cheeks and two slots (3 + 6 solid)', () => {
    const { container } = render(<PartDiagram view={buildDiagrams(apron(), IMPERIAL).find((x) => x.key === 'thickness|min')!} />);
    expect(count(container, 'polyline.cutlist-diagram-tenon')).toBe(9);
    expect(count(container, 'polyline.cutlist-diagram-kerf')).toBe(0);
  });

  it('width view: three solid, two dashed kerf bottoms', () => {
    const { container } = render(<PartDiagram view={buildDiagrams(apron({ holes: [bore('min')] }), IMPERIAL).find((x) => x.key === 'width|min')!} />);
    expect(count(container, 'polyline.cutlist-diagram-tenon')).toBe(3);
    expect(count(container, 'polyline.cutlist-diagram-kerf')).toBe(2);
  });

  it('every point maps through the outline as the board does, v flipped on a vUp view', () => {
    let flipped = 0;
    for (const view of buildDiagrams(apron({ holes: [bore('min'), bore('max')] }), IMPERIAL)) {
      if (!view.rectTenons) continue;
      if (view.vUp) flipped += 1;
      const { container } = render(<PartDiagram view={view} />);
      const o = outlineOf(container);
      const X = (h: number) => o.x + (h / view.h) * o.w;
      const Y = (v: number) => o.y + ((view.vUp ? view.v - v : v) / view.v) * o.h;
      const want = view.rectTenons.flatMap((t) => [...t.lines, ...(t.hidden ?? [])]).map((pl) => pl.map(([h, v]) => [X(h), Y(v)]));
      const got = [...container.querySelectorAll('polyline.cutlist-diagram-tenon, polyline.cutlist-diagram-kerf')].map(pointsOf);
      expect(got.length, view.key).toBe(want.length);
      const key = (pl: number[][]) => pl.map((p) => p.map((c) => c.toFixed(4)).join(',')).join(' ');
      expect(got.map(key).sort(), view.key).toEqual(want.map(key).sort());
      cleanup();
    }
    expect(flipped).toBeGreaterThan(0);
  });

  it('a part with no rect tenon draws no tenon polyline', () => {
    for (const view of buildDiagrams(createBoard({ length: 20, width: 5, thickness: 1, holes: [bore('min')] }), IMPERIAL)) {
      const { container } = render(<PartDiagram view={view} />);
      expect(count(container, 'polyline.cutlist-diagram-tenon') + count(container, 'polyline.cutlist-diagram-kerf')).toBe(0);
      cleanup();
    }
  });
});
