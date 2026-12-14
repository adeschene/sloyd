import { describe, expect, it } from 'vitest';
import { IMPERIAL } from '../units/length';
import { createBoard } from './document';
import { partGeometry } from './bodies';
import { holeFaults, honouredHoles, pointHonoured, pointRefusal } from './holeFaults';
import { holeLine } from './holeText';
import { holeRegion, mm } from './holes';
import { depthAt } from './angleCuts';
import { CAM, BOLT } from './camBoltFixtures';
import type { AngleCut, Board, HoleRow } from './types';

// fu 334 final review (Important 1–3): ONE rule for where a point is used (spec §6), read alike by geometry, faults and words.
const pointsOf = (b: Board) => partGeometry(b).holes.filter((h) => h.point !== undefined).map((h) => `${h.row}:${h.index}`);

describe('a partly paired cam row is flat through and through (review I1)', () => {
  // A 2-hole cam row with a 1-hole bolt row: hole 1 pairs, hole 2 does not; the row is in camRowIds.
  const b = { ...createBoard({ id: 'p', length: 30, width: 11.25, thickness: 0.7 }), holes: [{ ...CAM, point: true as const }, { ...BOLT, count: 1 }] };
  it('no hole of the row carries the point, none is too deep, and the line says nothing of it', () => {
    expect(pointHonoured(b, b.holes[0]!)).toBe(false);
    expect(pointRefusal(b, b.holes[0]!)).toBe('cam');
    expect(pointsOf(b)).toEqual([]);
    expect(holeFaults(b, b.holes[0]!).map((f) => f.kind)).not.toContain('too-deep');
    expect(holeLine(b, b.holes[0]!, IMPERIAL)).not.toMatch(/point/);
  });
});

describe('a square bore entering through an end miter is flat (review I2, spec §6)', () => {
  const T12 = Math.tan((12 * Math.PI) / 180);
  const MITER: AngleCut = { id: 'm', kind: 'miter', face: 'length', from: 'max', along: 'width', alongFrom: 'min', points: [[0, 0], [3, 3 * T12]] };
  const r: HoleRow = { id: 'h', face: 'length', from: 'max', diameter: 0.375, depth: depthAt(MITER, 1.5) + 1, along: 'width', alongFrom: 'min', station: 1.5, count: 1, pitch: 0, acrossFrom: 'min', inset: 0.375, point: true };
  const b = { ...createBoard({ id: 'p', length: 20, width: 3, thickness: 0.75, posture: 'on-edge', angleCuts: [MITER] }), holes: [r] };
  it('not honoured, drawn flat', () => {
    expect(pointHonoured(b, r)).toBe(false);
    expect(pointRefusal(b, r)).toBe('end-cut');
    expect(pointsOf(b)).toEqual([]);
  });
  it('the same bore with no miter is honoured', () => {
    const plain = { ...b, angleCuts: [] };
    expect(pointHonoured(plain, r)).toBe(true);
    expect(pointRefusal(plain, r)).toBeNull();
    expect(pointRefusal(plain, { ...r, depth: 'through' })).toBe('shape');
    expect(pointsOf(plain)).toEqual(['h:0']);
  });
});

describe('every boardHoles reader sees the same rule (review I3)', () => {
  const b = { ...createBoard({ id: 'p', length: 30, width: 11.25, thickness: 0.7 }), holes: [{ ...CAM, point: true as const }, { ...BOLT }] };
  it('a paired cam row\'s holes end at their flat floor', () => {
    for (const h of honouredHoles(b).filter((x) => x.row === 'cam')) {
      expect(h.point).toBeUndefined();
      expect(holeRegion(h).thickness[0]).toBeCloseTo(0.7 - mm(14.5), 9);
    }
  });
});

describe('the seam (review I3)', () => {
  it('no production module but holeFaults.ts reads the raw boardHoles', async () => {
    const { readdirSync, readFileSync, statSync } = await import('node:fs');
    const { join } = await import('node:path');
    const walk = (d: string): string[] => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : [p]; });
    const offenders = walk('src').filter((p) => /\.tsx?$/.test(p) && !/\.test\.tsx?$|Fixtures?\.ts$/.test(p))
      .filter((p) => !/holes\.ts$|holeFaults\.ts$/.test(p) && /\bboardHoles\(/.test(readFileSync(p, 'utf8')));
    expect(offenders).toEqual([]);
  });
});
