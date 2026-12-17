import { describe, expect, it } from 'vitest';
import { CURRENT_VERSION, createBoard, createDocument, flatDocument, migrateDocument } from './document';
import { plugsOf } from './plugs';
import { holeRowValues } from './holes';
import { materialUses } from './materials';
import type { Board, CustomMaterial, HoleRow } from './types';

/** Schema 67 (plug wood spec §1, §2, fu 1084): a plugged row's `plugMaterial`, a solid material id; a non-string drops the ROW, a
 *  stray (no plug), unknown or sheet id drops the KEY, the row kept. */
const ROW = {
  id: 'r1', face: 'thickness', from: 'max', diameter: 3 / 16, depth: 'through', along: 'length', alongFrom: 'min', station: 6, count: 2,
  pitch: 4, acrossFrom: 'min', inset: 4, head: 'counterbore', headDiameter: 3 / 8, headDepth: 3 / 8, plug: true,
} as const satisfies HoleRow;
const ash: CustomMaterial = { id: 'm-s-ash1', label: 'Ash', color: '#d8c8a8', kind: 'solid' };

const raw = (over: object, version = CURRENT_VERSION) => JSON.parse(JSON.stringify({ ...createDocument('T'), version, ...over }));
const part = (over: object) => ({ ...createBoard({ id: 'b1', name: 'Side', material: 'maple', length: 30, width: 12, thickness: 0.75 }), ...over });
const load = (r: object, version = CURRENT_VERSION, extra: object = {}) =>
  migrateDocument(raw({ boards: [part({ holes: [{ ...ROW, ...r }] })], ...extra }, version));
const rowsIn = (d: ReturnType<typeof migrateDocument>) => (d.boards[0] as Board).holes;

describe('schema 67: a hole row plugMaterial (fu 1084)', () => {
  it('CURRENT_VERSION is 67', () => {
    expect(CURRENT_VERSION).toBe(76);
  });
  it('a solid known pick on a plugged row loads, last, a fixed point through a second load', () => {
    const d = load({ plugMaterial: 'walnut' });
    expect(rowsIn(d)[0]!.plugMaterial).toBe('walnut');
    expect(Object.keys(rowsIn(d)[0]!).at(-1)).toBe('plugMaterial');
    expect(JSON.stringify(migrateDocument(JSON.parse(JSON.stringify(d))))).toBe(JSON.stringify(d));
  });
  it('a custom solid in the document loads', () => {
    expect(rowsIn(load({ plugMaterial: ash.id }, CURRENT_VERSION, { materials: [ash] }))[0]!.plugMaterial).toBe(ash.id);
  });
  it.each([5, null, true])('a non-string plugMaterial (%s) drops the row', (v) => {
    expect(rowsIn(load({ plugMaterial: v }))).toEqual([]);
  });
  it('a pick on a row without a plug is a stray key: dropped, the row kept', () => {
    const { plug: _p, ...bare } = ROW;
    const d = migrateDocument(raw({ boards: [part({ holes: [{ ...bare, plugMaterial: 'walnut' }] })] }));
    expect(rowsIn(d)).toHaveLength(1);
    expect('plugMaterial' in rowsIn(d)[0]!).toBe(false);
  });
  it('a pick on a countersink (its plug a stray too) is dropped, the row kept', () => {
    const d = load({ head: 'countersink', headDepth: undefined, headAngle: 82, plugMaterial: 'walnut' });
    expect(rowsIn(d)).toHaveLength(1);
    expect('plug' in rowsIn(d)[0]!).toBe(false);
    expect('plugMaterial' in rowsIn(d)[0]!).toBe(false);
  });
  it.each(['ebony', 'plywood', 'mdf'])('an unknown or sheet id (%s) loads the row without the key', (id) => {
    const r = rowsIn(load({ plugMaterial: id }));
    expect(r).toHaveLength(1);
    expect(r[0]!.plug).toBe(true);
    expect('plugMaterial' in r[0]!).toBe(false);
  });
  it('a Shape row keeps its pick', () => {
    const d = migrateDocument(raw({
      shapes: [{ ...part({ holes: [{ ...ROW, plugMaterial: 'walnut' }] }), id: 'sh' }],
      boards: [{ id: 'u', name: 'Side', shape: 'sh', position: [0, 0, 0] }, { id: 'v', name: 'Side 2', shape: 'sh', position: [0, 20, 0] }],
    }));
    expect(d.shapes[0]!.holes[0]!.plugMaterial).toBe('walnut');
    // Every user's plugs read the Shape's pick (inv 45): 2 holes × 2 users.
    expect(plugsOf(flatDocument(d)).map((p) => p.material)).toEqual(['walnut', 'walnut', 'walnut', 'walnut']);
  });
  it('a v66 document without plugMaterial migrates byte-identical but the version', () => {
    const a = load({}, 66);
    const b = load({}, 67);
    expect(a.version).toBe(76);
    expect(JSON.stringify({ ...a, version: 0 })).toBe(JSON.stringify({ ...b, version: 0 }));
  });
});

describe('a pick is part of the row (spec §1)', () => {
  it('holeRowValues tells a picked row from an unpicked one and two picks apart', () => {
    const { id: _id, ...r } = ROW;
    const plain = JSON.stringify(holeRowValues(r));
    // Prefixed by its key name, as every optional key is (holeRowValues' doc).
    expect(holeRowValues({ ...r, plugMaterial: 'walnut' }).slice(-2)).toEqual(['plugMaterial', 'walnut']);
    expect(JSON.stringify(holeRowValues({ ...r, plugMaterial: 'walnut' }))).not.toBe(plain);
    expect(JSON.stringify(holeRowValues({ ...r, plugMaterial: 'walnut' }))).not.toBe(JSON.stringify(holeRowValues({ ...r, plugMaterial: 'cherry' })));
  });
  it('materialUses counts a part\'s, a definition part\'s and a Shape\'s plug wood (inv 49)', () => {
    const doc = migrateDocument(raw({
      materials: [ash],
      boards: [part({ holes: [{ ...ROW, plugMaterial: 'walnut' }] })],
    }));
    expect(materialUses(doc).has('walnut')).toBe(true);
    const withDef = { ...doc, definitions: [{ id: 'd', name: 'D', boards: [{ ...(doc.boards[0] as Board), id: 'x', holes: [{ ...ROW, plugMaterial: ash.id }] }] }] } as never;
    expect(materialUses(withDef).has(ash.id)).toBe(true);
    const shaped = { ...doc, shapes: [{ ...(doc.shapes[0] ?? {}), id: 'sh', material: 'maple', holes: [{ ...ROW, plugMaterial: 'cherry' }] }] } as never;
    expect(materialUses(shaped).has('cherry')).toBe(true);
  });
  it('a custom solid used only by a plug survives the load (pruneMaterials)', () => {
    const d = load({ plugMaterial: ash.id }, CURRENT_VERSION, { materials: [ash] });
    expect(d.materials.map((m) => m.id)).toContain(ash.id);
  });
});
