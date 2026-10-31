import { describe, expect, it } from 'vitest';
import { edgeOn, liveBox, liveDimLines, liveGap, octantOf, sideFor, type Side } from './liveDims';
import { createBoard, createDocument, partBounds } from '../document/document';
import { itemExtents } from '../document/align';
import type { Bounds } from '../document/geometry';
import type { Definition, Instance, SloydDocument } from '../document/types';

const box: Bounds = { min: [1.25, 0.5, -3.125], max: [24.75, 30.375, 15.5] };
const OCTANTS: Side[] = [];
for (const x of [1, -1] as const) for (const y of [1, -1] as const) for (const z of [1, -1] as const) OCTANTS.push([x, y, z]);
const OBLIQUE = [1, -1, 1];
const deg = (d: number) => (d * Math.PI) / 180;

describe('liveDimLines (live dimensions spec §4)', () => {
  it('each value is the box extent exactly', () => {
    const lines = liveDimLines(box, [1, 1, 1], OBLIQUE);
    expect(lines.map((l) => l.axis)).toEqual(['x', 'y', 'z']);
    expect(lines.map((l) => l.value)).toEqual([23.5, 29.875, 18.625]);
  });

  it('every line clears the box by the gap along its push axis, in every octant', () => {
    const g = liveGap(box);
    for (const side of OCTANTS) {
      const [x, y, z] = liveDimLines(box, side, OBLIQUE);
      for (const p of x!.line) expect(side[2] > 0 ? p[2] - 15.5 : -3.125 - p[2]).toBeGreaterThanOrEqual(g - 1e-9);
      for (const l of [y!, z!]) for (const p of l.line) expect(side[0] > 0 ? p[0] - 24.75 : 1.25 - p[0]).toBeGreaterThanOrEqual(g - 1e-9);
    }
  });

  it('extension lines start on the box face and run past the line', () => {
    const [x] = liveDimLines(box, [1, 1, 1], OBLIQUE);
    for (const e of x!.ext) {
      expect(e[0][2]).toBe(15.5);
      expect(e[1][2]).toBeGreaterThan(x!.line[0][2]);
    }
    expect(x!.ext.map((e) => e[0][0])).toEqual([1.25, 24.75]);
  });

  it('the lines sit on the bottom; height stands on the far Z edge', () => {
    const [x, y, z] = liveDimLines(box, [1, 1, 1], OBLIQUE);
    expect(x!.line[0][1]).toBe(0.5);
    expect(z!.line[0][1]).toBe(0.5);
    expect(y!.line[0][2]).toBe(-3.125);
    expect(y!.line.map((p) => p[1])).toEqual([0.5, 30.375]);
    expect(x!.mid).toEqual([13, 0.5, x!.line[0][2]]);
  });

  it('flipping the X side moves only the height and depth lines', () => {
    const a = liveDimLines(box, [1, 1, 1], OBLIQUE);
    const b = liveDimLines(box, [-1, 1, 1], OBLIQUE);
    expect(b[0]).toEqual(a[0]);
    expect(b[1]!.line[0][0]).toBeLessThan(1.25);
    expect(a[1]!.line[0][0]).toBeGreaterThan(24.75);
    expect(b[2]!.line[0][0]).toBeLessThan(1.25);
  });

  it('height takes the near Z edge when depth is edge-on (no corner to avoid)', () => {
    const [, y] = liveDimLines(box, [1, 1, 1], [0, 0, -1]);
    expect(y!.axis).toBe('y');
    expect(y!.line[0][2]).toBe(15.5);
    expect(liveDimLines(box, [1, 1, -1], [0, 0, 1])[1]!.line[0][2]).toBe(-3.125);
  });

  it('Front view (A4): width pushes DOWN below the box on the near Z face, not along the view axis', () => {
    const g = liveGap(box);
    const [x, y] = liveDimLines(box, [1, 1, 1], [0, 0, -1]);
    expect(x!.line.map((p) => p[1])).toEqual([0.5 - g, 0.5 - g]);
    expect(x!.line[0][2]).toBe(15.5);
    expect(x!.ext[0]).toEqual([[1.25, 0.5, 15.5], [1.25, 0.5 - g - 0.25, 15.5]]);
    expect(y!.line[0][0]).toBe(24.75 + g);
  });

  it('Side view (A4): depth pushes DOWN; height pushes out along Z off the near Z face', () => {
    const g = liveGap(box);
    const [y, z] = liveDimLines(box, [1, 1, 1], [-1, 0, 0]);
    expect(y!.axis).toBe('y');
    expect(y!.line.map((p) => p[2])).toEqual([15.5 + g, 15.5 + g]);
    expect(y!.line[0][0]).toBe(24.75);
    expect(z!.line.map((p) => p[1])).toEqual([0.5 - g, 0.5 - g]);
    expect(z!.line[0][0]).toBe(24.75);
    const back = liveDimLines(box, [-1, 1, -1], [1, 0, 0]);
    expect(back[0]!.line[0][2]).toBe(-3.125 - g);
  });

  it('drops an edge-on axis', () => {
    expect(liveDimLines(box, [1, 1, 1], [0, 0, -1]).map((l) => l.axis)).toEqual(['x', 'y']);
    expect(liveDimLines(box, [1, 1, 1], [0, -1, 0]).map((l) => l.axis)).toEqual(['x', 'z']);
  });
});

