import { describe, expect, it } from 'vitest';
import { createBoard, createDocument, buildCutList } from './document';
import type { Board, FlatDocument } from './types';
import { buildPurchase, defaultShop, type GlueUp, type MaterialBuying, type ShopSettings, type StockBoard } from './purchase';

// fu 563 (spec docs/superpowers/specs/2026-12-14-sloyd-glue-strip-labels-design.md): Buying reports each glued part's final pieces
// through an out array, the Labels sheet's source; `Purchase` itself is unchanged. Every expectation below is hand-derived.
const size = (id: string, thickness: number, width: number, length: number, price: number | null): StockBoard =>
  ({ id, thickness, width, length, price });
const shopWith = (over: Record<string, MaterialBuying>): ShopSettings => {
  const s = defaultShop();
  return { ...s, materials: { ...s.materials, ...over } };
};
const docOf = (boards: Board[]): FlatDocument => ({ ...createDocument('T'), stock: { ...createDocument('T').stock, kerf: 0.125 }, boards });
const glueUpsOf = (boards: Board[], shop: ShopSettings) => {
  const doc = docOf(boards);
  const out: GlueUp[] = [];
  const purchase = buildPurchase(doc, buildCutList(doc), shop, [], new Map(), out);
  return { out, purchase };
};
const pine = (id: string, length: number, width: number, thickness = 0.75) =>
  createBoard({ id, name: id, material: 'pine', length, width, thickness });
const piece = (...stock: StockBoard[]) => shopWith({ pine: { mode: 'piece', stock } });
const dims = (g: GlueUp) => g.pieces.map((p) => [p.name, p.length, p.width, p.thickness]);
const names = (g: GlueUp) => g.pieces.map((p) => p.name);
const endGrain = (name: string, T: number, width: number, length: number) =>
  createBoard({ id: name, name, material: 'pine', length, width, thickness: T, grain: 'thickness' });

describe('Buying reports its glue-ups (fu 563)', () => {
  it('a too-wide Top on the default list: 2 strips', () => {
    // Default pine's widest 3/4" is 11-1/4": 22/2 + 1/8 = 11.125 fits → 2 strips, 40 + 1 = 41 long.
    const { out } = glueUpsOf([pine('Top', 40, 22)], defaultShop());
    expect(out.map((g) => g.partId)).toEqual(['Top']);
    expect(dims(out[0]!)).toEqual([['Top strip 1 of 2', 41, 11.125, 0.75], ['Top strip 2 of 2', 41, 11.125, 0.75]]);
  });
  it('a planed part\'s board is not a glue-up; a priced glue-up in its place is (fu 558)', () => {
    // fu 558's Shelf 3/4 × 10 × 36 with S 3/4 × 7-1/4 and B 1 × 11-1/4: B cheaper keeps the board, S cheaper glues 2 strips.
    const S = (p: number) => size('S', 0.75, 7.25, 96, p), B = (q: number) => size('B', 1, 11.25, 96, q);
    expect(glueUpsOf([pine('Shelf', 36, 10)], piece(S(30), B(20))).out).toEqual([]);
    const { out } = glueUpsOf([pine('Shelf', 36, 10)], piece(S(20), B(30)));
    expect(dims(out[0]!)).toEqual([['Shelf strip 1 of 2', 37, 5.125, 0.75], ['Shelf strip 2 of 2', 37, 5.125, 0.75]]);
  });
  it('a lamination and a scarf: the piece counts Buying\'s notes name', () => {
    const { out, purchase } = glueUpsOf([pine('Leg', 30, 4, 1.5), pine('Rail', 150, 3)], piece(size('A', 0.75, 5.5, 96, null)));
    const notes = purchase.entries[0]!.notes.join('\n');
    const layers = Number(/Leg .*laminate from (\d+) layers/.exec(notes)![1]);
    const pieces = Number(/Rail .*scarf from (\d+) pieces/.exec(notes)![1]);
    expect(out.map((g) => g.partId)).toEqual(['Leg', 'Rail']);
    expect(names(out[0]!)).toEqual(Array.from({ length: layers }, (_, i) => `Leg layer ${i + 1} of ${layers}`));
    expect(names(out[1]!)).toEqual(Array.from({ length: pieces }, (_, i) => `Rail piece ${i + 1} of ${pieces}`));
  });
  it('end grain: a glued panel reports its strips; a block reports nothing', () => {
    // fu 561's cutting board: a 1-1/2" panel 16-1/8 wide, too wide for B, glued from 2 strips. The mallet head: one block from Q.
    const shop = piece(size('A', 0.75, 11.25, 96, null), size('B', 1.5, 11.25, 96, null), size('Q', 3.5, 3.5, 96, null));
    const { out } = glueUpsOf([endGrain('Board', 1.5, 16, 12)], shop);
    expect(out.map((g) => g.partId)).toEqual(['Board#glue:p1']);
    expect(names(out[0]!)).toEqual(['Board panel strip 1 of 2', 'Board panel strip 2 of 2']);
    expect(glueUpsOf([endGrain('Mallet head', 5, 3, 3)], shop).out).toEqual([]);
  });
  it('only by the piece: a sheet good and a board-foot wood report nothing', () => {
    const ply = createBoard({ id: 'p', name: 'Panel', material: 'plywood', length: 100, width: 50, thickness: 0.75 });
    const oak = createBoard({ id: 'o', name: 'Top', material: 'oak', length: 40, width: 30, thickness: 0.75 });
    expect(glueUpsOf([ply, oak], defaultShop()).out).toEqual([]);
  });
  it('Purchase is unchanged by the out array', () => {
    const doc = docOf([pine('Top', 40, 22)]);
    const list = buildCutList(doc);
    expect(buildPurchase(doc, list, defaultShop(), [], new Map(), [])).toEqual(buildPurchase(doc, list, defaultShop()));
  });
});
