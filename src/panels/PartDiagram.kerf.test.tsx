import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { PartDiagram } from './PartDiagram';
import { buildDiagrams } from '../document/diagram';
import { createBoard } from '../document/document';
import type { RoundTenon } from '../document/types';
import { IMPERIAL } from '../units/length';

// fu 1099 (i): a wedged round tenon's kerf drawn on the part diagram. A 2 x 2 x 20 leg, a 1" tenon 3" long, one 1/8" kerf 2" deep.
const T: RoundTenon = { id: 't', end: 'max', diameter: 1, length: 3, wedges: 1, wedgeDepth: 2, wedgeKerf: 1 / 8, wedgeSpread: 'width' };
const views = (t: Partial<RoundTenon> = {}) => buildDiagrams(createBoard({ length: 20, width: 2, thickness: 2, tenons: [{ ...T, ...t }] }), IMPERIAL);
const n = (e: Element, a: string) => Number(e.getAttribute(a));
const outlineOf = (c: HTMLElement) => {
  const o = c.querySelector('rect.cutlist-diagram-outline')!;
  return { x: n(o, 'x'), y: n(o, 'y'), w: n(o, 'width'), h: n(o, 'height') };
};
const pointsOf = (e: Element) => e.getAttribute('points')!.trim().split(/\s+/).map((p) => p.split(',').map(Number));
afterEach(cleanup);

describe('PartDiagram: a wedged round tenon\'s kerf (fu 1099 (i))', () => {
  const w = 1 / 16, s0 = Math.sqrt(0.25 - w * w);

  it('end view: two solid kerf polylines, mapped as the tenon\'s circle', () => {
    const { container } = render(<PartDiagram view={views().find((x) => x.key === 'length|max')!} />);
    const o = outlineOf(container);
    const X = (h: number) => o.x + (h / 2) * o.w, Y = (v: number) => o.y + (v / 2) * o.h;
    const got = [...container.querySelectorAll('polyline.cutlist-diagram-tenon')].map(pointsOf);
    const want = [[[X(1 - w), Y(1 - s0)], [X(1 - w), Y(1 + s0)]], [[X(1 + w), Y(1 - s0)], [X(1 + w), Y(1 + s0)]]];
    expect(got).toHaveLength(2);
    want.forEach((line, i) => line.forEach((p, j) => p.forEach((c, k) => expect(got[i]![j]![k]).toBeCloseTo(c, 6))));
    expect(container.querySelectorAll('polyline.cutlist-diagram-kerf')).toHaveLength(0);
  });

  it.each(['max', 'min'] as const)('side view (%s end): three dashed kerf polylines; the tenon\'s own three lines unchanged', (end) => {
    const view = views({ end }).find((x) => x.key === 'thickness|min')!;
    const { container } = render(<PartDiagram view={view} />);
    const o = outlineOf(container);
    const X = (h: number) => o.x + (h / 20) * o.w;
    const Y = (v: number) => o.y + ((view.vUp ? 2 - v : v) / 2) * o.h;
    const [xb, e] = end === 'max' ? [18, 20] : [2, 0];
    const want = [[[xb, 1 - w], [xb, 1 + w]], [[xb, 1 - w], [e, 1 - w]], [[xb, 1 + w], [e, 1 + w]]].map((l) => l.map(([h, v]) => [X(h!), Y(v!)]));
    const got = [...container.querySelectorAll('polyline.cutlist-diagram-kerf')].map(pointsOf);
    expect(got).toHaveLength(3);
    want.forEach((line, i) => line.forEach((p, j) => p.forEach((c, k) => expect(got[i]![j]![k], `${i}/${j}/${k}`).toBeCloseTo(c, 6))));
    expect(container.querySelectorAll('line.cutlist-diagram-tenon')).toHaveLength(3);
    expect(container.querySelectorAll('polyline.cutlist-diagram-tenon')).toHaveLength(0);
  });

  it('an unwedged tenon draws no kerf polyline', () => {
    for (const view of buildDiagrams(createBoard({ length: 20, width: 2, thickness: 2, tenons: [{ id: 't', end: 'max', diameter: 1, length: 3 }] }), IMPERIAL)) {
      const { container } = render(<PartDiagram view={view} />);
      expect(container.querySelectorAll('polyline.cutlist-diagram-kerf, polyline.cutlist-diagram-tenon'), view.key).toHaveLength(0);
      cleanup();
    }
  });
});
