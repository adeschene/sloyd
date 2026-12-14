import { createBoard, createDocument, buildCutList, flatDocument } from './document';
import { FRAME, frameParts } from './splineFixtures';
import { applySplines, splinePlan } from './splines';
import type { Board, FlatDocument } from './types';
import { buildPurchase, defaultShop, validateShop, type MaterialBuying, type ShopSettings } from './purchase';
import type { Units } from '../units/length';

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

// The classes are module-private; they are exercised through Buying's lines. Each case buys ONE walnut part (48 x 6 x t, $10, x1.3)
// and reads the label of its line.
const labelOf = (t: number, units?: Units) => {
  const d = docOf([walnut('a', t)]);
  const p = buy(units ? { ...d, units } : d, shopWith({ walnut: W() }));
  return { head: p.entries[0]!.lines[0]!.split(':')[0]!, notes: p.entries[0]!.notes };
};
describe('the quarter classes, through Buying', () => {
  it('a part AT a class\'s surfaced thickness, or reading the same, is that class; one reading thicker is the next', () => {
    expect(labelOf(13 / 16).head).toBe('Walnut — 4/4 (13/16" parts)');
    // Thicknesses print at 1/16": 13/16" + 1/64 reads 13/16", so it is 4/4 (the user's ruling 2026-12-14, fu 559's final review:
    // a thickness that reads the same counts as fitting); 13/16" + 1/16 reads 7/8", so 5/4.
    expect(labelOf(13 / 16 + 1 / 64).head).toBe('Walnut — 4/4 (13/16" parts)');
    expect(labelOf(13 / 16 + 1 / 16).head).toBe('Walnut — 5/4 (7/8" parts)');
    expect(labelOf(0.25).head).toBe('Walnut — 4/4 (1/4" parts)');
    expect(labelOf(3.75).head).toBe('Walnut — 16/4 (3-3/4" parts)');
  });
  it('a part reading past 16/4 has no class: its own line and the note; a hair over that still reads 3-3/4" is 16/4', () => {
    const r = labelOf(3.75 + 1 / 16);
    expect(r.head).toBe('Walnut — 3-13/16"');
    expect(r.notes).toEqual(['Walnut — 3-13/16": thicker than 16/4 planes to, priced at its own thickness']);
    expect(labelOf(3.75 + 1 / 64).head).toBe('Walnut — 16/4 (3-3/4" parts)');
  });
  it('metric reads whole mm: a 21 mm part and 13/16" (20.64 mm) are both 4/4', () => {
    expect(labelOf(21 / 25.4, METRIC).head).toBe('Walnut — 4/4 (21 mm parts)');
    expect(labelOf(13 / 16, METRIC).head).toMatch(/^Walnut — 4\/4 /);
  });
  it('every class edge: the surfaced thickness is that class, a sixteenth over the next', () => {
    const edges: [number, string, string][] = [[13, '4/4', '5/4'], [17, '5/4', '6/4'], [21, '6/4', '8/4'], [28, '8/4', '10/4'], [35, '10/4', '12/4'], [44, '12/4', '16/4']];
    for (const [sixteenths, at, over] of edges) {
      expect(labelOf(sixteenths / 16).head).toMatch(new RegExp(`^Walnut — ${at.replace('/', '\\/')} `));
      expect(labelOf(sixteenths / 16 + 1 / 64).head).toMatch(new RegExp(`^Walnut — ${at.replace('/', '\\/')} `));
      expect(labelOf((sixteenths + 1) / 16).head).toMatch(new RegExp(`^Walnut — ${over.replace('/', '\\/')} `));
    }
  });
});

