import { describe, expect, it } from 'vitest';
import { worldParts } from './tree';
import { stoolDocument } from './stoolFixture';
import { seamFree, turnedLean, worldSlopes } from './lean';
import { partAxis } from './legSockets';
import { toWorld } from './snapPoints';
import type { Board, Lean, Rotation } from './types';

// fu 1120 (c) T1 (leg turns spec D1): a Turn of a leaning part keeps its WORLD lean; the part spins about its own axis by the turn.
const TURNS: Rotation[] = [0, 90, 180, 270];
const stoolLeg = (): Board => worldParts(stoolDocument()).find((b) => b.name === 'Front right')!;
const near = (a: readonly number[], b: readonly number[]) => a.every((v, i) => Math.abs(v - b[i]!) <= 1e-9);
/** The spin about the axis, in degrees, of the leg's +width direction (projected square to the axis) from `a` to `b`. */
function spin(a: Board, b: Board): number {
  const u = partAxis(a).u;
  const wdir = (p: Board) => {
    const s = toWorld(p, { length: p.length, width: p.width, thickness: p.thickness / 2 });
    const o = toWorld(p, { length: p.length, width: 0, thickness: p.thickness / 2 });
    const v = s.map((x, i) => x - o[i]!);
    const k = v[0]! * u[0] + v[1]! * u[1] + v[2]! * u[2];
    return v.map((x, i) => x - k * u[i]!);
  };
  const p = wdir(a), q = wdir(b);
  const c = [p[1]! * q[2]! - p[2]! * q[1]!, p[2]! * q[0]! - p[0]! * q[2]!, p[0]! * q[1]! - p[1]! * q[0]!];
  const deg = Math.round(Math.atan2(c[0]! * u[0] + c[1]! * u[1] + c[2]! * u[2], p[0]! * q[0]! + p[1]! * q[1]! + p[2]! * q[2]!) * 180 / Math.PI);
  return ((deg % 360) + 360) % 360;
}
const turned = (b: Board, r: Rotation): Board => ({ ...b, rotation: r, lean: turnedLean(b, r) });
const variants = (): [string, Lean][] => {
  const l = stoolLeg().lean!;
  return [
    ['twisted, width', { x: l.x, z: l.z, face: 'width' }],
    ['twisted, thickness', { x: l.x, z: l.z, face: 'thickness' }],
    ['square-set', { x: l.x, z: l.z, face: 'width', square: true }],
    ['rake only', { x: 0, z: l.z, face: 'thickness' }],
    ['splay only', { x: l.x, z: 0, face: 'width' }],
  ];
};

describe('turnedLean (fu 1120 (c) D1)', () => {
  for (const [label, lean] of variants()) for (const from of TURNS) for (const to of TURNS) {
    it(`${label}: turn ${from}° → ${to}° keeps the world lean and axis, spins by the turn`, () => {
      const b: Board = { ...stoolLeg(), rotation: from, lean };
      const t = turned(b, to);
      expect(near(worldSlopes(t), worldSlopes(b))).toBe(true);
      const a0 = partAxis(b), a1 = partAxis(t);
      expect(near(a1.u, a0.u) && near(a1.p, a0.p)).toBe(true);
      expect(spin(b, t)).toBe((to - from + 360) % 360);
      expect(Object.is(t.lean!.x, -0) || Object.is(t.lean!.z, -0)).toBe(false);
      expect(seamFree(t.lean!)).toEqual(t.lean); // stored leans are seam-free (inv 57): a turn keeps it so
    });
  }
  it('the same turn returns the stored lean itself; a part with no lean keeps none', () => {
    const b = stoolLeg();
    expect(turnedLean(b, b.rotation)).toBe(b.lean);
    const { lean: _l, ...plain } = b;
    expect(turnedLean(plain as Board, 90)).toBeUndefined();
  });
});
