import { describe, expect, it } from 'vitest';
import { buildCutList, createBoard, createDocument, flatDocument, migrateDocument } from './document';
import type { Board, Definition, FlatDocument, RectTenon, SloydDocument } from './types';
import { ceilToGrid } from './splines';
import { doorFrame } from './looseTenonFixtures';
import { formatLength } from '../units/length';

// Wedges as cut-list pieces (fu 751, Task 1): the Wedges block, a row per exact blank, each wedge a piece.

const METRIC = { display: 'metric-mm', precision: 16 } as const;
const TENON = {
  id: 't', end: 'max', length: 2, width: 3, widthFrom: 'min', widthInset: 1, thickness: 0.5, thicknessFrom: 'min', thicknessInset: 0.25,
  wedges: 2, wedgeDepth: 1.5, wedgeKerf: 1 / 16,
} as const satisfies RectTenon;
/** weight.test.ts' wedged apron: 20" × 5" × 1" oak, one 2" through tenon carrying two 1/16" kerfs 1 1/2" deep. */
const apron = (t: Partial<RectTenon> = {}, over: Partial<Board> = {}): Board =>
  createBoard({ material: 'oak', length: 20, width: 5, thickness: 1, rectTenons: [{ ...TENON, ...t }], ...over });
const flat = (boards: Board[], over: Partial<Omit<SloydDocument, 'boards'>> = {}): FlatDocument => ({ ...createDocument('Wedges'), boards, ...over });
const listOf = (boards: Board[], over: Partial<Omit<SloydDocument, 'boards'>> = {}) => buildCutList(flat(boards, over));

