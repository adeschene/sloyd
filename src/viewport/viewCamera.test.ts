import type { SavedViewCamera } from '../document/types';
import { orthoHeight, orthoZoomFor, pendingPoseReady, poseBetween, samePose } from './viewCamera';

describe('ortho height ↔ zoom (saved views spec §2: a view stores a visible height, not three\'s pixel zoom)', () => {
  it('reads the visible world height off the frustum and zoom', () => {
    expect(orthoHeight(400, -400, 20)).toBe(40);
  });

  it('restores the same visible height at another canvas size', () => {
    expect(orthoZoomFor(300, -300, 40)).toBe(15);
    expect(orthoHeight(300, -300, 15)).toBe(40);
    expect(orthoZoomFor(400, -400, 40)).toBe(20);
    expect(orthoHeight(400, -400, orthoZoomFor(400, -400, 40))).toBe(40);
  });
});

describe('pendingPoseReady (a restore applies only to the camera it was saved for, once its controls drive it)', () => {
  const ortho: SavedViewCamera = { ortho: true, position: [1, 2, 3], target: [0, 0, 0], height: 40 };
  const persp: SavedViewCamera = { ortho: false, position: [1, 2, 3], target: [0, 0, 0] };

  it('is false with nothing pending', () => {
    expect(pendingPoseReady(null, true, true)).toBe(false);
    expect(pendingPoseReady(null, false, true)).toBe(false);
  });

  it('is false while the camera is still the other projection', () => {
    expect(pendingPoseReady(ortho, false, true)).toBe(false);
    expect(pendingPoseReady(persp, true, true)).toBe(false);
  });

  it('is false in the matching projection until the controls are on the camera', () => {
    expect(pendingPoseReady(ortho, true, false)).toBe(false);
  });

  it('is true in the matching projection with the controls on the camera', () => {
    expect(pendingPoseReady(ortho, true, true)).toBe(true);
    expect(pendingPoseReady(persp, false, true)).toBe(true);
  });
});

describe('poseBetween: the way to a saved view (fu 542)', () => {
  const at = (position: [number, number, number], target: [number, number, number] = [0, 0, 0], height?: number): SavedViewCamera =>
    ({ ortho: height !== undefined, position, target, ...(height !== undefined ? { height } : {}) });
  const from = (c: SavedViewCamera) => Math.hypot(...c.position.map((x, i) => x - c.target[i]!));
  const near = (c: SavedViewCamera, p: readonly number[]) => c.position.forEach((x, i) => expect(x).toBeCloseTo(p[i]!, 9));

  it('starts at the one and ends at the other', () => {
    const a = at([10, 5, 3], [1, 2, 3]), b = at([-4, 20, -9], [0, 1, 0]);
    near(poseBetween(a, b, 0), a.position);
    near(poseBetween(a, b, 1), b.position);
    expect(poseBetween(a, b, 1).target).toEqual(b.target);
    expect(poseBetween(a, b, 0.5).target).toEqual([0.5, 1.5, 1.5]);
  });
  it('goes round the model at its distance, never through it', () => {
    const a = at([0, 0, 10]), b = at([10, 0, 0]);
    for (const k of [0.1, 0.3, 0.5, 0.8]) expect(from(poseBetween(a, b, k))).toBeCloseTo(10, 9);
    near(poseBetween(a, b, 0.5), [Math.SQRT1_2 * 10, 0, Math.SQRT1_2 * 10]);
  });
  it.each([1, -1])('takes the shorter way round behind the model (side %s)', (s) => {
    const a = at([s, 0, -10]), b = at([-s, 0, -10]);
    const mid = poseBetween(a, b, 0.5);
    expect(mid.position[2]).toBeLessThan(-10);
    expect(mid.position[0]).toBeCloseTo(0, 9);
  });
  it('comes down from straight above without a number going missing', () => {
    const mid = poseBetween(at([0, 10, 0]), at([0, 0, 10]), 0.5);
    near(mid, [0, Math.SQRT1_2 * 10, Math.SQRT1_2 * 10]);
    expect(poseBetween(at([0, 0, 0]), at([0, 0, 4]), 0.5).position.every(Number.isFinite)).toBe(true);
  });
  it('eases in and out, and changes distance and height by ratio', () => {
    const a = at([0, 0, 4], [0, 0, 0], 10), b = at([0, 0, 16], [0, 0, 0], 40);
    expect(poseBetween(a, b, 0.5).height).toBeCloseTo(20, 9);
    expect(from(poseBetween(a, b, 0.5))).toBeCloseTo(8, 9);
    expect(from(poseBetween(a, b, 0.1))).toBeLessThan(4 * 4 ** 0.1);
    expect(from(poseBetween(a, b, 0.9))).toBeGreaterThan(4 * 4 ** 0.9);
  });
  it('samePose: only when position, target, height and projection all agree', () => {
    const a = at([1, 2, 3], [0, 0, 0], 40);
    expect(samePose(a, at([1, 2, 3], [0, 0, 0], 40))).toBe(true);
    for (const b of [at([1, 2, 4], [0, 0, 0], 40), at([1, 2, 3], [0, 1, 0], 40), at([1, 2, 3], [0, 0, 0], 41), at([1, 2, 3]), { ...a, ortho: false }]) expect(samePose(a, b)).toBe(false);
  });
});
