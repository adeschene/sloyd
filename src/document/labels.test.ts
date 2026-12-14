import { describe, expect, it } from 'vitest';
import { LABEL_STOCKS, cellBox, hardwareLabelsOf, isHardwareLabel, customFault, customFontPt, defaultStock, labelsOf, pagesOf, stockCells, toCustom, type CustomGeometry, type PartLabel } from './labels';
import { buildCutList } from './cutlist';
import { buildPurchase, defaultShop, type GlueUp, type ShopSettings, type StockBoard } from './purchase';
import { createBoard, createDocument, flatDocument } from './document';
import type { BandType, Board, Definition, FlatDocument, Instance, SloydDocument } from './types';
import { IMPERIAL, type Units } from '../units/length';
import { biscuitFrame } from './biscuitFixtures';

const METRIC: Units = { display: 'metric-mm', precision: 16 };
const flat = (boards: Board[], extra: Partial<SloydDocument> = {}): FlatDocument => ({ ...createDocument('Bookcase'), boards, ...extra } as FlatDocument);

describe('the stock (part labels spec §3)', () => {
  const PAGE = { letter: [8.5, 11], a4: [210 / 25.4, 297 / 25.4] } as const;
  for (const s of LABEL_STOCKS) {
    it(`${s.id} fills its page within 0.01" both ways`, () => {
      const k = s.unit === 'mm' ? 1 / 25.4 : 1;
      const [W, H] = PAGE[s.page];
      expect(Math.abs((2 * s.left + (s.cols - 1) * s.colPitch + s.width) * k - W)).toBeLessThanOrEqual(0.01);
      expect(Math.abs((2 * s.top + (s.rows - 1) * s.rowPitch + s.height) * k - H)).toBeLessThanOrEqual(0.01);
    });
  }
  // Avery's published count and label size for each sheet (avery.com template pages; the L-codes' sizes as listed by label
  // suppliers): outside facts, never numbers the table computes (fu 528).
  const PUBLISHED: Record<string, [number, number, number]> = {
    'avery-5160': [30, 2.625, 1], 'avery-5161': [20, 4, 1], 'avery-5162': [14, 4, 4 / 3], 'avery-5163': [10, 4, 2], 'avery-5164': [6, 4, 10 / 3],
    l7159: [24, 63.5, 33.9], l7160: [21, 63.5, 38.1], l7161: [18, 63.5, 46.6], l7162: [16, 99.1, 33.9], l7163: [14, 99.1, 38.1], l7165: [8, 99.1, 67.7],
  };
  for (const s of LABEL_STOCKS) {
    it(`${s.id}: the published count and size; pitches no smaller than the label; margins not negative`, () => {
      expect([stockCells(s), s.width, s.height]).toEqual(PUBLISHED[s.id]);
      expect(s.colPitch).toBeGreaterThanOrEqual(s.width);
      expect(s.rowPitch).toBeGreaterThanOrEqual(s.height);
      expect(Math.min(s.top, s.left)).toBeGreaterThanOrEqual(0);
    });
  }
  it('the presets, by id, Letter then A4, and the default by units (by id, not position)', () => {
    expect(LABEL_STOCKS.map((s) => s.id)).toEqual(['avery-5160', 'avery-5161', 'avery-5162', 'avery-5163', 'avery-5164', 'l7159', 'l7160', 'l7161', 'l7162', 'l7163', 'l7165']);
    expect(LABEL_STOCKS.map((s) => s.page)).toEqual(['letter', 'letter', 'letter', 'letter', 'letter', 'a4', 'a4', 'a4', 'a4', 'a4', 'a4']);
    expect(defaultStock(IMPERIAL).id).toBe('avery-5160');
    expect(defaultStock(METRIC).id).toBe('l7160');
  });
  it('cellBox: row-major, from the preset', () => {
    const s = LABEL_STOCKS[0]!;
    expect(cellBox(s, 4)).toEqual({ left: 0.1875 + 2.75, top: 0.5 + 1, width: 2.625, height: 1 });
    expect(cellBox(s, 0)).toEqual({ left: 0.1875, top: 0.5, width: 2.625, height: 1 });
  });
});

