import { describe, expect, it } from 'vitest';
import { createBoard, createDocument, migrateDocument, CURRENT_VERSION } from './document';
import { isGlass, isSheetGood, materialKind, type Board, type SloydDocument } from './types';
import { builtInCatalog, catalogOf, hasGlass, woodIds } from './materials';
import { buildCutList } from './cutlist';
import { buildPurchase, defaultBuying, defaultShop, validateShop, type ShopSettings } from './purchase';
import { browserPricePlaceholder, projectPriceLabel } from './projectPrices';
import { flatDocument } from './tree';
import { weightOf } from './weight';
import { findSites } from '../generate/joints/sites';
import { designSchema } from './generated';

/** Glass (fu 1232 (b)); docs/superpowers/specs/2026-12-22-sloyd-glass-design.md. */
const pane = (o: Partial<Board> = {}) => createBoard({ id: 'p', name: 'Pane', material: 'glass', length: 24, width: 12, thickness: 0.125, posture: 'upright', position: [0, 0, 0], ...o });
const docOf = (boards: Board[], o: Partial<SloydDocument> = {}): SloydDocument => ({ ...createDocument('d'), boards, ...o });
const shopAt = (price: number | null): ShopSettings => { const s = defaultShop(); return { ...s, materials: { ...s.materials, glass: { mode: 'area', pricePerSquareFoot: price } } }; };
const buy = (doc: SloydDocument, shop: ShopSettings, bought?: Map<string, number>) => { const f = flatDocument(doc); return buildPurchase(f, buildCutList(f), shop, [], bought); };

describe('the material (G1, G2)', () => {
  it('is a plain sheet in kind, with no sheet of its own, and nothing else is glass', () => {
    expect([isGlass('glass'), materialKind('glass'), isSheetGood('glass')]).toEqual([true, 'sheet-plain', true]);
    expect(builtInCatalog().get('glass')!.sheet).toBeUndefined();
    expect(builtInCatalog().ids.filter(isGlass)).toEqual(['glass']);
    expect(woodIds(builtInCatalog())).toEqual(builtInCatalog().ids.filter((m) => m !== 'glass'));
  });
  it('a pane loads as glass, and its file is written at 93', () => {
    const d = migrateDocument(JSON.parse(JSON.stringify(docOf([pane()]))));
    expect([d.version, CURRENT_VERSION, (d.boards[0] as Board).material]).toEqual([93, 93, 'glass']);
  });
  it('grain through the thickness is not kept, as on any sheet', () => {
    expect((migrateDocument(JSON.parse(JSON.stringify(docOf([pane({ grain: 'thickness' })])))).boards[0] as Board).grain).toBe('length');
  });
  it('weighs 1.625 lb a square foot at 1/8"', () => {
    expect(weightOf(flatDocument(docOf([pane()]))).pounds).toBeCloseTo(2 * 1.625, 9);
  });
  it('a project with its own material called Glass still opens, both kept', () => {
    const own = { id: 'm-p-mine1', label: 'Glass', color: '#ffffff', kind: 'sheet-plain' as const, sheet: { length: 48, width: 36 } };
    const d = migrateDocument(JSON.parse(JSON.stringify(docOf([pane({ material: own.id }), pane({ id: 'q' })], { materials: [own] }))));
    expect(d.boards.map((b) => (b as Board).material)).toEqual([own.id, 'glass']);
    expect(catalogOf(d).get(own.id)!.sheet).toEqual({ length: 48, width: 36, rotate: 'free' });
  });
});

