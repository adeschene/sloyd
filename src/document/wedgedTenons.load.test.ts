import { describe, expect, it } from 'vitest';
import { CURRENT_VERSION, createBoard, createDocument, migrateDocument } from './document';
import type { Board, RoundTenon } from './types';

// fu 1099 (b), wedged round tenons spec §3: one wedge kerf on a round tenon (schema 72).
const TENON: RoundTenon = { id: 't1', end: 'max', diameter: 1, length: 1.5 };
const WEDGE = { wedges: 1, wedgeDepth: 1, wedgeKerf: 1 / 16, wedgeSpread: 'width' };
const part = () => createBoard({ id: 'P', name: 'Leg', material: 'maple', length: 18, width: 1.5, thickness: 1.5, posture: 'upright', position: [0, 0, 0] });
const raw = (t: object, version = CURRENT_VERSION) =>
  JSON.parse(JSON.stringify({ ...createDocument('T'), version, boards: [{ ...part(), tenons: [{ ...TENON, ...t }] }] }));
const tenonsIn = (d: ReturnType<typeof migrateDocument>) => (d.boards[0] as Board).tenons;

describe('schema 72: the stored wedge (spec §3)', () => {
  it('a 72 file loads unchanged (the wedge group, no wedgeAngle key); this build writes 73 (wedgeAngle.load.test.ts)', () => {
    expect(CURRENT_VERSION).toBe(91);
    expect(tenonsIn(migrateDocument(raw(WEDGE, 72)))).toEqual([{ ...TENON, ...WEDGE }]);
  });
  it.each(['width', 'thickness'])('a whole group (spread %s) is kept; a fixed point through a second load', (s) => {
    const d = migrateDocument(raw({ ...WEDGE, wedgeSpread: s, wedgeMaterial: 'walnut', wedgeFat: 0.25 }));
    expect(tenonsIn(d)).toEqual([{ ...TENON, ...WEDGE, wedgeSpread: s, wedgeMaterial: 'walnut', wedgeFat: 0.25 }]);
    expect(JSON.stringify(migrateDocument(JSON.parse(JSON.stringify(d))))).toBe(JSON.stringify(d));
  });
  it('kept beside a taper (the Windsor leg)', () => {
    expect(tenonsIn(migrateDocument(raw({ ...WEDGE, taper: 6 })))![0]).toEqual({ ...TENON, ...WEDGE, taper: 6 });
  });
  it('a wedge-free tenon keeps its bytes (no wedge key)', () => {
    expect(Object.keys(tenonsIn(migrateDocument(raw({})))![0]!)).toEqual(['id', 'end', 'diameter', 'length']);
  });
  it.each([
    ['a partial group (no spread)', { wedges: 1, wedgeDepth: 1, wedgeKerf: 0.0625 }],
    ['a partial group (spread alone)', { wedgeSpread: 'width' }],
    ['wedges 2', { ...WEDGE, wedges: 2 }],
    ['wedges "1"', { ...WEDGE, wedges: '1' }],
    ['a zero depth', { ...WEDGE, wedgeDepth: 0 }],
    ['a negative kerf', { ...WEDGE, wedgeKerf: -0.1 }],
    ['a non-finite depth', { ...WEDGE, wedgeDepth: null }],
    ['a bad spread', { ...WEDGE, wedgeSpread: 'length' }],
    ['a wood without the group', { wedgeMaterial: 'walnut' }],
    ['a fat end without the group', { wedgeFat: 0.25 }],
    ['a non-string wood', { ...WEDGE, wedgeMaterial: 7 }],
    ['a zero fat end', { ...WEDGE, wedgeFat: 0 }],
  ])('%s drops the TENON', (_n, t) => {
    expect(tenonsIn(migrateDocument(raw(t)))).toBeUndefined();
  });
  it('an unknown wood drops the key, the tenon and its wedge kept', () => {
    expect(tenonsIn(migrateDocument(raw({ ...WEDGE, wedgeMaterial: 'unobtainium' })))).toEqual([{ ...TENON, ...WEDGE }]);
  });
});
