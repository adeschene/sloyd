import { describe, expect, it } from 'vitest';
import { createBoard } from './document';
import { holeFaults } from './holeFaults';
import { defaultCountersunkScrew, holeEnvelope, holeInstances, holePieces, pieceRole, pointReach } from './holes';
import type { Cut, HoleRow } from './types';

// fu 1080, cone-envelope spec §2: a point is judged as a stack of 4 cylinders, each at the cone's radius at its WIDER end.
const b = createBoard({ id: 'p', length: 30, width: 11.25, thickness: 0.75 });
const pin: HoleRow = { id: 'h', face: 'thickness', from: 'max', diameter: 0.25, depth: 0.375, along: 'length', alongFrom: 'min', station: 5, count: 1, pitch: 0, acrossFrom: 'min', inset: 2 };
const FLOOR = 0.375;   // from the top: the floor is 0.375 above the back face, the point runs DOWN (z falls)

describe('holeEnvelope: a point as four stacked cylinders', () => {
  for (const [name, point, r, reach] of [['twist', true, 0.125, pointReach({ point: true, diameter: 0.25 })], ['brad', 'brad', 0.03125, 0.0625]] as const) {
    it(`${name}: four slices of reach/4 from the floor, radii r, 3r/4, r/2, r/4, no tip, role point`, () => {
      const [h] = holeInstances(b, { ...pin, point });
      const env = holeEnvelope(h!);
      expect(env.map(pieceRole)).toEqual(['bore', 'point', 'point', 'point', 'point']);
      const slices = env.slice(1);
      slices.forEach((s, k) => {
        expect(s.tip).toBeUndefined();
        expect(s.radius).toBeCloseTo(r * (1 - k / 4), 12);
        expect(s.depth).toBeCloseTo(reach / 4, 12);
        expect(s.reach).toBeCloseTo(reach / 4, 12);
        expect(s.centre[2]).toBeCloseTo(FLOOR - (k * reach) / 4, 12);
        expect([s.centre[0], s.centre[1]]).toEqual([5, 2]);
      });
    });
    it(`${name}: the stack contains the cone (sampled), and over-reaches it by at most r/4`, () => {
      const [h] = holeInstances(b, { ...pin, point });
      const slices = holeEnvelope(h!).slice(1);
      for (let i = 0; i <= 400; i += 1) {
        const t = (reach * i) / 400;   // down from the floor
        const cone = r * (1 - t / reach);
        const mine = slices.filter((s) => FLOOR - s.centre[2] <= t + 1e-12 && t <= FLOOR - s.centre[2] + s.depth + 1e-12);
        expect(mine.length).toBeGreaterThan(0);
        expect(Math.max(...mine.map((s) => s.radius))).toBeGreaterThanOrEqual(cone - 1e-12);
        expect(Math.min(...mine.map((s) => s.radius)) - cone).toBeLessThanOrEqual(r / 4 + 1e-12);
      }
    });
  }
  it('a flat hole is its own envelope; a countersunk head stays its mouth cylinder', () => {
    const [f] = holeInstances(b, pin);
    expect(holeEnvelope(f!)).toEqual([f]);
    const [cs] = holeInstances(b, { id: 's', ...defaultCountersunkScrew(b, false), depth: 0.5 });
    const env = holeEnvelope(cs!);
    expect(env.map(pieceRole)).toEqual(['head', 'bore']);
    expect(env[0]!.radius).toBe(holePieces(cs!)[0]!.radius);
    expect(env[0]!.tip).toBeUndefined();
  });
  it('a frozen pointed hole\'s envelope is memoised and frozen', () => {
    const [h] = holeInstances(b, { ...pin, point: true });
    Object.freeze(h!.centre); Object.freeze(h!.bit); Object.freeze(h);
    const env = holeEnvelope(h!);
    expect(holeEnvelope(h!)).toBe(env);
    expect(Object.isFrozen(env) && env.every((p) => Object.isFrozen(p) && Object.isFrozen(p.centre))).toBe(true);
  });
});

describe('the measured case (spec §1) and its kin', () => {
  // A back-face dado across the width, its near edge `gap` from the pin's axis along the length, `depth` up from the back.
  const dadoBoard = (gap: number, depth: number, row: HoleRow) => {
    const dado: Cut = { id: 'c', face: 'thickness', from: 'min', across: 'width', offset: 5 + gap, width: 0.5, depth, stopMin: 0, stopMax: 0 };
    return createBoard({ id: 's', length: 30, width: 11.25, thickness: 0.75, cuts: [dado], holes: [row] });
  };
  const faults = (bd: ReturnType<typeof dadoBoard>) => holeFaults(bd, bd.holes[0]!);
  it('twist: the cone clears a dado 0.1" off its axis at 0.35" (r 0.083 there): no longer off-flat', () => {
    expect(faults(dadoBoard(0.1, 0.35, { ...pin, point: true }))).toEqual([]);
  });
  it('twist: a dado that meets the cone itself is still refused', () => {
    expect(faults(dadoBoard(0.05, 0.35, { ...pin, point: true })).map((f) => f.kind)).toEqual(['off-flat']);
  });
  it('brad (1" bit, spur r 1/8 over 1/4): a dado 0.1" off its axis at 0.3" clears; at 0.06" it meets', () => {
    const big: HoleRow = { ...pin, diameter: 1, point: 'brad' };
    expect(faults(dadoBoard(0.1, 0.3, big))).toEqual([]);
    expect(faults(dadoBoard(0.06, 0.3, big)).map((f) => f.kind)).toEqual(['off-flat']);
  });
  it('meets-hole: a thin edge bore crossing below the cone clears at 0.16" off the axis, meets at 0.1"', () => {
    const cross = (g: number): HoleRow => ({ id: 'x', face: 'width', from: 'min', diameter: 0.1, depth: 4, along: 'length', alongFrom: 'min', station: 5 + g, count: 1, pitch: 0, acrossFrom: 'min', inset: 0.3 });
    const at = (g: number) => { const bd = createBoard({ id: 's', length: 30, width: 11.25, thickness: 0.75, holes: [{ ...pin, point: true }, cross(g)] }); return holeFaults(bd, bd.holes[0]!).map((f) => f.kind); };
    expect(at(0.16)).toEqual([]);
    expect(at(0.1)).toEqual(['meets-hole']);
  });
});
