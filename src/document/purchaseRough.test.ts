import { createBoard, createDocument, buildCutList, flatDocument } from './document';
import { FRAME, frameParts } from './splineFixtures';
import { applySplines, splinePlan } from './splines';
import type { Board, FlatDocument } from './types';
import { buildPurchase, defaultShop, isRough, QUARTERS, quarterFor, validateShop, type MaterialBuying, type ShopSettings } from './purchase';
import { IMPERIAL, type Units } from '../units/length';

// fu 271: rough lumber in quarters. Helpers are copied from purchase.test.ts (never import a test file).
const METRIC = { display: 'metric-mm', precision: 16 } as Units;
const shopWith = (over: Record<string, MaterialBuying>): ShopSettings => {
  const s = defaultShop();
  return { ...s, materials: { ...s.materials, ...over } };
};
const docOf = (boards: Board[]): FlatDocument => ({ ...createDocument('T'), boards });
const buy = (doc: FlatDocument, shop: ShopSettings, bought = new Map<string, number>()) =>
  buildPurchase(doc, buildCutList(doc), shop, [], bought);
const walnut = (id: string, t: number) => createBoard({ id, name: id, material: 'walnut', length: 48, width: 6, thickness: t });
const W = (rough?: false): MaterialBuying => ({ mode: 'board-foot', pricePerBoardFoot: 10, wasteFactor: 1.3, ...(rough === false ? { rough } : {}) });
const O = (rough?: false): MaterialBuying => ({ mode: 'board-foot', pricePerBoardFoot: 100, wasteFactor: 1.3, ...(rough === false ? { rough } : {}) });

describe('quarterFor', () => {
  it('a part AT a class\'s surfaced thickness is that class; a hair over is the next', () => {
    expect(quarterFor(13 / 16, IMPERIAL)?.name).toBe('4/4');
    expect(quarterFor(13 / 16 + 1 / 64, IMPERIAL)?.name).toBe('5/4');
    expect(quarterFor(0.25, IMPERIAL)?.name).toBe('4/4');
    expect(quarterFor(3.75, IMPERIAL)?.name).toBe('16/4');
    expect(quarterFor(3.75 + 1 / 64, IMPERIAL)).toBeNull();
  });
  it('metric reads whole mm: 21 mm and 13/16" (20.64 mm) are both 4/4', () => {
    expect(quarterFor(21 / 25.4, METRIC)?.name).toBe('4/4');
  });
  it('the table is the NHLA one', () => {
    expect(QUARTERS.map((q) => [q.name, q.tally, q.surfaced * 16])).toEqual([
      ['4/4', 1, 13], ['5/4', 1.25, 17], ['6/4', 1.5, 21], ['8/4', 2, 28], ['10/4', 2.5, 35], ['12/4', 3, 44], ['16/4', 4, 60]]);
  });
  it('isRough: only an explicit false turns it off', () => {
    expect(isRough(W())).toBe(true);
    expect(isRough(W(false))).toBe(false);
    expect(isRough({ mode: 'sheet', pricePerSheet: null })).toBe(false);
  });
});

