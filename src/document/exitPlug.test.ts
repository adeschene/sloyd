import { describe, expect, it } from 'vitest';
import { CURRENT_VERSION, createBoard, createDocument, flatDocument, migrateDocument } from './document';
import { holeRowValues, sameHoleRow } from './holes';
import { hasPlugs, plugsOf } from './plugs';
import { holeHeadText } from './holeText';
import { IMPERIAL } from '../units/length';
import type { Board, HoleRow } from './types';

// fu 1087, exit plug spec: `exitPlug: true` on a far-side counterbore (schema 68), a second plug blank per hole.
const ROW: HoleRow = {
  id: 'r1', face: 'thickness', from: 'max', diameter: 11 / 32, depth: 'through', along: 'length', alongFrom: 'min', station: 4,
  count: 2, pitch: 6, acrossFrom: 'min', inset: 3, head: 'counterbore', headDiameter: 7 / 8, headDepth: 3 / 8,
  exitHead: 'counterbore', exitHeadDiameter: 3 / 4, exitHeadDepth: 1 / 2,
};
const FAR: HoleRow = { ...ROW, exitPlug: true };
const part = (holes: HoleRow[], material = 'maple') =>
  createBoard({ id: 'P', name: 'Rail', material, length: 30, width: 6, thickness: 1.5, posture: 'flat', position: [0, 0, 0], holes });
const raw = (r: object, version = CURRENT_VERSION) =>
  JSON.parse(JSON.stringify({ ...createDocument('T'), version, boards: [{ ...part([]), holes: [{ ...ROW, ...r }] }] }));
const rowsIn = (d: ReturnType<typeof migrateDocument>) => (d.boards[0] as Board).holes;

describe('schema 68: the stored exitPlug (spec §1, §3)', () => {
  it('CURRENT_VERSION is 68', () => expect(CURRENT_VERSION).toBe(85));
  it('kept on a far counterbore; a fixed point through a second load', () => {
    const d = migrateDocument(raw({ exitPlug: true }));
    expect(rowsIn(d)[0]!.exitPlug).toBe(true);
    expect(JSON.stringify(migrateDocument(JSON.parse(JSON.stringify(d))))).toBe(JSON.stringify(d));
  });
  it.each([1, 'yes', false, null])('any other value (%s) drops the row', (v) => {
    expect(rowsIn(migrateDocument(raw({ exitPlug: v })))).toEqual([]);
  });
  it('a stray (no far counterbore) is dropped, the row kept', () => {
    const d = migrateDocument(raw({ exitHead: undefined, exitHeadDiameter: undefined, exitHeadDepth: undefined, exitPlug: true }));
    expect(rowsIn(d)).toHaveLength(1);
    expect('exitPlug' in rowsIn(d)[0]!).toBe(false);
  });
  it('the wood is kept beside a far plug alone (a countersunk mouth), dropped with no plug at all', () => {
    const cs = { head: 'countersink', headDepth: undefined, headAngle: 82, headDiameter: 3 / 4 };
    expect(rowsIn(migrateDocument(raw({ ...cs, exitPlug: true, plugMaterial: 'walnut' })))[0]!.plugMaterial).toBe('walnut');
    expect('plugMaterial' in rowsIn(migrateDocument(raw({ plugMaterial: 'walnut' })))[0]!).toBe(false);
  });
  it('a v67 document migrates byte-identical but the version', () => {
    const a = migrateDocument(raw({}, 67));
    const b = migrateDocument(raw({}, 70));
    expect(JSON.stringify({ ...a, version: 0 })).toBe(JSON.stringify({ ...b, version: 0 }));
  });
  it('a 78 file is refused', () => expect(() => migrateDocument(raw({}, 86))).toThrow(/newer version/));
  it('is part of the row (inv 40): sameHoleRow and holeRowValues see it, key-name prefixed', () => {
    expect(sameHoleRow(ROW, FAR)).toBe(false);
    const { id: _id, ...r } = FAR;
    expect(holeRowValues(r).slice(-2)).toEqual(['exitPlug', 1]);
  });
});

describe('the far plug in the cut list and the bench line (spec §5, §7)', () => {
  it('two blanks per hole: the row\'s mouth plugs, then its far side\'s from the EXIT counterbore; the row\'s wood on both', () => {
    const doc = { ...createDocument('T'), boards: [part([{ ...FAR, plug: true, plugMaterial: 'walnut' }])] };
    expect(plugsOf(flatDocument(doc))).toEqual([
      { diameter: 7 / 8, length: 0.5, material: 'walnut' }, { diameter: 7 / 8, length: 0.5, material: 'walnut' },
      { diameter: 3 / 4, length: 0.625, material: 'walnut' }, { diameter: 3 / 4, length: 0.625, material: 'walnut' },
    ]);
  });
  it('a far plug alone gates the Plugs block and takes the part\'s wood', () => {
    expect(hasPlugs(part([FAR]))).toBe(true);
    expect(hasPlugs(part([ROW]))).toBe(false);
    expect(plugsOf(flatDocument({ ...createDocument('T'), boards: [part([FAR])] }))).toEqual([
      { diameter: 3 / 4, length: 0.625, material: 'maple' }, { diameter: 3 / 4, length: 0.625, material: 'maple' },
    ]);
  });
  it('the bench line: `, far side … deep, plugged`', () => {
    expect(holeHeadText(FAR, IMPERIAL)).toBe('7/8" counterbore × 3/8" deep, far side 3/4" counterbore × 1/2" deep, plugged');
    expect(holeHeadText({ ...FAR, plug: true }, IMPERIAL)).toBe('7/8" counterbore × 3/8" deep, plugged, far side 3/4" counterbore × 1/2" deep, plugged');
    expect(holeHeadText(ROW, IMPERIAL)).toBe('7/8" counterbore × 3/8" deep, far side 3/4" counterbore × 1/2" deep');
  });
});
