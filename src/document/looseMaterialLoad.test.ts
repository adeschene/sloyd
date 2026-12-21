import { describe, expect, it } from 'vitest';
import { CURRENT_VERSION, DocumentError, createBoard, createDocument, migrateDocument } from './document';
import { materialUses, pruneMaterials } from './materials';
import { mortiseValues, sameMortise } from './mortises';
import type { Board, CustomMaterial, Mortise } from './types';

/** Schema 47 (loose tenon material spec §3, fu 900): `Mortise.material`. No step; an unknown id drops the KEY, the mortise kept. */
const raw = (over: object, version = 47) => JSON.parse(JSON.stringify({ ...createDocument('T'), version, ...over }));
const part = (over: object = {}) => ({ ...createBoard({ id: 'b1', name: 'Leg', length: 30, width: 3, thickness: 3 }), ...over });
const mort = (over: object = {}) => ({ id: 'm1', face: 'width', from: 'min', along: 'length', alongFrom: 'min', station: 1, acrossFrom: 'min', inset: 0.5, long: 1.2, short: 0.3, depth: 0.8, ...over });
const bubinga = { id: 'm-s-bub1', kind: 'solid', label: 'Bubinga', color: '#aa5533' };
const load = (list: object[], over: object = {}, version = 47) => migrateDocument(raw({ boards: [part({ mortises: list })], ...over }, version));
const mortisesOf = (d: ReturnType<typeof migrateDocument>) => (d.boards[0] as Board).mortises!;

describe('schema 47: Mortise.material (fu 900)', () => {
  it('keeps a built-in material on a mortise', () => {
    expect(mortisesOf(load([mort({ material: 'maple' })]))[0]!.material).toBe('maple');
  });
  it('keeps a custom material the document carries, and the document keeps the material', () => {
    const d = load([mort({ material: 'm-s-bub1' })], { materials: [bubinga] });
    expect(mortisesOf(d)[0]!.material).toBe('m-s-bub1');
    expect(d.materials.map((m) => m.id)).toEqual(['m-s-bub1']);
  });
  it.each(['m-s-nope', 3, null, true, ''])('a material of %j drops the key and keeps the mortise', (v) => {
    const m = mortisesOf(load([mort({ material: v })]))[0]!;
    expect(m.id).toBe('m1');
    expect('material' in m).toBe(false);
  });
  it('a v46 file with no material loads unchanged but for version', () => {
    const over = { boards: [part({ mortises: [mort({ domino: '5x30' })] })] };
    const a = migrateDocument(raw(over, 46));
    expect(a.version).toBe(CURRENT_VERSION);
    expect(CURRENT_VERSION).toBe(84);
    expect(JSON.stringify(a)).toBe(JSON.stringify(migrateDocument(raw(over, 47))));
    expect('material' in mortisesOf(a)[0]!).toBe(false);
  });
  it('a v54 file is refused', () => {
    expect(() => migrateDocument(raw({}, 85))).toThrow(DocumentError);
  });
  it("mortiseValues is unchanged without material (master's string) and differs with it", () => {
    const m = { face: 'width', from: 'min', along: 'length', alongFrom: 'min', station: 1, acrossFrom: 'min', inset: 0.5, long: 1.2, short: 0.3, depth: 0.8, domino: '5x30' } as Omit<Mortise, 'id'>;
    expect(mortiseValues(m)).toBe('width|min|length|min|1|min|0.5|1.2|0.3|0.8|undefined|undefined|undefined|domino=5x30');
    expect(mortiseValues({ ...m, material: 'maple' })).toBe('width|min|length|min|1|min|0.5|1.2|0.3|0.8|undefined|undefined|undefined|domino=5x30|material=maple');
    expect(sameMortise(m, { ...m, material: 'maple' })).toBe(false);
  });
});

describe('materialUses counts a mortise material (inv 49)', () => {
  const m = mort({ material: 'm-s-bub1' }) as Mortise;
  const base = createDocument('T');
  it('on a root part', () => {
    expect(materialUses({ ...base, boards: [part({ mortises: [m] }) as Board] }).has('m-s-bub1')).toBe(true);
  });
  it("on a definition's part", () => {
    expect(materialUses({ ...base, definitions: [{ id: 'd1', name: 'A', boards: [part({ mortises: [m] }) as Board] }] } as never).has('m-s-bub1')).toBe(true);
  });
  it("on a Shape's mortises", () => {
    expect(materialUses({ ...base, shapes: [{ id: 's1', mortises: [m] }] } as never).has('m-s-bub1')).toBe(true);
  });
  it('pruneMaterials keeps a custom material only a mortise names (Review Focus 1)', () => {
    const doc = { ...base, materials: [bubinga as CustomMaterial], boards: [part({ mortises: [m] }) as Board] };
    expect(pruneMaterials(doc).materials.map((x: { id: string }) => x.id)).toEqual(['m-s-bub1']);
  });
});
