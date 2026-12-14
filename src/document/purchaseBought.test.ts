import { describe, expect, it } from 'vitest';
import { buildCutList, createBoard, createDocument, flatDocument } from './document';
import { buildPurchase, defaultShop, type ShopSettings } from './purchase';
import { stockWeight, stockWeights } from './weight';
import { catalogOf } from './materials';
import type { Board, FlatDocument, SloydDocument } from './types';
import { FRAME, frameParts } from './splineFixtures';
import { applySplines, splinePlan } from './splines';

// fu 995: the stock Buying's lines buy, by hand. Each expected volume is derived here from the sizes, never read off the code.
const flat = (boards: Board[]): FlatDocument => flatDocument({ ...createDocument('B'), boards });
// fu 271: finished-thickness pricing, as this test was written (the default shop buys board-foot materials rough).
const unrough = (s: ShopSettings = defaultShop()): ShopSettings => ({ ...s, materials: Object.fromEntries(Object.entries(s.materials).map(([k, v]) => [k, v.mode === 'board-foot' ? { ...v, rough: false as const } : v])) });
const bought = (f: FlatDocument, shop: ShopSettings = unrough()) => {
  const m = new Map<string, number>();
  const p = buildPurchase(f, buildCutList(f), shop, [], m);
  return { m, p };
};
const piece = (thickness: number, width: number, length: number, id = 's1') => ({ id, thickness, width, length, price: null });