describe('the Wedges block (fu 751)', () => {
  it('one wedged tenon: one row, qty 2, `2 × 2" × 1/2" × 3/16", Oak, cut to a wedge, trim flush`', () => {
    const rows = listOf([apron()]).wedges!.rows;
    expect(rows).toHaveLength(1);
    expect(rows[0]!.line).toBe('2 × 2" × 1/2" × 3/16", Oak, cut to a wedge, trim flush');
    expect(rows[0]).toMatchObject({ qty: 2, length: 2, width: 0.5, thickness: 0.1875, material: 'oak' });
  });

  it('the fat end: 3 × kerf (1/8" → 3/8"), floored at 3/16" (1/32" → 3/16")', () => {
    const wide = listOf([apron({ wedgeKerf: 1 / 8 })]).wedges!.rows[0]!;
    expect(wide.thickness).toBe(3 / 8);
    expect(wide.line).toBe('2 × 2" × 1/2" × 3/8", Oak, cut to a wedge, trim flush');
    const thin = listOf([apron({ wedgeKerf: 1 / 32 })]).wedges!.rows[0]!;
    expect(thin.thickness).toBe(3 / 16);
    expect(thin.line).toBe('2 × 2" × 1/2" × 3/16", Oak, cut to a wedge, trim flush');
  });

  it('the length is never short: wedgeDepth 1.53 → ceilToGrid(2.03), ≥ 2.03 (imperial)', () => {
    const list = listOf([apron({ wedgeDepth: 1.53 })]);
    const r = list.wedges!.rows[0]!;
    expect(r.length).toBe(ceilToGrid(2.03, flat([]).units));
    expect(r.length).toBe(2 + 1 / 16);
    expect(r.length).toBeGreaterThanOrEqual(2.03);
    expect(r.line).toBe('2 × 2-1/16" × 1/2" × 3/16", Oak, cut to a wedge, trim flush');
    for (const p of list.wedges!.pieces) expect(p.length).toBeGreaterThanOrEqual(2.03);
  });

  it('the length is never short in a metric document: 2.03" → 52 mm, the line in mm', () => {
    const list = listOf([apron({ wedgeDepth: 1.53 })], { units: METRIC });
    const r = list.wedges!.rows[0]!;
    expect(r.length).toBe(ceilToGrid(2.03, METRIC));
    expect(r.length).toBeGreaterThanOrEqual(2.03);
    expect(formatLength(r.length, METRIC)).toBe('52 mm');
    expect(r.line).toBe('2 × 52 mm × 13 mm × 5 mm, Oak, cut to a wedge, trim flush');
    for (const p of list.wedges!.pieces) expect(p.length).toBeGreaterThanOrEqual(2.03);
  });

  it('a piece is never short of its printed blank: length and width rounded UP to the display tick (coarse imperial, metric)', () => {
    const coarse = listOf([apron({ wedgeDepth: 1.53 })], { units: { display: 'imperial-fractional', precision: 4 } }).wedges!;
    // The fat end is a blank size, rounded UP to the tick (controller ruling): 3/16" reads 1/4" at a 1/4" display.
    expect(coarse.rows[0]!.line).toBe('2 × 2-1/4" × 1/2" × 1/4", Oak, cut to a wedge, trim flush');
    for (const p of coarse.pieces) expect(p.length).toBe(2.25);
    const metric = listOf([apron()], { units: METRIC }).wedges!;
    expect(metric.rows[0]!.width).toBe(0.5);
    for (const p of metric.pieces) expect(p.width).toBe(13 / 25.4);
  });

  it('the fat end is a BLANK size, never short: kerf 0.13 → 0.39" prints 1/2" at 1/8" precision (never the nearest 3/8"), piece thickness ceiled', () => {
    // 0.39" lies between the 3/8" and 1/2" ticks, nearer 3/8": nearest rounding would read it short. (The brief's kerf 0.07 → 0.21"
    // cannot tell: 0.21" is nearer 1/4" too, and 3/16" is no 1/8" tick.)
    const w = listOf([apron({ wedgeKerf: 0.13 })], { units: { display: 'imperial-fractional', precision: 8 } }).wedges!;
    // The row keeps the EXACT thickness (inv 18); the line and every piece read the ceiled blank.
    expect(w.rows[0]!.thickness).toBeCloseTo(0.39, 12);
    expect(w.rows[0]!.line).toBe('2 × 2" × 1/2" × 1/2", Oak, cut to a wedge, trim flush');
    for (const p of w.pieces) expect(p.thickness).toBe(0.5);
  });

  it('the pieces: one Board per wedge, grain along the length, ids `#wedge:N.i` unique, the row\'s pieceIds', () => {
    const w = listOf([apron()]).wedges!;
    expect(w.pieces).toHaveLength(2);
    for (const p of w.pieces) {
      expect(p).toMatchObject({ length: 2, width: 0.5, thickness: 0.1875, grain: 'length', material: 'oak' });
      expect(p.id.startsWith('#wedge:')).toBe(true);
    }
    const n = w.rows[0]!.number;
    expect(w.pieces.map((p) => p.id)).toEqual([`#wedge:${n}.1`, `#wedge:${n}.2`]);
    expect(w.pieces.map((p) => p.name)).toEqual([`Wedges, row ${n}`, `Wedges, row ${n}`]);
    expect(w.rows[0]!.pieceIds).toEqual(w.pieces.map((p) => p.id));
  });

  it('two parts with equal tenons are one row of 4; a different kerf is a second row, sorted by material then size descending', () => {
    const same = listOf([apron(), apron({}, { position: [0, 10, 0] })]).wedges!.rows;
    expect(same.map((r) => r.qty)).toEqual([4]);
    // One material: the fatter blank first; across materials, by label (Oak, Pine, Walnut) whatever the board order.
    const kerfs = listOf([apron(), apron({ wedgeKerf: 1 / 8 }, { position: [0, 10, 0] })]).wedges!.rows;
    expect(kerfs.map((r) => [r.qty, r.thickness])).toEqual([[2, 3 / 8], [2, 3 / 16]]);
    expect(kerfs.map((r) => r.number)).toEqual([kerfs[0]!.number, kerfs[0]!.number + 1]);
    const mats = listOf([apron({}, { material: 'walnut' }), apron({ wedgeKerf: 1 / 8 }, { position: [0, 10, 0], material: 'pine' }), apron({}, { position: [0, 20, 0] })]).wedges!.rows;
    expect(mats.map((r) => [r.material, r.thickness])).toEqual([['oak', 3 / 16], ['pine', 3 / 8], ['walnut', 3 / 16]]);
  });

  it('numbered after the parts when no other block: the first wedge row is the last part row + 1', () => {
    const list = listOf([apron()]);
    const last = Math.max(...list.groups.flatMap((g) => g.rows.map((r) => r.number)));
    expect(list.wedges!.rows[0]!.number).toBe(last + 1);
  });

  it('numbered after the Loose tenons block (one series)', () => {
    const frame = doorFrame();
    const list = buildCutList({ ...frame, boards: [...frame.boards, apron({}, { id: 'apron', position: [100, 0, 0] })] });
    const loose = list.looseTenons!.rows;
    expect(loose.length).toBeGreaterThan(0);
    const lastLoose = Math.max(...loose.map((r) => r.number));
    const lastPart = Math.max(...list.groups.flatMap((g) => g.rows.map((r) => r.number)));
    expect(lastLoose).toBeGreaterThan(lastPart);
    expect(list.wedges!.rows[0]!.number).toBe(lastLoose + 1);
    expect(list.wedges!.pieces[0]!.id).toBe(`#wedge:${lastLoose + 1}.1`);
  });

  it('every Definition copy counts: a Definition placed twice is twice the wedges, one row', () => {
    const d: Definition = { id: 'd', boards: [apron({}, { id: 'a' })], instances: [], hardware: [] };
    const doc = migrateDocument({ ...createDocument('Two'), definitions: [d], instances: [
      { id: 'i1', name: 'Table 1', definition: 'd', position: [0, 0, 0], rotation: 0 },
      { id: 'i2', name: 'Table 2', definition: 'd', position: [40, 0, 0], rotation: 0 },
    ] });
    const rows = buildCutList(flatDocument(doc)).wedges!.rows;
    expect(rows.map((r) => r.qty)).toEqual([4]);
    expect(rows[0]!.line).toBe('4 × 2" × 1/2" × 3/16", Oak, cut to a wedge, trim flush');
  });

  it('a FAULTED wedged tenon (wedgeDepth 2.5 ≥ its length 2) builds no kerfs and lists no wedges: no key', () => {
    const list = listOf([apron({ wedgeDepth: 2.5 })]);
    expect('wedges' in list).toBe(false);
  });

  it('no wedged tenon: no `wedges` key at all (never [] or undefined)', () => {
    const { wedges: _w, wedgeDepth: _d, wedgeKerf: _k, ...plain } = TENON;
    expect('wedges' in listOf([createBoard({ material: 'oak', length: 20, width: 5, thickness: 1, rectTenons: [plain] })])).toBe(false);
    expect('wedges' in listOf([createBoard({ material: 'oak' })])).toBe(false);
    expect('wedges' in listOf([])).toBe(false);
  });
});
