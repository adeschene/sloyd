import { describe, expect, it } from 'vitest';
import { CURRENT_VERSION, createBoard, createDocument, buildCutList, migrateDocument } from './document';
import type { Board, CustomMaterial, FlatDocument, SloydDocument } from './types';
import { buildPurchase, defaultShop, type MaterialBuying, type ShopSettings } from './purchase';
import { pruneMaterials } from './materials';
import { projectPriceNote, projectShop, validatePrices } from './projectPrices';

// fu 265, project prices spec. Never import a test file: helpers are local.
const W: MaterialBuying = { mode: 'board-foot', pricePerBoardFoot: 10, wasteFactor: 1.3, rough: false };
const shop = (over: Record<string, MaterialBuying> = {}): ShopSettings => {
  const s = defaultShop();
  return { ...s, materials: { ...s.materials, walnut: W, plywood: { mode: 'sheet', pricePerSheet: 50 }, ...over } };
};
const walnut = createBoard({ id: 'a', name: 'Top', material: 'walnut', length: 48, width: 6, thickness: 0.75 });
const ply = createBoard({ id: 'p', name: 'Back', material: 'plywood', length: 30, width: 12, thickness: 0.75 });
const docOf = (boards: Board[], prices: SloydDocument['prices'] = []): FlatDocument => ({ ...createDocument('T'), boards, prices });
const buy = (d: FlatDocument, s = shop()) => buildPurchase(d, buildCutList(d), s);
const custom: CustomMaterial = { id: 'm-s-ash01', label: 'Ash', color: '#ccbb99', kind: 'solid' };

describe('D2: Buying prices a material at the project price, everywhere it reads a price', () => {
  it('board foot: every line and the entry cost scale by the price, the total follows', () => {
    const at10 = buy(docOf([walnut]));
    const at14 = buy(docOf([walnut], [{ material: 'walnut', price: 14 }]));
    expect(at14.entries[0]!.cost).toBeCloseTo(at10.entries[0]!.cost! * 1.4, 9);
    expect(at14.total).toBeCloseTo(at10.total * 1.4, 9);
    expect(at14.entries[0]!.lines[0]).toBe(at10.entries[0]!.lines[0]!.replace(/\$[\d.,]+$/, '$' + (at10.entries[0]!.cost! * 1.4).toFixed(2)));
  });
  it('sheet: per sheet', () => {
    const p = buy(docOf([ply], [{ material: 'plywood', price: 80 }]));
    expect(p.entries[0]!.lines[0]).toMatch(/buy 1 sheet · \$80\.00$/);
  });
  it('a price where the browser has none prices the material (the total is no longer partial)', () => {
    const none = shop({ walnut: { ...W, pricePerBoardFoot: null } });
    expect(buy(docOf([walnut]), none).entries[0]!.cost).toBeNull();
    expect(buy(docOf([walnut], [{ material: 'walnut', price: 12 }]), none).entries[0]!.cost).toBeGreaterThan(0);
  });
  it('a solid the browser buys by the piece keeps the piece prices; the project price is not used, and the entry says so', () => {
    const piece = shop({ walnut: { mode: 'piece', stock: [{ id: 's0', thickness: 0.75, width: 8, length: 96, price: 30 }] } });
    const plain = buy(docOf([walnut]), piece);
    const priced = buy(docOf([walnut], [{ material: 'walnut', price: 99 }]), piece);
    expect(priced.entries[0]!.lines).toEqual(plain.entries[0]!.lines);
    expect(priced.entries[0]!.notes[0]).toBe("This project's price per bd ft is not used: this browser buys Walnut by the piece.");
  });
  it('D6: the note names both prices, first among the notes; none without a project price', () => {
    expect(buy(docOf([walnut], [{ material: 'walnut', price: 14 }])).entries[0]!.notes[0]).toBe("Priced at this project's $14.00 per bd ft (this browser: $10.00).");
    expect(buy(docOf([ply], [{ material: 'plywood', price: 80 }]), shop({ plywood: { mode: 'sheet', pricePerSheet: null } })).entries[0]!.notes[0])
      .toBe("Priced at this project's $80.00 per sheet (this browser: no price).");
    expect(buy(docOf([walnut])).entries[0]!.notes).toEqual([]);
  });
  it('the currency labels the note (a relabel, D7)', () => {
    expect(buy(docOf([walnut], [{ material: 'walnut', price: 14 }]), { ...shop(), currency: 'GBP' }).entries[0]!.notes[0]).toBe("Priced at this project's £14.00 per bd ft (this browser: £10.00).");
  });
  it('no prices: the SAME shop object (nothing derived)', () => {
    const s = shop();
    expect(projectShop(s, [], () => W)).toBe(s);
    expect(projectPriceNote('walnut', 'Walnut', undefined, W, 'USD')).toBeNull();
  });
});

