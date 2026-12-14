import { describe, expect, it } from 'vitest';
import { createBoard, createDocument, buildCutList } from './document';
import type { Board, FlatDocument } from './types';
import { buildPurchase, defaultShop, type GlueUp, type MaterialBuying, type ShopSettings, type StockBoard } from './purchase';

// fu 556 (stored glue-up spec §4, §5): a stored glue-up governs that part in Buying. Every expectation is hand-derived; project
// allowances are the defaults (1/8" width, 1" length).
const size = (id: string, thickness: number, width: number, length: number, price: number | null): StockBoard =>
  ({ id, thickness, width, length, price });
const shopWith = (over: Record<string, MaterialBuying>): ShopSettings => {
  const s = defaultShop();
  return { ...s, materials: { ...s.materials, ...over } };
};
const docOf = (boards: Board[]): FlatDocument => ({ ...createDocument('T'), stock: { ...createDocument('T').stock, kerf: 0.125 }, boards });
const buy = (boards: Board[], shop: ShopSettings) => {
  const doc = docOf(boards);
  const glueUps: GlueUp[] = [];
  const bought = new Map<string, number>();
  const purchase = buildPurchase(doc, buildCutList(doc), shop, [], bought, glueUps);
  return { purchase, glueUps, bought, e: purchase.entries[0]! };
};
const part = (id: string, material: string, length: number, width: number, thickness: number, strips?: number) =>
  ({ ...createBoard({ id, name: id, material, length, width, thickness }), ...(strips ? { glueUp: { strips } } : {}) });
const pine = (id: string, length: number, width: number, strips?: number, thickness = 0.75) => part(id, 'pine', length, width, thickness, strips);
const piece = (...stock: StockBoard[]) => shopWith({ pine: { mode: 'piece', stock } });
const placedNames = (e: { layouts: { nesting: { sheets: { parts: { name: string }[] }[] } }[] }) =>
  e.layouts.flatMap((l) => l.nesting.sheets.flatMap((s) => s.parts.map((p) => p.name)));
const boardsOf = (e: { layouts: { key: string; nesting: { sheets: unknown[] } }[] }) => e.layouts.map((l) => [l.key, l.nesting.sheets.length]);

