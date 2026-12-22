import { describe, expect, it } from 'vitest';
import { CURRENT_VERSION, createBoard, migrateDocument } from './document';
import { boardHoles, defaultCamLock, holeInstances, pointCandidate, pointReach, sameHoleRow } from './holes';
import { honouredHoles, pointHonoured } from './holeFaults';
import type { Board, HoleRow } from './types';

// fu 334, pointed bottoms spec §3, §4, §6.
const part = (t = 0.75) => createBoard({ id: 'p', length: 30, width: 11.25, thickness: t });
const row = (over: Partial<HoleRow> = {}): HoleRow => ({
  id: 'h', face: 'thickness', from: 'max', diameter: 0.25, depth: 0.375, along: 'length', alongFrom: 'min',
  station: 2, count: 1, pitch: 0, acrossFrom: 'min', inset: 1.5, ...over,
});
const camBoard = (point: boolean): Board => {
  const b = createBoard({ id: 'p', length: 24, width: 12, thickness: 0.75 });
  const rows = defaultCamLock(b, 'min')!.map((r, i) => ({ id: `r${i}`, ...r, ...(point ? { point: true as const } : {}) }));
  return { ...b, holes: rows };
};

describe('pointed bottoms: the stored point and the mark', () => {
  it('a twist point\'s reach is r / tan 59° (coneReach)', () => expect(pointReach({ point: true, diameter: 0.25 })).toBeCloseTo(0.125 / Math.tan((59 * Math.PI) / 180), 12));

  it('a pointed blind straight row marks every hole with its cone reach', () => {
    const hs = holeInstances(part(), row({ point: true, count: 3, pitch: 1 }));
    expect(hs).toHaveLength(3);
    for (const h of hs) expect(h.point).toBe(pointReach({ point: true, diameter: 0.25 }));
  });

  it("a flat row's holes have no point key", () => expect('point' in holeInstances(part(), row())[0]!).toBe(false));

  it('a through row carries no mark; a tilted blind row does (fu 1079)', () => {
    expect('point' in holeInstances(part(), row({ point: true, depth: 'through' }))[0]!).toBe(false);
    expect('point' in holeInstances(part(), row({ point: true, tiltAlong: 0.2 }))[0]!).toBe(true);
  });

  it('pointCandidate: blind, tilted or not (fu 1079)', () => {
    expect(pointCandidate(row({ point: true }))).toBe(true);
    expect(pointCandidate(row())).toBe(false);
    expect(pointCandidate(row({ point: true, depth: 'through' }))).toBe(false);
    expect(pointCandidate(row({ point: true, tiltAcross: -0.1 }))).toBe(true);
  });

  it('a cam-paired row loses the mark; an unpaired one keeps the same objects', () => {
    const paired = boardHoles(camBoard(true));
    expect(paired.some((h) => 'point' in h)).toBe(true);
    expect(honouredHoles(camBoard(true)).filter((h) => 'point' in h)).toEqual([]);
    const soloBoard = { ...part(), holes: [row({ point: true })] };
    expect(honouredHoles(soloBoard)).toEqual(boardHoles(soloBoard));
    expect(honouredHoles(soloBoard).every((h) => h.point !== undefined)).toBe(true);
  });

  it('pointHonoured: blind and unpaired only (tilted rows since fu 1079)', () => {
    const b = { ...part(), holes: [row({ point: true })] };
    expect(pointHonoured(b, b.holes[0]!)).toBe(true);
    expect(pointHonoured(b, row())).toBe(false);
    expect(pointHonoured(b, row({ point: true, depth: 'through' }))).toBe(false);
    expect(pointHonoured(b, row({ point: true, tiltAlong: 0.2 }))).toBe(true);
    const c = camBoard(true);
    for (const r of c.holes) expect(pointHonoured(c, r)).toBe(false);
  });

  it('a pointed row differs from its flat twin', () => expect(sameHoleRow(row({ point: true }), row())).toBe(false));

  it('this build writes 66 (62 was fu 334; 63 fu 1081, brad points; 64 fu 573)', () => expect(CURRENT_VERSION).toBe(88));
});

describe('pointed bottoms: load', () => {
  const load = (holes: unknown[]) => {
    const doc = migrateDocument({ version: 61, name: 'p', units: 'imperial', boards: [{ ...part(), holes }] });
    return (doc.boards[0] as Board).holes;
  };
  it('keeps point: true', () => expect(load([row({ point: true })])[0]!.point).toBe(true));
  it('drops a row whose point is not true', () => {
    for (const bad of [false, 1, 'yes', null]) expect(load([{ ...row(), point: bad }])).toEqual([]);
  });
  it('a flat row loads with no point key', () => expect('point' in load([row()])[0]!).toBe(false));
  it('keeps a point on a through row and a tilted row (well-formed; it waits)', () => {
    expect(load([row({ point: true, depth: 'through' })])[0]!.point).toBe(true);
    expect(load([row({ point: true, tiltAlong: 0.2 })])[0]!.point).toBe(true);
  });
});
