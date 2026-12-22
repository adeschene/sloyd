import { describe, expect, it } from 'vitest';
import { CURRENT_VERSION, DocumentError, buildCutList, createBoard, createDocument, migrateDocument } from './document';
import { materialUses, pruneMaterials } from './materials';
import { rectTenonFaults, rectTenonValues, sameRectTenon } from './rectTenons';
import { unwedged, wedgesOf } from './wedges';
import { jointFills, weightByMaterial, weightOf, woodVolume } from './weight';
import { buildPurchase, defaultShop } from './purchase';
import type { Board, CustomMaterial, FlatDocument, RectTenon, SloydDocument } from './types';

/** fu 1053 (schema 56 spec W1–W10): a wedged rect tenon's picked `wedgeMaterial` and typed `wedgeFat`. */
const TENON = {
  id: 't', end: 'max', length: 2, width: 3, widthFrom: 'min', widthInset: 1, thickness: 0.5, thicknessFrom: 'min', thicknessInset: 0.25,
  wedges: 2, wedgeDepth: 1.5, wedgeKerf: 1 / 16,
} as const satisfies RectTenon;
const apron = (t: Partial<RectTenon> = {}, over: Partial<Board> = {}): Board =>
  createBoard({ id: 'a', name: 'Apron', material: 'oak', length: 20, width: 5, thickness: 1, rectTenons: [{ ...TENON, ...t }], ...over });
const flat = (boards: Board[], over: Partial<Omit<SloydDocument, 'boards'>> = {}): FlatDocument => ({ ...createDocument('Wedges'), boards, ...over });
const bubinga: CustomMaterial = { id: 'm-s-bub1', kind: 'solid', label: 'Bubinga', color: '#aa5533' };
const raw = (over: object, version = CURRENT_VERSION) => JSON.parse(JSON.stringify({ ...createDocument('T'), version, ...over }));
const load = (t: object, over: object = {}) =>
  migrateDocument(raw({ boards: [{ ...createBoard({ id: 'a', name: 'Apron', material: 'oak', length: 20, width: 5, thickness: 1 }), rectTenons: [{ ...TENON, ...t }] }], ...over }));
const tenonOf = (d: ReturnType<typeof migrateDocument>) => (d.boards[0] as Board).rectTenons?.[0];