describe('a stored glue-up, bought by the piece (fu 556)', () => {
  it('a stored 4 replaces the derived 2', () => {
    // 22/4 + 1/8 = 5-5/8 wide, 41 long; the default list's 3/4" sizes hold it.
    const { e, glueUps } = buy([pine('Top', 40, 22, 4)], defaultShop());
    expect(e.notes[0]).toBe('Top (3/4" × 22" × 40"): glue up from 4 strips, 3/4" × 5-5/8" × 41" — as set on the part');
    expect(placedNames(e).filter((n) => n.startsWith('Top strip')).sort()).toEqual(['Top strip 1 of 4', 'Top strip 2 of 4', 'Top strip 3 of 4', 'Top strip 4 of 4']);
    expect(glueUps.map((g) => [g.partId, g.pieces.length])).toEqual([['Top', 4]]);
  });
  it('a part that fits a board is still glued when stored', () => {
    // 5/2 + 1/8 = 2-5/8 wide, 41 long.
    const { e, glueUps } = buy([pine('Shelf', 40, 5, 2)], defaultShop());
    expect(e.notes[0]).toBe('Shelf (3/4" × 5" × 40"): glue up from 2 strips, 3/4" × 2-5/8" × 41" — as set on the part');
    expect(placedNames(e)).not.toContain('Shelf');
    expect(glueUps.map((g) => g.pieces.map((p) => p.width))).toEqual([[2.625, 2.625]]);
  });
  it('never glued in place of planing: no board pick, the count stays', () => {
    // fu 558's Shelf 36 × 10 with S 3/4 × 7-1/4 ($30) and B 1 × 11-1/4 ($20): derived, the board B wins. Stored 3: strips 10/3 + 1/8
    // wide at 3/4" or 1", never the board.
    const S = size('S', 0.75, 7.25, 96, 30), B = size('B', 1, 11.25, 96, 20);
    const { e, glueUps } = buy([pine('Shelf', 36, 10, 3)], piece(S, B));
    expect(e.notes[0]).toMatch(/^Shelf \(3\/4" × 10" × 36"\): glue up from 3 strips, .* — as set on the part$/);
    expect(placedNames(e)).not.toContain('Shelf');
    expect(glueUps[0]!.pieces.length).toBe(3);
  });
  describe('thickness by price; the count never changes', () => {
    // Top 36 × 20, stored 3: strips 20/3 + 1/8 = 6.7917 wide, 37 long. At 3/4" (W, 11-1/4 × 96, $45): one across, two along (37 +
    // 1/8 + 37 = 74.125 ≤ 96) → 2 W = $90. At 1" (N, 7-1/4 × 96): the same → 2 N = 2p.
    const W = size('W', 0.75, 11.25, 96, 45);
    const N = (p: number) => size('N', 1, 7.25, 96, p);
    const top = () => pine('Top', 36, 20, 3);
    it('the thinner is the default and keeps a tie: 2 × $45 = $90', () => {
      const { e } = buy([top()], piece(W, N(45)));
      expect(boardsOf(e)).toEqual([['W', 2]]);
      expect(e.cost).toBeCloseTo(90, 9);
    });
    it('a strictly cheaper thickness wins, with 3 strips still: $20 at 1"', () => {
      const { e, glueUps } = buy([top()], piece(W, N(10)));
      expect(boardsOf(e)).toEqual([['N', 2]]);
      expect(e.cost).toBeCloseTo(20, 9);
      expect(e.notes[0]).toContain('glue up from 3 strips');
      expect(e.notes[1]).toMatch(/^Top: plane /);
      expect(glueUps[0]!.pieces.length).toBe(3);
    });
  });
  it('no size holds a strip: its own refusal, never a derived glue-up', () => {
    // Strips 101" long; the only size is 96".
    const { e, glueUps } = buy([pine('Top', 100, 22, 4)], piece(size('W', 0.75, 11.25, 96, null)));
    expect(e.notes).toEqual(['Top (3/4" × 22" × 100") fits no pine stock — its 4 glue-up strips are 5-5/8" × 101"']);
    expect(e.unplaceable).toBe(1);
    expect(glueUps).toEqual([]);
  });
  it('strips too wide for every size, where a derived glue-up WOULD fit: refused, not replaced', () => {
    // Stored 2 on 30" → 15-1/8" strips; the only size is 11-1/4" wide. Derived, 3 strips of 10-1/8" would fit.
    const { e, glueUps } = buy([pine('Top', 40, 30, 2)], piece(size('W', 0.75, 11.25, 96, null)));
    expect(e.notes).toEqual(['Top (3/4" × 30" × 40") fits no pine stock — its 2 glue-up strips are 15-1/8" × 41"']);
    expect(e.unplaceable).toBe(1);
    expect(glueUps).toEqual([]);
  });
  // fu 1074: the refusal names the real cause, in the words a part without a stored glue-up gets; the strip size only when
  // some thickness is thick enough but no size holds a strip.
  it('too thick for every size: says too thick, not the strip size', () => {
    const { e } = buy([pine('Top', 40, 22, 4, 2)], piece(size('W', 0.75, 11.25, 96, null)));
    expect(e.notes).toEqual(['Top (2" × 22" × 40") fits no pine stock — too thick']);
    expect(e.unplaceable).toBe(1);
  });
  it('no sizes listed: says so, not the strip size', () => {
    const { e } = buy([pine('Top', 40, 22, 4)], piece());
    expect(e.notes).toEqual(['Top (3/4" × 22" × 40") fits no pine stock — no pine sizes listed']);
    expect(e.unplaceable).toBe(1);
  });
});

describe('a stored glue-up, bought by the board foot (fu 556)', () => {
  // Walnut 48 × 6, stored 2: strips 6/2 + 1/8 = 3-1/8 wide, 49 long; area 2 × 3.125 × 49 = 306.25 (the part's is 288).
  const walnut = (t: number, strips?: number) => part('a', 'walnut', 48, 6, t, strips);
  const BF = (rough: boolean): MaterialBuying => ({ mode: 'board-foot', pricePerBoardFoot: 10, wasteFactor: 1.3, ...(rough ? {} : { rough: false as const }) });
  it('plain: the net is the strips\' volume, and the strips reach glueUps', () => {
    const { bought, glueUps } = buy([walnut(0.75, 2)], shopWith({ walnut: BF(false) }));
    expect(bought.get('walnut')).toBeCloseTo(306.25 * 0.75 * 1.3, 9);
    expect(glueUps.map((g) => [g.partId, g.pieces.map((p) => [p.name, p.width, p.length])])).toEqual([['a', [['a strip 1 of 2', 3.125, 49], ['a strip 2 of 2', 3.125, 49]]]]);
  });
  it('rough: the class area is the strips\', and the strips reach glueUps', () => {
    // 3/4" is 4/4, tallied at 1".
    const { bought, glueUps } = buy([walnut(0.75, 2)], shopWith({ walnut: BF(true) }));
    expect(bought.get('walnut')).toBeCloseTo(306.25 * 1 * 1.3, 9);
    expect(glueUps.map((g) => g.pieces.length)).toEqual([2]);
  });
  it('rough, past the table: strips × the part\'s thickness', () => {
    const { bought } = buy([walnut(4, 2)], shopWith({ walnut: BF(true) }));
    expect(bought.get('walnut')).toBeCloseTo(306.25 * 4 * 1.3, 9);
  });
  it('without a stored glue-up, nothing changes (288 at 4/4)', () => {
    const { bought, glueUps } = buy([walnut(0.75)], shopWith({ walnut: BF(true) }));
    expect(bought.get('walnut')).toBeCloseTo(288 * 1.3, 9);
    expect(glueUps).toEqual([]);
  });
});

describe('sheet goods never (fu 556)', () => {
  it('a stored glue-up on plywood changes nothing and reports nothing', () => {
    const a = buy([part('p', 'plywood', 40, 22, 0.75, 4)], defaultShop());
    const b = buy([part('p', 'plywood', 40, 22, 0.75)], defaultShop());
    expect(JSON.stringify(a.purchase)).toBe(JSON.stringify(b.purchase));
    expect(a.glueUps).toEqual([]);
  });
});
