import { describe, expect, it } from 'vitest';
import { buildCutList, flatDocument } from './document';
import type { Board, SloydDocument } from './types';
import { drawborePlan, type DrawboreSpec } from './drawborePlan';
import { mortiseJoints } from './mortiseJoints';
import { applyApronPlan, linkedTableDocument, pairNamed } from './apronTenonsFixture';
import { apronPlan, defaultTenon, defaultTenonLength, defaultTenonOffset, defaultTop } from './aprons';
import { buildPurchase, defaultShop, type MaterialBuying, type ShopSettings } from './purchase';
import type { CutList } from './cutlist';
import { formatMoney } from '../units/quantity';

// Buying packs the drawbore pegs (fu 1057, Task 2): each peg a thin piece of its mortised part's material, folded, nested or
// packed as a wedge is.

const SPEC: DrawboreSpec = { diameter: 1 / 4, at: 5 / 16, draw: 1 / 16, from: 'min', offset: 0 };
const addApron = (d: SloydDocument, a: string, b: string, ids = pairNamed(d, a, b)) => {
  const base = { joint: 'tenons' as const, top: defaultTop(d, ids), width: 3, thickness: 0.75, tenon: defaultTenon(0.75, d.units) };
  const offset = defaultTenonOffset(d, ids, base);
  const p = apronPlan(d, ids, { ...base, offset, tenonLength: defaultTenonLength(d, ids, { ...base, offset }) });
  if (typeof p === 'string') throw new Error(p);
  return applyApronPlan(d, p);
};
const frontTable = () => addApron(linkedTableDocument(false), 'Front left', 'Front right');
const pinFirst = (d: SloydDocument, spec: DrawboreSpec): SloydDocument => {
  const j = mortiseJoints(flatDocument(d))[0]!;
  const out = drawborePlan(d, flatDocument(d).boards[j.tenonPart]!.id, j.tenon, spec);
  if (out === null || typeof out === 'string') throw new Error(String(out));
  return out;
};
const edit = (d: SloydDocument, name: string, f: (b: Board) => Board): SloydDocument => ({ ...d, boards: d.boards.map((b) => (b.name === name ? f(b as Board) as unknown as typeof b : b)) });
const shopWith = (over: Record<string, MaterialBuying>): ShopSettings => {
  const s = defaultShop();
  return { ...s, materials: { ...s.materials, ...over } };
};
const withoutPegs = (list: CutList): CutList => {
  const { pegs: _p, ...rest } = list;
  return rest;
};
const bf = (x: number) => (x / 144).toFixed(2);
const PEG_NET = 2.5 * (5 / 16) * (5 / 16);
const PINE_BF: Record<string, MaterialBuying> = { pine: { mode: 'board-foot', pricePerBoardFoot: 1000, wasteFactor: 1.3, rough: false } };

