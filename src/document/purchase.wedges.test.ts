import { describe, expect, it } from 'vitest';
import { formatMoney } from '../units/quantity';
import { buildCutList, createBoard, createDocument } from './document';
import type { Board, FlatDocument, RectTenon, SloydDocument } from './types';
import { buildPurchase, defaultShop, type MaterialBuying, type ShopSettings } from './purchase';
import type { CutList } from './cutlist';

// Buying packs the wedges (fu 751, Task 2): each wedge a thin piece of its part's material, folded, nested or packed as a loose
// tenon is.

const TENON = {
  id: 't', end: 'max', length: 2, width: 3, widthFrom: 'min', widthInset: 1, thickness: 0.5, thicknessFrom: 'min', thicknessInset: 0.25,
  wedges: 2, wedgeDepth: 1.5, wedgeKerf: 1 / 16,
} as const satisfies RectTenon;
/** Task 1's wedged apron: 20" × 5" × 1" oak, one 2" through tenon carrying two 1/16" kerfs 1 1/2" deep (blank 2" × 1/2" × 3/16"). */
const apron = (over: Partial<Board> = {}): Board =>
  createBoard({ id: 'apron', name: 'Apron', material: 'oak', length: 20, width: 5, thickness: 1, rectTenons: [{ ...TENON }], ...over });
/** The same apron, its tenon carrying no wedges (the twin). */
const unwedged = (b: Board): Board => ({
  ...b, rectTenons: b.rectTenons!.map(({ wedges: _w, wedgeDepth: _d, wedgeKerf: _k, ...t }) => t),
});
/** Two equal aprons: one Wedges row of 4. */
const pair = (over: Partial<Board> = {}) => [apron(over), apron({ id: 'apron-2', name: 'Apron 2', position: [0, 10, 0], ...over })];
const flat = (boards: Board[], over: Partial<Omit<SloydDocument, 'boards'>> = {}): FlatDocument => ({ ...createDocument('Wedges'), boards, ...over });
const shopWith = (over: Record<string, MaterialBuying>): ShopSettings => {
  const s = defaultShop();
  return { ...s, materials: { ...s.materials, ...over } };
};
const buy = (doc: FlatDocument, shop = defaultShop()) => {
  const list = buildCutList(doc);
  return { list, p: buildPurchase(doc, list, shop) };
};
const withoutWedges = (list: CutList): CutList => {
  const { wedges: _w, ...rest } = list;
  return rest;
};
const bf = (x: number) => (x / 144).toFixed(2);
const WEDGE_NET = 2 * 0.5 * (3 / 16);

