import { describe, expect, it } from 'vitest';
import { createBoard, partGeometry } from './document';
import type { Mortise } from './types';
import { sectionCaps } from './section';
import { DRAWING_HOLE_SEGMENTS, mortiseDrawingSegments } from './holeDrawing';
import { FRONT, ISO, SIDE, TOP } from './drawing';
import { buildDiagrams } from './diagram';
import { boardSnapPoints, toWorld } from './snapPoints';
import { IMPERIAL } from '../units/length';

/*
 * Round-ended mortises Task 4 (spec §6, fu 898): the section cap, the drawings (rims and SILHOUETTE generators, C11), the part
 * diagram and the snap points read the stadium. A flat 20 × 6 × 1.5 block (thickness on Y), a 2 × 1/2 mortise 1 deep from the top
 * face, centred at length 10, width 3 (the section and drawing tests' fixture), round-ended.
 */
const MT: Mortise = { id: 'm', face: 'thickness', from: 'max', along: 'length', alongFrom: 'min', station: 10, acrossFrom: 'min', inset: 3, long: 2, short: 0.5, depth: 1, ends: 'round' };
const block = (m: Partial<Mortise> = {}) => createBoard({ id: 'mb', length: 20, width: 6, thickness: 1.5, position: [0, 0, 0], mortises: [{ ...MT, ...m }] });
type P3 = [number, number, number];
const area = (poly: readonly P3[]) => {
  let x = 0, y = 0, z = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i]!, b = poly[(i + 1) % poly.length]!;
    x += (a[1] - b[1]) * (a[2] + b[2]); y += (a[2] - b[2]) * (a[0] + b[0]); z += (a[0] - b[0]) * (a[1] + b[1]);
  }
  return Math.hypot(x, y, z) / 2;
};
const N = 24;   // HOLE_SEGMENTS / 2: the section reads the shape's own (viewport) stadium
const inscribed = (L: number, S: number, n: number) => (L - S) * S + n * (S / 2) ** 2 * Math.sin(Math.PI / n);

describe('the section cap (sectionCaps reads mortisePrism)', () => {
  it('cut square to its axis, the cap loses the inscribed stadium, not long × short', () => {
    const cap = sectionCaps(block(), { axis: 'top', at: 1, flip: false })!;
    const total = (cap.pieces as P3[][]).reduce((s, p) => s + area(p), 0);
    expect(total).toBeCloseTo(120 - inscribed(2, 0.5, N), 9);
  });
});

describe('the drawings (mortiseDrawingSegments)', () => {
  const D = DRAWING_HOLE_SEGMENTS / 2;
  const RING = 2 * (D + 1);
  it('down the axis: the mouth and bottom outlines at the drawings\' chord count, and no wall line', () => {
    const segs = mortiseDrawingSegments(block(), TOP.toward);
    expect(segs).toHaveLength(2 * RING);
    expect(segs.filter((s) => Math.abs(s.A[1] - s.E[1]) > 1e-9)).toEqual([]);   // nothing runs down the axis (Y)
    expect(mortiseDrawingSegments(block(), TOP.toward, true)).toHaveLength(RING);
  });
  it('side elevation (along short): the outline closes — two silhouette generators at the apexes, the rims edge-on', () => {
    const segs = mortiseDrawingSegments(block(), FRONT.toward);
    const walls = segs.filter((s) => Math.abs(s.A[1] - s.E[1]) > 1e-9);
    expect(walls).toHaveLength(2);
    expect(walls.map((s) => s.A[0]).sort((a, b) => a - b).map((x) => +x.toFixed(9))).toEqual([9, 11]);
    for (const s of walls) expect([s.A[1], s.E[1]].sort()).toEqual([0.5, 1.5]);
    expect(segs).toHaveLength(4);   // the mouth and the bottom, each one segment edge-on (R2), and the two generators
  });
  it('side view (along long): the straight walls are edge-on and ARE the outline\'s sides — one generator each', () => {
    const segs = mortiseDrawingSegments(block(), SIDE.toward);
    const walls = segs.filter((s) => Math.abs(s.A[1] - s.E[1]) > 1e-9);
    expect(walls).toHaveLength(2);
    expect(walls.map((s) => s.A[2]).sort((a, b) => a - b).map((z) => +z.toFixed(9))).toEqual([2.75, 3.25]);
  });
  it('an oblique view: exactly two silhouette generators', () => {
    const segs = mortiseDrawingSegments(block(), ISO.toward);
    expect(segs.filter((s) => Math.abs(s.A[1] - s.E[1]) > 1e-9)).toHaveLength(2);
  });
  it('faulted round drawing: clipped to the stock, no wall lines', () => {
    const b = block({ station: 0.5 });   // the mouth runs off the min end
    const segs = mortiseDrawingSegments(b, ISO.toward);
    expect(segs.length).toBeGreaterThan(0);
    expect(segs.filter((s) => Math.abs(s.A[1] - s.E[1]) > 1e-9)).toEqual([]);
    for (const s of segs) for (const p of [s.A, s.E]) expect(p[0]).toBeGreaterThanOrEqual(-1e-9);
  });
  it('a square mortise draws as before: mouth, four walls, bottom', () => {
    const { ends: _e, ...square } = MT;
    expect(mortiseDrawingSegments(createBoard({ id: 'mq', length: 20, width: 6, thickness: 1.5, mortises: [square] }), ISO.toward)).toHaveLength(12);
  });
});

describe('the part diagram and the snap points', () => {
  it('the diagram draws the stadium mouth', () => {
    const b = block();
    const v = buildDiagrams(b, IMPERIAL).find((x) => x.key === 'thickness|max')!;
    expect(v.mortises![0]!.poly).toHaveLength(partGeometry(b).mortises[0]!.round!.mouth.length);
  });
  it('snaps: the centre and the two end apexes, none at the rectangle\'s corners', () => {
    const b = block();
    const own = boardSnapPoints(b).filter((p) => Math.abs(p.at[1] - 1.5) < 1e-9 && p.at[0] > 8.5 && p.at[0] < 11.5 && p.at[2] > 2.5 && p.at[2] < 3.5);
    const at = (x: number, z: number) => own.filter((p) => Math.abs(p.at[0] - x) < 1e-9 && Math.abs(p.at[2] - z) < 1e-9);
    expect(at(10, 3).map((p) => p.kind)).toEqual(['face-center']);
    expect(at(9, 3).map((p) => p.kind)).toEqual(['corner']);
    expect(at(11, 3).map((p) => p.kind)).toEqual(['corner']);
    for (const [x, z] of [[9, 2.75], [9, 3.25], [11, 2.75], [11, 3.25]] as const) expect(at(x, z)).toEqual([]);
    expect(own).toHaveLength(3);
    expect(toWorld(b, { length: 10, width: 3, thickness: 1.5 })).toEqual([10, 1.5, 3]);
  });
});
