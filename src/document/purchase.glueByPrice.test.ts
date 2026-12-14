import { describe, expect, it } from 'vitest';
import { createBoard, createDocument, buildCutList } from './document';
import type { Board, FlatDocument } from './types';
import { buildPurchase, defaultShop, type MaterialBuying, type ShopSettings, type StockBoard } from './purchase';

// fu 558 (first half; spec docs/superpowers/specs/2026-12-14-sloyd-glue-thickness-by-price-design.md): when every board in play
// has a price, a glued part's thickness is the one whose WHOLE material purchase is strictly cheapest; the count at each thickness
// stays the fewest. Every expectation below is hand-derived.
const size = (id: string, thickness: number, width: number, length: number, price: number | null): StockBoard =>
  ({ id, thickness, width, length, price });
const shopWith = (over: Record<string, MaterialBuying>): ShopSettings => {
  const s = defaultShop();
  return { ...s, materials: { ...s.materials, ...over } };
};
const docOf = (boards: Board[]): FlatDocument => ({ ...createDocument('T'), stock: { ...createDocument('T').stock, kerf: 0.125 }, boards });
const purchase = (boards: Board[], shop: ShopSettings) => {
  const doc = docOf(boards);
  return buildPurchase(doc, buildCutList(doc), shop);
};
const pine = (id: string, length: number, width: number, thickness = 0.75) =>
  createBoard({ id, name: id, material: 'pine', length, width, thickness });
const piece = (...stock: StockBoard[]) => shopWith({ pine: { mode: 'piece', stock } });

// Top 3/4 × 20 × 36, strips 37" long. At 3/4" (W, 11-1/4 × 96, $45): 2 strips 10.125 wide, both on one W (37 + 1/8 + 37 =
// 74.125 ≤ 96) → $45. At 1" (N, 7-1/4 × 96): 3 strips 6.7917 wide, two per N → 2 boards → 2p.
const W = size('W', 0.75, 11.25, 96, 45);
const N = (p: number | null) => size('N', 1, 7.25, 96, p);
const top = () => pine('Top', 36, 20);
const boards = (e: { layouts: { key: string; nesting: { sheets: unknown[] } }[] }) => e.layouts.map((l) => [l.key, l.nesting.sheets.length]);

