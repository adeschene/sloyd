import { describe, expect, it } from 'vitest';
import { createBoard, createDocument, buildCutList } from './document';
import type { Board, FlatDocument } from './types';
import type { Units } from '../units/length';
import { buildPurchase, defaultShop, type MaterialBuying, type ShopSettings, type StockBoard } from './purchase';

// fu 558 (second half; spec docs/superpowers/specs/2026-12-14-sloyd-glue-in-place-of-planing-design.md): a part that fits a board
// only at a thicker thickness may be glued from thinner strips when both purchases are priced and the material's whole purchase is
// strictly cheaper. Every expectation below is hand-derived.
//
// The fixture: S 3/4" × 7-1/4" × 96 at $p, B 1" × 11-1/4" × 96 at $q; Shelf 3/4" × 10" × 36". The board: the Shelf fits only B
// (10 ≤ 11.25; 10 > 7.25) → 1 B, $q, `Shelf: plane 1" stock to 3/4"`. The glue-up at 3/4": 2 strips 3/4 × 5-1/8 × 37 (10/2 + 1/8;
// 36 + 1), too wide to sit side by side on S (10.25 > 7.25), end to end on one S (37 + 1/8 + 37 = 74.125 ≤ 96) → 1 S, $p.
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

const S = (p: number | null) => size('S', 0.75, 7.25, 96, p);
const B = (q: number | null) => size('B', 1, 11.25, 96, q);
const shelf = () => pine('Shelf', 36, 10);
const GLUED = 'Shelf (3/4" × 10" × 36"): glue up from 2 strips, 3/4" × 5-1/8" × 37" — cheaper than planing 1" stock';
const PLANED = 'Shelf: plane 1" stock to 3/4"';

