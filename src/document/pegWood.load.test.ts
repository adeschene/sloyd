import { describe, expect, it } from 'vitest';
import { CURRENT_VERSION, DocumentError, createBoard, createDocument, migrateDocument } from './document';
import { mortisesOf } from './mortises';
import { materialUses, pruneMaterials } from './materials';
import type { Board, CustomMaterial, Mortise } from './types';

/** Schema 60 (peg wood spec P1, P2, fu 1067): a mortise's `pegMaterial`, a solid material id, only beside the pin group; a non-string
 *  or a group-less one drops the ENTRY, an unknown or sheet id drops the KEY (the loose tenon `material` rule). */
const MORTISE = {
  id: 'm1', face: 'width', from: 'min', along: 'length', alongFrom: 'min', station: 1, acrossFrom: 'min', inset: 0.5, long: 3, short: 0.5,
  depth: 1.5, pinDiameter: 0.25, pinAt: 0.5, pinFrom: 'max',
} as const satisfies Mortise;
const ash: CustomMaterial = { id: 'm-s-ash1', label: 'Ash', color: '#d8c8a8', kind: 'solid' };

const raw = (over: object, version = CURRENT_VERSION) => JSON.parse(JSON.stringify({ ...createDocument('T'), version, ...over }));
const part = (over: object) => ({ ...createBoard({ id: 'b1', name: 'Leg', material: 'pine', length: 20, width: 3, thickness: 3 }), ...over });
const load = (m: object, version = CURRENT_VERSION, extra: object = {}) =>
  migrateDocument(raw({ boards: [part({ mortises: [{ ...MORTISE, ...m }] })], ...extra }, version));
const mortisesIn = (d: ReturnType<typeof migrateDocument>) => mortisesOf(d.boards[0] as Board);

describe('schema 60: a mortise pegMaterial (fu 1067)', () => {
  it('CURRENT_VERSION is 60', () => {
    expect(CURRENT_VERSION).toBe(80);
  });
  it('a solid known pegMaterial beside the pin group loads', () => {
    expect(mortisesIn(load({ pegMaterial: 'oak' }))[0]!.pegMaterial).toBe('oak');
  });
  it('a custom solid in the document loads', () => {
    expect(mortisesIn(load({ pegMaterial: ash.id }, CURRENT_VERSION, { materials: [ash] }))[0]!.pegMaterial).toBe(ash.id);
  });
  it('the key is written last, a fixed point through a second load', () => {
    const d = load({ pegMaterial: 'oak', pinSpacing: 1, pinStagger: 0.25 });
    expect(Object.keys(mortisesIn(d)[0]!).at(-1)).toBe('pegMaterial');
    expect(JSON.stringify(migrateDocument(JSON.parse(JSON.stringify(d))))).toBe(JSON.stringify(d));
  });
  it('a non-string pegMaterial drops the mortise', () => {
    expect(mortisesIn(load({ pegMaterial: 5 }))).toEqual([]);
  });
  it('pegMaterial without the pin group drops the mortise', () => {
    const { pinDiameter: _d, pinAt: _a, pinFrom: _f, ...bare } = MORTISE;
    const d = migrateDocument(raw({ boards: [part({ mortises: [{ ...bare, pegMaterial: 'oak' }] })] }));
    expect(mortisesIn(d)).toEqual([]);
  });
  it('an unknown id loads the mortise without the key', () => {
    const m = mortisesIn(load({ pegMaterial: 'ebony' }));
    expect(m).toHaveLength(1);
    expect('pegMaterial' in m[0]!).toBe(false);
    expect(m[0]!.pinDiameter).toBe(0.25);
  });
  it.each(['plywood', 'mdf'])('a sheet id (%s) loads the mortise without the key', (id) => {
    const m = mortisesIn(load({ pegMaterial: id }));
    expect(m).toHaveLength(1);
    expect('pegMaterial' in m[0]!).toBe(false);
    expect(m[0]!.pinDiameter).toBe(0.25);
  });
  it('a v59 document without pegMaterial migrates byte-identical but the version', () => {
    const a = load({}, 59);
    const b = load({}, 60);
    expect(a.version).toBe(80);
    expect(JSON.stringify({ ...a, version: 0 })).toBe(JSON.stringify({ ...b, version: 0 }));
    expect('pegMaterial' in mortisesIn(a)[0]!).toBe(false);
  });
  it('a version  78 file is refused', () => {
    expect(() => load({ pegMaterial: 'oak' }, 80)).toThrow(DocumentError);
    expect(() => load({}, 80)).toThrow(/newer version of Sloyd/i);
  });
});

describe('a mortise pegMaterial is a material use', () => {
  const mort = { ...MORTISE, pegMaterial: ash.id };
  it('counts on a part, a definition part and a shape', () => {
    const base = { ...createDocument('T'), materials: [ash] };
    const onPart = { ...base, boards: [part({ mortises: [mort] })] };
    expect(materialUses(onPart).has(ash.id)).toBe(true);
    const onDef = { ...base, definitions: [{ id: 'd1', boards: [part({ id: 'q', mortises: [mort] })], instances: [], hardware: [] }] };
    expect(materialUses(onDef as never).has(ash.id)).toBe(true);
    const { id: _i, name: _n, position: _p, rotation: _r, ...shared } = part({ mortises: [mort] });
    const onShape = { ...base, shapes: [{ ...shared, id: 's1' }] };
    expect(materialUses(onShape as never).has(ash.id)).toBe(true);
  });
  it('pruneMaterials keeps a custom solid a mortise names', () => {
    const d = { ...createDocument('T'), materials: [ash], boards: [part({ mortises: [mort] })] };
    expect(pruneMaterials(d)).toBe(d);
    expect(pruneMaterials({ ...d, boards: [part({})] }).materials).toEqual([]);
  });
});
