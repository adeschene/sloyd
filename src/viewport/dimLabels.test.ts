import { describe, expect, it } from 'vitest';
import { createBoard, createDocument } from '../document/document';
import type { PlacedDimension, SloydDocument } from '../document/types';
import { IMPERIAL, formatLength } from '../units/length';
import type { Units } from '../units/length';
import type { Projector } from './snapPick';
import { dimLineUnder, layoutDimLabels, paintDimLabels, placedDimsDrawn } from './dimLabels';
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

describe('dimLineUnder (fu 618)', () => {
  // 10 px to the inch, y up, so a line is where its inches say.
  const flat: Projector = (at) => ({ x: at[0] * 10, y: -at[1] * 10, depth: 0 });
  const seg = (id: string, a: [number, number, number], b: [number, number, number], leg?: [number, number, number]): DrawnDim =>
    ({ id, line: [a, b], legs: leg ? [[b, leg]] : [], text: '1', ticks: [], mid: a });
  const x = seg('x', [0, 0, 0], [10, 0, 0]);

  it('takes a line within the radius, anywhere along it, and none past its ends', () => {
    expect(dimLineUnder([x], flat, { x: 37, y: 5 }, 5)).toBe('x');
    expect(dimLineUnder([x], flat, { x: 37, y: 5.1 }, 5)).toBeNull();
    expect(dimLineUnder([x], flat, { x: 104, y: 0 }, 5)).toBe('x');
    expect(dimLineUnder([x], flat, { x: 106, y: 0 }, 5)).toBeNull();
  });
  it('the nearest of two, the first of two alike', () => {
    const y = seg('y', [0, 0.6, 0], [10, 0.6, 0]);
    expect(dimLineUnder([x, y], flat, { x: 50, y: -4 }, 5)).toBe('y');
    expect(dimLineUnder([x, y], flat, { x: 50, y: -2 }, 5)).toBe('x');
    expect(dimLineUnder([x, seg('twin', [0, 0, 0], [10, 0, 0])], flat, { x: 50, y: 0 }, 5)).toBe('x');
  });
  it('the dashed leg counts, where there is one', () => {
    const l = seg('l', [0, 0, 0], [10, 0, 0], [10, 8, 0]);
    expect(dimLineUnder([l], flat, { x: 102, y: -50 }, 5)).toBe('l');
    expect(dimLineUnder([{ ...l, legs: [] }], flat, { x: 102, y: -50 }, 5)).toBeNull();
  });
  it('one running behind the camera is picked where it shows, never across the gap', () => {
    const half: Projector = (at) => (at[0] > 5 ? null : flat(at));
    expect(dimLineUnder([x], half, { x: 20, y: 0 }, 5)).toBe('x');
    expect(dimLineUnder([x], half, { x: 80, y: 0 }, 5)).toBeNull();
    const gap: Projector = (at) => (at[0] > 3 && at[0] < 7 ? null : flat(at));
    expect(dimLineUnder([x], gap, { x: 50, y: 0 }, 5)).toBeNull();
  });
  it('one seen end-on is a point', () => {
    expect(dimLineUnder([seg('z', [1, 0, 0], [1, 0, 9])], flat, { x: 12, y: 0 }, 5)).toBe('z');
  });
});