describe('schema 56: the wedge wood and fat end on a rect tenon (fu 1053)', () => {
  it('W2: keeps a built-in or carried custom material and a positive fat end, in field order', () => {
    expect(tenonOf(load({ wedgeMaterial: 'walnut', wedgeFat: 0.25 }))).toMatchObject({ wedgeMaterial: 'walnut', wedgeFat: 0.25 });
    const d = load({ wedgeMaterial: 'm-s-bub1' }, { materials: [bubinga] });
    expect(tenonOf(d)!.wedgeMaterial).toBe('m-s-bub1');
    expect(d.materials.map((m) => m.id)).toEqual(['m-s-bub1']);
    const keys = Object.keys(tenonOf(load({ wedgeMaterial: 'walnut', wedgeFat: 0.25 }))!);
    expect(keys.slice(keys.indexOf('wedgeKerf'), keys.indexOf('wedgeKerf') + 3)).toEqual(['wedgeKerf', 'wedgeMaterial', 'wedgeFat']);
  });
  it('W2: an unknown material id drops the KEY, the tenon kept', () => {
    const t = tenonOf(load({ wedgeMaterial: 'm-s-nope' }))!;
    expect(t.wedges).toBe(2);
    expect('wedgeMaterial' in t).toBe(false);
  });
  it.each([
    ['a non-string material', { wedgeMaterial: 3 }],
    ['a zero fat end', { wedgeFat: 0 }],
    ['a negative fat end', { wedgeFat: -0.1 }],
    ['a non-finite fat end', { wedgeFat: '1/4' }],
    ['a material with no wedges', { wedges: undefined, wedgeDepth: undefined, wedgeKerf: undefined, wedgeMaterial: 'walnut' }],
    ['a fat end with no wedges', { wedges: undefined, wedgeDepth: undefined, wedgeKerf: undefined, wedgeFat: 0.25 }],
  ])('W2: %s drops the tenon (malformed)', (_, t) => {
    expect(tenonOf(load(t))).toBeUndefined();
  });
  it('W10: a 56 file is refused by a build at 55 (the gate: a later version refuses)', () => {
    expect(CURRENT_VERSION).toBe(89);
    expect(() => migrateDocument(raw({}, 90))).toThrow(DocumentError);
  });
  it('a 55 file with neither feature loads byte for byte as at 56', () => {
    const over = { boards: [{ ...createBoard({ id: 'a', name: 'Apron', material: 'oak' }), rectTenons: [{ ...TENON }] }] };
    expect(JSON.stringify(migrateDocument(raw(over, 55)))).toBe(JSON.stringify(migrateDocument(raw(over, 56))));
  });
  it('W1: rectTenonValues is unchanged without the keys and differs with each', () => {
    const { id: _id, ...t } = { ...TENON };
    const base = rectTenonValues(t);
    expect(base).not.toMatch(/wedgeMaterial|wedgeFat/);
    expect(sameRectTenon(t, { ...t, wedgeMaterial: 'walnut' })).toBe(false);
    expect(sameRectTenon(t, { ...t, wedgeFat: 0.25 })).toBe(false);
    expect(rectTenonValues({ ...t, wedgeMaterial: 'walnut', wedgeFat: 0.25 })).toBe(`${base}|wedgeMaterial=walnut|wedgeFat=0.25`);
  });
  it('W4: materialUses counts a wedge wood on a part, a definition part and a Shape; pruneMaterials keeps it', () => {
    const b = apron({ wedgeMaterial: 'm-s-bub1' });
    const doc = { ...createDocument('T'), boards: [b], materials: [bubinga] };
    expect(materialUses(doc).has('m-s-bub1')).toBe(true);
    expect(pruneMaterials(doc).materials).toEqual([bubinga]);
    const inDef = { ...createDocument('T'), boards: [], definitions: [{ id: 'd', name: 'D', boards: [b] }], materials: [bubinga] } as unknown as SloydDocument;
    expect(materialUses(inDef).has('m-s-bub1')).toBe(true);
    const { id: _i, name: _n, position: _p, rotation: _r, ...shared } = b;
    const onShape = { ...createDocument('T'), boards: [], shapes: [{ id: 's', ...shared }], materials: [bubinga] } as unknown as SloydDocument;
    expect(materialUses(onShape).has('m-s-bub1')).toBe(true);
  });
  it('W5: wedgesOf takes the picked wood and the typed fat end; Auto and Same as the part as before', () => {
    expect(wedgesOf(flat([apron()]))[0]).toMatchObject({ material: 'oak', thickness: 3 / 16 });
    expect(wedgesOf(flat([apron({ wedgeMaterial: 'walnut', wedgeFat: 0.25 })]))).toEqual([
      { length: 2, width: 0.5, thickness: 0.25, material: 'walnut' }, { length: 2, width: 0.5, thickness: 0.25, material: 'walnut' },
    ]);
  });
  it('W5: the Wedges rows split by wood and name it', () => {
    const list = buildCutList(flat([apron({ wedgeMaterial: 'walnut' }), apron({}, { id: 'b', name: 'Apron 2', position: [0, 10, 0] })]));
    const rows = list.wedges!.rows;
    expect(rows.map((r) => r.material).sort()).toEqual(['oak', 'walnut']);
    expect(rows.find((r) => r.material === 'walnut')!.line).toBe('2 × 2" × 1/2" × 3/16", Walnut, cut to a wedge, trim flush');
  });
  it('W5: Buying buys walnut wedges as walnut, and a sheet-good tenon with a picked solid buys no sheet for its wedges', () => {
    const doc = flat([apron({ wedgeMaterial: 'walnut' })]);
    const p = buildPurchase(doc, buildCutList(doc), defaultShop());
    expect(p.entries.some((e) => e.material === 'walnut')).toBe(true);
    const ply = (t: Partial<RectTenon>) => flat([apron(t, { material: 'plywood' })]);
    const sheetLines = (d: FlatDocument) => buildPurchase(d, buildCutList(d), defaultShop()).entries.filter((e) => e.material === 'plywood').flatMap((e) => e.lines);
    expect(sheetLines(ply({ wedgeMaterial: 'walnut' }))).not.toEqual(sheetLines(ply({})));
    expect(sheetLines(ply({ wedgeMaterial: 'walnut' })).join(' ')).not.toMatch(/wedge/);
  });
  it('W3: a typed fat end at or below the kerf is the wedge-fat fault (the tenon unbuilt, no wedges); above it is fine', () => {
    const faults = (t: Partial<RectTenon>) => rectTenonFaults(apron(t), apron(t).rectTenons![0]!);
    expect(faults({ wedgeFat: 1 / 16 })).toEqual(['wedge-fat']);
    expect(faults({ wedgeFat: 1 / 32 })).toEqual(['wedge-fat']);
    expect(faults({ wedgeFat: 1 / 8 })).toEqual([]);
    // never beside a kerf fault: kerfs that do not fit say so alone
    expect(faults({ wedgeFat: 1 / 32, wedgeDepth: 2 })).toEqual(['wedges']);
    expect(wedgesOf(flat([apron({ wedgeFat: 1 / 16 })]))).toEqual([]);
  });
  it('W7: unwedged strips all five wedge keys', () => {
    const t = unwedged(apron({ wedgeMaterial: 'walnut', wedgeFat: 0.25 })).rectTenons![0]!;
    for (const k of ['wedges', 'wedgeDepth', 'wedgeKerf', 'wedgeMaterial', 'wedgeFat']) expect(k in t).toBe(false);
  });
});