describe('Buying a board-foot material rough', () => {
  it('default (no rough key): a 3/4" part is tallied at 1"', () => {
    // 48 x 6 = 288 in² x 1" = 288 in³ = 2 bd ft; x 1.3 = 2.60; x $10 = $26.
    const bought = new Map<string, number>();
    const p = buy(docOf([walnut('a', 0.75)]), shopWith({ walnut: W() }), bought);
    expect(p.entries[0]!.lines).toEqual(['Walnut — 4/4 (3/4" parts): buy 2.60 bd ft (2.00 bd ft at 4/4 × 1.3) · $26.00']);
    expect(p.entries[0]!.cost).toBeCloseTo(26, 12);
    expect(bought.get('walnut')).toBeCloseTo(2.6 * 144, 9);
  });
  it('3/4" and 5/8" share 4/4; 1-1/2" needs 8/4 (6/4 surfaces 1-5/16")', () => {
    // 4/4: (288 + 288) in² x 1" = 576 in³ = 4 bd ft; 8/4: 288 in² x 2" = 576 in³ = 4 bd ft. Each x 1.3 = 5.20, $52.00.
    const p = buy(docOf([walnut('a', 0.75), walnut('b', 0.625), walnut('c', 1.5)]), shopWith({ walnut: W() }));
    expect(p.entries[0]!.lines).toEqual([
      'Walnut — 4/4 (5/8", 3/4" parts): buy 5.20 bd ft (4.00 bd ft at 4/4 × 1.3) · $52.00',
      'Walnut — 8/4 (1-1/2" parts): buy 5.20 bd ft (4.00 bd ft at 8/4 × 1.3) · $52.00',
    ]);
    expect(p.entries[0]!.notes).toEqual([]);
  });
  it('a part past 16/4 keeps its own line at its own thickness, with one note', () => {
    // 288 in² x 4" = 1152 in³ = 8 bd ft; x 1.3 = 10.40; $104.
    const p = buy(docOf([walnut('a', 4)]), shopWith({ walnut: W() }));
    expect(p.entries[0]!.lines).toEqual(['Walnut — 4": buy 10.40 bd ft (8.00 bd ft net × 1.3) · $104.00']);
    expect(p.entries[0]!.notes).toEqual(['Walnut — 4": thicker than 16/4 planes to, priced at its own thickness']);
  });

  it('13/16" and 21 mm, which print alike and share a cut-list group, share the 4/4 class too, in either order', () => {
    // Both print 13/16" at 1/16", so the cut list holds them in ONE group; 21 mm = 0.8268" reads 13/16", so it fits 4/4 (the
    // user's ruling 2026-12-14: a thickness that reads the same counts as fitting; before it, 21 mm was 5/4).
    // 4/4: (288 + 288) in² x 1" = 576 in³ = 4.00 bd ft, x 1.3 = 5.20, $52.00.
    for (const order of [[13 / 16, 21 / 25.4], [21 / 25.4, 13 / 16]] as const) {
      const doc = docOf([walnut('a', order[0]), walnut('b', order[1])]);
      expect(buildCutList(doc).groups.filter((g) => g.material === 'walnut')).toHaveLength(1);
      const bought = new Map<string, number>();
      const p = buy(doc, shopWith({ walnut: W() }), bought);
      expect(p.entries[0]!.lines).toEqual([
        'Walnut — 4/4 (13/16" parts): buy 5.20 bd ft (4.00 bd ft at 4/4 × 1.3) · $52.00',
      ]);
      expect(bought.get('walnut')).toBeCloseTo(576 * 1.3, 9);
    }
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
    expect(p.entries[0]!.lines).toEqual(['Oak — 4/4 (3/4" parts) with the 1/8" splines: buy 0.65 bd ft (0.50 bd ft at 4/4 × 1.3) · $65.49']);
  });
  it('folded splines into a class above 4/4: a 1" frame is 5/4, the splines fold into that line', () => {
    // The frame in 1" oak: 72 in² x 1.25" (5/4) = 90 in³; four splines 1-5/16 x 1 x 1/8 = 4 x 0.1640625 = 0.65625 in³ net.
    // 90.65625 in³ = 0.6296 bd ft net; x 1.3 = 117.853 in³ = 0.8184 bd ft; x $100 = $81.84.
    const doc = { ...createDocument('F'), boards: frameParts().map((b) => ({ ...b, material: 'oak', thickness: 1 })) };
    const plan = splinePlan(doc, FRAME, { count: 1, kerf: null, depth: null, stops: [null, null], through: false, material: null });
    if (typeof plan === 'string') throw new Error(plan);
    const p = buy(flatDocument(applySplines(doc, plan)), shopWith({ oak: O() }));
    expect(p.entries[0]!.lines).toEqual(['Oak — 5/4 (1" parts) with the 1/8" splines: buy 0.82 bd ft (0.63 bd ft at 5/4 × 1.3) · $81.84']);
  });
  it('a spline-only material gets its own line, tallied at 1"', () => {
    const doc = { ...createDocument('F'), boards: frameParts().map((b) => ({ ...b, material: 'maple' })) };
    const plan = splinePlan(doc, FRAME, { count: 1, kerf: null, depth: null, stops: [null, null], through: false, material: 'walnut' });
    if (typeof plan === 'string') throw new Error(plan);
    // Area 0.5390625 / (1/8) = 4.3125 in² x 1" = 4.3125 in³ = 0.02995 bd ft; x 1.2 = 5.175 in³ = 0.03594 bd ft; x $100 = $3.59.
    const shop = shopWith({ walnut: { mode: 'board-foot', pricePerBoardFoot: 100, wasteFactor: 1.2 } });
    const p = buy(flatDocument(applySplines(doc, plan)), shop);
    expect(p.entries.find((e) => e.material === 'walnut')!.lines).toEqual(['Walnut 4/4 — 1/8" splines: buy 0.04 bd ft (0.03 bd ft at 4/4 × 1.2) · $3.59']);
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