describe('octantOf', () => {
  it('reads the camera side per axis; a tie is +1', () => {
    expect(octantOf(box, [100, 100, 100])).toEqual([1, 1, 1]);
    expect(octantOf(box, [-100, 100, 100])).toEqual([-1, 1, 1]);
    expect(octantOf(box, [100, -100, -100])).toEqual([1, -1, -1]);
    expect(octantOf(box, [13, 15.4375, 6.1875])).toEqual([1, 1, 1]);
  });
});

describe('sideFor (spec §4, amended)', () => {
  const piece: Bounds = { min: [0, 0, 0], max: [24, 30, 12] };
  const right: Bounds = { min: [23.25, 0, 0], max: [24, 30, 12] };
  const left: Bounds = { min: [0, 0, 0], max: [0.75, 30, 12] };
  const front = [0, 0, -1];
  const cam = [12, 15, 100];

  it('square-on to X, a part right of the piece pushes right though the camera is left of it', () => {
    expect(octantOf(right, cam)[0]).toBe(-1);
    expect(sideFor(right, cam, front, piece)[0]).toBe(1);
    expect(sideFor(left, cam, front, piece)[0]).toBe(-1);
  });

  it('the whole piece selected (a tie) keeps the camera; no piece keeps the camera', () => {
    expect(sideFor(piece, [-50, 15, 100], front, piece)[0]).toBe(-1);
    expect(sideFor(right, cam, front, null)).toEqual(octantOf(right, cam));
  });

  it('an oblique view keeps the camera on every axis', () => {
    const dir = [-1, -0.6, -1];
    expect(sideFor(right, cam, dir, piece)).toEqual(octantOf(right, cam));
  });

  it('square-on to Z (a Side view), a part at the back pushes back', () => {
    const back: Bounds = { min: [0, 0, 11.25], max: [24, 30, 12] };
    expect(sideFor(back, [100, 15, 6], [-1, 0, 0], piece)[2]).toBe(1);
    expect(sideFor(back, [100, 15, -50], [-1, 0, 0], piece)[2]).toBe(1);
  });
});

describe('edgeOn', () => {
  it('within 15° of the axis is edge-on; 20° is not; the direction need not be unit length', () => {
    expect(edgeOn('z', [0, Math.sin(deg(10)), -Math.cos(deg(10))])).toBe(true);
    expect(edgeOn('z', [0, Math.sin(deg(20)), -Math.cos(deg(20))])).toBe(false);
    expect(edgeOn('x', [5, 0, 0])).toBe(true);
    expect(edgeOn('y', [5, 0, 0])).toBe(false);
  });
});

describe('liveGap', () => {
  it('is 6% of the diagonal, between 1/2" and 3"', () => {
    expect(liveGap({ min: [0, 0, 0], max: [100, 0, 0] })).toBe(3);
    expect(liveGap({ min: [0, 0, 0], max: [1, 1, 1] })).toBe(0.5);
    expect(liveGap({ min: [0, 0, 0], max: [12, 16, 0] })).toBeCloseTo(1.2, 12);
  });
});

describe('liveBox (spec §3)', () => {
  const leg = createBoard({ id: 'leg', name: 'Leg', posture: 'upright', length: 18, width: 1.5, thickness: 1.5, lean: { x: 0.1, z: 0, face: 'width' } } as never);
  const turned = createBoard({ id: 'r', name: 'Rail', length: 20, width: 3, thickness: 0.75, rotation: 90 });
  const p1 = createBoard({ id: 'p1', name: 'A', length: 10, width: 2, thickness: 1, position: [0, 0, 0] });
  const p2 = createBoard({ id: 'p2', name: 'B', length: 10, width: 2, thickness: 1, position: [0, 5, 0] });
  const d1: Definition = { id: 'd1', boards: [p1, p2], instances: [], hardware: [] };
  const i1: Instance = { id: 'i1', name: 'Frame', definition: 'd1', position: [3, 0, 0], rotation: 0 };
  const doc = { ...createDocument('T'), boards: [leg, turned], definitions: [d1], instances: [i1] } as unknown as SloydDocument;

  it('a lone part is its partBounds; a leaning one its leaned box, not its length', () => {
    expect(liveBox(doc, ['r'])).toEqual(partBounds(turned));
    const b = liveBox(doc, ['leg'])!;
    expect(b).toEqual(partBounds(leg));
    expect(b.max[1] - b.min[1]).not.toBe(18);
  });

  it('a selection is the union of its items\' extents, as Stretch and Align read them', () => {
    const ids = ['leg', 'i1'];
    const items = itemExtents(doc, ids);
    const want = {
      min: [0, 1, 2].map((k) => Math.min(...items.map((i) => i.min[k]!))),
      max: [0, 1, 2].map((k) => Math.max(...items.map((i) => i.max[k]!))),
    };
    expect(liveBox(doc, ids)).toEqual(want);
  });

  it('nothing covered is null', () => {
    expect(liveBox(doc, [])).toBeNull();
    expect(liveBox(doc, ['no-such-id'])).toBeNull();
  });
});
