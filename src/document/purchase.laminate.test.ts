import { describe, expect, it } from 'vitest';
import { createBoard, createDocument, buildCutList } from './document';
import type { Board, FlatDocument } from './types';
import { buildPurchase, defaultShop, type MaterialBuying, type ShopSettings, type StockBoard } from './purchase';

// fu 559 (spec docs/superpowers/specs/2026-12-14-sloyd-face-lamination-design.md): a part too thick for every listed thickness
// is laminated from equal layers of one thickness. Every expectation below is hand-derived.
const size = (id: string, thickness: number, width: number, length: number, price: number | null): StockBoard =>
  ({ id, thickness, width, length, price });
const shopWith = (over: Record<string, MaterialBuying>): ShopSettings => {
  const s = defaultShop();
  return { ...s, materials: { ...s.materials, ...over } };
};
const docOf = (boards: Board[]): FlatDocument => ({ ...createDocument('T'), stock: { ...createDocument('T').stock, kerf: 0.125 }, boards });
const purchaseOf = (doc: FlatDocument, shop: ShopSettings) => buildPurchase(doc, buildCutList(doc), shop);
const purchase = (boards: Board[], shop: ShopSettings) => purchaseOf(docOf(boards), shop);
const pine = (id: string, length: number, width: number, thickness = 0.75) =>
  createBoard({ id, name: id, material: 'pine', length, width, thickness });
const piece = (...stock: StockBoard[]) => shopWith({ pine: { mode: 'piece', stock } });
const boards = (e: { layouts: { key: string; nesting: { sheets: unknown[] } }[] }) => e.layouts.map((l) => [l.key, l.nesting.sheets.length]);

const A = size('A', 0.75, 5.5, 96, null);
const B = size('B', 1.5, 5.5, 96, null);
const C = size('C', 3.5, 5.5, 96, null);

describe('face lamination by default (fu 559)', () => {
  it('least to plane wins, a tie to fewer layers: 3 × 1-1/2" (4-1/2") over 6 × 3/4" (4-1/2") and 2 × 3-1/2" (7")', () => {
    const e = purchase([pine('Leg', 30, 4, 4)], piece(A, B, C)).entries[0]!;
    expect(e.notes).toEqual([
      'Leg (4" × 4" × 30"): laminate from 3 layers, 1-1/2" × 4-1/8" × 31" — no pine stock is 4" thick',
      'Leg: plane the 4-1/2" stack to 4"',
    ]);
    // 31 + 1/8 + 31 + 1/8 + 31 = 93.25 ≤ 96, one shelf (4-1/8 high on 5-1/2): one B.
    expect(boards(e)).toEqual([['B', 1]]);
    expect(e.unplaceable).toBe(0);
  });
  it('an exact stack prints no planing note: 3" from 2 × 1-1/2"', () => {
    const e = purchase([pine('Leg', 30, 4, 3)], piece(A, B)).entries[0]!;
    expect(e.notes).toEqual(['Leg (3" × 4" × 30"): laminate from 2 layers, 1-1/2" × 4-1/8" × 31" — no pine stock is 3" thick']);
  });
  it('refuses with its reason: too long, too wide, too many', () => {
    const one = (b: Board, ...s: StockBoard[]) => purchase([b], piece(...s)).entries[0]!;
    expect(one(pine('Leg', 100, 4, 4), A, B).notes).toEqual(['Leg (4" × 4" × 100") fits no pine stock — too thick, and too long to laminate (layers need 1" to trim)']);
    expect(one(pine('Leg', 30, 6, 4), A, B).notes).toEqual(['Leg (4" × 6" × 30") fits no pine stock — too thick, and too wide to laminate']);
    expect(one(pine('Leg', 30, 4, 20), A).notes).toEqual(['Leg (20" × 4" × 30") fits no pine stock — too thick, and it would take more than 24 layers to laminate']);
    for (const b of [one(pine('Leg', 100, 4, 4), A, B), one(pine('Leg', 30, 6, 4), A, B), one(pine('Leg', 30, 4, 20), A)]) expect(b.unplaceable).toBe(1);
  });
  it('a metric project: 38 mm from 2 × 3/4" (38.1 mm reads 38), no planing note', () => {
    const doc = { ...docOf([pine('Leg', 30, 4, 38 / 25.4)]), units: { display: 'metric-mm' as const, precision: 16 } };
    const e = purchaseOf(doc, piece(A)).entries[0]!;
    expect(e.notes).toHaveLength(1);
    expect(e.notes[0]).toMatch(/^Leg \(/);
    expect(e.notes[0]).toContain('laminate from 2 layers');
    // 38.2 mm: two 3/4" layers (38.1 mm) read 38 like the part, so two are thick enough at whole mm (in inches they fall short).
    const near = { ...docOf([pine('Leg', 30, 4, 38.2 / 25.4)]), units: { display: 'metric-mm' as const, precision: 16 } };
    const f = purchaseOf(near, piece(A)).entries[0]!;
    expect(f.notes).toHaveLength(1);
    expect(f.notes[0]).toContain('laminate from 2 layers');
  });
});