describe('labelsOf (part labels spec §2)', () => {
  const maple: BandType = { id: 'm', name: 'Maple edging 1/4"', kind: 'solid', thickness: 0.25, lengthAllowance: 0.5, material: 'maple', widthAllowance: 0.0625 };
  const shelves = [0, 1, 2].map((i) => createBoard({ id: `s${i}`, name: `Side ${i + 1}`, material: 'oak', length: 30, width: 11.25, thickness: 0.75 }));
  const shelf = createBoard({ id: 'sh', name: 'Shelf', material: 'plywood', length: 30, width: 12, thickness: 0.75, bands: [{ side: { across: 'width', from: 'max' }, type: 'm' }] });
  const cleat = createBoard({ id: 'c', name: 'Cleat', material: 'pine', length: 20, width: 3.5, thickness: 0.75 });
  const back = createBoard({ id: 'b', name: 'Back', material: 'mdf', length: 30, width: 20, thickness: 0.25 });
  const doc = flat([...shelves, shelf, cleat, back], { bandTypes: [maple] });
  const list = buildCutList(doc);
  const labels = labelsOf(doc, list);
  const rows = list.groups.flatMap((g) => g.rows);

  it('one label per piece: the total is Σ qty, every strip row included', () => {
    expect(labels).toHaveLength(rows.reduce((s, r) => s + r.qty, 0));
    expect(labels).toHaveLength(7);
    expect(new Set(labels.map((l) => l.key)).size).toBe(7);
  });
  it("every number is its row's number, never decreasing", () => {
    const byKey = new Map(rows.map((r) => [r.key, r.number]));
    for (const l of labels) expect(l.number).toBe(byKey.get(l.key.split('#')[0]!));
    for (let i = 1; i < labels.length; i += 1) expect(labels[i]!.number).toBeGreaterThanOrEqual(labels[i - 1]!.number);
  });
  const find = (name: string) => labels.find((l) => l.name === name)!;
  it('copies, sizes, materials, grain, the project', () => {
    expect(labels.filter((l) => l.material === 'Oak').map((l) => l.copy)).toEqual(['1 of 3', '2 of 3', '3 of 3']);
    expect(find('Side 2')).toMatchObject({ size: '30" × 11-1/4" × 3/4"', material: 'Oak', grain: 'grain along length', project: 'Bookcase' });
    expect(find('Cleat')).toMatchObject({ size: '20" × 3-1/2" × 3/4" (1×4)', copy: null });
    expect(find('Back').grain).toBeNull();
    expect(find('Shelf').size).toBe('30" × 11-3/4" × 3/4"');
    const strip = labels.find((l) => l.material === 'Maple')!;
    expect(strip.name).toBe(rows.find((r) => r.stripIds.length > 0)!.names[0]);
  });
  it('a banded part also prints its FINISHED size; nothing else has the key (fu 531)', () => {
    // The shelf is 30 × 12 finished, its 1/4" band on one long edge: cut 30 × 11-3/4, finished 30 × 12.
    expect(find('Shelf').finished).toBe('Finished 30" × 12"');
    for (const l of labels.filter((x) => x.name !== 'Shelf')) expect('finished' in l).toBe(false);
    // Bands on both ends and one edge: each piece its own board's size, in the project's units.
    const ends = createBoard({ id: 'e', name: 'Lid', material: 'plywood', length: 24, width: 16, thickness: 0.75, bands: [
      { side: { across: 'length', from: 'min' }, type: 'm' }, { side: { across: 'length', from: 'max' }, type: 'm' }, { side: { across: 'width', from: 'min' }, type: 'm' }] });
    const m = flat([ends], { bandTypes: [maple], units: METRIC });
    const lid = labelsOf(m, buildCutList(m)).find((l) => l.name === 'Lid')!;
    expect(lid.size).toBe('597 × 400 × 19 mm');
    expect(lid.finished).toBe('Finished 610 × 406 mm');
  });
  it("each piece prints its OWN finished size: one row (cores 23.82 and 23.84 both print 23-13/16), finished 24.02 and 24.04 don't", () => {
    const thin: BandType = { ...maple, id: 't', thickness: 0.1 };
    const ends = [{ side: { across: 'length', from: 'min' }, type: 't' }, { side: { across: 'length', from: 'max' }, type: 't' }] as Board['bands'];
    const a = createBoard({ id: 'a', name: 'A', material: 'plywood', length: 24.02, width: 10, thickness: 0.75, bands: ends });
    const b = createBoard({ id: 'b', name: 'B', material: 'plywood', length: 24.04, width: 10, thickness: 0.75, bands: ends });
    const d = flat([a, b], { bandTypes: [thin] });
    const ls = labelsOf(d, buildCutList(d)).filter((l) => l.name === 'A' || l.name === 'B');
    expect(ls[0]!.number).toBe(ls[1]!.number);
    expect(ls.map((l) => [l.name, l.size, l.finished])).toEqual([
      ['A', '23-13/16" × 10" × 3/4"', 'Finished 24" × 10"'], ['B', '23-13/16" × 10" × 3/4"', 'Finished 24-1/16" × 10"']]);
  });
  it('a metric project prints mm', () => {
    const m = flat([cleat], { units: METRIC });
    expect(labelsOf(m, buildCutList(m))[0]!.size).toBe('508 × 89 × 19 mm (1×4)');
  });
  it('an assembly placed twice: one label per copy', () => {
    const rail = createBoard({ id: 'r', name: 'Rail', material: 'cherry', length: 20, width: 3, thickness: 0.75 });
    const d1: Definition = { id: 'd1', boards: [rail], instances: [], hardware: [] };
    const inst = (i: number): Instance => ({ id: `i${i}`, name: `Frame ${i}`, definition: 'd1', position: [i * 30, 0, 0], rotation: 0 });
    const f = flatDocument({ ...createDocument('T'), definitions: [d1], instances: [inst(1), inst(2)] } as unknown as SloydDocument);
    const ls = labelsOf(f, buildCutList(f));
    expect(ls.map((l) => l.copy)).toEqual(['1 of 2', '2 of 2']);
    expect(new Set(ls.map((l) => l.name)).size).toBe(2);
  });
});