describe('buying (G3)', () => {
  it('by the square foot, cut to size, a line a thickness, with nothing nested', () => {
    const bought = new Map<string, number>();
    const doc = docOf([pane(), pane({ id: 'q', position: [20, 0, 0] }), pane({ id: 'r', thickness: 0.25, position: [40, 0, 0] })]);
    const e = buy(doc, shopAt(12), bought).entries[0]!;
    expect(e.lines).toEqual(['Glass — 1/4": 1 piece cut to size, 2.00 sq ft · $24.00', 'Glass — 1/8": 2 pieces cut to size, 4.00 sq ft · $48.00']);
    expect([e.mode, e.cost, e.layouts, e.notes, e.unplaceable]).toEqual(['area', 72, [], [], 0]);
    expect(bought.get('glass')).toBeCloseTo(288 * (0.25 + 0.125 * 2), 9);
    expect(buildCutList(flatDocument(doc)).groups.map((g) => [g.stock, g.nesting])).toEqual([['2.00 sq ft', undefined], ['4.00 sq ft', undefined]]);
  });
  it('no price: says so, and the total counts it unpriced', () => {
    const p = buy(docOf([pane()]), shopAt(null));
    expect([p.entries[0]!.lines, p.entries[0]!.cost]).toEqual([['Glass — 1/8": 1 piece cut to size, 2.00 sq ft · no price'], null]);
    expect(p.totalLabel).toContain('Estimated materials: —');
  });
  it('a project price is per square foot and wins', () => {
    const p = buy(docOf([pane()], { prices: [{ material: 'glass', price: 5 }] }), shopAt(12)).entries[0]!;
    expect([p.cost, p.notes]).toEqual([10, ["Priced at this project's $5.00 per sq ft (this browser: $12.00)."]]);
    expect([projectPriceLabel('glass', 'USD'), browserPricePlaceholder('glass', { mode: 'area', pricePerSquareFoot: 12 })]).toEqual(["This project's price per sq ft ($)", '12']);
  });
  it("the shop's entry: kept when well formed, its default when not, and a shop saved before glass is whole", () => {
    expect(defaultBuying('glass')).toEqual({ mode: 'area', pricePerSquareFoot: null });
    expect(validateShop(JSON.parse(JSON.stringify(shopAt(12))))).toMatchObject({ ok: true, settings: { materials: { glass: { mode: 'area', pricePerSquareFoot: 12 } } } });
    const at = (glass: unknown) => { const s = JSON.parse(JSON.stringify(defaultShop())); if (glass === undefined) delete s.materials.glass; else s.materials.glass = glass; const v = validateShop(s); return [v.ok, v.settings.materials.glass]; };
    expect(at(undefined)).toEqual([true, { mode: 'area', pricePerSquareFoot: null }]);
    expect(at({ mode: 'sheet', pricePerSheet: 9 })).toEqual([false, { mode: 'area', pricePerSquareFoot: null }]);
    expect(at({ mode: 'area', pricePerSquareFoot: -1 })).toEqual([false, { mode: 'area', pricePerSquareFoot: null }]);
  });
});

describe('Claude and joinery (G6, G7)', () => {
  const enumOf = (d: SloydDocument) => (designSchema(catalogOf(d), d.bandTypes, hasGlass(d)) as { $defs: { part: { properties: { material: { enum: string[] } } } } }).$defs.part.properties.material.enum;
  it('Refine is offered glass only for a project with a glass part', () => {
    expect(enumOf(docOf([pane()]))).toContain('glass');
    expect(enumOf(docOf([pane({ material: 'pine' })]))).not.toContain('glass');
    expect(enumOf({ ...docOf([]), definitions: [{ id: 'D', name: 'D', boards: [pane()] }] } as unknown as SloydDocument)).toContain('glass');
  });
  it('no joint site to a glass shelf, where a wooden one has one at each end', () => {
    const side = (id: string, x: number) => createBoard({ id, name: id, length: 24, width: 10, thickness: 0.75, posture: 'upright', rotation: 90, position: [x, 0, 0] });
    const shelf = (material: string) => createBoard({ id: 's', name: 's', material, length: 30, width: 10, thickness: 0.75, position: [0.75, 10, 0] });
    const at = (material: string) => findSites(flatDocument(docOf([side('l', 0), side('r', 30.75), shelf(material)]))).length;
    const first = (material: string) => findSites(flatDocument(docOf([shelf(material), side('l', 0), side('r', 30.75)]))).length;
    expect([at('pine'), at('glass'), first('pine'), first('glass')]).toEqual([2, 0, 2, 0]);
  });
});
