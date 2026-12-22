import { describe, expect, it } from 'vitest';
import { CURRENT_VERSION, createBoard, createDocument, migrateDocument } from './document';
import { holeInstances, holeRowValues, openPlain, sameHoleRow } from './holes';
import type { Board, HoleRow } from './types';

// fu 331, open holes spec §3: `open: true` on a plain row (schema 69).
const ROW: HoleRow = {
  id: 'r1', face: 'thickness', from: 'max', diameter: 1.5, depth: 0.375, along: 'length', alongFrom: 'min', station: 9,
  count: 1, pitch: 0, acrossFrom: 'max', inset: 0.25,
};
const OPEN: HoleRow = { ...ROW, open: true };
const part = (holes: HoleRow[]) =>
  createBoard({ id: 'P', name: 'Drawer front', material: 'maple', length: 18, width: 6, thickness: 0.75, posture: 'flat', position: [0, 0, 0], holes });
const raw = (r: object, version = CURRENT_VERSION) =>
  JSON.parse(JSON.stringify({ ...createDocument('T'), version, boards: [{ ...part([]), holes: [{ ...ROW, ...r }] }] }));
const rowsIn = (d: ReturnType<typeof migrateDocument>) => (d.boards[0] as Board).holes;

describe('schema 69: the stored open flag (spec §3, §8)', () => {
  it('CURRENT_VERSION is 69', () => expect(CURRENT_VERSION).toBe(89));
  it('kept on a plain row; a fixed point through a second load', () => {
    const d = migrateDocument(raw({ open: true }));
    expect(rowsIn(d)[0]!.open).toBe(true);
    expect(JSON.stringify(migrateDocument(JSON.parse(JSON.stringify(d))))).toBe(JSON.stringify(d));
  });
  it.each([1, 'yes', false, null])('any other value (%s) drops the row', (v) => {
    expect(rowsIn(migrateDocument(raw({ open: v })))).toEqual([]);
  });
  it.each([
    ['tilted', { tiltAlong: 0.1 }],
    ['headed', { depth: 'through', head: 'counterbore', headDiameter: 2, headDepth: 0.25 }],
    ['pointed', { point: true }],
  ])('a stray on a %s row is dropped, the row kept', (_n, extra) => {
    const d = migrateDocument(raw({ ...extra, open: true }));
    expect(rowsIn(d)).toHaveLength(1);
    expect('open' in rowsIn(d)[0]!).toBe(false);
  });
  it('a closed row has no open key', () => expect('open' in rowsIn(migrateDocument(raw({})))[0]!).toBe(false));
  it('a v68 document migrates byte-identical but the version', () => {
    const a = migrateDocument(raw({}, 68));
    const b = migrateDocument(raw({}, 70));
    expect(JSON.stringify({ ...a, version: 0 })).toBe(JSON.stringify({ ...b, version: 0 }));
  });
  it('a 78 file is refused', () => expect(() => migrateDocument(raw({}, 90))).toThrow(/newer version/));
  it('is part of the row (inv 40): sameHoleRow and holeRowValues see it, key-name prefixed', () => {
    expect(sameHoleRow(ROW, OPEN)).toBe(false);
    const { id: _id, ...r } = OPEN;
    expect(holeRowValues(r).slice(-2)).toEqual(['open', 1]);
  });
});

describe('openPlain and the instances (spec §3)', () => {
  it('plain only with no tilt, head or point', () => {
    expect(openPlain(ROW)).toBe(true);
    expect(openPlain({ ...ROW, tiltAcross: 0.1 })).toBe(false);
    expect(openPlain({ ...ROW, head: 'counterbore' })).toBe(false);
    expect(openPlain({ ...ROW, point: 'brad' })).toBe(false);
  });
  it('an open plain row\'s holes carry open; a closed row\'s and an illegal open row\'s carry no key', () => {
    const b = part([]);
    expect(holeInstances(b, OPEN)[0]!.open).toBe(true);
    expect('open' in holeInstances(b, ROW)[0]!).toBe(false);
    expect('open' in holeInstances(b, { ...OPEN, point: true })[0]!).toBe(false);
  });
});

// fu 1098 (b), banded notch spec §3: no bump. A banded notch saved by this build loads on a 70 build with its band and
// its flag (a faulted there, well-formed row is KEPT), and round-trips here unchanged.
describe('a notch through a banded side loads whole (fu 1098 (b))', () => {
  it('the row keeps `open` and the part its band; a fixed point through a second load', () => {
    const bt = { id: 's', name: 'Maple edging', kind: 'solid', thickness: 0.25, lengthAllowance: 0.5, material: 'maple', widthAllowance: 0.0625 };
    const doc = JSON.parse(JSON.stringify({ ...createDocument('T'), bandTypes: [bt],
      boards: [{ ...part([OPEN]), bands: [{ side: { across: 'width', from: 'max' }, type: 's' }] }] }));
    const d = migrateDocument(doc);
    expect(rowsIn(d)[0]!.open).toBe(true);
    expect((d.boards[0] as Board).bands).toEqual([{ side: { across: 'width', from: 'max' }, type: 's' }]);
    expect(migrateDocument(JSON.parse(JSON.stringify(d)))).toEqual(d);   // by value: band types' key order is the loader's own
  });
});