describe('Buying packs the pegs (fu 1057)', () => {
  it('board-foot (finished): the pine line reads `… with the 5/16" pegs`, its net the pegs\' volume more (fu 786)', () => {
    const shop = shopWith(PINE_BF);
    const base = frontTable(), doc = flatDocument(pinFirst(base, SPEC)), twin = flatDocument(base);
    const list = buildCutList(doc);
    expect(list.pegs!.pieces).toHaveLength(1);
    const plain = buildPurchase(twin, buildCutList(twin), shop).entries.find((e) => e.material === 'pine')!.lines;
    const lines = buildPurchase(doc, list, shop).entries.find((e) => e.material === 'pine')!.lines;
    expect(lines).toHaveLength(plain.length);
    const i = lines.findIndex((l) => l.includes(' with the 5/16" pegs: '));
    expect(i).toBeGreaterThanOrEqual(0);
    const host = list.groups.find((g) => lines[i]!.startsWith(g.label))!;
    const total = host.stockInches + PEG_NET;
    expect(lines[i]).toBe(`${host.label} with the 5/16" pegs: buy ${bf(total * 1.3)} bd ft (${bf(total)} bd ft net × 1.3) · ${formatMoney((total * 1.3 / 144) * 1000)}`);
  });

  it('rough lumber (fu 271, the default shop, oak): the pegs fold into the oak class line\'s net, never dropped', () => {
    const shop = defaultShop();
    const base = edit(frontTable(), 'Front left', (b) => ({ ...b, material: 'oak' }));
    const doc = flatDocument(pinFirst(base, SPEC)), twin = flatDocument(base);
    const list = buildCutList(doc);
    expect(list.pegs!.pieces[0]!.material).toBe('oak');
    const bought = new Map<string, number>(), twinBought = new Map<string, number>();
    const lines = buildPurchase(doc, list, shop, [], bought).entries.find((e) => e.material === 'oak')!.lines;
    const before = buildPurchase(twin, buildCutList(twin), shop, [], twinBought).entries.find((e) => e.material === 'oak')!.lines;
    expect(lines).toHaveLength(before.length);
    const i = lines.findIndex((l) => l.includes(' with the 5/16" pegs: '));
    expect(i).toBeGreaterThanOrEqual(0);
    expect(lines.filter((_, j) => j !== i)).toEqual(before.filter((_, j) => j !== i));
    const waste = (shop.materials.oak as Extract<MaterialBuying, { mode: 'board-foot' }>).wasteFactor;
    expect(bought.get('oak')! - twinBought.get('oak')!).toBeCloseTo(PEG_NET * waste, 9);
  });

  it('by the piece (the default shop, pine): one planing note, said ONCE for a pair\'s 2 pieces', () => {
    const doc = flatDocument(pinFirst(frontTable(), { ...SPEC, spacing: 1 }));
    const list = buildCutList(doc);
    expect(list.pegs!.pieces).toHaveLength(2);
    const e = buildPurchase(doc, list, defaultShop()).entries.find((x) => x.material === 'pine')!;
    const placed = e.layouts.flatMap((l) => l.nesting.sheets.flatMap((s) => s.parts.map((q) => q.boardId)));
    expect(placed).toEqual(expect.arrayContaining(list.pegs!.pieces.map((b) => b.id)));
    const n = list.pegs!.rows[0]!.number;
    expect(e.notes.filter((s) => s.startsWith('Pegs'))).toEqual([
      `Pegs, row ${n}: resaw or plane 3/4" stock to 5/16", then split or rip the pegs square, the grain running straight along their length`,
    ]);
  });

  it('a sheet-good mortised part gets a `pegs` layout', () => {
    const d = edit(frontTable(), 'Front left', (b) => ({ ...b, material: 'plywood' }));
    const doc = flatDocument(pinFirst(d, SPEC));
    const list = buildCutList(doc);
    expect(list.pegs!.pieces[0]!.material).toBe('plywood');
    const e = buildPurchase(doc, list, shopWith({ plywood: { mode: 'sheet', pricePerSheet: 20 } })).entries.find((x) => x.material === 'plywood')!;
    expect(e.lines.at(-1)).toBe('Plywood — 5/16" pegs: buy 1 sheet · $20.00');
    const layout = e.layouts.find((l) => l.key === 'pegs|0.3125')!;
    expect(layout.title).toBe('Plywood — 5/16" pegs — sheet');
    expect(layout.nesting.sheets[0]!.parts.map((q) => q.boardId)).toEqual(list.pegs!.pieces.map((b) => b.id));
  });

  it('pegs are the ONLY difference: the pinned list without `pegs` buys exactly as the unpinned twin', () => {
    for (const shop of [defaultShop(), shopWith(PINE_BF), shopWith({ oak: { mode: 'board-foot', pricePerBoardFoot: 9, wasteFactor: 1.3, rough: false } })]) {
      const base = frontTable(), doc = flatDocument(pinFirst(base, SPEC)), twin = flatDocument(base);
      const list = buildCutList(doc);
      expect(list.pegs).toBeDefined();
      expect(buildPurchase(doc, withoutPegs(list), shop)).toEqual(buildPurchase(twin, buildCutList(twin), shop));
    }
  });
});
