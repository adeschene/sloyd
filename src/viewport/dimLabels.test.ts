import { describe, expect, it } from 'vitest';
import { createBoard, createDocument } from '../document/document';
import type { PlacedDimension, SloydDocument } from '../document/types';
import { IMPERIAL, formatLength } from '../units/length';
import type { Units } from '../units/length';
import type { Projector } from './snapPick';
import { layoutDimLabels, placedDimsDrawn } from './dimLabels';
import type { DrawnDim } from './dimLabels';

const METRIC: Units = { display: 'metric-mm', precision: 1 };

const corner = (part: string, f: 0 | 1) => ({ part, frac: { length: f, width: f, thickness: f } as const });

/** Two parts, a dimension along each one's length (A on part a, B on part b). */
const twoDims = (): SloydDocument => ({
  ...createDocument(),
  boards: [
    createBoard({ id: 'a', length: 10, width: 2, thickness: 1, position: [0, 0, 0] }),
    createBoard({ id: 'b', length: 6, width: 2, thickness: 1, position: [0, 5, 0] }),
  ],
  dimensions: [
    { id: 'dA', a: corner('a', 0), b: corner('a', 1), axis: 'x' },
    { id: 'dB', a: corner('b', 0), b: corner('b', 1), axis: 'x' },
  ] as PlacedDimension[],
});

describe('placedDimsDrawn (the ONE derivation the viewport and Save image share)', () => {
  it('draws every dimension with nothing hidden', () => {
    const drawn = placedDimsDrawn(twoDims(), []);
    expect(drawn.map((d) => d.id)).toEqual(['dA', 'dB']);
    expect(drawn[0]!.value).toBeCloseTo(10);
  });

  it('skips a dimension anchored on a hidden part and keeps the rest', () => {
    expect(placedDimsDrawn(twoDims(), ['b']).map((d) => d.id)).toEqual(['dA']);
  });

  it('skips a detached dimension (its part gone)', () => {
    const doc = twoDims();
    const gone = { ...doc, boards: doc.boards.filter((b) => b.id !== 'b') };
    expect(placedDimsDrawn(gone, []).map((d) => d.id)).toEqual(['dA']);
  });
});

const dim = (mid: [number, number, number], value: number): DrawnDim => ({
  id: 'd', seg: [mid, mid], legPts: [mid, mid], value, ticks: [], mid, leg: false,
});
const project: Projector = (at) => ({ x: at[0] * 10, y: at[1] * 10, depth: 0 });
const measure = (t: string) => t.length * 14;
const H = 12 * 1.3 + 4;

describe('layoutDimLabels (device-pixel label boxes, centred on the projected midpoint)', () => {
  it('at ratio 1: the formatted text, the CSS box, centred on the point', () => {
    const [box] = layoutDimLabels([dim([3, 4, 0], 2)], IMPERIAL, project, 1, measure);
    expect(box!.text).toBe(formatLength(2, IMPERIAL));
    expect(box!.w).toBeCloseTo(measure(box!.text) + 12);
    expect(box!.h).toBeCloseTo(H);
    expect(box!.x + box!.w / 2).toBeCloseTo(30);
    expect(box!.y + box!.h / 2).toBeCloseTo(40);
  });

  it('at ratio 2: position, padding, border and line height all scale', () => {
    const [box] = layoutDimLabels([dim([3, 4, 0], 2)], IMPERIAL, project, 2, measure);
    expect(box!.x + box!.w / 2).toBeCloseTo(60);
    expect(box!.y + box!.h / 2).toBeCloseTo(80);
    expect(box!.w).toBeCloseTo(measure(box!.text) + 24);
    expect(box!.h).toBeCloseTo(H * 2);
  });

  it('reads the document units (mm)', () => {
    const [box] = layoutDimLabels([dim([3, 4, 0], 2)], METRIC, project, 1, measure);
    expect(box!.text).toBe(formatLength(2, METRIC));
  });

  it('gives no box for a midpoint the camera cannot see', () => {
    expect(layoutDimLabels([dim([3, 4, 0], 2)], IMPERIAL, () => null, 1, measure)).toEqual([]);
  });
});
