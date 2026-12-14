import { describe, expect, it } from 'vitest';
import { createBoard, createDocument, buildCutList } from './document';
import type { Board, FlatDocument } from './types';
import { buildPurchase, defaultShop, type MaterialBuying, type ShopSettings, type StockBoard } from './purchase';

// fu 560 (spec docs/superpowers/specs/2026-12-14-sloyd-scarf-joints-design.md): a part too long for every board it could come
// from is scarfed from equal pieces at 1:8. Every expectation below is hand-derived.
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

const S = size('S', 0.75, 3.5, 96, null);
const T = size('T', 1.5, 3.5, 144, null);

describe('scarf joints by default (fu 560)', () => {
  it('fewest pieces, a tie to the thinner: 180" from 2 × 93-1/2" at 3/4"', () => {
    // 3/4": lap 6, (180 + 1 + 6)/2 = 93.5 ≤ 96. 1-1/2": also 2 (the lap is the part's). Tie → 3/4". One piece per S.
    const e = purchase([pine('Rail', 180, 3)], piece(S, T)).entries[0]!;
    expect(e.notes).toEqual(['Rail (3/4" × 3" × 180"): scarf from 2 pieces, 3/4" × 3-1/8" × 93-1/2", 1:8 scarfs (6" laps) — no pine stock is 180" long']);
    expect(boards(e)).toEqual([['S', 2]]);
    expect(e.unplaceable).toBe(0);
  });
  it('fewest pieces beats thinner: 250" from 2 at 1-1/2" (planed) over 3 at 3/4"', () => {
    // 3/4": N=2 → 128.5 > 96; N=3 → (251 + 12)/3 = 87.67. 1-1/2": N=2 → (251 + 6)/2 = 128.5 ≤ 144.
    const e = purchase([pine('Rail', 250, 3)], piece(S, T)).entries[0]!;
    expect(e.notes).toEqual([
      'Rail (3/4" × 3" × 250"): scarf from 2 pieces, 3/4" × 3-1/8" × 128-1/2", 1:8 scarfs (6" laps) — no pine stock is 250" long',
      'Rail: plane 1-1/2" stock to 3/4"',
    ]);
    expect(boards(e)).toEqual([['T', 2]]);
  });
  it('the lap is 8 × the part\'s thickness: a 1-1/2" beam laps 12"', () => {
    // (250 + 1 + 12)/2 = 131.5 ≤ 144.
    const e = purchase([pine('Beam', 250, 3, 1.5)], piece(T)).entries[0]!;
    expect(e.notes).toEqual(['Beam (1-1/2" × 3" × 250"): scarf from 2 pieces, 1-1/2" × 3-1/8" × 131-1/2", 1:8 scarfs (12" laps) — no pine stock is 250" long']);
  });
  it('a long part that longer, thicker stock holds keeps it (the anti-goal)', () => {
    const e = purchase([pine('Shelf', 100, 3)], piece(S, T)).entries[0]!;
    expect(e.notes).toEqual(['Shelf: plane 1-1/2" stock to 3/4"']);
    expect(boards(e)).toEqual([['T', 1]]);
  });
  it('refuses with its reason: too wide to scarf, too many pieces, too short for two laps', () => {
    const one = (b: Board, ...s: StockBoard[]) => purchase([b], piece(...s)).entries[0]!;
    // A 3-1/2" part's piece is 3-5/8" wide, wider than every 3-1/2" size.
    expect(one(pine('Rail', 180, 3.5), S, T).notes).toEqual(['Rail (3/4" × 3-1/2" × 180") fits no pine stock — too long, and too wide to scarf']);
    // (3001 + 6(N − 1))/N ≤ 96 needs N ≥ 34.
    expect(one(pine('Rail', 3000, 3), S).notes).toEqual(['Rail (3/4" × 3" × 3000") fits no pine stock — too long, and it would take more than 24 pieces to scarf']);
    // 20" stock, 12" laps: N = 7 → (61 + 72)/7 = 19 < 24, a middle piece cannot hold two laps.
    expect(one(pine('Beam', 60, 3, 1.5), size('U', 1.5, 3.5, 20, null)).notes).toEqual(['Beam (1-1/2" × 3" × 60") fits no pine stock — too long, and it would take more than 24 pieces to scarf']);
  });
});

describe('scarf joints by price (fu 560 with fu 558)', () => {
  it('a cheaper thickness wins: 2 T at $15 beat 2 S at $20', () => {
    const e = purchase([pine('Rail', 180, 3)], piece(size('S', 0.75, 3.5, 96, 20), size('T', 1.5, 3.5, 144, 15))).entries[0]!;
    expect(e.cost).toBeCloseTo(30, 12);
    expect(e.notes[1]).toBe('Rail: plane 1-1/2" stock to 3/4"');
    expect(boards(e)).toEqual([['T', 2]]);
  });
  it('a tie keeps the default: 2 × $20 both ways', () => {
    const e = purchase([pine('Rail', 180, 3)], piece(size('S', 0.75, 3.5, 96, 20), size('T', 1.5, 3.5, 144, 20))).entries[0]!;
    expect(e.notes).toHaveLength(1);
    expect(boards(e)).toEqual([['S', 2]]);
  });
});
