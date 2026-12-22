import { describe, expect, it } from 'vitest';
import { CURRENT_VERSION, createBoard, createDocument, buildCutList, migrateDocument } from './document';
import type { Board, FlatDocument, SloydDocument } from './types';
import { buildPurchase, defaultShop, type MaterialBuying, type ShopSettings, type StockBoard } from './purchase';
import { pruneMaterials } from './materials';
import { browserPiecePlaceholder, pieceSizeKey, piecePriceOf, projectPriceOf, projectShop, sameSize, validatePrices } from './projectPrices';

// fu 1136 (a), piece prices spec. Never import a test file: helpers are local.
const narrow: StockBoard = { id: 'n', thickness: 0.75, width: 4, length: 96, price: 20 };
const wide: StockBoard = { id: 'w', thickness: 0.75, width: 8, length: 96, price: 30 };
const piece = (stock: StockBoard[] = [narrow, wide]): MaterialBuying => ({ mode: 'piece', stock });
const shop = (b: MaterialBuying = piece()): ShopSettings => {
  const s = defaultShop();
  return { ...s, materials: { ...s.materials, walnut: b, plywood: { mode: 'sheet', pricePerSheet: 50 } } };
};
const part = (id: string, width: number, length = 48) => createBoard({ id, name: `P${id}`, material: 'walnut', length, width, thickness: 0.75 });
const docOf = (boards: Board[], prices: SloydDocument['prices'] = []): FlatDocument => ({ ...createDocument('T'), boards, prices });
const buy = (d: FlatDocument, s = shop()) => buildPurchase(d, buildCutList(d), s);
const at = (b: StockBoard) => ({ thickness: b.thickness, width: b.width, length: b.length });

describe('P2: a sized price is the price per board of every stock size that reads the same', () => {
  it('reads the same at 1/64": an ulp off and a metric-typed 19.05 mm match; 1/64" off does not', () => {
    expect(sameSize(at(wide), { thickness: 0.75 + 1e-12, width: 8, length: 96 })).toBe(true);
    expect(sameSize(at(wide), { thickness: 19.05 / 25.4, width: 203.2 / 25.4, length: 2438.4 / 25.4 })).toBe(true);
    expect(sameSize(at(wide), { thickness: 0.75 + 1 / 64, width: 8, length: 96 })).toBe(false);
    expect(sameSize(at(wide), { thickness: 0.75, width: 8 + 1 / 64, length: 96 })).toBe(false);
    expect(sameSize(at(wide), { thickness: 0.75, width: 8, length: 96 + 1 / 64 })).toBe(false);
    expect(pieceSizeKey(at(wide))).toBe('3/4" × 8" × 96"');
  });
  it('the price replaces the browser\'s in the line and the cost', () => {
    const d = docOf([part('a', 6)], [{ material: 'walnut', size: at(wide), price: 25 }]);
    const e = buy(d).entries[0]!;
    expect(e.cost).toBe(25);
    expect(e.lines[0]).toMatch(/· \$25\.00$/);
  });
  it('every stock size of that size takes it (a shop may list a size twice)', () => {
    const twin = { ...wide, id: 'w2', price: 40 };
    const s = projectShop(shop(piece([narrow, wide, twin])), [{ material: 'walnut', size: at(wide), price: 25 }], () => piece());
    expect((s.materials.walnut as { stock: StockBoard[] }).stock.map((x) => x.price)).toEqual([20, 25, 25]);
  });
  it('it changes WHICH boards are bought, not only the total (the price-plan search reads it)', () => {
    // Two 3-1/2" parts: at the browser's prices one 8" board holds both for $30, under two 4" boards' $40. At this project's
    // $50 for the 8", two 4" boards win.
    const d = [part('a', 3.5), part('b', 3.5)];
    const browser = buy(docOf(d)).entries[0]!;
    const project = buy(docOf(d, [{ material: 'walnut', size: at(wide), price: 50 }])).entries[0]!;
    expect(browser.lines[0]).toMatch(/^Buy 1 × 3\/4" × 8" × \S+ · \$30\.00$/);
    expect(project.lines[0]).toMatch(/^Buy 2 × 3\/4" × 4" × \S+ · \$40\.00$/);
    expect(project.cost).toBe(40);
  });
  it('a size the browser leaves unpriced: the project price prices it, and the whole purchase is priced', () => {
    const s = shop(piece([{ ...narrow, price: null }, wide]));
    const d = [part('a', 3.5)];
    expect(buy(docOf(d), s).entries[0]!.notes.some((n) => /no price set/.test(n))).toBe(true);
    const p = buy(docOf(d, [{ material: 'walnut', size: at(narrow), price: 5 }]), s).entries[0]!;
    expect(p.cost).toBe(5);
    expect(p.notes.some((n) => /no price set/.test(n))).toBe(false);
  });
  it('some sizes priced by the project and some not: the unpriced one stays the browser\'s', () => {
    const s = shop(piece([narrow, { ...wide, price: null }]));
    const d = [part('a', 6)];
    expect(buy(docOf(d, [{ material: 'walnut', size: at(narrow), price: 5 }]), s).entries[0]!.cost).toBeNull();
  });
  it('a sized price on a material bought by the board foot is not used (and an unsized one on a piece-bought one, fu 265 D2)', () => {
    const bf: MaterialBuying = { mode: 'board-foot', pricePerBoardFoot: 10, wasteFactor: 1.3, rough: false };
    const d = [part('a', 6)];
    expect(buy(docOf(d, [{ material: 'walnut', size: at(wide), price: 1 }]), shop(bf)).entries[0]!.lines).toEqual(buy(docOf(d), shop(bf)).entries[0]!.lines);
  });
  it('the unsized price and a sized one are read apart', () => {
    const prices = [{ material: 'walnut', price: 12 }, { material: 'walnut', size: at(wide), price: 25 }];
    expect(projectPriceOf(prices, 'walnut')).toBe(12);
    expect(piecePriceOf(prices, 'walnut', at(wide))).toBe(25);
    expect(piecePriceOf(prices, 'walnut', at(narrow))).toBeUndefined();
    expect(projectPriceOf([{ material: 'walnut', size: at(wide), price: 25 }], 'walnut')).toBeUndefined();
  });
});