describe('glue-up piece stickers (fu 563)', () => {
  // The pieces come from Buying (`buildPurchase`'s out array), never a second rule; each follows its own part's sticker.
  const glueUpsOf = (d: FlatDocument, shop: ShopSettings = defaultShop()) => {
    const out: GlueUp[] = [];
    buildPurchase(d, buildCutList(d), shop, [], new Map(), out);
    return out;
  };
  const stickers = (d: FlatDocument, shop?: ShopSettings) => labelsOf(d, buildCutList(d), glueUpsOf(d, shop));
  const pine = (id: string, name: string, length: number, width: number, thickness = 0.75) =>
    createBoard({ id, name, material: 'pine', length, width, thickness });
  it('a too-wide Top: its sticker, then its two strips', () => {
    // Default pine's widest 3/4" is 11-1/4": 2 strips 22/2 + 1/8 = 11-1/8 wide, 40 + 1 = 41 long.
    const got = stickers(flat([pine('t', 'Top', 40, 22)]));
    expect(got.map((l) => [l.name, l.number, l.size, l.copy])).toEqual([
      ['Top', 1, '40" × 22" × 3/4"', null],
      ['Top strip 1 of 2', 1, '41" × 11-1/8" × 3/4"', null],
      ['Top strip 2 of 2', 1, '41" × 11-1/8" × 3/4"', null],
    ]);
    for (const l of got.slice(1)) {
      expect(l).toMatchObject({ material: 'Pine', grain: 'grain along length', project: 'Bookcase' });
      expect('finished' in l).toBe(false);
    }
    expect(new Set(got.map((l) => l.key)).size).toBe(3);
  });
  it('two copies: each copy\'s strips follow that copy', () => {
    const got = stickers(flat([pine('a', 'Top A', 40, 22), pine('b', 'Top B', 40, 22)]));
    expect(got.map((l) => l.name)).toEqual(['Top A', 'Top A strip 1 of 2', 'Top A strip 2 of 2', 'Top B', 'Top B strip 1 of 2', 'Top B strip 2 of 2']);
    expect(got.filter((l) => !l.name.includes('strip')).map((l) => l.copy)).toEqual(['1 of 2', '2 of 2']);
  });
  it('end-grain panel strips follow the end-grain part (walked back from the panel id)', () => {
    // fu 561's cutting board: a 1-1/2" panel 16-1/8 wide, too wide for B, glued from 2 strips.
    const size = (id: string, t: number, w: number, l: number): StockBoard => ({ id, thickness: t, width: w, length: l, price: null });
    const s0 = defaultShop();
    const shop = { ...s0, materials: { ...s0.materials, pine: { mode: 'piece' as const, stock: [size('A', 0.75, 11.25, 96), size('B', 1.5, 11.25, 96), size('Q', 3.5, 3.5, 96)] } } };
    const board = createBoard({ id: 'eg', name: 'Board', material: 'pine', length: 12, width: 16, thickness: 1.5, grain: 'thickness' });
    expect(stickers(flat([board]), shop).map((l) => l.name)).toEqual(['Board', 'Board panel strip 1 of 2', 'Board panel strip 2 of 2']);
  });
  it('no glue-up: byte for byte', () => {
    const d = flat([createBoard({ id: 'c', name: 'Cleat', material: 'pine', length: 20, width: 3.5, thickness: 0.75 }),
      createBoard({ id: 'o', name: 'Side', material: 'oak', length: 30, width: 11.25, thickness: 0.75 })]);
    expect(glueUpsOf(d)).toEqual([]);
    expect(stickers(d)).toEqual(labelsOf(d, buildCutList(d)));
  });
});