describe('W6: the wedges weigh as their own wood (inv 63)', () => {
  const plain = apron({ wedges: undefined, wedgeDepth: undefined, wedgeKerf: undefined });
  const strip = (b: Board): Board => ({ ...b, rectTenons: b.rectTenons!.map(({ wedges: _w, wedgeDepth: _d, wedgeKerf: _k, ...t }) => t) });
  const kerf = woodVolume(strip(apron())) - woodVolume(apron());
  const lb = (cuIn: number, density: number) => (cuIn / 1728) * density;
  it('a picked walnut wedge: the oak part weighs its carved wood, the wedges their volume at walnut', () => {
    const f = flat([apron({ wedgeMaterial: 'walnut' })]);
    expect(weightOf(f).pounds).toBeCloseTo(lb(woodVolume(strip(plain)) - kerf, 44) + lb(kerf, 38), 12);
    const by = weightByMaterial(f);
    expect(by.get('walnut')).toBeCloseTo(lb(kerf, 38), 12);
    expect(by.get('oak')).toBeCloseTo(lb(woodVolume(strip(plain)) - kerf, 44), 12);
    expect((by.get('oak') ?? 0) + (by.get('walnut') ?? 0)).toBeCloseTo(weightOf(f).pounds, 12);
  });
  it('a wood equal to the part\'s, and no pick, weigh exactly as before (no second fill)', () => {
    expect(jointFills(flat([apron({ wedgeMaterial: 'oak' })])).get('a')).toEqual(jointFills(flat([apron()])).get('a'));
    expect(jointFills(flat([apron()])).get('a')).toHaveLength(1);
  });
  it('a wood with no density: partial (named), never a silent undercount; the part keeps its carved wood', () => {
    const f = flat([apron({ wedgeMaterial: 'm-s-bub1' })], { materials: [bubinga] });
    const w = weightOf(f);
    expect(w.unweighed).toEqual(['m-s-bub1']);
    expect(w.pounds).toBeCloseTo(lb(woodVolume(strip(plain)) - kerf, 44), 12);
  });
  it('two tenons, two woods: each tenon\'s own kerf volume at its own wood', () => {
    const two = createBoard({ id: 'a', name: 'Rail', material: 'oak', length: 20, width: 5, thickness: 1, rectTenons: [
      { ...TENON, id: 't1', end: 'min', wedgeMaterial: 'walnut' }, { ...TENON, id: 't2', wedges: 3, wedgeMaterial: 'cherry' },
    ] });
    const by = weightByMaterial(flat([two]));
    const only = (id: string) => woodVolume(unwedged(two, id)) - woodVolume(two);
    expect(only('t1')).toBeCloseTo(kerf, 9);
    expect(only('t2')).toBeCloseTo(kerf * 1.5, 9);
    expect(by.get('walnut')).toBeCloseTo(lb(only('t1'), 38), 12);
    expect(by.get('cherry')).toBeCloseTo(lb(only('t2'), 35), 12);
    expect(by.get('oak')).toBeCloseTo(lb(woodVolume(two), 44), 12);
  });
});
