import { describe, expect, it } from 'vitest';
import type { Board, HoleRow } from './types';
import { createBoard } from './document';
import { isDowelPair } from './dowelJoints';
import { camRowIds } from './camBolt';
import { camPart, CAM, BOLT } from './camBoltFixtures';
import { sameHoles } from './holeWorld';
import { keptWhole } from './leanKeep';

// fu 449, tapered sockets spec §6 and §9: a reamed row is no other joint's, and Refine keeps a reamed part whole.
const D = 3 / 8;
const post = (holes: HoleRow[]): Board =>
  ({ ...createBoard({ id: 'P', name: 'Post', posture: 'upright', length: 30, width: 1.5, thickness: 1.5, position: [-1.5, 0, 0] }), holes });
const rail = (holes: HoleRow[]): Board =>
  ({ ...createBoard({ id: 'R', name: 'Rail', posture: 'flat', length: 10, width: 1.5, thickness: 0.75, position: [0, 8, 0] }), holes });
const POST: HoleRow = { id: 'p', face: 'width', from: 'max', diameter: D, depth: 0.75, along: 'length', alongFrom: 'min', station: 8.375, count: 1, pitch: 0, acrossFrom: 'min', inset: 0.375 };
const RAIL: HoleRow = { id: 'r', face: 'length', from: 'min', diameter: D, depth: 1, along: 'width', alongFrom: 'min', station: 0.375, count: 1, pitch: 0, acrossFrom: 'min', inset: 0.375 };

describe('a reamed row matches no other joint (fu 449)', () => {
  it('dowels: a pair, but not with either half reamed', () => {
    const pair = (a: HoleRow, b: HoleRow) => { const p = post([a]); const r = rail([b]); return isDowelPair(p, p.holes[0]!, r, r.holes[0]!); };
    expect(pair(POST, RAIL)).toBe(true);
    expect(pair({ ...POST, taper: 6 }, RAIL)).toBe(false);
    expect(pair(POST, { ...RAIL, taper: 6 })).toBe(false);
  });
  it('cam and bolt: a pair, but not with either half reamed', () => {
    expect([...camRowIds(camPart())].sort()).toEqual(['bolt', 'cam']);
    expect([...camRowIds(camPart({ holes: [{ ...CAM, taper: 6 }, { ...BOLT }] }))]).toEqual([]);
    expect([...camRowIds(camPart({ holes: [{ ...CAM }, { ...BOLT, taper: 6 }] }))]).toEqual([]);
  });
  it('Refine\'s exact-row map: a reamed row is the same only as one reamed at its angle', () => {
    const b = rail([RAIL]);
    const { id: _i, ...row } = RAIL;
    expect(sameHoles(row, RAIL, b)).toBe(true);
    expect(sameHoles({ ...row, taper: 6 }, RAIL, b)).toBe(false);
    expect(sameHoles({ ...row, taper: 6 }, { ...RAIL, taper: 6 }, b)).toBe(true);
    expect(sameHoles({ ...row, taper: 6 }, { ...RAIL, taper: 8 }, b)).toBe(false);
  });
  it('Refine keeps a part with a reamed hole or tenon whole; a plain one is not', () => {
    expect(keptWhole(rail([RAIL]))).toBe(false);
    expect(keptWhole(rail([{ ...RAIL, taper: 6 }]))).toBe(true);
    expect(keptWhole({ ...rail([]), tenons: [{ id: 't', end: 'max', diameter: 0.5, length: 1 }] })).toBe(false);
    expect(keptWhole({ ...rail([]), tenons: [{ id: 't', end: 'max', diameter: 0.5, length: 1, taper: 6 }] })).toBe(true);
  });
});