describe('pagesOf (part labels spec §3)', () => {
  const s = LABEL_STOCKS[0]!;
  const L = (n: number): PartLabel[] => Array.from({ length: n }, (_, i) => ({ key: `k${i}`, number: i + 1, name: `P${i}`, size: '', material: '', grain: null, project: '', copy: null }));
  it('31 labels on 5160: two pages, the second one label then 29 empty cells', () => {
    const p = pagesOf(L(31), s, 1);
    expect(p).toHaveLength(2);
    expect(p.every((pg) => pg.length === 30)).toBe(true);
    expect(p[1]![0]!.key).toBe('k30');
    expect(p[1]!.slice(1).every((c) => c === null)).toBe(true);
  });
  it('start at 29: cells 0..27 skipped, the first label in cell 28', () => {
    const p = pagesOf(L(4), s, 29);
    expect(p).toHaveLength(2);
    expect(p[0]!.slice(0, 28).every((c) => c === null)).toBe(true);
    expect(p[0]![28]!.key).toBe('k0');
    expect(p[1]![1]!.key).toBe('k3');
  });
  it('no labels: no pages', () => expect(pagesOf([], s, 5)).toEqual([]));
});

describe('a typed stock (fu 528)', () => {
  // 5160's grid in inches: 3 × 10 of 2.625 × 1, left 0.1875, pitch 2.75: right edge 0.1875 + 5.5 + 2.625 = 8.3125 on 8.5.
  const g: CustomGeometry = { page: 'letter', cols: 3, rows: 10, width: 2.625, height: 1, top: 0.5, left: 0.1875, colPitch: 2.75, rowPitch: 1 };
  it('a sound sheet has no fault; every preset converted to inches is sound', () => {
    expect(customFault(g, IMPERIAL)).toBeNull();
    for (const s of LABEL_STOCKS) expect(customFault(toCustom(s), IMPERIAL)).toBeNull();
  });
  it('toCustom: mm to inches exactly (L7160: 63.5 mm = 2.5")', () => {
    expect(toCustom(LABEL_STOCKS.find((s) => s.id === 'l7160')!)).toMatchObject({ page: 'a4', cols: 3, rows: 7, width: 2.5, height: 1.5 });
  });
  it('a pitch under the label size: overlap, each way', () => {
    expect(customFault({ ...g, colPitch: 2.5 }, IMPERIAL)).toBe('Labels would overlap across: the across pitch is less than the label width.');
    expect(customFault({ ...g, rowPitch: 0.9 }, IMPERIAL)).toBe('Labels would overlap down: the down pitch is less than the label height.');
  });
  it('off the page, by how much: a 4th column runs 8.3125 + 2.75 − 8.5 = 2.5625" past the right; an 11th row 0.5" past the bottom', () => {
    expect(customFault({ ...g, cols: 4 }, IMPERIAL)).toBe('The labels run 2-9/16" past the right edge of the page.');
    expect(customFault({ ...g, rows: 11 }, IMPERIAL)).toBe('The labels run 1/2" past the bottom edge of the page.');
    // Exactly to the edge is allowed: left 0.375 puts the right edge at 8.5.
    expect(customFault({ ...g, left: 0.375 }, IMPERIAL)).toBeNull();
    // A4 is narrower than... no: A4 is 8.27" wide, so 5160's grid (8.3125) runs 0.04" past it.
    expect(customFault({ ...g, page: 'a4' }, METRIC)).toBe('The labels run 1 mm past the right edge of the page.');
  });
  it('a size or pitch under 1/16": refused, in the project\'s units', () => {
    expect(customFault({ ...g, width: 0, colPitch: 2.75 }, IMPERIAL)).toBe('Label sizes and pitches must be at least 1/16".');
    expect(customFault({ ...g, rowPitch: 0.05, height: 0.05, rows: 1 }, METRIC)).toBe('Label sizes and pitches must be at least 2 mm.');
    expect(customFault({ ...g, height: 1 / 16, rowPitch: 1 / 16 }, IMPERIAL)).toBeNull();
  });
  it('the type size steps with the height: 1" 7pt, 1.33" 8pt, 2" 10pt, 3.33" 12pt', () => {
    expect([1, 4 / 3, 2, 10 / 3].map(customFontPt)).toEqual([7, 8, 10, 12]);
  });
});