describe('D8: schema 79 and the loader', () => {
  const load = (prices: unknown, materials: CustomMaterial[] = [], boards: Board[] = [walnut]) =>
    migrateDocument(JSON.parse(JSON.stringify({ ...createDocument('T'), boards, materials, prices }))).prices;
  it('this build writes 79; createDocument holds none', () => {
    expect(CURRENT_VERSION).toBe(81);
    expect(createDocument('T').prices).toEqual([]);
  });
  it('keeps well-formed entries in order; drops malformed ones, unknown materials and later duplicates; a non-array is []', () => {
    expect(load([{ material: 'walnut', price: 14 }, { material: 'oak', price: 0 }])).toEqual([{ material: 'walnut', price: 14 }, { material: 'oak', price: 0 }]);
    expect(load([{ material: 'walnut', price: -1 }, { material: 'walnut', price: '3' }, { material: 'walnut' }, null, 7, { material: 'teak', price: 3 }, { material: 'm-s-zzzz9', price: 3 }])).toEqual([]);
    expect(load([{ material: 'walnut', price: 14 }, { material: 'walnut', price: 9 }])).toEqual([{ material: 'walnut', price: 14 }]);
    expect(load({ walnut: 14 })).toEqual([]);
    expect(load(undefined)).toEqual([]);
    expect(load([{ material: 'walnut', price: 14, extra: 1 }])).toEqual([{ material: 'walnut', price: 14 }]);
  });
  it('a custom material the file carries and uses keeps its price; one it carries but no part uses is pruned with it (D5)', () => {
    const ash = createBoard({ id: 'c', name: 'Leg', material: custom.id, length: 10, width: 2, thickness: 2 });
    expect(load([{ material: custom.id, price: 7 }], [custom], [walnut, ash])).toEqual([{ material: custom.id, price: 7 }]);
    expect(load([{ material: custom.id, price: 7 }], [custom], [walnut])).toEqual([]);
  });
  it('a built-in material no part uses keeps its price (D5)', () => {
    expect(load([{ material: 'cherry', price: 9 }])).toEqual([{ material: 'cherry', price: 9 }]);
  });
  it('validatePrices: a well-formed entry against the known set only', () => {
    expect(validatePrices([{ material: 'x', price: 1 }], new Set(['x']))).toEqual([{ material: 'x', price: 1 }]);
    expect(validatePrices([{ material: 'x', price: Infinity }], new Set(['x']))).toEqual([]);
  });
  it('D9: export then import (the JSON as is, then the loader) keeps the prices exactly', () => {
    const doc = { ...createDocument('T'), boards: [walnut, ply], prices: [{ material: 'plywood', price: 80 }, { material: 'walnut', price: 14.5 }] };
    const back = migrateDocument(JSON.parse(JSON.stringify(doc, null, 2)));
    expect(back.prices).toEqual(doc.prices);
  });
});

describe('D5: pruneMaterials', () => {
  it('drops a dropped custom material\'s price, keeps a built-in\'s; the SAME object when nothing is dropped', () => {
    const base = { ...createDocument('T'), boards: [walnut], materials: [custom], prices: [{ material: custom.id, price: 7 }, { material: 'oak', price: 3 }] };
    expect(pruneMaterials(base).prices).toEqual([{ material: 'oak', price: 3 }]);
    const used = { ...base, boards: [walnut, createBoard({ id: 'c', name: 'Leg', material: custom.id, length: 10, width: 2, thickness: 2 })] };
    expect(pruneMaterials(used)).toBe(used);
  });
});