describe('gluing in place of planing, by price (fu 558 second half)', () => {
  it('cheaper glued: S $20 beats B $30', () => {
    const e = purchase([shelf()], piece(S(20), B(30))).entries[0]!;
    expect(e.cost).toBeCloseTo(20, 12);
    expect(e.notes).toEqual([GLUED]);
    expect(boards(e)).toEqual([['S', 1]]);
  });
  it('dearer glued keeps the board: S $30, B $20', () => {
    const e = purchase([shelf()], piece(S(30), B(20))).entries[0]!;
    expect(e.cost).toBeCloseTo(20, 12);
    expect(e.notes).toEqual([PLANED]);
    expect(boards(e)).toEqual([['B', 1]]);
  });
  it('a tie keeps the board: $25 each', () => {
    const e = purchase([shelf()], piece(S(25), B(25))).entries[0]!;
    expect(e.cost).toBeCloseTo(25, 12);
    expect(e.notes).toEqual([PLANED]);
    expect(boards(e)).toEqual([['B', 1]]);
  });
  it('two glue-ups tied in price: the thinner wins', () => {
    // M 7/8" × 7-1/4" × 96 at $20 holds the same 2 strips end to end as S: both $20 < $30. The tie goes to the thinner (S), so no
    // planing note; M would add `Shelf: plane 7/8" stock to 3/4"`.
    const e = purchase([shelf()], piece(S(20), size('M', 0.875, 7.25, 96, 20), B(30))).entries[0]!;
    expect(e.notes).toEqual([GLUED]);
    expect(boards(e)).toEqual([['S', 1]]);
  });
  it('unpriced either side keeps the board', () => {
    for (const stock of [[S(null), B(30)], [S(20), B(null)]]) {
      const e = purchase([shelf()], piece(...stock)).entries[0]!;
      expect(e.notes).toEqual([PLANED]);
      expect(boards(e)).toEqual([['B', 1]]);
    }
  });
  it('never at the board\'s own thickness: two $5 1" × 5-1/2" strips are not offered against a $30 1" × 11-1/4"', () => {
    // No 3/4" stock: nothing is thinner than B, so the Shelf stays on B ($30) though 2 strips 5-1/8 × 37 on one N would be $5.
    const e = purchase([shelf()], piece(B(30), size('N', 1, 5.5, 96, 5))).entries[0]!;
    expect(e.cost).toBeCloseTo(30, 12);
    expect(e.notes).toEqual([PLANED]);
    expect(boards(e)).toEqual([['B', 1]]);
  });
  it('a part needing no planing never changes: a 1" rail on B', () => {
    const e = purchase([pine('Rail', 36, 10, 1)], piece(S(20), B(30))).entries[0]!;
    expect(e.notes).toEqual([]);
    expect(boards(e)).toEqual([['B', 1]]);
  });
  it('same-reading stock is not thinner (final review C1): 19 mm beside 3/4" in a metric project glues nothing', () => {
    // The Shelf reads 19 mm and fits W (3/4" × 11-1/4", reads 19 mm): nothing to plane, so no option. N19 (19 mm × 140 mm, $5)
    // is a hair thinner than 3/4" but reads the same: two 130 mm strips on it would be $5 < $30, and must not be offered.
    const MM: Units = { display: 'metric-mm', precision: 16 };
    const e = purchaseOf({ ...docOf([shelf()]), units: MM }, piece(size('N19', 19 / 25.4, 140 / 25.4, 96, 5), size('W', 0.75, 11.25, 96, 30))).entries[0]!;
    expect(e.notes).toEqual([]);
    expect(boards(e)).toEqual([['W', 1]]);
  });
  it('same-reading stock is not thinner (final review C1): 0.74" beside 3/4" in imperial glues nothing', () => {
    const e = purchase([shelf()], piece(size('T74', 0.74, 5.5, 96, 5), size('W', 0.75, 11.25, 96, 30))).entries[0]!;
    expect(e.notes).toEqual([]);
    expect(boards(e)).toEqual([['W', 1]]);
  });
  it('same-reading stock is not thinner (final review C1): a 5/8" shelf planed from 1" is not glued from 0.999" stock', () => {
    // 0.999" reads 1": strips from it would still be planed from "1" stock", a same-thickness swap (approach B).
    const e = purchase([pine('Shelf', 36, 10, 0.625)], piece(size('T999', 0.999, 5.5, 96, 5), B(30))).entries[0]!;
    expect(e.notes).toEqual(['Shelf: plane 1" stock to 5/8"']);
    expect(boards(e)).toEqual([['B', 1]]);
  });
  it('whole purchase: a 1" rail shares the Shelf\'s B, so the board ($30) beats gluing ($30 + $20)', () => {
    // Rail 1 × 10 × 50 needs B either way. Board: Shelf and Rail end to end on one B (36 + 1/8 + 50 = 86.125 ≤ 96) → $30.
    // Glued: the Rail's B $30 + the strips' S $20 = $50. Alone the glue-up ($20) would beat the board ($30).
    const e = purchase([shelf(), pine('Rail', 50, 10, 1)], piece(S(20), B(30))).entries[0]!;
    expect(e.cost).toBeCloseTo(30, 12);
    expect(e.notes).toEqual([PLANED]);
    expect(boards(e)).toEqual([['B', 1]]);
  });
  it('strips that still need planing: a 5/8" shelf glued from 3/4" strips', () => {
    // Board: B, planed 1" → 5/8". Glued at 3/4" (thick enough, thinner than 1"): the same 2 strips on one S ($20 < $30), planed 3/4" → 5/8".
    const e = purchase([pine('Shelf', 36, 10, 0.625)], piece(S(20), B(30))).entries[0]!;
    expect(e.notes).toEqual([
      'Shelf (5/8" × 10" × 36"): glue up from 2 strips, 5/8" × 5-1/8" × 37" — cheaper than planing 1" stock',
      'Shelf: plane 3/4" stock to 5/8"',
    ]);
    expect(boards(e)).toEqual([['S', 1]]);
  });
  it('with a too-wide glue-up in the same material: decided in parts order, each note in its own place', () => {
    // Top 3/4 × 20 × 36 is too wide for both: default 2 strips 10-1/8 × 37 at 1" (3 strips 6.79 at 3/4" in others).
    // Start: Shelf on B, Top at 1". The 1" group: Shelf 36 + two 37" strips, one per width (each > 5.625), two per B (36 + 1/8 + 37
    // = 73.125; a third will not fit) → 2 B = $60. Shelf glued: its 2 strips on one S ($20), Top's 2 strips on one B ($30) → $50:
    // switches. Then Top with the Shelf glued: as is $50; at 3/4" five 37" strips (3 × 6.79, 2 × 5.125), one per width on S, two
    // per S → 3 S = $60: keeps. Total $50.
    const e = purchase([shelf(), pine('Top', 36, 20)], piece(S(20), B(30))).entries[0]!;
    expect(e.cost).toBeCloseTo(50, 12);
    expect(e.notes).toEqual([
      GLUED,
      'Top (3/4" × 20" × 36"): glue up from 2 strips, 3/4" × 10-1/8" × 37" — no pine stock is 20" wide',
      'Top: plane 1" stock to 3/4"',
    ]);
    expect(boards(e).sort()).toEqual([['B', 1], ['S', 1]]);
  });
  it('end-grain stand-ins are never offered a glue-up', () => {
    // Mallet head 3 × 3 × 5 end grain: block 3" thick × 3" × 5-1/4" fits only Q (3-1/2" square), planed. R (3" × 2") is thick
    // enough and thinner: without the gate, 2 strips 1-5/8 × 6-1/4 on one $1 R would beat Q's $30.
    const head = createBoard({ id: 'Mallet head', name: 'Mallet head', material: 'pine', length: 3, width: 3, thickness: 5, grain: 'thickness' });
    const e = purchase([head], piece(size('Q', 3.5, 3.5, 96, 30), size('R', 3, 2, 96, 1))).entries[0]!;
    expect(e.notes).toEqual(['Mallet head (5" × 3" × 3"): end grain — cut one block 3" × 3" × 5-1/4" across a board, grain up', 'Mallet head block: plane 3-1/2" stock to 3"']);
    expect(boards(e)).toEqual([['Q', 1]]);
  });
  it('edging strips are never offered a glue-up', () => {
    // The 1/4" band's strip is 13/16 × 1/4 × 40-1/2 (as fu 559's edging test): it fits only K (1" × 2"), planed. T (13/16" × 0.2")
    // is thick enough and thinner: without the gate, 4 strips (1/4 / 4 + 1/8 = 0.1875 ≤ 0.2) on one $1 T would beat K's $30.
    const band = { id: 'wb', name: 'Walnut edging', kind: 'solid' as const, thickness: 0.25, lengthAllowance: 0.5, material: 'walnut', widthAllowance: 0.0625 };
    const top = createBoard({ id: 'Top', name: 'Top', material: 'pine', length: 40, width: 10, thickness: 0.75,
      bands: [{ side: { across: 'width', from: 'min' }, type: 'wb' }] });
    const shop = shopWith({ pine: { mode: 'piece', stock: [size('P', 0.75, 11.25, 96, null)] },
      walnut: { mode: 'piece', stock: [size('K', 1, 2, 96, 30), size('T', 0.8125, 0.2, 96, 1)] } });
    const doc = { ...docOf([top]), bandTypes: [band] };
    const walnut = purchaseOf(doc, shop).entries.find((x) => x.material === 'walnut')!;
    expect(walnut.notes.some((n) => n.includes('cheaper than planing'))).toBe(false);
    expect(boards(walnut)).toEqual([['K', 1]]);
  });
  it('metric: the note reads mm, the stock trade size with mm', () => {
    // 3/4 × 10 × 36 = 19 × 254 × 914 mm; strips 3/4 × 5-1/8 × 37 = 19 × 130 × 940 mm; 1" = 25 mm.
    const MM: Units = { display: 'metric-mm', precision: 16 };
    const e = purchaseOf({ ...docOf([shelf()]), units: MM }, piece(S(20), B(30))).entries[0]!;
    expect(e.notes).toEqual(['Shelf (19 × 254 × 914 mm): glue up from 2 strips, 19 × 130 × 940 mm — cheaper than planing 1" (25 mm) stock']);
  });
  it('the default pine list is unchanged: a 1" shelf planed from 2×12 (no thinner stock is thick enough)', () => {
    // Default pine: 3/4" S4S and 1-1/2" nominal. A 1" part takes 1-1/2"; 3/4" is too thin, so no option, and nothing is priced.
    const e = purchase([pine('Shelf', 36, 10, 1)], defaultShop()).entries[0]!;
    expect(e.notes).toEqual(['Shelf: plane 1-1/2" stock to 1"']);
  });
});