describe('hardware labels (fu 531)', () => {
  it('one per type in use, from the one counter: the name, the total, the where-used line, the project', () => {
    const leg = createBoard({ id: 'l', name: 'Leg', material: 'oak', length: 28, width: 1.5, thickness: 1.5, hardware: [{ type: 'hw-s', count: 4 }] });
    const top = createBoard({ id: 't', name: 'Top', material: 'oak', length: 30, width: 12, thickness: 0.75, hardware: [{ type: 'hw-s', count: 2 }] });
    const doc: SloydDocument = { ...createDocument('Stool'), boards: [leg, top],
      hardwareTypes: [{ id: 'hw-s', name: 'Screw #8 × 1-1/4"', packSize: 100, pricePerPack: null }, { id: 'hw-u', name: 'Unused', packSize: 1, pricePerPack: null }] };
    const hw = hardwareLabelsOf(doc);
    expect(hw).toEqual([{ kind: 'hardware', key: 'hw:hw-s', name: 'Screw #8 × 1-1/4"', total: '6 in all', uses: 'Leg: 4; Top: 2', project: 'Stool' }]);
    expect(isHardwareLabel(hw[0]!)).toBe(true);
    const parts = labelsOf(flatDocument(doc), buildCutList(flatDocument(doc)));
    expect(parts.some(isHardwareLabel)).toBe(false);
    expect(hardwareLabelsOf({ ...doc, boards: [createBoard({ id: 'x', name: 'X', material: 'oak', length: 1, width: 1, thickness: 1 })] })).toEqual([]);
  });
  it('a marked biscuit type counts the biscuit joints, as the cut list does: one label, `Biscuit joints: 4`', () => {
    const doc: SloydDocument = { ...createDocument('Frame'), boards: biscuitFrame('10'),
      hardwareTypes: [{ id: 'b10', name: '#10 biscuit', packSize: 100, pricePerPack: 12, biscuit: '10' }] };
    expect(hardwareLabelsOf(doc)).toEqual([{ kind: 'hardware', key: 'hw:b10', name: '#10 biscuit', total: '4 in all', uses: 'Biscuit joints: 4', project: 'Frame' }]);
  });
});