describe('P6: the notes', () => {
  it('a size the purchase buys: which price it used, first among the notes', () => {
    const e = buy(docOf([part('a', 6)], [{ material: 'walnut', size: at(wide), price: 25 }])).entries[0]!;
    expect(e.notes[0]).toMatch(/^Priced at this project's \$25\.00 per 3\/4" × 8" × \S+ board \(this browser: \$30\.00\)\.$/);
  });
  it('a stocked size the purchase does not buy: no note', () => {
    expect(buy(docOf([part('a', 6)], [{ material: 'walnut', size: at(narrow), price: 25 }])).entries[0]!.notes).toEqual([]);
  });
  it('a size this browser does not stock: not used, and why', () => {
    const e = buy(docOf([part('a', 6)], [{ material: 'walnut', size: { thickness: 0.75, width: 10, length: 96 }, price: 25 }])).entries[0]!;
    expect(e.notes[0]).toMatch(/^This project's price per 3\/4" × 10" × \S+ board is not used: this browser has no such size of Walnut\.$/);
  });
  it('a material bought by the board foot: one note for all its sized prices', () => {
    const bf: MaterialBuying = { mode: 'board-foot', pricePerBoardFoot: 10, wasteFactor: 1.3, rough: false };
    const e = buy(docOf([part('a', 6)], [{ material: 'walnut', size: at(wide), price: 1 }, { material: 'walnut', size: at(narrow), price: 1 }]), shop(bf)).entries[0]!;
    expect(e.notes.filter((n) => /per board/.test(n))).toEqual(["This project's prices per board are not used: this browser buys Walnut by the board foot."]);
  });
  it('the placeholder: the browser\'s price, No price, or Not used', () => {
    expect(browserPiecePlaceholder(at(wide), piece())).toBe('30');
    expect(browserPiecePlaceholder(at(wide), piece([{ ...wide, price: null }]))).toBe('No price');
    expect(browserPiecePlaceholder({ thickness: 1, width: 8, length: 96 }, piece())).toBe('Not used');
    expect(browserPiecePlaceholder(at(wide), { mode: 'board-foot', pricePerBoardFoot: 1, wasteFactor: 1.3 })).toBe('Not used');
  });
});

describe('P3: schema 81 and the loader', () => {
  const load = (prices: unknown) =>
    migrateDocument(JSON.parse(JSON.stringify({ ...createDocument('T'), boards: [part('a', 6)], prices }))).prices;
  it('this build writes 81', () => {
    expect(CURRENT_VERSION).toBe(91);
  });
  it('keeps a sized entry beside the unsized one, in order', () => {
    const prices = [{ material: 'walnut', size: at(wide), price: 25 }, { material: 'walnut', price: 12 }, { material: 'walnut', size: at(narrow), price: 9 }];
    expect(load(prices)).toEqual(prices);
  });
  it('drops a malformed size, a sized entry on a sheet good, and a later duplicate of a material and size (as the table reads it)', () => {
    expect(load([{ material: 'walnut', size: { thickness: 0, width: 8, length: 96 }, price: 1 }])).toEqual([]);
    expect(load([{ material: 'walnut', size: { thickness: 0.75, width: 8 }, price: 1 }])).toEqual([]);
    expect(load([{ material: 'walnut', size: [0.75, 8, 96], price: 1 }])).toEqual([]);
    expect(load([{ material: 'walnut', size: null, price: 1 }])).toEqual([]);
    expect(load([{ material: 'plywood', size: at(wide), price: 1 }])).toEqual([]);
    expect(load([{ material: 'walnut', size: at(wide), price: 1 }, { material: 'walnut', size: { ...at(wide), thickness: 0.75 + 1e-12 }, price: 2 }]))
      .toEqual([{ material: 'walnut', size: at(wide), price: 1 }]);
  });
  it('a size\'s extra keys are not kept', () => {
    expect(validatePrices([{ material: 'walnut', size: { ...at(wide), id: 'w' }, price: 1 }], new Set(['walnut']))).toEqual([{ material: 'walnut', size: at(wide), price: 1 }]);
  });
  it('this build refuses 82 (an 80 build refuses 81 by the same gate)', () => {
    expect(() => migrateDocument({ ...createDocument('T'), version: 92 })).toThrow();
  });
  it('a custom material\'s sized prices are pruned with it (D5)', () => {
    const doc = { ...createDocument('T'), boards: [], materials: [{ id: 'm-s-ash01', label: 'Ash', color: '#ccbb99', kind: 'solid' as const }],
      prices: [{ material: 'm-s-ash01', size: at(wide), price: 3 }, { material: 'walnut', size: at(wide), price: 4 }] };
    expect(pruneMaterials(doc).prices).toEqual([{ material: 'walnut', size: at(wide), price: 4 }]);
  });
});
