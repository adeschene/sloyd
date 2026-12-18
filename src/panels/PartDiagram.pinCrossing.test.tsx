import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { IMPERIAL } from '../units/length';
import { createBoard } from '../document/document';
import { buildDiagrams } from '../document/diagram';
import type { HoleRow } from '../document/types';
import { PartDiagram } from './PartDiagram';

// fu 1122 D6 (pin crossings drawn spec E3): a crossed pin's and its socket's walls drawn with their breaks left out.
const SOCKET: HoleRow = {
  id: 's', face: 'width', from: 'min', diameter: 0.75, depth: 1.0625, along: 'length', alongFrom: 'min', station: 10, count: 1,
  pitch: 0, acrossFrom: 'min', inset: 0.75, pinDiameter: 0.25, pinAt: 0.5, pinAcross: 'thickness', pinFrom: 'min',
};
const END: HoleRow = { id: 'e', face: 'length', from: 'min', diameter: 0.125, depth: 0.5, along: 'width', alongFrom: 'min', station: 1.25, count: 1, pitch: 0, acrossFrom: 'min', inset: 1.25 };
const draw = (r: Partial<HoleRow>) => {
  const v = buildDiagrams(createBoard({ name: 'Leg', length: 20, width: 1.5, thickness: 1.5, holes: [{ ...SOCKET, ...r }, END] }), IMPERIAL).find((x) => x.key === 'length|min')!;
  return { v, c: render(<PartDiagram view={v} />).container };
};
const sides = (c: HTMLElement) => [...c.querySelectorAll('line.cutlist-diagram-hole-side')].map((l) => ['x1', 'y1', 'x2', 'y2'].map((k) => Number(l.getAttribute(k))));

afterEach(cleanup);

describe('PartDiagram and a pin crossing (fu 1122 D6)', () => {
  it('a square socket: the through pin\'s two walls in two pieces each, the socket\'s two walls in two pieces each and its bottom', () => {
    const { v, c } = draw({});
    expect(v.holeSides.filter((s) => s.breaks).length).toBe(2);
    expect(sides(c)).toHaveLength(4 + 4 + 1);
  });
  it('a reamed socket (a cone band): its slanted walls split too', () => {
    const { v, c } = draw({ taper: 4 });
    expect(v.holeSides.find((s) => s.row === 's')!.quad).toBeDefined();
    expect(sides(c)).toHaveLength(4 + 4 + 1);
  });
  it('no pin: two walls and a bottom', () => {
    const { c } = draw({ pinDiameter: undefined, pinAt: undefined, pinAcross: undefined, pinFrom: undefined });
    expect(sides(c)).toHaveLength(3);
  });
  it('the gaps land where the breaks are: the pieces\' lengths (the final review: a shifted break kept the count)', () => {
    const { c } = draw({});
    // The length view, width (h) × thickness (v), one scale both ways. The pin (along v, 0 … 1.5) breaks over 0.375 … 1.125:
    // four pieces of 0.375. The socket (along h, 0 … 1.0625) breaks over 0.375 … 0.625: pieces of 0.375 and 0.4375 on each wall,
    // and its bottom, 2R = 0.75.
    const lens = sides(c).map(([x1, y1, x2, y2]) => Math.hypot(x2! - x1!, y2! - y1!)).sort((p, q) => p - q);
    const unit = lens[lens.length - 1]! / 0.75;
    expect(lens.map((l) => l / unit)).toEqual([0.375, 0.375, 0.375, 0.375, 0.375, 0.375, 0.4375, 0.4375, 0.75].map((x) => expect.closeTo(x, 6)));
  });
});