describe('the joint switch (fu 558 second half, final review I2)', () => {
  // Shelves 3/4" × 10" × 36". Planed: two to a B (one per width, 10 > 5.625; end to end 36 + 1/8 + 36 = 72.125 ≤ 96). Glued: 2 strips
  // 5-1/8 × 37 each, one per width on S (10.25 > 7.25), two end to end per S (74.125 ≤ 96). One shelf alone switching costs its
  // S plus the B its partner still needs, so the one-at-a-time pass never moves either.
  const shelves = (n: number) => Array.from({ length: n }, (_, k) => pine(`Shelf${k + 1}`, 36, 10));
  const glued = (name: string) => `${name} (3/4" × 10" × 36"): glue up from 2 strips, 3/4" × 5-1/8" × 37" — cheaper than planing 1" stock`;
  const planed = (name: string) => `${name}: plane 1" stock to 3/4"`;
  it('two shelves on one board: both glued together, $20 < $30 (each alone: $10 + $30 = $40)', () => {
    const e = purchase(shelves(2), piece(S(10), B(30))).entries[0]!;
    expect(e.cost).toBeCloseTo(20, 12);
    expect(e.notes).toEqual([glued('Shelf1'), glued('Shelf2')]);
    expect(boards(e)).toEqual([['S', 2]]);
  });
  it('four shelves: 4 S $40 < 2 B $60', () => {
    const e = purchase(shelves(4), piece(S(10), B(30))).entries[0]!;
    expect(e.cost).toBeCloseTo(40, 12);
    expect(e.notes).toEqual(['Shelf1', 'Shelf2', 'Shelf3', 'Shelf4'].map(glued));
    expect(boards(e)).toEqual([['S', 4]]);
  });
  it('a dearer joint move is undone: S $16, together $32 > $30', () => {
    const e = purchase(shelves(2), piece(S(16), B(30))).entries[0]!;
    expect(e.cost).toBeCloseTo(30, 12);
    expect(e.notes).toEqual([planed('Shelf1'), planed('Shelf2')]);
    expect(boards(e)).toEqual([['B', 1]]);
  });
  it('a tied joint move keeps the parts where they are: S $15, $30 = $30', () => {
    const e = purchase(shelves(2), piece(S(15), B(30))).entries[0]!;
    expect(e.notes).toEqual([planed('Shelf1'), planed('Shelf2')]);
    expect(boards(e)).toEqual([['B', 1]]);
  });
  it('unpriced moves nothing: S unpriced', () => {
    const e = purchase(shelves(2), piece(S(null), B(30))).entries[0]!;
    expect(e.notes).toEqual([planed('Shelf1'), planed('Shelf2')]);
    expect(boards(e)).toEqual([['B', 1]]);
  });
});
