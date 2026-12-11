import { formatMoney } from '../units/quantity';
import { describe, expect, it } from 'vitest';
import { buildCutList, createDocument, flatDocument, migrateDocument } from './document';
import type { Board, Definition, FlatDocument, SloydDocument } from './types';
import { doorFrame, withMortisePatch } from './looseTenonFixtures';
import { looseTenonJoints } from './looseTenons';
import { buildPurchase, defaultShop, type MaterialBuying, type ShopSettings } from './purchase';
import { applyKeys, keyPlan } from './keyedMiters';
import { FRAME, frameParts } from './splineFixtures';
import { formatLength } from '../units/length';

// Loose tenons (fu 674, spec §5; Task 4): the cut list's Loose tenons block and Buying's packing of its pieces.

const METRIC = { display: 'metric-mm', precision: 16 } as const;
const LINE = '4 × 2" × 2" × 1/4", Pine, loose tenons';
const shopWith = (over: Record<string, MaterialBuying>): ShopSettings => {
  const s = defaultShop();
  return { ...s, materials: { ...s.materials, ...over } };
};

describe('the Loose tenons block (spec §5)', () => {
  it('the door frame (4 equal pairs): ONE row of 4, `4 × 2" × 2" × 1/4", Pine, loose tenons`', () => {
    const list = buildCutList(doorFrame());
    const rows = list.looseTenons!.rows;
    expect(rows).toHaveLength(1);
    // L = hA + hB = (1 1/16 − 1/16) × 2 = 2, already on the grid.
    expect(rows[0]).toMatchObject({ qty: 4, length: 2, width: 2, thickness: 0.25, material: 'pine', line: LINE });
  });

  it('the pieces: one plain Board per tenon, `length` × `width` × `thickness`, grain along the length, never a part', () => {
    const list = buildCutList(doorFrame());
    const pieces = list.looseTenons!.pieces;
    expect(pieces).toHaveLength(4);
    for (const p of pieces) {
      expect(p).toMatchObject({ length: 2, width: 2, thickness: 0.25, grain: 'length', material: 'pine', name: `Loose tenons, row ${list.looseTenons!.rows[0]!.number}` });
      expect(p.id.startsWith('#loose:')).toBe(true);
    }
    expect(new Set(pieces.map((p) => p.id)).size).toBe(4);
    expect(list.looseTenons!.rows[0]!.pieceIds).toEqual(pieces.map((p) => p.id));
  });

  it('numbered after the last part row', () => {
    const list = buildCutList(doorFrame());
    const last = Math.max(...list.groups.flatMap((g) => g.rows.map((r) => r.number)));
    expect(list.looseTenons!.rows[0]!.number).toBe(last + 1);
  });

  it('numbered after the Keys block when there is one (one series)', () => {
    const keyedDoc = { ...createDocument('K'), boards: frameParts() };
    const p = keyPlan(keyedDoc, FRAME, { count: 1, kerf: 0.125, depth: 0.5, material: null });
    if (typeof p === 'string') throw new Error(p);
    const keyed = (applyKeys(keyedDoc, p).boards as Board[])
      .map((b) => ({ ...b, position: [b.position[0] + 40, b.position[1], b.position[2]] as Board['position'] }));
    const doc: FlatDocument = { ...doorFrame(), boards: [...doorFrame().boards, ...keyed] };
    const list = buildCutList(doc);
    const lastKey = list.keys!.rows.at(-1)!.number;
    expect(list.looseTenons!.rows[0]!.number).toBe(lastKey + 1);
    expect(list.looseTenons!.pieces[0]!.id).toBe(`#loose:${lastKey + 1}.1`);
  });

  it('two sizes are two rows, the larger first; numbered on in order', () => {
    // The top joints' four mortises 3/4" + 1/16" deep: L = 1 1/2" (two pairs), the bottom pair stays L = 2".
    let flat = doorFrame();
    for (const [i, id] of [[0, 'sl-t'], [1, 'sr-t'], [3, 'rt-0'], [3, 'rt-1']] as const) flat = withMortisePatch(flat, i, id, { depth: 0.75 + 1 / 16 });
    const list = buildCutList(flat);
    const rows = list.looseTenons!.rows;
    expect(rows.map((r) => [r.qty, r.length])).toEqual([[2, 2], [2, 1.5]]);
    expect(rows[1]!.number).toBe(rows[0]!.number + 1);
    expect(rows[1]!.line).toBe('2 × 1-1/2" × 2" × 1/4", Pine, loose tenons');
  });

  it('a blank is rounded UP to the grid, never short: an off-grid depth prints the next 1/16"', () => {
    // Each of one joint's two mortises 1/64" deeper: L = 2 1/32" → 2 1/16".
    let flat = doorFrame();
    flat = withMortisePatch(flat, 0, 'sl-b', { depth: 1 + 1 / 16 + 1 / 64 });
    flat = withMortisePatch(flat, 2, 'rb-0', { depth: 1 + 1 / 16 + 1 / 64 });
    const rows = buildCutList(flat).looseTenons!.rows;
    expect(rows.map((r) => [r.qty, r.length])).toEqual([[1, 2 + 1 / 16], [3, 2]]);
    expect(rows[0]!.line).toBe('1 × 2-1/16" × 2" × 1/4", Pine, loose tenons');
  });

  it('Ruling 7: two tenons whose exact lengths differ but share one blank are ONE row (grouped by the blank, as keys are)', () => {
    // One joint's halves 1/64" deeper each (L = 2 1/32"), another's 1/128" (L = 2 1/64"): both blanks 2 1/16".
    let flat = doorFrame();
    flat = withMortisePatch(flat, 0, 'sl-b', { depth: 1 + 1 / 16 + 1 / 64 });
    flat = withMortisePatch(flat, 2, 'rb-0', { depth: 1 + 1 / 16 + 1 / 64 });
    flat = withMortisePatch(flat, 1, 'sr-b', { depth: 1 + 1 / 16 + 1 / 128 });
    flat = withMortisePatch(flat, 2, 'rb-1', { depth: 1 + 1 / 16 + 1 / 128 });
    const rows = buildCutList(flat).looseTenons!.rows;
    expect(rows.map((r) => [r.qty, r.length])).toEqual([[2, 2 + 1 / 16], [2, 2]]);
    expect(rows[0]!.line).toBe('2 × 2-1/16" × 2" × 1/4", Pine, loose tenons');
  });

  it('a metric frame prints whole mm: `4 × 50 mm × 50 mm × 6 mm, Pine, loose tenons`', () => {
    const flat = doorFrame(METRIC);
    const r = buildCutList(flat).looseTenons!.rows[0]!;
    expect(r.line).toBe('4 × 50 mm × 50 mm × 6 mm, Pine, loose tenons');
    expect(formatLength(r.length, METRIC)).toBe('50 mm');
  });

  it('two materials are two rows, by material label (part A\'s material names the tenon)', () => {
    const flat = doorFrame();
    // Stiles (part A of every joint) oak on the left, walnut on the right.
    const mixed: FlatDocument = { ...flat, boards: flat.boards.map((b, i) => (i === 0 ? { ...b, material: 'walnut' } : i === 1 ? { ...b, material: 'oak' } : b)) };
    const rows = buildCutList(mixed).looseTenons!.rows;
    expect(rows.map((r) => [r.material, r.qty])).toEqual([['oak', 2], ['walnut', 2]]);
  });

  it('every Definition copy counts: two placed frames are ONE row of 8', () => {
    const d: Definition = { id: 'd', boards: doorFrame().boards, instances: [], hardware: [] };
    const doc = migrateDocument({ ...createDocument('Two'), definitions: [d], instances: [
      { id: 'i1', name: 'Door 1', definition: 'd', position: [0, 0, 0], rotation: 0 },
      { id: 'i2', name: 'Door 2', definition: 'd', position: [40, 0, 0], rotation: 0 },
    ] });
    const rows = buildCutList(flatDocument(doc)).looseTenons!.rows;
    expect(rows.map((r) => r.qty)).toEqual([8]);
    expect(rows[0]!.line).toBe('8 × 2" × 2" × 1/4", Pine, loose tenons');
  });

  it('hidden parts count (inv 43): a saved view hiding both rails leaves the block as it was', () => {
    const doc: SloydDocument = { ...doorFrame(), views: [{ id: 'v', name: 'V', camera: { ortho: false, position: [0, 0, 40], target: [0, 0, 0] }, section: null, explode: 0, hidden: ['rail-b', 'rail-t'] }] };
    expect(buildCutList(flatDocument(migrateDocument(doc))).looseTenons!.rows[0]!.line).toBe(LINE);
  });

  it('an unpaired mortise lists no row: a lone stile and rail apart', () => {
    const flat = doorFrame();
    const apart: FlatDocument = { ...flat, boards: [flat.boards[0]!, { ...flat.boards[2]!, position: [10, 3, 0] }] };
    expect(looseTenonJoints(apart)).toEqual([]);
    expect('looseTenons' in buildCutList(apart)).toBe(false);
  });

  it('identity: a loose-free cut list has no `looseTenons` key', () => {
    expect('looseTenons' in buildCutList({ ...createDocument('F'), boards: frameParts() })).toBe(false);
    const flat = doorFrame();
    expect('looseTenons' in buildCutList({ ...flat, boards: flat.boards.map((b) => ({ ...b, mortises: undefined })) })).toBe(false);
  });
});

