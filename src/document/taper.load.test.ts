import { describe, expect, it } from 'vitest';
import { CURRENT_VERSION, createBoard, createDocument, migrateDocument } from './document';
import { holeRowValues, sameHoleRow, taperPlain, validTaper } from './holes';
import { sameTenon, tenonValues } from './roundTenons';
import type { Board, HoleRow, RoundTenon } from './types';

// fu 449, tapered sockets spec §3, §9: `taper` on a hole row and on a round tenon (schema 70).
const ROW: HoleRow = {
  id: 'r1', face: 'thickness', from: 'max', diameter: 1, depth: 'through', along: 'length', alongFrom: 'min', station: 9,
  count: 1, pitch: 0, acrossFrom: 'max', inset: 3,
};
const TENON: RoundTenon = { id: 't1', end: 'max', diameter: 1, length: 1.5 };
const part = (holes: HoleRow[], tenons?: RoundTenon[]) =>
  createBoard({ id: 'P', name: 'Seat', material: 'maple', length: 18, width: 12, thickness: 1.5, posture: 'flat', position: [0, 0, 0], holes, ...(tenons ? { tenons } : {}) });
const raw = (r: object, t: object | null = null, version = CURRENT_VERSION) =>
  JSON.parse(JSON.stringify({ ...createDocument('T'), version, boards: [{ ...part([]), holes: [{ ...ROW, ...r }], ...(t ? { tenons: [{ ...TENON, ...t }] } : {}) }] }));
const rowsIn = (d: ReturnType<typeof migrateDocument>) => (d.boards[0] as Board).holes;
const tenonsIn = (d: ReturnType<typeof migrateDocument>) => (d.boards[0] as Board).tenons;

describe('schema 70: the stored taper (spec §3, §9)', () => {
  it('CURRENT_VERSION is 70', () => expect(CURRENT_VERSION).toBe(81));
  it('a row taper is kept; a fixed point through a second load', () => {
    const d = migrateDocument(raw({ taper: 6 }));
    expect(rowsIn(d)[0]!.taper).toBe(6);
    expect(JSON.stringify(migrateDocument(JSON.parse(JSON.stringify(d))))).toBe(JSON.stringify(d));
  });
  it('kept on a tilted row (a leg socket is tilted)', () => expect(rowsIn(migrateDocument(raw({ taper: 12.8, tiltAlong: 0.2 })))[0]!.taper).toBe(12.8));
  it('20 is in bound', () => expect(rowsIn(migrateDocument(raw({ taper: 20 })))[0]!.taper).toBe(20));
  it.each([0, -1, 21, '6', null, true])('a bad row taper (%s) drops the ROW', (v) => {
    expect(rowsIn(migrateDocument(raw({ taper: v })))).toEqual([]);
  });
  it.each([
    ['headed', { head: 'counterbore', headDiameter: 2, headDepth: 0.25 }],
    ['pointed', { depth: 0.5, point: true }],
    ['open', { depth: 0.5, open: true, inset: 0.25 }],
  ])('a stray on a %s row is dropped, the row kept', (_n, extra) => {
    const d = migrateDocument(raw({ ...extra, taper: 6 }));
    expect(rowsIn(d)).toHaveLength(1);
    expect('taper' in rowsIn(d)[0]!).toBe(false);
  });
  it('a straight row has no taper key', () => expect('taper' in rowsIn(migrateDocument(raw({})))[0]!).toBe(false));
  it('a tenon taper is kept; a bad one drops the TENON', () => {
    expect(tenonsIn(migrateDocument(raw({}, { taper: 12.8 })))![0]!.taper).toBe(12.8);
    expect(tenonsIn(migrateDocument(raw({}, { taper: 0 })))).toBeUndefined();
    expect(tenonsIn(migrateDocument(raw({}, { taper: 25 })))).toBeUndefined();
    expect('taper' in tenonsIn(migrateDocument(raw({}, {})))![0]!).toBe(false);
  });
  it('a v69 document migrates byte-identical but the version', () => {
    const a = migrateDocument(raw({}, {}, 69));
    const b = migrateDocument(raw({}, {}, 70));
    expect(JSON.stringify({ ...a, version: 0 })).toBe(JSON.stringify({ ...b, version: 0 }));
  });
  it('a 78 file is refused', () => expect(() => migrateDocument(raw({}, null, 82))).toThrow(/newer version/));
  it('is part of the row and the tenon (inv 40)', () => {
    expect(sameHoleRow(ROW, { ...ROW, taper: 6 })).toBe(false);
    const { id: _id, ...r } = { ...ROW, taper: 6 };
    expect(holeRowValues(r).slice(-2)).toEqual(['taper', 6]);
    expect(sameTenon(TENON, { ...TENON, taper: 6 })).toBe(false);
    expect(tenonValues({ end: 'max', diameter: 1, length: 1.5 })).toBe('max|1|1.5');
  });
});

describe('taperPlain and validTaper (spec §3)', () => {
  it('plain: no head, point or open; a tilt allowed', () => {
    expect(taperPlain(ROW)).toBe(true);
    const tilted: HoleRow = { ...ROW, tiltAcross: 0.1 };
    expect(taperPlain(tilted)).toBe(true);
    expect(taperPlain({ ...ROW, head: 'counterbore' })).toBe(false);
    expect(taperPlain({ ...ROW, point: true })).toBe(false);
    expect(taperPlain({ ...ROW, open: true })).toBe(false);
    // A file may carry an exit counterbore with no entry head (a kept fault): never on a cone.
    expect(taperPlain({ ...ROW, exitHead: 'counterbore' })).toBe(false);
  });
  it('valid: finite, above 0, at most 20', () => {
    for (const v of [0.5, 6, 12.8, 20]) expect(validTaper(v)).toBe(true);
    for (const v of [0, -2, 20.0001, Infinity, NaN, '6', undefined]) expect(validTaper(v)).toBe(false);
  });
});