describe('a glue-up\'s thickness chosen by price (fu 558)', () => {
  it('a cheaper thickness wins though it needs more strips and planing: $20 at 1" beats $45 at 3/4"', () => {
    const e = purchase([top()], piece(W, N(10))).entries[0]!;
    expect(e.cost).toBeCloseTo(20, 12);
    expect(e.notes[0]).toContain('glue up from 3 strips');
    expect(e.notes[1]).toMatch(/^Top: plane /);
    expect(boards(e)).toEqual([['N', 2]]);
  });
  it('a tie keeps the default (fewest strips): 2 × $22.50 = $45', () => {
    const e = purchase([top()], piece(W, N(22.5))).entries[0]!;
    expect(e.notes[0]).toContain('glue up from 2 strips');
    expect(boards(e)).toEqual([['W', 1]]);
  });
  it('two alternatives tied in price: the thinner wins', () => {
    // N (1") and M (1-1/4", the same 7-1/4 × 96 at $10) each take 3 strips on 2 boards → $20 both, beating W's $45.
    const e = purchase([top()], piece(W, N(10), size('M', 1.25, 7.25, 96, 10))).entries[0]!;
    expect(e.cost).toBeCloseTo(20, 12);
    expect(boards(e)).toEqual([['N', 2]]);
  });
  it('a dearer alternative loses: 2 × $25 = $50 > $45', () => {
    const e = purchase([top()], piece(W, N(25))).entries[0]!;
    expect(e.cost).toBeCloseTo(45, 12);
    expect(e.notes[0]).toContain('glue up from 2 strips');
  });
  it('an unpriced size in either purchase keeps the default', () => {
    // N unpriced: the alternative's total is null. W unpriced, N $10: the default's total is null, so nothing can beat it.
    for (const stock of [[W, N(null)], [size('W', 0.75, 11.25, 96, null), N(10)]]) {
      const e = purchase([top()], piece(...stock)).entries[0]!;
      expect(e.notes[0]).toContain('glue up from 2 strips');
      expect(boards(e)).toEqual([['W', 1]]);
    }
  });
  it('judged by the whole purchase, not the part alone', () => {
    // N at $25: alone, 1" costs $50 > $45. With Rail 1 × 7 × 50 (one N either way): default W $45 + N $25 = $70; at 1" the Rail
    // shares an N with a strip (50 + 1/8 + 37 = 87.125 ≤ 96; 6.79 ≤ 7 high) or the strips pair up, so 2 N → $50 < $70.
    const e = purchase([top(), pine('Rail', 50, 7, 1)], piece(W, N(25))).entries[0]!;
    expect(e.cost).toBeCloseTo(50, 12);
    expect(e.notes[0]).toContain('glue up from 3 strips');
    expect(boards(e)).toEqual([['N', 2]]);
  });
  it('two equal tops at N $25: neither moves alone ($95 > $90), both move together ($75; fu 558 second half, the joint switch)', () => {
    // Top1 judged with Top2 at its default: both 3/4" → 4 strips, 2 per W → $90; Top1 at 1" → 2 N + 1 W = $95: keeps. Top2 likewise.
    // The joint pass at 1": 6 strips 6.79 × 37, one per width on N (13.58 > 7.25), two end to end per N (74.125 ≤ 96) → 3 N = $75.
    // (Until the joint switch this test pinned $90, the one-at-a-time limit.)
    const e = purchase([pine('Top1', 36, 20), pine('Top2', 36, 20)], piece(W, N(25))).entries[0]!;
    expect(e.cost).toBeCloseTo(75, 12);
    expect(e.notes.filter((n) => n.includes('glue up from 3 strips'))).toHaveLength(2);
    expect(boards(e)).toEqual([['N', 3]]);
  });
  it('two tops that both switch each keep their own notes, in order', () => {
    // N $10. Top1 with Top2 at 3/4": both 3/4" → 2 W = $90; Top1 at 1" → 2 N + 1 W = $65: switches. Top2 with Top1 at 1": $65 as is;
    // at 1" → 6 strips, 2 per N → 3 N = $30: switches. Each gains a planing note after its own glue-up note.
    const e = purchase([pine('Top1', 36, 20), pine('Top2', 36, 20)], piece(W, N(10))).entries[0]!;
    expect(e.cost).toBeCloseTo(30, 12);
    expect(e.notes).toHaveLength(4);
    expect(e.notes[0]).toMatch(/^Top1 \(.*glue up from 3 strips/);
    expect(e.notes[1]).toMatch(/^Top1: plane /);
    expect(e.notes[2]).toMatch(/^Top2 \(.*glue up from 3 strips/);
    expect(e.notes[3]).toMatch(/^Top2: plane /);
  });
  it('notes follow the choice: the glued part\'s notes keep their place among the others', () => {
    // Thin 7/8" needs 1" stock either way (N). Default: W $45 + N $10 = $55. 1": 3 strips + Thin → 2 N = $20.
    const e = purchase([top(), pine('Thin', 10, 5, 0.875)], piece(W, N(10))).entries[0]!;
    expect(e.notes).toHaveLength(3);
    expect(e.notes[0]).toMatch(/^Top \(.*glue up from 3 strips/);
    expect(e.notes[1]).toMatch(/^Top: plane /);
    expect(e.notes[2]).toMatch(/^Thin: plane /);
    expect(e.cost).toBeCloseTo(20, 12);
  });
  it('layouts and the fu 273 swap note follow the chosen packing', () => {
    // N2 (1 × 7-1/4 × 80, no price) would hold each 1" board's two strips (74.125 ≤ 80); unused by the default, so the default's
    // $45 is priced and 1" at $20 wins; the chosen boards are priced N, so the fu 273 note names N2 for both.
    const N2 = size('N2', 1, 7.25, 80, null);
    const e = purchase([top()], piece(W, N(10), N2)).entries[0]!;
    expect(e.cost).toBeCloseTo(20, 12);
    expect(boards(e)).toEqual([['N', 2]]);
    expect(e.notes.some((n) => n.startsWith('2 boards priced as'))).toBe(true);
    // At N $25 the default (W) stands, and no 1" board is bought, so no such note.
    const d = purchase([top()], piece(W, N(25), N2)).entries[0]!;
    expect(d.notes.some((n) => n.includes('boards priced as') || n.includes('board priced as'))).toBe(false);
  });
  it('no prices: the default pine list glues the 22" top from two 3/4" strips, as before', () => {
    const e = purchase([pine('Top', 40, 22)], defaultShop()).entries[0]!;
    expect(e.notes[0]).toContain('glue up from 2 strips, 3/4" × 11-1/8" × 41"');
    expect(e.notes.some((n) => n.includes('plane'))).toBe(false);
  });
});