describe('Buying buys the loose tenons (spec §5)', () => {
  const buy = (doc: FlatDocument, shop = defaultShop()) => {
    const list = buildCutList(doc);
    return { list, p: buildPurchase(doc, list, shop) };
  };
  const placedIds = (p: ReturnType<typeof buildPurchase>) =>
    p.entries.flatMap((e) => e.layouts.flatMap((l) => l.nesting.sheets.flatMap((s) => s.parts.map((q) => q.boardId))));
  const inMaterial = (m: string) => { const f = doorFrame(); return { ...f, boards: f.boards.map((b) => ({ ...b, material: m })) }; };
  const plain = (m: string) => { const f = inMaterial(m); return { ...f, boards: f.boards.map((b) => ({ ...b, mortises: undefined })) }; };

  it('by the piece (pine): each tenon is a piece packed with the parts, its planing note said once', () => {
    const { list, p } = buy(doorFrame());
    const pieces = list.looseTenons!.pieces.map((b) => b.id);
    expect(placedIds(p)).toEqual(expect.arrayContaining([...pieces, 'stile-l', 'stile-r', 'rail-b', 'rail-t']));
    expect(placedIds(p)).toHaveLength(8);
    const n = list.looseTenons!.rows[0]!.number;
    expect(p.entries[0]!.notes.filter((s) => s.includes('Loose tenons'))).toEqual([`Loose tenons, row ${n}: resaw or plane 3/4" stock to 1/4", grain along the tenon`]);
  });

  it('by the board foot (oak): the loose tenons FOLD into the thinnest line at least as thick, named, net × waste, priced (fu 786)', () => {
    // fu 271: finished-thickness pricing, as this test was written
    const shop = shopWith({ oak: { mode: 'board-foot', pricePerBoardFoot: 1000, wasteFactor: 1.3, rough: false } });
    const { list, p } = buy(inMaterial('oak'), shop);
    const net = list.looseTenons!.pieces.reduce((n, b) => n + b.length * b.width * b.thickness, 0);
    expect(net).toBe(4 * 2 * 2 * 0.25);
    const lines = p.entries[0]!.lines;
    const plainLines = buy(plain('oak'), shop).p.entries[0]!.lines;
    expect(lines).toHaveLength(plainLines.length);
    const host = [...list.groups].filter((g) => g.material === 'oak' && g.thickness >= 0.25).sort((a, b) => a.thickness - b.thickness)[0]!;
    const i = list.groups.filter((g) => g.material === 'oak').indexOf(host);
    const bf = (x: number) => (x / 144).toFixed(2);
    const total = host.stockInches + net;
    expect(lines[i]).toBe(`${host.label} with the 1/4" loose tenons: buy ${bf(total * 1.3)} bd ft (${bf(total)} bd ft net × 1.3) · ${formatMoney((total * 1.3 / 144) * 1000)}`);
    expect(lines.filter((_, j) => j !== i)).toEqual(plainLines.filter((_, j) => j !== i));
  });

  it('by the sheet (plywood): the tenons nest on their own sheet', () => {
    const shop = shopWith({ plywood: { mode: 'sheet', pricePerSheet: 20 } });
    const { list, p } = buy(inMaterial('plywood'), shop);
    const e = p.entries[0]!;
    expect(e.lines.at(-1)).toBe('Plywood — 1/4" loose tenons: buy 1 sheet · $20.00');
    expect(e.layouts.map((l) => l.key)).toContain('loose|0.25');
    const layout = e.layouts.find((l) => l.key === 'loose|0.25')!;
    expect(layout.nesting.sheets[0]!.parts.map((q) => q.boardId).sort()).toEqual(list.looseTenons!.pieces.map((b) => b.id).sort());
  });

  it('identity: a loose-free frame buys exactly as before', () => {
    const shop = shopWith({ oak: { mode: 'board-foot', pricePerBoardFoot: 10, wasteFactor: 1.3 } });
    const { p } = buy(plain('oak'), shop);
    expect(p.entries[0]!.lines.some((l) => l.includes('loose'))).toBe(false);
  });
});

