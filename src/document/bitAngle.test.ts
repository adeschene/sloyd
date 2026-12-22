import { describe, expect, it } from 'vitest';
import { CURRENT_VERSION, createBoard, createDocument, migrateDocument } from './document';
import { holeRowValues, pointReach, sameHoleRow } from './holes';
import { holeFaults } from './holeFaults';
import { holeSizeText } from './holeText';
import type { Board, HoleRow } from './types';
import { IMPERIAL } from '../units/length';

// fu 1082, bit angle spec §2–§4, §7: a twist bit's point angle, `pointAngle` 135 or 90 (absent 118°), schema 71.
const ROW: HoleRow = {
  id: 'r1', face: 'thickness', from: 'max', diameter: 1, depth: 0.5, along: 'length', alongFrom: 'min', station: 9,
  count: 1, pitch: 0, acrossFrom: 'max', inset: 3, point: true,
};
const part = (holes: HoleRow[], thickness = 1.5) =>
  createBoard({ id: 'P', name: 'Seat', material: 'maple', length: 18, width: 12, thickness, posture: 'flat', position: [0, 0, 0], holes });
const raw = (r: object, version = CURRENT_VERSION) =>
  JSON.parse(JSON.stringify({ ...createDocument('T'), version, boards: [{ ...part([]), holes: [{ ...ROW, ...r }] }] }));
const rowsIn = (d: ReturnType<typeof migrateDocument>) => (d.boards[0] as Board).holes;

describe('schema 71: the stored point angle (spec §2)', () => {
  it('this build writes 75; a 78 file is refused', () => {
    expect(CURRENT_VERSION).toBe(90);
    expect(() => migrateDocument(raw({}, 90))).toThrow(/newer version of Sloyd/i);
  });
  it.each([135, 90] as const)('%s° is kept, a fixed point through a second load', (a) => {
    const d = migrateDocument(raw({ pointAngle: a }));
    expect(rowsIn(d)[0]!.pointAngle).toBe(a);
    expect(JSON.stringify(migrateDocument(JSON.parse(JSON.stringify(d))))).toBe(JSON.stringify(d));
  });
  it.each([118, 120, 0, '135', null, true])('a bad angle (%s) drops the ROW', (v) => {
    expect(rowsIn(migrateDocument(raw({ pointAngle: v })))).toEqual([]);
  });
  it.each([
    ['flat', { point: undefined }],
    ['brad-point', { point: 'brad' }],
  ])('a stray on a %s row is dropped, the row kept', (_n, extra) => {
    const d = migrateDocument(raw({ ...extra, pointAngle: 135 }));
    expect(rowsIn(d)).toHaveLength(1);
    expect('pointAngle' in rowsIn(d)[0]!).toBe(false);
  });
  it('kept beside a point that waits (a through row)', () => {
    expect(rowsIn(migrateDocument(raw({ depth: 'through', pointAngle: 90 })))[0]!.pointAngle).toBe(90);
  });
  it('a 70 file with a 118° point loads byte for byte but the version', () => {
    const d = migrateDocument(raw({}, 70));
    expect(JSON.stringify({ ...d, version: 0 })).toBe(JSON.stringify({ ...migrateDocument(raw({})), version: 0 }));
    expect('pointAngle' in rowsIn(d)[0]!).toBe(false);
  });
});

describe('the reach (spec §3)', () => {
  it('r / tan(angle / 2): 118° as before, 135° shallower, 90° exactly r', () => {
    expect(pointReach(ROW)).toBeCloseTo(0.5 / Math.tan((59 * Math.PI) / 180), 12);
    expect(pointReach({ ...ROW, pointAngle: 135 })).toBeCloseTo(0.5 / Math.tan((67.5 * Math.PI) / 180), 12);
    expect(pointReach({ ...ROW, pointAngle: 90 })).toBeCloseTo(0.5, 12);
  });
  it('a brad point ignores a stray angle', () => {
    expect(pointReach({ ...ROW, point: 'brad', pointAngle: 90 })).toBe(pointReach({ ...ROW, point: 'brad' }));
  });
  it('too-deep follows the angle: 1" bore 1/2" deep in 3/4" stock breaks through at 118°, not at 135° (tip 0.800 vs 0.707)', () => {
    const at = (r: HoleRow) => { const b = part([r], 0.75); return holeFaults(b, b.holes[0]!).map((f) => f.kind); };
    expect(at(ROW)).toContain('too-deep');
    expect(at({ ...ROW, pointAngle: 135 })).not.toContain('too-deep');
    expect(at({ ...ROW, depth: 0.4, pointAngle: 90 })).toContain('too-deep');
    expect(at({ ...ROW, depth: 0.4 })).not.toContain('too-deep');
  });
});

describe('same row, words (spec §4, §7)', () => {
  it('a 118° row\'s values are exactly as before; an angle is a different row', () => {
    const { id: _i, ...r } = ROW;
    expect(holeRowValues(r)).toEqual(['thickness', 'max', 1, 0.5, 'length', 'min', 9, 1, 0, 'max', 3, 'point', 1]);
    expect(holeRowValues({ ...r, pointAngle: 135 }).slice(-2)).toEqual(['pointAngle', 135]);
    expect(sameHoleRow(r, { ...r, pointAngle: 135 })).toBe(false);
    expect(sameHoleRow({ ...r, pointAngle: 90 }, { ...r, pointAngle: 135 })).toBe(false);
  });
  it('the bench words: 118° as before; 135° and 90° say their angle; the tip follows', () => {
    expect(holeSizeText(ROW, IMPERIAL, undefined, true)).toBe('1" dia × 1/2" deep, pointed (tip 13/16")');
    expect(holeSizeText({ ...ROW, pointAngle: 135 }, IMPERIAL, undefined, true)).toBe('1" dia × 1/2" deep, pointed 135° (tip 3/4")');
    expect(holeSizeText({ ...ROW, pointAngle: 90 }, IMPERIAL, undefined, true)).toBe('1" dia × 1/2" deep, pointed 90° (tip 1")');
  });
});
