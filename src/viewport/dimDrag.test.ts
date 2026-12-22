import { describe, expect, it } from 'vitest';
import { alongRay, dragDirection, draggedOffset, heldPoint, offsetDirections } from './dimDrag';
import { cross, dot, len } from '../document/vec';
import type { Projector, Vec3 } from './snapPick';

// Dragging a placed length's line (fu 616): the numbers under GuidePicker's pointer.
/** Seen from the front: X right, Y up, 10 px to the inch; Z comes at the eye. */
const front: Projector = (p) => ({ x: p[0] * 10, y: -p[1] * 10, depth: 0 });
/** From above and to one side: X right, Y up, Z down and left at half size. */
const iso: Projector = (p) => ({ x: p[0] * 10 - p[2] * 4, y: -p[1] * 10 + p[2] * 3, depth: 0 });

describe('the two directions', () => {
  it('a level or plumb line: the other two world axes', () => {
    expect(offsetDirections([20, 0, 0])).toEqual([[0, 1, 0], [0, 0, 1]]);
    expect(offsetDirections([0, -7, 0])).toEqual([[1, 0, 0], [0, 0, 1]]);
    expect(offsetDirections([0, 0, 3])).toEqual([[1, 0, 0], [0, 1, 0]]);
  });
  it('a slanted one in a world plane: square to it in that plane, and square to the plane; any other: two square to it and each other', () => {
    const [p, q] = offsetDirections([3, 4, 0]);
    expect(Math.abs(p[0])).toBeCloseTo(0.8, 12);
    expect(dot(p, [3, 4, 0])).toBeCloseTo(0, 12);
    expect(q).toEqual([0, 0, 1]);
    for (const run of [[1, 2, 3], [-5, 1, 1], [2, 2, 2]] as Vec3[]) {
      const [a, b] = offsetDirections(run);
      for (const v of [dot(a, run), dot(b, run), dot(a, b)]) expect(v).toBeCloseTo(0, 12);
      expect([len(a), len(b)]).toEqual([expect.closeTo(1, 12), expect.closeTo(1, 12)]);
      expect(len(cross(a, b))).toBeCloseTo(1, 12);
    }
  });
});

describe('which way a drag goes', () => {
  const yz = offsetDirections([20, 0, 0]);
  it('the one the pointer follows; never one that comes straight at the eye', () => {
    expect(dragDirection(yz, [5, 2, 0], { x: 0, y: -9 }, iso)).toEqual([0, 1, 0]);
    expect(dragDirection(yz, [5, 2, 0], { x: -8, y: 5 }, iso)).toEqual([0, 0, 1]);
    expect(dragDirection(yz, [5, 2, 0], { x: 9, y: 1 }, front)).toEqual([0, 1, 0]);
    // The second alone in view (from above).
    const top: Projector = (p) => ({ x: p[0] * 10, y: p[2] * 10, depth: 0 });
    expect(dragDirection(yz, [5, 2, 0], { x: 1, y: 6 }, top)).toEqual([0, 0, 1]);
  });
  it('nothing when neither can be seen, or the point is out of view', () => {
    expect(dragDirection(yz, [0, 0, 0], { x: 1, y: 1 }, () => ({ x: 4, y: 4, depth: 0 }))).toBeNull();
    expect(dragDirection(yz, [0, 0, 0], { x: 1, y: 1 }, () => null)).toBeNull();
  });
});

describe('how far', () => {
  it('where the ray passes nearest the direction, from a slanting eye too, whatever the length of its direction', () => {
    expect(alongRay([5, 2, 0], [0, 1, 0], { origin: [5, 9, 50], dir: [0, 0, -1] })).toBeCloseTo(7, 12);
    // From (5, 32, 30) down at 45°: it meets x = 5, z = 0 at y = 2.
    expect(alongRay([5, 0, 0], [0, 1, 0], { origin: [5, 32, 30], dir: [0, -3, -3] })).toBeCloseTo(2, 9);
  });
  it('null looking straight along it, and never past the scene', () => {
    expect(alongRay([0, 0, 0], [0, 1, 0], { origin: [0, 50, 0], dir: [0, -1, 0] })).toBeNull();
    expect(alongRay([0, 0, 0], [0, 1, 0], { origin: [1, 5, 50], dir: [0, 0.2, -0.01] })).toBe(120);
  });
  it('only what the drag moves is rounded; the other part is kept as it was', () => {
    const round = (v: number) => Math.round(v);
    expect(draggedOffset([0, 0.3, 1.7], [0, 1, 0], 2.4, round)).toEqual([0, 3, 1.7]);
    expect(draggedOffset([0, 0.3, 1.7], [0, 0, 1], -1.6, round)).toEqual([0, 0.3, 0]);
    const d: Vec3 = [-0.8, 0.6, 0];
    draggedOffset([0, 0, 2], d, 5.2, round).forEach((c, i) => expect(c).toBeCloseTo([-4, 3, 2][i]!, 12));
  });
});

it('takes hold where the pointer is, on the line', () => {
  const d = { line: [[0, 0, 0], [32, 0, 0]] as Vec3[], mid: [16, 0, 0] as Vec3 };
  expect(heldPoint(d, front, { x: 71, y: 12 })).toEqual([7, 0, 0]);
  expect(heldPoint(d, () => null, { x: 71, y: 12 })).toEqual([16, 0, 0]);
});
