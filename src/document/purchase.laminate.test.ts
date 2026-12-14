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

describe('face lamination by price, and beside strips (fu 559 with fu 558)', () => {
  it('a cheaper thickness wins: 2 × $8 at 3/4" beats $30 at 1-1/2"', () => {
    // A: 6 layers 4-1/8 × 31, three per board (93.25 ≤ 96), one shelf each → 2 A = $16 < 1 B = $30.
    const e = purchase([pine('Leg', 30, 4, 4)], piece(size('A', 0.75, 5.5, 96, 8), size('B', 1.5, 5.5, 96, 30))).entries[0]!;
    expect(e.cost).toBeCloseTo(16, 12);
    expect(e.notes[0]).toContain('laminate from 6 layers, 3/4" × 4-1/8" × 31"');
    expect(e.notes[1]).toBe('Leg: plane the 4-1/2" stack to 4"');
    expect(boards(e)).toEqual([['A', 2]]);
  });
  it('a tie keeps the default: 2 × $15 = $30', () => {
    const e = purchase([pine('Leg', 30, 4, 4)], piece(size('A', 0.75, 5.5, 96, 15), size('B', 1.5, 5.5, 96, 30))).entries[0]!;
    expect(e.notes[0]).toContain('laminate from 3 layers');
    expect(boards(e)).toEqual([['B', 1]]);
  });
  it('a glued and a laminated part keep their notes in parts order', () => {
    // Top 3/4 × 20 × 36 glues from 2 strips at W; Leg laminates from 3 at B. Unpriced.
    const W = size('W', 0.75, 11.25, 96, null);
    const e = purchase([pine('Top', 36, 20), pine('Leg', 30, 4, 4)], piece(W, size('B', 1.5, 5.5, 96, null))).entries[0]!;
    expect(e.notes.map((n) => n.split(' ')[0])).toEqual(['Top', 'Leg', 'Leg:']);
    expect(e.notes[0]).toContain('glue up from 2 strips');
    expect(e.notes[1]).toContain('laminate from 3 layers');
  });
  it('a glued and a laminated part that both switch by price keep their notes in order', () => {
    // Base: Top 2 strips on 1 W ($45) + Leg 3 layers on 1 B ($30) = $75. Top's turn: at 1-1/4" its 3 strips (6.79 wide) go two
    // to an M → 2 M ($20) + B = $50 < $75 (at 1-1/2", 4 strips + the layers take 3 B, $90). Leg's turn (base $50): at 1-1/4" its
    // 4 layers share M with the strips (2 strips; a strip + a layer, 37 + 1/8 + 31 = 68.125; 3 layers, 93.25) → 3 M = $30, beating
    // 3/4" (2 A = $16, $36). Top's notes grow to 2 (strips + planing), so a front-first splice would misplace Leg's.
    const stock = [size('W', 0.75, 11.25, 96, 45), size('A', 0.75, 5.5, 96, 8), size('M', 1.25, 7.25, 96, 10), size('B', 1.5, 5.5, 96, 30)];
    const e = purchase([pine('Top', 36, 20), pine('Leg', 30, 4, 4)], piece(...stock)).entries[0]!;
    expect(e.cost).toBeCloseTo(30, 12);
    expect(e.notes.map((n) => n.split(' ')[0])).toEqual(['Top', 'Top:', 'Leg', 'Leg:']);
    expect(e.notes[0]).toContain('glue up from 3 strips');
    expect(e.notes[2]).toContain('laminate from 4 layers, 1-1/4" × 4-1/8" × 31"');
    expect(e.notes[3]).toBe('Leg: plane the 5" stack to 4"');
    expect(boards(e)).toEqual([['M', 3]]);
  });
});

describe('a thickness that reads the same as the part counts as fitting (the user\'s ruling, fu 559 final review)', () => {
  it('a 1.5001" part (reads 1-1/2") comes from the 1-1/2" stock, not a lamination, with nothing to plane', () => {
    const e = purchase([pine('Leg', 30, 4, 1.5001)], piece(A, B)).entries[0]!;
    expect(e.notes).toEqual([]);
    expect(boards(e)).toEqual([['B', 1]]);
    expect(e.unplaceable).toBe(0);
  });
  it('at the 1/16" display boundary: 1.53" reads 1-1/2" and fits; 1.55" reads 1-9/16" and laminates', () => {
    expect(boards(purchase([pine('Leg', 30, 4, 1.53)], piece(A, B)).entries[0]!)).toEqual([['B', 1]]);
    expect(purchase([pine('Leg', 30, 4, 1.55)], piece(A, B)).entries[0]!.notes[0]).toContain('laminate from 3 layers, 3/4"');
  });
});