describe('Buying packs the wedges (fu 751)', () => {
  it('board-foot (finished): the oak 1" line reads `… with the 3/16" wedges`, its net the wedges\' volume more (fu 786)', () => {
    const shop = shopWith({ oak: { mode: 'board-foot', pricePerBoardFoot: 1000, wasteFactor: 1.3, rough: false } });
    const { list, p } = buy(flat(pair()), shop);
    expect(list.wedges!.pieces).toHaveLength(4);
    const plain = buy(flat(pair().map(unwedged)), shop).p.entries[0]!.lines;
    const lines = p.entries[0]!.lines;
    expect(lines).toHaveLength(plain.length);
    const host = list.groups.find((g) => g.material === 'oak')!;
    const total = host.stockInches + 4 * WEDGE_NET;
    expect(lines[0]).toBe(`${host.label} with the 3/16" wedges: buy ${bf(total * 1.3)} bd ft (${bf(total)} bd ft net × 1.3) · ${formatMoney((total * 1.3 / 144) * 1000)}`);
  });

  it('rough lumber (fu 271, the default shop): the wedges fold into the oak class line\'s net, never dropped', () => {
    const doc = flat(pair()), twin = flat(pair().map(unwedged));
    const list = buildCutList(doc);
    expect(list.wedges!.pieces).toHaveLength(4);
    const shop = defaultShop();
    const bought = new Map<string, number>(), twinBought = new Map<string, number>();
    const lines = buildPurchase(doc, list, shop, [], bought).entries[0]!.lines;
    const before = buildPurchase(twin, buildCutList(twin), shop, [], twinBought).entries[0]!.lines;
    // ONE line changes: the twin's class line, now naming the wedges; no line of their own.
    expect(lines).toHaveLength(before.length);
    const i = lines.findIndex((l) => l.includes(' with the 3/16" wedges: '));
    expect(i).toBeGreaterThanOrEqual(0);
    expect(lines[i]!.startsWith(`${before[i]!.split(':')[0]!} with the 3/16" wedges: `)).toBe(true);
    expect(lines.filter((_, j) => j !== i)).toEqual(before.filter((_, j) => j !== i));
    // The volume bought is the twin's plus the wedges' NET volume (as fu 786 folds them) times the waste factor: the printed
    // board feet are too coarse to tell 0.75 cu in.
    const waste = (shop.materials.oak as Extract<MaterialBuying, { mode: 'board-foot' }>).wasteFactor;
    expect(bought.get('oak')! - twinBought.get('oak')!).toBeCloseTo(4 * WEDGE_NET * waste, 9);
  });

  it('by the piece (pine): every wedge is a placed piece, its planing note said ONCE for 4 pieces', () => {
    const { list, p } = buy(flat(pair({ material: 'pine' })));
    const w = list.wedges!;
    expect(w.pieces).toHaveLength(4);
    const placed = p.entries[0]!.layouts.flatMap((l) => l.nesting.sheets.flatMap((s) => s.parts.map((q) => q.boardId)));
    expect(placed).toEqual(expect.arrayContaining(w.pieces.map((b) => b.id)));
    const n = w.rows[0]!.number;
    expect(p.entries[0]!.notes.filter((s) => s.includes('Wedges'))).toEqual([
      `Wedges, row ${n}: resaw or plane 3/4" stock to 3/16", then cut the wedges with the grain along their length`,
    ]);
  });

  it('a sheet material (plywood): the wedges nest on their own sheet, a `wedges` layout', () => {
    const shop = shopWith({ plywood: { mode: 'sheet', pricePerSheet: 20 } });
    const { list, p } = buy(flat(pair({ material: 'plywood' })), shop);
    expect(list.wedges?.pieces).toHaveLength(4);
    const e = p.entries[0]!;
    expect(e.lines.at(-1)).toBe('Plywood — 3/16" wedges: buy 1 sheet · $20.00');
    const layout = e.layouts.find((l) => l.key === 'wedges|0.1875')!;
    expect(layout.title).toBe('Plywood — 3/16" wedges — sheet');
    expect(layout.nesting.sheets[0]!.parts.map((q) => q.boardId).sort()).toEqual(list.wedges!.pieces.map((b) => b.id).sort());
  });

  it('wedges are the ONLY difference: the wedged list without `wedges` buys exactly as the unwedged twin (kerfs change no part)', () => {
    for (const [doc, twin, shop] of [
      [flat(pair()), flat(pair().map(unwedged)), defaultShop()],
      [flat(pair()), flat(pair().map(unwedged)), shopWith({ oak: { mode: 'board-foot', pricePerBoardFoot: 9, wasteFactor: 1.3, rough: false } })],
      [flat(pair({ material: 'pine' })), flat(pair({ material: 'pine' }).map(unwedged)), defaultShop()],
      [flat(pair({ material: 'plywood' })), flat(pair({ material: 'plywood' }).map(unwedged)), defaultShop()],
    ] as const) {
      const list = buildCutList(doc);
      expect(list.wedges).toBeDefined();
      expect(buildPurchase(doc, withoutWedges(list), shop)).toEqual(buildPurchase(twin, buildCutList(twin), shop));
    }
  });
});