describe('the stock bought (fu 995)', () => {
  it('board feet: net × the waste factor (1.3)', () => {
    const f = flat([createBoard({ name: 'Top', material: 'oak', length: 24, width: 12, thickness: 1 })]);
    const { m, p } = bought(f);
    expect(p.entries[0]!.mode).toBe('board-foot');
    expect(m.get('oak')).toBeCloseTo(24 * 12 * 1 * 1.3, 9);
  });

  it('a different waste factor buys proportionally', () => {
    const f = flat([createBoard({ name: 'Top', material: 'oak', length: 24, width: 12, thickness: 1 })]);
    const shop = defaultShop();
    shop.materials.oak = { mode: 'board-foot', pricePerBoardFoot: null, wasteFactor: 2, rough: false };
    expect(bought(f, shop).m.get('oak')).toBeCloseTo(24 * 12 * 2, 9);
  });

  it('sheets: one 4×8 sheet of 3/4" for a small panel, two for two panels that cannot share one', () => {
    const one = flat([createBoard({ name: 'Panel', material: 'plywood', length: 20, width: 10, thickness: 0.75 })]);
    expect(bought(one).m.get('plywood')).toBeCloseTo(96 * 48 * 0.75, 9);
    const two = flat([createBoard({ id: 'a', name: 'A', material: 'plywood', length: 90, width: 40, thickness: 0.75 }),
      createBoard({ id: 'b', name: 'B', material: 'plywood', length: 90, width: 40, thickness: 0.75, position: [0, 1, 0] })]);
    expect(bought(two).m.get('plywood')).toBeCloseTo(2 * 96 * 48 * 0.75, 9);
  });

  it('sheets of two thicknesses: each line at its own thickness', () => {
    const f = flat([createBoard({ id: 'a', name: 'A', material: 'plywood', length: 20, width: 10, thickness: 0.75 }),
      createBoard({ id: 'b', name: 'B', material: 'plywood', length: 20, width: 10, thickness: 0.5, position: [0, 1, 0] })]);
    expect(bought(f).m.get('plywood')).toBeCloseTo(96 * 48 * (0.75 + 0.5), 9);
  });

  it('by the piece: each board bought at its actual size; two 40" parts share one 8′ board, three need two', () => {
    const shop = defaultShop();
    shop.materials.oak = { mode: 'piece', stock: [piece(0.75, 5.5, 96)] };
    const part = (i: number) => createBoard({ id: `p${i}`, name: `P${i}`, material: 'oak', length: 40, width: 5, thickness: 0.75, position: [0, i, 0] });
    expect(bought(flat([part(0), part(1)]), shop).m.get('oak')).toBeCloseTo(0.75 * 5.5 * 96, 9);
    expect(bought(flat([part(0), part(1), part(2)]), shop).m.get('oak')).toBeCloseTo(2 * 0.75 * 5.5 * 96, 9);
  });

  it('by the piece: a part that fits no stock is not bought, and the entry counts it unplaceable', () => {
    const shop = defaultShop();
    shop.materials.oak = { mode: 'piece', stock: [piece(0.75, 5.5, 96)] };
    const { m, p } = bought(flat([createBoard({ id: 'a', name: 'A', material: 'oak', length: 40, width: 5, thickness: 0.75 }),
      createBoard({ id: 'b', name: 'Long', material: 'oak', length: 120, width: 5.5, thickness: 0.75, position: [0, 1, 0] })]), shop);
    // Long is 5-1/2" wide so its scarf pieces (5-5/8") fit no size: still unplaced (fu 560).
    expect(m.get('oak')).toBeCloseTo(0.75 * 5.5 * 96, 9);
    expect(p.entries[0]!.unplaceable).toBe(1);
  });

  function splined(material: string): FlatDocument {
    const doc: SloydDocument = { ...createDocument('F'), boards: frameParts().map((b) => ({ ...b, material: 'maple' })) };
    const p = splinePlan(doc, FRAME, { count: 1, kerf: null, depth: null, stops: [null, null], through: false, material });
    if (typeof p === 'string') throw new Error(p);
    return flatDocument(applySplines(doc, p));
  }
  it('splines in walnut (board feet): the spline pieces × 1.3, and the maple frame unchanged', () => {
    const f = splined('walnut');
    const pieces = buildCutList(f).splines!.pieces;
    expect(pieces.length).toBeGreaterThan(0);
    const { m } = bought(f);
    expect(m.get('walnut')).toBeCloseTo(pieces.reduce((n, b) => n + b.length * b.width * b.thickness, 0) * 1.3, 9);
    expect(m.get('maple')).toBeCloseTo(bought(flatDocument({ ...createDocument('F'), boards: frameParts().map((b) => ({ ...b, material: 'maple' })) })).m.get('maple')!, 9);
  });
  it('splines in plywood (sheets): their own sheet at the spline thickness', () => {
    const f = splined('plywood');
    const pieces = buildCutList(f).splines!.pieces;
    const t = pieces[0]!.thickness;
    expect(pieces.every((b) => b.thickness === t)).toBe(true);
    const { m, p } = bought(f);
    expect(p.entries.find((e) => e.material === 'plywood')!.lines).toHaveLength(1);
    expect(m.get('plywood')).toBeCloseTo(96 * 48 * t, 9);
  });

  it('the purchase itself is unchanged by asking for the stock', () => {
    const f = flat([createBoard({ name: 'Top', material: 'oak', length: 24, width: 12, thickness: 1 })]);
    expect(bought(f).p).toEqual(buildPurchase(f, buildCutList(f), unrough()));
  });

  it('stockWeights (fu 996): the sum of the weighed materials; a material with no density named, in catalog order; nothing bought skipped', () => {
    const cat = catalogOf(flatDocument({ ...createDocument('X'), materials: [{ id: 'm-s-none0001', label: 'None', color: '#808080', kind: 'solid' }, { id: 'm-s-none0002', label: 'Unbought', color: '#808080', kind: 'solid' }] }));
    const s = stockWeights(new Map([['plywood', 1728], ['m-s-none0001', 100], ['oak', 1728], ['walnut', 0], ['m-s-none0002', 0]]), cat);
    expect(s.pounds).toBeCloseTo(36 + 44, 12);
    expect(s.unweighed).toEqual(['m-s-none0001']);
    expect(stockWeights(new Map(), cat)).toEqual({ pounds: 0, unweighed: [] });
  });

  it('stockWeight: the volume at the catalog density; null with none', () => {
    const f = flat([]);
    expect(stockWeight('oak', 1728, catalogOf(f))).toBe(44);
    expect(stockWeight('m-s-none0001', 1728, catalogOf(f))).toBeNull();
  });
});