describe('placedDimsDrawn (the ONE derivation the viewport and Save image share)', () => {
  it('draws every dimension with nothing hidden', () => {
    const drawn = placedDimsDrawn(twoDims(), []);
    expect(drawn.map((d) => d.id)).toEqual(['dA', 'dB']);
    expect(drawn[0]!.text).toBe(formatLength(10, IMPERIAL));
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

const dim = (mid: [number, number, number], text: string): DrawnDim => ({ id: 'd', line: [mid, mid], legs: [], text, ticks: [], mid });
const project: Projector = (at) => ({ x: at[0] * 10, y: at[1] * 10, depth: 0 });
const measure = (t: string) => t.length * 14;
const H = 12 * 1.3 + 4;

describe('layoutDimLabels (device-pixel label boxes, centred on the projected midpoint)', () => {
  it('at ratio 1: the formatted text, the CSS box, centred on the point', () => {
    const [box] = layoutDimLabels([dim([3, 4, 0], '2"')], project, 1, measure);
    expect(box!.text).toBe(formatLength(2, IMPERIAL));
    expect(box!.w).toBeCloseTo(measure(box!.text) + 12);
    expect(box!.h).toBeCloseTo(H);
    expect(box!.x + box!.w / 2).toBeCloseTo(30);
    expect(box!.y + box!.h / 2).toBeCloseTo(40);
  });

  it('at ratio 2: position, padding, border and line height all scale', () => {
    const [box] = layoutDimLabels([dim([3, 4, 0], '2"')], project, 2, measure);
    expect(box!.x + box!.w / 2).toBeCloseTo(60);
    expect(box!.y + box!.h / 2).toBeCloseTo(80);
    expect(box!.w).toBeCloseTo(measure(box!.text) + 24);
    expect(box!.h).toBeCloseTo(H * 2);
  });

  it('reads the document units (mm)', () => {
    expect(placedDimsDrawn({ ...twoDims(), units: METRIC }, [])[0]!.text).toBe(formatLength(10, METRIC));
  });

  it('gives no box for a midpoint the camera cannot see', () => {
    expect(layoutDimLabels([dim([3, 4, 0], '2"')], () => null, 1, measure)).toEqual([]);
  });
});

/** A recording stand-in for a 2D context: jsdom has no canvas. */
function fakeCtx() {
  const calls: Array<[string, ...unknown[]]> = [];
  const rec = (name: string) => (...args: unknown[]) => { calls.push([name, ...args]); };
  const ctx = {
    font: '', fillStyle: '', strokeStyle: '', lineWidth: 0, textAlign: '', textBaseline: '',
    beginPath: rec('beginPath'), roundRect: rec('roundRect'), fill: rec('fill'), stroke: rec('stroke'), fillText: rec('fillText'),
  };
  return { ctx: ctx as unknown as CanvasRenderingContext2D, calls, raw: ctx };
}

describe('paintDimLabels (the capture paints each label as the CSS draws it)', () => {
  it('fills, strokes and writes each box, centred, at the pixel ratio', () => {
    const { ctx, calls, raw } = fakeCtx();
    paintDimLabels(ctx, [{ text: '2"', x: 10, y: 20, w: 40, h: 20 }], 2);
    expect(calls.filter((c) => c[0] === 'fillText')).toEqual([['fillText', '2"', 30, 30]]);
    expect(calls.filter((c) => c[0] === 'roundRect').map((c) => c.slice(1, 5))).toEqual([[11, 21, 38, 18]]); // inset half the 2px border: the CSS border lies inside the box
    expect(calls.some((c) => c[0] === 'fill')).toBe(true);
    expect(calls.some((c) => c[0] === 'stroke')).toBe(true);
    expect(raw.lineWidth).toBe(2);
    expect(raw.font).toMatch(/^600 24px /);
    expect(raw.textAlign).toBe('center');
    expect(raw.textBaseline).toBe('middle');
  });

  it('falls back to a square box where roundRect is missing (an older engine), rather than failing the whole capture', () => {
    const { ctx, calls, raw } = fakeCtx();
    delete (raw as { roundRect?: unknown }).roundRect;
    (raw as unknown as { rect: (...a: unknown[]) => void }).rect = (...a: unknown[]) => { calls.push(['rect', ...a]); };
    paintDimLabels(ctx, [{ text: '2"', x: 10, y: 20, w: 40, h: 20 }], 2);
    expect(calls.filter((c) => c[0] === 'rect').map((c) => c.slice(1))).toEqual([[11, 21, 38, 18]]);
    expect(calls.filter((c) => c[0] === 'fillText')).toEqual([['fillText', '2"', 30, 30]]);
  });

  it('draws nothing for no boxes', () => {
    const { ctx, calls } = fakeCtx();
    paintDimLabels(ctx, [], 2);
    expect(calls).toEqual([]);
  });
});

describe('an aligned dimension in the viewport (fu 617)', () => {
  const drawn = (b: [number, number, number]) => placedDimsDrawn({ ...createDocument(), dimensions: [{ id: 's', a: { at: [0, 0, 0] }, b: { at: b }, axis: 'aligned' }] }, [])[0]!;
  it('point to point with no leg, its value at the middle, its ticks level and square to it', () => {
    const d = drawn([2, 6, 3]);
    expect([d.line, d.mid, d.text, d.legs]).toEqual([[[0, 0, 0], [2, 6, 3]], [1, 3, 1.5], formatLength(7, IMPERIAL), []]);
    for (const [lo, hi] of d.ticks) {
      const t = hi.map((v, i) => v - lo[i]!);
      expect(t[1]).toBe(0);
      expect(t[0]! * 2 + t[2]! * 3).toBeCloseTo(0, 12);
      expect(Math.hypot(...t)).toBeGreaterThan(0.1);
    }
    expect(d.ticks.map(([lo, hi]) => lo.map((v, i) => (v + hi[i]!) / 2))).toEqual([[0, 0, 0], [2, 6, 3]]);
  });
  it('an upright one ticks along X', () => expect(drawn([0, 5, 0]).ticks[0]!.map((p) => p.slice(1))).toEqual([[0, 0], [0, 0]]));
});

describe('an angle in the viewport (fu 1204)', () => {
  const drawn = (a: [number, number, number], b: [number, number, number]) =>
    placedDimsDrawn({ ...createDocument(), dimensions: [{ id: 'g', axis: 'angle', apex: { at: [1, 1, 1] }, a: { at: a }, b: { at: b } }] }, []);
  const off = (p: readonly number[]) => Math.hypot(p[0]! - 1, p[1]! - 1, p[2]! - 1);
  it('an arc about the corner from side to side, inside the shorter one, its sides dashed, the label at its middle', () => {
    const [d] = drawn([11, 1, 1], [1, 5, 1]);
    expect(d!.text).toBe('90°');
    for (const p of d!.line) expect(off(p)).toBeCloseTo(2.4, 9);
    const [p0, p1] = [d!.line[0]!, d!.line.at(-1)!];
    [[3.4, 1, 1], [1, 3.4, 1]].forEach((want, i) => want.forEach((v, k) => expect([p0, p1][i]![k]).toBeCloseTo(v, 9)));
    expect(d!.mid[0]).toBeCloseTo(1 + 2.4 * Math.SQRT1_2, 9);
    expect(d!.mid[1]).toBeCloseTo(1 + 2.4 * Math.SQRT1_2, 9);
    expect(d!.legs).toEqual([[[1, 1, 1], [11, 1, 1]], [[1, 1, 1], [1, 5, 1]]]);
    expect(d!.ticks).toHaveLength(2);
  });
  it('never wider than 3 in; an obtuse one goes the short way round', () => {
    const [d] = drawn([101, 1, 1], [1 - 60, 1 + 80, 1]);
    expect(off(d!.mid)).toBeCloseTo(3, 9);
    expect(d!.text).toBe('126.9°');
    for (const p of d!.line) expect(p[1]).toBeGreaterThanOrEqual(1 - 1e-9);
    expect(d!.line.at(-1)![0]).toBeCloseTo(1 - 1.8, 9);
  });
  it('every angle has as many points, so an edit rewrites the drawn arc in place', () => {
    expect(drawn([11, 1, 1], [11, 2, 1])[0]!.line).toHaveLength(drawn([11, 1, 1], [-9, 2, 1])[0]!.line.length);
  });
  it('one with its points in one line is not drawn', () => expect(drawn([2, 1, 1], [5, 1, 1])).toEqual([]));
  it('is picked along its arc and its sides, not across it', () => {
    const flat: Projector = (at) => ({ x: at[0] * 10, y: -at[1] * 10, depth: 0 });
    const ds = drawn([11, 1, 1], [1, 5, 1]);
    const pick = (x: number, y: number) => dimLineUnder(ds, flat, { x: x * 10, y: -y * 10 }, 5);
    expect([pick(1 + 2.4 * Math.SQRT1_2, 1 + 2.4 * Math.SQRT1_2), pick(9, 1), pick(1, 4.5), pick(1.9, 1.9), pick(6, 4)]).toEqual(['g', 'g', 'g', null, null]);
  });
});