/*
 * Round-ended mortises Task 7 (spec §8, fu 898): the words. Drafts for the copy review.
 */
describe('round loose tenons on the cut list and in Buying (fu 898)', () => {
  const round = (flat: FlatDocument, only?: (b: Board) => boolean): FlatDocument => ({
    ...flat, boards: flat.boards.map((b) => (!b.mortises || (only && !only(b)) ? b : { ...b, mortises: b.mortises.map((m) => ({ ...m, ends: 'round' as const })) })),
  });
  it('a round row keeps the blank\'s numbers and says the edges are rounded; the square line is unchanged', () => {
    expect(buildCutList(doorFrame()).looseTenons!.rows[0]!.line).toBe(LINE);
    const r = buildCutList(round(doorFrame())).looseTenons!.rows[0]!;
    expect(r).toMatchObject({ qty: 4, length: 2, width: 2, thickness: 0.25, round: true });
    expect(r.line).toBe('4 × 2" × 2" × 1/4", Pine, loose tenons, edges rounded');
    expect('round' in buildCutList(doorFrame()).looseTenons!.rows[0]!).toBe(false);
  });
  it('round and square tenons of one size are TWO rows', () => {
    // Only the top rail's two joints round (both halves: its mortises and the stiles' facing it are found by joint).
    const flat = doorFrame();
    const j = looseTenonJoints(flat).filter((x) => [x.a, x.b].some((i) => flat.boards[i]!.id === 'rail-t'));
    const ids = new Set(j.flatMap((x) => x.pairs.flatMap((p) => [p.ma, p.mb])));
    const mixed = { ...flat, boards: flat.boards.map((b) => ({ ...b, mortises: b.mortises?.map((m) => (ids.has(m.id) ? { ...m, ends: 'round' as const } : m)) })) };
    const rows = buildCutList(mixed).looseTenons!.rows;
    expect(rows.map((r) => r.qty).sort()).toEqual([2, 2]);
    expect(rows.filter((r) => r.round)).toHaveLength(1);
  });
  it('metric round row: whole mm, edges rounded', () => {
    expect(buildCutList(round(doorFrame(METRIC))).looseTenons!.rows[0]!.line).toBe('4 × 50 mm × 50 mm × 6 mm, Pine, loose tenons, edges rounded');
  });
  it('Buying: a round row\'s planing note says to round over both edges to a half-round; the square note is unchanged', () => {
    const flat = round(doorFrame());
    const list = buildCutList(flat);
    const p = buildPurchase(flat, list, defaultShop());
    const n = list.looseTenons!.rows[0]!.number;
    expect(p.entries[0]!.notes.filter((s) => s.includes('Loose tenons'))).toEqual([`Loose tenons, row ${n}: resaw or plane 3/4" stock to 1/4", grain along the tenon; round over both edges to a half-round`]);
  });  it('Buying: a round tenon from stock its thickness already says only to round the edges', () => {
    const flat = round(doorFrame());
    const list = buildCutList(flat);
    const stock = [{ id: 'q', thickness: 0.25, width: 3.5, length: 48, price: null }, { id: 's', thickness: 0.75, width: 3.5, length: 96, price: null }];
    const p = buildPurchase(flat, list, shopWith({ pine: { mode: 'piece', stock } }));
    const n = list.looseTenons!.rows[0]!.number;
    expect(p.entries[0]!.notes.filter((s) => s.includes('Loose tenons'))).toEqual([`Loose tenons, row ${n}: round over both edges to a half-round`]);
  });
});
