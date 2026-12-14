import { describe, expect, it } from 'vitest';
import { createBoard, createDocument, buildCutList } from './document';
import type { Board, FlatDocument } from './types';
import { buildPurchase, defaultShop, type MaterialBuying, type ShopSettings, type StockBoard } from './purchase';

// fu 561, 274 (spec docs/superpowers/specs/2026-12-14-sloyd-end-grain-design.md): an end-grain part is bought as one block crosscut
// from a board when one holds it, else by the two-glue-up method. Every expectation below is hand-derived.
const size = (id: string, thickness: number, width: number, length: number, price: number | null): StockBoard =>
  ({ id, thickness, width, length, price });
const shopWith = (over: Record<string, MaterialBuying>): ShopSettings => {
  const s = defaultShop();
  return { ...s, materials: { ...s.materials, ...over } };
};
const docOf = (boards: Board[]): FlatDocument => ({ ...createDocument('T'), stock: { ...createDocument('T').stock, kerf: 0.125 }, boards });
const purchaseOf = (doc: FlatDocument, shop: ShopSettings) => buildPurchase(doc, buildCutList(doc), shop);
const purchase = (boards: Board[], shop: ShopSettings) => purchaseOf(docOf(boards), shop);
const piece = (...stock: StockBoard[]) => shopWith({ pine: { mode: 'piece', stock } });
const boards = (e: { layouts: { key: string; nesting: { sheets: unknown[] } }[] }) => e.layouts.map((l) => [l.key, l.nesting.sheets.length]);

const endGrain = (name: string, T: number, width: number, length: number) =>
  createBoard({ id: name, name, material: 'pine', length, width, thickness: T, grain: 'thickness' });
const A = size('A', 0.75, 11.25, 96, null);
const B = size('B', 1.5, 11.25, 96, null);
const Q = size('Q', 3.5, 3.5, 96, null);

describe('end-grain parts by the piece (fu 561, 274)', () => {
  it('a block one board holds: a 3" × 3" × 5" mallet head from a 4x4, planed', () => {
    const e = purchase([endGrain('Mallet head', 5, 3, 3)], piece(A, B, Q)).entries[0]!;
    expect(e.notes).toEqual(['Mallet head (5" × 3" × 3"): end grain — cut one block 3" × 3" × 5-1/4" across a board, grain up', 'Mallet head block: plane 3-1/2" stock to 3"']);
    expect(boards(e)).toEqual([['Q', 1]]);
    expect(e.unplaceable).toBe(0);
  });
  it('a cutting board: a 1-1/2" panel (thickest ≤ 1-3/4"), 9 strips, the panel itself glued from 2 strips', () => {
    // N = ⌈12.125 / 1.5⌉ = 9; panel 16-1/8 wide, 9 × 1.75 + 8 × 1/8 + 1 = 17.75 long; too wide for B → 2 strips 8-3/16 × 18-3/4, one B.
    const e = purchase([endGrain('Board', 1.5, 16, 12)], piece(A, B, Q)).entries[0]!;
    expect(e.notes).toEqual([
      'Board (1-1/2" × 16" × 12"): end grain — glue a long-grain panel 1-1/2" × 16-1/8" × 17-3/4", crosscut 9 strips 1-3/4" wide, turn them end grain up and glue them side by side',
      'Board panel (1-1/2" × 16-1/8" × 17-3/4"): glue up from 2 strips, 1-1/2" × 8-3/16" × 18-3/4" — no pine stock is 16-1/8" wide',
    ]);
    expect(boards(e)).toEqual([['B', 1]]);
    expect(e.unplaceable).toBe(0);
  });
  it('a whole number of strips is not rounded up: 12" exactly is 8 strips of 1-1/2"', () => {
    // S + 1/8 = 11.875 + 0.125 = 12 = 8 × 1.5.
    const e = purchase([endGrain('Even', 1.5, 16, 11.875)], piece(A, B, Q)).entries[0]!;
    expect(e.notes[0]).toContain('crosscut 8 strips 1-3/4" wide');
  });
  it('no thickness ≤ a strip\'s width: the thinnest; a panel one board holds is not glued', () => {
    // Tile 1/4 × 6 × 6: strip 1/2"; thinnest 3/4": N = ⌈6.125 / 0.75⌉ = 9; 9 × 0.5 + 8 × 1/8 + 1 = 6.5 long, 6-1/8 wide: one A.
    const e = purchase([endGrain('Tile', 0.25, 6, 6)], piece(A, B)).entries[0]!;
    expect(e.notes).toEqual(['Tile (1/4" × 6" × 6"): end grain — glue a long-grain panel 3/4" × 6-1/8" × 6-1/2", crosscut 9 strips 1/2" wide, turn them end grain up and glue them side by side']);
    expect(boards(e)).toEqual([['A', 1]]);
  });
  it('a panel too long for the stock splits into equal panels: 3 of 3 strips on 10" boards', () => {
    // B10 = 1-1/2 × 11-1/4 × 10. K=1: strips 18.75 > 10. K=2 (5 each): 5 × 1.75 + 4/8 + 1 = 10.25, strips 11.25 > 10. K=3 (3 each): 6.5, strips 7.5 ≤ 10.
    const e = purchase([endGrain('Board', 1.5, 16, 12)], piece(size('B', 1.5, 11.25, 10, null))).entries[0]!;
    expect(e.notes[0]).toBe('Board (1-1/2" × 16" × 12"): end grain — glue 3 long-grain panels 1-1/2" × 16-1/8" × 6-1/2", crosscut 9 strips 1-3/4" wide, turn them end grain up and glue them side by side');
    expect(e.notes.slice(1).map((n) => n.split(' (')[0])).toEqual(['Board panel 1 of 3', 'Board panel 2 of 3', 'Board panel 3 of 3']);
    expect(e.unplaceable).toBe(0);
  });
  it('a panel too short for the wide-enough stock is split, not glued from narrower stock and then scarfed (final review)', () => {
    // Board 1-1/2 × 10 × 8: N = ⌈8.125 / 1.5⌉ = 6, strip 1-3/4, panel 10-1/8 wide. S1 = 1-1/2 × 11-1/4 × 10 holds the width; S2 =
    // 1-1/2 × 5-1/2 × 96 does not. K=1: 6 × 1.75 + 5/8 + 1 = 12-1/8 > 10 on S1 — `too long`, not `too wide`, so the strip glue-up on
    // S2 must not count (place would scarf it and refuse). K=2 (3 each): 3 × 1.75 + 2/8 + 1 = 6-1/2 on S1.
    const e = purchase([endGrain('Board', 1.5, 10, 8)], piece(size('S1', 1.5, 11.25, 10, null), size('S2', 1.5, 5.5, 96, null))).entries[0]!;
    expect(e.notes[0]).toBe('Board (1-1/2" × 10" × 8"): end grain — glue 2 long-grain panels 1-1/2" × 10-1/8" × 6-1/2", crosscut 6 strips 1-3/4" wide, turn them end grain up and glue them side by side');
    expect(e.unplaceable).toBe(0);
  });
  it('refuses when no panel can be bought', () => {
    // 3"-long stock: even one strip a panel (1.75 + 1 = 2.75) needs 3.75" glue strips.
    const e = purchase([endGrain('Board', 1.5, 16, 12)], piece(size('B', 1.5, 11.25, 3, null))).entries[0]!;
    expect(e.notes).toEqual(['Board (1-1/2" × 16" × 12") fits no pine stock — end grain, and no panel can be glued up for it']);
    expect(e.unplaceable).toBe(1);
  });
});
