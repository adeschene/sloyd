import { describe, expect, it } from 'vitest';
import { CURRENT_VERSION, createBoard, createDocument, migrateDocument } from './document';
import { copyTenon, hasRoundPin, sameTenon, tenonValues } from './roundTenons';
import { copyHoleRow, hasSocketPin, holeRowValues, sameHoleRow } from './holes';
import { geometryKey } from './bodies';
import type { Board, HoleRow, RoundTenon } from './types';

// fu 1099 (d), round pins spec R9: SCHEMA 74, the pin keys on a round tenon and on a socket row.
const TENON: RoundTenon = { id: 't1', end: 'max', diameter: 1, length: 3 };
const TPIN = { pinDiameter: 0.25, pinAt: 1, pinAcross: 'thickness' } as const;
const ROW: HoleRow = {
  id: 'h1', face: 'width', from: 'min', diameter: 0.75, depth: 1.0625, along: 'length', alongFrom: 'min', station: 10,
  count: 1, pitch: 0, acrossFrom: 'min', inset: 0.75,
};
const RPIN = { pinDiameter: 0.25, pinAt: 0.5, pinAcross: 'thickness', pinFrom: 'min' } as const;
const part = () => createBoard({ id: 'P', name: 'Leg', material: 'maple', length: 20, width: 1.5, thickness: 1.5, posture: 'upright', position: [0, 0, 0] });
const raw = (b: object, version = CURRENT_VERSION) => JSON.parse(JSON.stringify({ ...createDocument('T'), version, boards: [{ ...part(), ...b }] }));
const loadT = (t: object) => (migrateDocument(raw({ tenons: [{ ...TENON, ...t }] })).boards[0] as Board).tenons ?? [];
const loadR = (r: object) => (migrateDocument(raw({ holes: [{ ...ROW, ...r }] })).boards[0] as Board).holes;

describe('schema 74: round pins (spec R9)', () => {
  it('a 74 file loads; a 78 file is refused', () => {
    expect(() => migrateDocument(raw({}, 74))).not.toThrow();
    expect(() => migrateDocument(raw({}, 85))).toThrow(/newer version of Sloyd/i);
  });

  it('loads both groups verbatim', () => {
    expect(loadT(TPIN)).toEqual([{ ...TENON, ...TPIN }]);
    expect(loadR(RPIN)).toEqual([{ ...ROW, ...RPIN }]);
    expect(hasRoundPin(loadT(TPIN)[0])).toBe(true);
    expect(hasSocketPin(loadR(RPIN)[0])).toBe(true);
    expect(hasRoundPin(TENON)).toBe(false);
    expect(hasSocketPin(ROW)).toBe(false);
  });

  it.each([
    ['partial', { pinDiameter: 0.25, pinAt: 1 }],
    ['diameter 0', { ...TPIN, pinDiameter: 0 }],
    ['diameter negative', { ...TPIN, pinDiameter: -0.25 }],
    ['pinAt not finite', { ...TPIN, pinAt: null }],
    ['pinAt 0', { ...TPIN, pinAt: 0 }],
    ['across length', { ...TPIN, pinAcross: 'length' }],
    ['across junk', { ...TPIN, pinAcross: 'x' }],
  ])('a malformed tenon group drops the tenon: %s', (_n, t) => {
    expect(loadT(t)).toEqual([]);
  });

  it.each([
    ['partial', { pinDiameter: 0.25, pinAt: 0.5, pinAcross: 'thickness' }],
    ['diameter 0', { ...RPIN, pinDiameter: 0 }],
    ['pinAt negative', { ...RPIN, pinAt: -1 }],
    ['across the face', { ...RPIN, pinAcross: 'width' }],
    ['across junk', { ...RPIN, pinAcross: 'x' }],
    ['from junk', { ...RPIN, pinFrom: 'x' }],
  ])('a malformed row group drops the row: %s', (_n, r) => {
    expect(loadR(r)).toEqual([]);
  });

  it('compare, values and copies see the keys', () => {
    const { id: _a, ...t } = TENON;
    expect(sameTenon(t, { ...t, ...TPIN })).toBe(false);
    expect(tenonValues({ ...t, ...TPIN })).not.toBe(tenonValues(t));
    expect(copyTenon({ ...TENON, ...TPIN })).toEqual({ ...TENON, ...TPIN });
    const { id: _b, ...r } = ROW;
    expect(sameHoleRow(r, { ...r, ...RPIN })).toBe(false);
    expect(sameHoleRow({ ...r, ...RPIN }, { ...r, ...RPIN, pinFrom: 'max' })).toBe(false);
    expect(holeRowValues({ ...r, ...RPIN })).toContain('pinFrom');
    expect(copyHoleRow({ ...ROW, ...RPIN })).toEqual({ ...ROW, ...RPIN });
  });

  it('geometryKey differs with a pin on either half', () => {
    const b = migrateDocument(raw({ tenons: [TENON], holes: [ROW] })).boards[0] as Board;
    const k = geometryKey(b);
    expect(geometryKey({ ...b, tenons: [{ ...TENON, ...TPIN }] })).not.toBe(k);
    expect(geometryKey({ ...b, holes: [{ ...ROW, ...RPIN }] })).not.toBe(k);
  });
});