describe('Buying a board-foot material rough', () => {
  it('default (no rough key): a 3/4" part is tallied at 1"', () => {
    // 48 x 6 = 288 in² x 1" = 288 in³ = 2 bd ft; x 1.3 = 2.60; x $10 = $26.
    const bought = new Map<string, number>();
    const p = buy(docOf([walnut('a', 0.75)]), shopWith({ walnut: W() }), bought);
    expect(p.entries[0]!.lines).toEqual(['Walnut — 4/4 (3/4" parts): buy 2.60 bd ft (2.00 bd ft net × 1.3) · $26.00']);
    expect(p.entries[0]!.cost).toBeCloseTo(26, 12);
    expect(bought.get('walnut')).toBeCloseTo(2.6 * 144, 9);
  });
  it('3/4" and 5/8" share 4/4; 1-1/2" needs 8/4 (6/4 surfaces 1-5/16")', () => {
    // 4/4: (288 + 288) in² x 1" = 576 in³ = 4 bd ft; 8/4: 288 in² x 2" = 576 in³ = 4 bd ft. Each x 1.3 = 5.20, $52.00.
    const p = buy(docOf([walnut('a', 0.75), walnut('b', 0.625), walnut('c', 1.5)]), shopWith({ walnut: W() }));
    expect(p.entries[0]!.lines).toEqual([
      'Walnut — 4/4 (5/8", 3/4" parts): buy 5.20 bd ft (4.00 bd ft net × 1.3) · $52.00',
      'Walnut — 8/4 (1-1/2" parts): buy 5.20 bd ft (4.00 bd ft net × 1.3) · $52.00',
    ]);
    expect(p.entries[0]!.notes).toEqual([]);
  });
  it('a part past 16/4 keeps its own line at its own thickness, with one note', () => {
    // 288 in² x 4" = 1152 in³ = 8 bd ft; x 1.3 = 10.40; $104.
    const p = buy(docOf([walnut('a', 4)]), shopWith({ walnut: W() }));
    expect(p.entries[0]!.lines).toEqual(['Walnut — 4": buy 10.40 bd ft (8.00 bd ft net × 1.3) · $104.00']);
    expect(p.entries[0]!.notes).toEqual(['Walnut — 4": thicker than 16/4, priced at its own thickness']);
  });

  const frame = (material: string, splined = true): FlatDocument => {
    const doc = { ...createDocument('F'), boards: frameParts().map((b) => ({ ...b, material })) };
    if (!splined) return flatDocument(doc);
    const plan = splinePlan(doc, FRAME, { count: 1, kerf: null, depth: null, stops: [null, null], through: false, material: null });
    if (typeof plan === 'string') throw new Error(plan);
    return flatDocument(applySplines(doc, plan));
  };
  // The frame: parts 72 in² of 3/4" (54 in³ finished); four splines 1-7/16 x 3/4 x 1/8 = 4 x 0.1348 = 0.5390625 in³ net.
  it('folded splines: the parts are tallied, the splines add their NET volume', () => {
    // (72 x 1 + 0.5390625) = 72.5390625 in³ = 0.5037 bd ft; x 1.3 = 94.30078 in³ = 0.6549 bd ft; x $100 = $65.49.
    const p = buy(frame('oak'), shopWith({ oak: O() }));
    expect(p.entries[0]!.lines).toEqual(['Oak — 4/4 (3/4" parts) with the 1/8" splines: buy 0.65 bd ft (0.50 bd ft net × 1.3) · $65.49']);
  });
  it('a spline-only material gets its own line, tallied at 1"', () => {
    const doc = { ...createDocument('F'), boards: frameParts().map((b) => ({ ...b, material: 'maple' })) };
    const plan = splinePlan(doc, FRAME, { count: 1, kerf: null, depth: null, stops: [null, null], through: false, material: 'walnut' });
    if (typeof plan === 'string') throw new Error(plan);
    // Area 0.5390625 / (1/8) = 4.3125 in² x 1" = 4.3125 in³ = 0.02995 bd ft; x 1.2 = 5.175 in³ = 0.03594 bd ft; x $100 = $3.59.
    const shop = shopWith({ walnut: { mode: 'board-foot', pricePerBoardFoot: 100, wasteFactor: 1.2 } });
    const p = buy(flatDocument(applySplines(doc, plan)), shop);
    expect(p.entries.find((e) => e.material === 'walnut')!.lines).toEqual(['Walnut 4/4 — 1/8" splines: buy 0.04 bd ft (0.03 bd ft net × 1.2) · $3.59']);
  });
});

describe('rough: false is today\'s Buying, byte for byte', () => {
  it('plain parts', () => {
    // 3/4": 216 in³ = 1.5 bd ft net, 1.95 buy, $19.50. 5/8": 180 in³ = 1.25 net, 1.625 buy, $16.25. 1-1/2": 432 in³ = 3 net, 3.90, $39.
    const p = buy(docOf([walnut('a', 0.75), walnut('b', 0.625), walnut('c', 1.5)]), shopWith({ walnut: W(false) }));
    expect(p.entries[0]!.lines).toEqual([
      'Walnut — 1-1/2": buy 3.90 bd ft (3.00 bd ft net × 1.3) · $39.00',
      'Walnut — 3/4": buy 1.95 bd ft (1.50 bd ft net × 1.3) · $19.50',
      'Walnut — 5/8": buy 1.63 bd ft (1.25 bd ft net × 1.3) · $16.25',
    ]);
    expect(p.entries[0]!.notes).toEqual([]);
  });
  it('a too-thick part: no note', () => {
    const p = buy(docOf([walnut('a', 4)]), shopWith({ walnut: W(false) }));
    expect(p.entries[0]!.lines).toEqual(['Walnut — 4": buy 10.40 bd ft (8.00 bd ft net × 1.3) · $104.00']);
    expect(p.entries[0]!.notes).toEqual([]);
  });
  it('folded splines', () => {
    // (54 + 0.5390625) = 54.5390625 in³ = 0.3787 bd ft net; x 1.3 = 70.90078 in³ = 0.4924 bd ft; x $100 = $49.24.
    const doc = { ...createDocument('F'), boards: frameParts().map((b) => ({ ...b, material: 'oak' })) };
    const plan = splinePlan(doc, FRAME, { count: 1, kerf: null, depth: null, stops: [null, null], through: false, material: null });
    if (typeof plan === 'string') throw new Error(plan);
    const p = buy(flatDocument(applySplines(doc, plan)), shopWith({ oak: O(false) }));
    expect(p.entries[0]!.lines).toEqual(['Oak — 3/4" with the 1/8" splines: buy 0.49 bd ft (0.38 bd ft net × 1.3) · $49.24']);
  });
});

describe('validateShop: the rough setting', () => {
  const read = (rough: unknown) => validateShop({ layout: 1, materials: { walnut: { mode: 'board-foot', pricePerBoardFoot: 10, wasteFactor: 1.3, rough } } });
  it('keeps rough: false', () => {
    expect(read(false).settings.materials.walnut).toEqual({ mode: 'board-foot', pricePerBoardFoot: 10, wasteFactor: 1.3, rough: false });
  });
  it.each([true, 'no', 0, null])('reads %p as absent (on), the entry still valid', (v) => {
    const r = read(v);
    expect(r.ok).toBe(true);
    expect(r.settings.materials.walnut).toEqual({ mode: 'board-foot', pricePerBoardFoot: 10, wasteFactor: 1.3 });
    expect('rough' in r.settings.materials.walnut!).toBe(false);
  });
});
