import { createBoard, createDocument, buildCutList, flatDocument } from './document';
import { GLUE_MAX_STRIPS } from './glueStrips';
import { BOX, boxParts, FRAME, frameParts } from './splineFixtures';
import { applySplines, splinePlan } from './splines';
import { applyKeys, keyPlan } from './keyedMiters';
import { packOnto } from './nesting';
import type { Board, CustomMaterial, FlatDocument, MiterSlot } from './types';
import { buildPurchase, defaultBuying, defaultShop, gluePlan, glueStripPart, validateShop, type GluePlan, type MaterialBuying, type ShopSettings, type StockBoard } from './purchase';
import { nominalName } from '../units/nominal';
import { IMPERIAL, imperialAt, type Units } from '../units/length';
import { slotFace } from './miterSlots';

const size = (id: string, thickness: number, width: number, length: number, price: number | null): StockBoard =>
  ({ id, thickness, width, length, price });
// Pine sizes: A ¾×5½×96 $12, B ¾×7¼×96 $18, C ¾×5½×72 $9, D 1½×3½×96 $8.
const A = size('A', 0.75, 5.5, 96, 12);
const B = size('B', 0.75, 7.25, 96, 18);
const C = size('C', 0.75, 5.5, 72, 9);
const D = size('D', 1.5, 3.5, 96, 8);

const shopWith = (over: Record<string, MaterialBuying>): ShopSettings => {
  const s = defaultShop();
  return { ...s, materials: { ...s.materials, ...over } };
};
const docOf = (boards: Board[], kerf = 0.125): FlatDocument => ({ ...createDocument('T'), stock: { ...createDocument('T').stock, kerf }, boards });
const purchase = (boards: Board[], shop: ShopSettings, kerf?: number) => {
  const doc = docOf(boards, kerf);
  return buildPurchase(doc, buildCutList(doc), shop);
};
const pine = (id: string, length: number, width: number, thickness = 0.75) =>
  createBoard({ id, name: id, material: 'pine', length, width, thickness });

describe('buildPurchase — by the board foot', () => {
  it('buys net × waste factor and prices it per board foot', () => {
    // fu 271: rough lumber. 48 × 6 = 288 in² × 1" (a 3/4" part is bought as 4/4) = 288 in³ = 2 bd ft net; × 1.3 = 2.60 bd ft; × $10 = $26.00.
    const shop = shopWith({ walnut: { mode: 'board-foot', pricePerBoardFoot: 10, wasteFactor: 1.3 } });
    const p = purchase([createBoard({ name: 'Top', material: 'walnut', length: 48, width: 6, thickness: 0.75 })], shop);
    expect(p.entries[0]!.lines).toEqual(['Walnut — 4/4 (3/4" parts): buy 2.60 bd ft (2.00 bd ft at 4/4 × 1.3) · $26.00']);
    expect(p.entries[0]!.cost).toBeCloseTo(26, 12);
  });
});

describe('buildPurchase — by the piece', () => {
  it('swaps each board down to the cheapest size that still holds it, keeping the cheapest plan', () => {
    // Parts 40×5, 40×5, 30×5, kerf ⅛. Largest-first opens B (96×7¼): 40 + ⅛ + 40 = 80⅛ fits, 30 more does not (110¼ > 96)
    // and a second shelf needs 5⅛ + 5 = 10⅛ > 7¼ → a second B; swapped down, 80⅛ → A ($12) and 30 → C ($9): $21.
    // Opening C (72) instead: 40 + ⅛ + 30 = 70⅛ fits one C, the other 40 a second C: $18, the plan kept (fu 269).
    const shop = shopWith({ pine: { mode: 'piece', stock: [A, B, C] } });
    const p = purchase([pine('p1', 40, 5), pine('p2', 40, 5), pine('p3', 30, 5)], shop);
    expect(p.entries[0]!.lines).toEqual(['Buy 2 × 1×6 × 6′ · $18.00']);
    expect(p.entries[0]!.cost).toBe(18);
    expect(p.entries[0]!.layouts.map((l) => [l.key, l.nesting.sheets.length])).toEqual([['C', 2]]);
  });

  // Fu 269 (measured: the largest-first packer paid more in 104 of 150 random 1×4 jobs, worst 44%). Long boards dearer
  // per foot here, as at many yards: 6′ $8, 8′ $10, 10′ $14, 12′ $18.
  const S6 = size('S6', 0.75, 3.5, 72, 8);
  const S8 = size('S8', 0.75, 3.5, 96, 10);
  const S10 = size('S10', 0.75, 3.5, 120, 14);
  const S12 = size('S12', 0.75, 3.5, 144, 18);
  const ONE_BY_FOUR = [S6, S8, S10, S12];

  it('tries each size as the board it opens, not only the longest (fu 269)', () => {
    // Largest-first: 74 and 68 share a 12′ (142⅛), then 26 and 17 a 6′ — $26. Two 8′ boards hold 74 + 17 (91⅛) and
    // 68 + 26 (94⅛) — $20.
    const shop = shopWith({ pine: { mode: 'piece', stock: ONE_BY_FOUR } });
    const p = purchase([pine('a', 26, 3.5), pine('b', 74, 3.5), pine('c', 17, 3.5), pine('d', 68, 3.5)], shop);
    expect(p.entries[0]!.cost).toBe(20);
    expect(p.entries[0]!.lines).toEqual(['Buy 2 × 1×4 × 8′ · $20.00']);
  });

  it('without prices the plan is the largest-first one, unchanged (the default pine stock has none)', () => {
    // The same parts as the swap-down test above, every size unpriced: no money to compare, so no other plan is tried —
    // largest-first then swapped to the smallest board that holds each: one 8′ (80⅛) and one 6′ (30).
    const unpriced = [A, B, C].map((s) => ({ ...s, price: null }));
    const p = purchase([pine('p1', 40, 5), pine('p2', 40, 5), pine('p3', 30, 5)], shopWith({ pine: { mode: 'piece', stock: unpriced } }));
    expect(p.entries[0]!.lines).toEqual(['Buy 1 × 1×6 × 8′, 1 × 1×6 × 6′ · no price']);
  });

  it('a tie keeps the largest-first plan (fewer boards to carry home)', () => {
    // 40 + 40 on one 8′ ($10), or on two 4′ boards ($5 + $5): the same money, so the old plan stands.
    const X = size('X', 0.75, 3.5, 96, 10);
    const Y = size('Y', 0.75, 3.5, 48, 5);
    const p = purchase([pine('a', 40, 3.5), pine('b', 40, 3.5)], shopWith({ pine: { mode: 'piece', stock: [X, Y] } }));
    expect(p.entries[0]!.lines).toEqual(['Buy 1 × 1×4 × 8′ · $10.00']);
  });

  it('priced plans are compared by price, even when the cheaper one buys more wood', () => {
    // 55 + 55 fit one 10′ ($18, 120") or two 6′ ($8 each, 144"): $16 wins.
    const X = size('X', 0.75, 3.5, 120, 18);
    const Y = size('Y', 0.75, 3.5, 72, 8);
    const p = purchase([pine('a', 55, 3.5), pine('b', 55, 3.5)], shopWith({ pine: { mode: 'piece', stock: [X, Y] } }));
    expect(p.entries[0]!.lines).toEqual(['Buy 2 × 1×4 × 6′ · $16.00']);
  });

  it('never pays more than the largest-first plan, and never less than the best possible split (random jobs)', () => {
    // Bounds from OUTSIDE the code under test (inv 23): the old plan, rebuilt here from packOnto, and a brute force over
    // every split of the parts onto boards, each board the cheapest size that holds its parts alone.
    const units = IMPERIAL;
    const holds = (parts: Board[], s: StockBoard) => {
      const r = packOnto(parts, [s], 0.125, units);
      return r.bins.length === 1 && r.unplaceable.length === 0;
    };
    const cheapest = (parts: Board[]) => Math.min(...ONE_BY_FOUR.filter((s) => holds(parts, s)).map((s) => s.price!));
    const largestFirst = (parts: Board[]) => {
      const by = new Map(parts.map((b) => [b.id, b]));
      return packOnto(parts, ONE_BY_FOUR, 0.125, units).bins
        .reduce((sum, bin) => sum + cheapest(bin.parts.map((pp) => by.get(pp.boardId)!)), 0);
    };
    const best = (parts: Board[]) => {
      let low = Infinity;
      const at = new Array<number>(parts.length).fill(0);
      const walk = (i: number, k: number) => {
        if (i === parts.length) {
          let sum = 0;
          for (let g = 0; g < k; g++) sum += cheapest(parts.filter((_, j) => at[j] === g));
          low = Math.min(low, sum);
          return;
        }
        for (let g = 0; g <= k; g++) { at[i] = g; walk(i + 1, Math.max(k, g + 1)); }
      };
      walk(0, 0);
      return low;
    };
    let seed = 11;
    const rnd = () => (seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31;
    const shop = shopWith({ pine: { mode: 'piece', stock: ONE_BY_FOUR } });
    let better = 0;
    for (let t = 0; t < 60; t++) {
      const parts = Array.from({ length: 3 + Math.floor(rnd() * 4) }, (_, i) => pine(`p${i}`, Math.round(12 + rnd() * 70), 3.5));
      const cost = purchase(parts, shop).entries[0]!.cost!;
      const old = largestFirst(parts);
      expect(cost, parts.map((b) => b.length).join(',')).toBeLessThanOrEqual(old);
      expect(cost, parts.map((b) => b.length).join(',')).toBeGreaterThanOrEqual(best(parts));
      if (cost < old) better++;
    }
    expect(better, 'the fix must matter on these jobs').toBeGreaterThan(10);
  });

  it('counts kerf between parts', () => {
    // Two 48" parts: 48 + ⅛ + 48 = 96⅛ > 96 → two boards ($24). With no kerf they share one ($12).
    const shop = shopWith({ pine: { mode: 'piece', stock: [A] } });
    expect(purchase([pine('a', 48, 5), pine('b', 48, 5)], shop, 0.125).entries[0]!.cost).toBe(24);
    expect(purchase([pine('a', 48, 5), pine('b', 48, 5)], shop, 0).entries[0]!.cost).toBe(12);
  });

  it('swaps down only when the parts still fit — exact fit on both sides of the boundary', () => {
    // A 72" part fits C (72 long) exactly → C ($9). A 72.01" part does not → stays on A ($12).
    const shop = shopWith({ pine: { mode: 'piece', stock: [A, C] } });
    expect(purchase([pine('x', 72, 5)], shop).entries[0]!.cost).toBe(9);
    expect(purchase([pine('x', 72.01, 5)], shop).entries[0]!.cost).toBe(12);
  });

  it('prefers a priced size over an unpriced one only when both fit; no prices → smallest area', () => {
    // C unpriced, A priced: a 30" part fits both → A (priced) even though C is smaller.
    const cUnpriced = { ...C, price: null };
    expect(purchase([pine('x', 30, 5)], shopWith({ pine: { mode: 'piece', stock: [A, cUnpriced] } })).entries[0]!.lines)
      .toEqual(['Buy 1 × 1×6 × 8′ · $12.00']);
    // Nothing priced → smallest area: C (72×5½ = 396) over A (528); cost unknown.
    const none = shopWith({ pine: { mode: 'piece', stock: [{ ...A, price: null }, cUnpriced] } });
    const p = purchase([pine('x', 30, 5)], none);
    expect(p.entries[0]!.lines).toEqual(['Buy 1 × 1×6 × 6′ · no price']);
    expect(p.entries[0]!.cost).toBeNull();
  });

  it('notes a smaller unpriced size that would hold a board bought as a priced one (fu 273)', () => {
    // W ¾×11¼×96 $20 (priced), N ¾×1½×72 (no price). A 30×1 strip: both hold it; the priced W is chosen (spec
    // §3.2 step 4) and N, smaller (108 vs 1080 sq in), would do — so a note says so.
    const W = size('W', 0.75, 11.25, 96, 20);
    const N = size('N', 0.75, 1.5, 72, null);
    const p = purchase([pine('strip', 30, 1)], shopWith({ pine: { mode: 'piece', stock: [W, N] } }));
    expect(p.entries[0]!.lines).toEqual(['Buy 1 × 1×12 × 8′ · $20.00']);
    expect(p.entries[0]!.notes).toEqual(['1 board priced as 1×12 × 8′ — a 1×2 × 6′ would hold its parts (no price set)']);
    // No note when the chosen size is already the smallest that holds it.
    expect(purchase([pine('wide', 30, 10)], shopWith({ pine: { mode: 'piece', stock: [W, N] } })).entries[0]!.notes).toEqual([]);
  });

  it('counts boards that share the same priced size and smaller unpriced alternative (fu 273)', () => {
    // W ¾×3½×96 $10, N ¾×2½×72 (no price). Two 70×2 strips: side by side 70 + ⅛ + 70 > 96, and stacked
    // 2 + ⅛ + 2 = 4⅛ > 3½, so two W boards. N (72 ≥ 70, 2½ ≥ 2) holds each strip alone and is smaller
    // (180 vs 336 sq in): one note for both boards.
    const W = size('W', 0.75, 3.5, 96, 10);
    const N = size('N', 0.75, 2.5, 72, null);
    const p = purchase([pine('a', 70, 2), pine('b', 70, 2)], shopWith({ pine: { mode: 'piece', stock: [W, N] } }));
    expect(p.entries[0]!.lines).toEqual(['Buy 2 × 1×4 × 8′ · $20.00']);
    expect(p.entries[0]!.notes).toEqual(['2 boards priced as 1×4 × 8′ — a 1×3 × 6′ would hold each one\'s parts (no price set)']);
  });

  it('uses the thinnest stock thick enough to hold the part, and says to plane it', () => {
    // ½" part → ¾" stock; 1¼" part → 1½" stock (D).
    const shop = shopWith({ pine: { mode: 'piece', stock: [A, D] } });
    const p = purchase([pine('half', 20, 3, 0.5), pine('thick', 20, 3, 1.25)], shop);
    expect(p.entries[0]!.notes).toEqual(['half: plane 3/4" stock to 1/2"', 'thick: plane 1-1/2" stock to 1-1/4"']);
    expect(p.entries[0]!.lines).toEqual(['Buy 1 × 1×6 × 8′, 1 × 2×4 × 8′ · $20.00']);
  });

  it('goes to thicker stock when no size at the thinnest thickness is wide enough', () => {
    // A ¾" part 4" wide... A is 5½ wide so it fits ¾. A 6"-wide ¾" part: no ¾" size wider than 5½ in [A, E];
    // E is 1" × 7¼" × 96" ($20) → from E, planed. A unpriced (fu 558 second half): priced at $12, two 3-1/8" strips on one A
    // would be strictly cheaper and the part would be glued in place of planing; unpriced, price cannot decide.
    const E = size('E', 1, 7.25, 96, 20);
    const p = purchase([pine('wide', 30, 6)], shopWith({ pine: { mode: 'piece', stock: [{ ...A, price: null }, E] } }));
    expect(p.entries[0]!.lines).toEqual(['Buy 1 × 1" × 7-1/4" × 96" · $20.00']);
    expect(p.entries[0]!.notes).toEqual(['wide: plane 1" stock to 3/4"']);
  });

  it('lists a part no stock holds, never drops it, and counts it in the total; a too-wide part is glued up (glue-ups spec §5)', () => {
    // wide 3/4 × 8 × 30 → 2 strips 4-1/8 × 31 (8/2 + 1/8 ≤ 5-1/2). One A holds both and ok: 31 + 1/8 + 31 + 1/8 + 30 = 92.25 ≤ 96.
    const shop = shopWith({ pine: { mode: 'piece', stock: [A] } });
    const p = purchase([pine('wide', 30, 8), pine('long', 100, 5.5), pine('fat', 100, 3, 2), pine('ok', 30, 3)], shop);
    expect(p.entries[0]!.notes).toEqual([
      'wide (3/4" × 8" × 30"): glue up from 2 strips, 3/4" × 4-1/8" × 31" — no pine stock is 8" wide',
      'long (3/4" × 5-1/2" × 100") fits no pine stock — too long, and too wide to scarf',
      'fat (2" × 3" × 100") fits no pine stock — too thick, and too long to laminate (layers need 1" to trim)',
    ]);
    expect(p.entries[0]!.lines).toEqual(['Buy 1 × 1×6 × 8′ · $12.00']);
    expect(p.entries[0]!.unplaceable).toBe(2);
    expect(p.totalLabel).toBe('Estimated materials: $12.00 (2 parts not placed)');
  });

  it('a project with no too-wide part buys exactly what it did (glue-ups spec §1, anti-goal)', () => {
    const p = purchase([pine('long', 100, 5.5), pine('fat', 100, 3, 2), pine('ok', 30, 3)], shopWith({ pine: { mode: 'piece', stock: [A] } }));
    expect(p.entries[0]!.lines).toEqual(['Buy 1 × 1×6 × 8′ · $12.00']);
    expect(p.entries[0]!.notes).toEqual(['long (3/4" × 5-1/2" × 100") fits no pine stock — too long, and too wide to scarf', 'fat (2" × 3" × 100") fits no pine stock — too thick, and too long to laminate (layers need 1" to trim)']);
    expect(p.entries[0]!.unplaceable).toBe(2);
    expect(p.entries[0]!.layouts.flatMap((l) => l.nesting.sheets.flatMap((sh) => sh.parts.map((q) => q.boardId)))).toEqual(['ok']);
    expect(p.totalLabel).toBe('Estimated materials: $12.00 (2 parts not placed)');
  });
});

describe('buildPurchase — sheets and totals', () => {
  it('prices sheets, sums exactly, and notes materials without a price', () => {
    // Walnut $19.50 (above) + pine $18 (above) + plywood 1 sheet × $60 = $97.50.
    const shop = shopWith({
      // fu 271: finished-thickness pricing, as this test was written
      walnut: { mode: 'board-foot', pricePerBoardFoot: 10, wasteFactor: 1.3, rough: false },
      pine: { mode: 'piece', stock: [A, B, C] },
      plywood: { mode: 'sheet', pricePerSheet: 60 },
    });
    const boards = [
      createBoard({ name: 'Top', material: 'walnut', length: 48, width: 6, thickness: 0.75 }),
      pine('p1', 40, 5), pine('p2', 40, 5), pine('p3', 30, 5),
      createBoard({ name: 'Back', material: 'plywood', length: 48, width: 24, thickness: 0.75 }),
    ];
    const p = purchase(boards, shop);
    expect(p.entries.find((e) => e.material === 'plywood')!.lines).toEqual(['Plywood — 3/4": buy 1 sheet · $60.00']);
    expect(p.total).toBeCloseTo(97.5, 12);
    expect(p.totalLabel).toBe('Estimated materials: $97.50');
    const noWalnut = shopWith({ ...shop.materials, walnut: { mode: 'board-foot', pricePerBoardFoot: null, wasteFactor: 1.3 } });
    expect(purchase(boards, noWalnut).totalLabel).toBe('Estimated materials: $78.00 (1 material has no price)');
  });

  it('shows a dash when nothing has a price', () => {
    const p = purchase([createBoard({ name: 'Top', material: 'oak', length: 48, width: 6, thickness: 0.75 })], defaultShop());
    expect(p.totalLabel).toBe('Estimated materials: — (1 material has no price)');
  });
});

describe('buildPurchase — nothing to buy (final review)', () => {
  it('says no sizes are listed, and does not total a material it could not buy as $0.00', () => {
    // An empty pine list: the part is not placed, and the total has nothing priced → "—", not "$0.00".
    const p = purchase([pine('p', 30, 3)], shopWith({ pine: { mode: 'piece', stock: [] } }));
    expect(p.entries[0]!.notes).toEqual(['p (3/4" × 3" × 30") fits no pine stock — no pine sizes listed']);
    expect(p.totalLabel).toBe('Estimated materials: — (1 part not placed)');
  });

  it('does not total all-unplaceable parts as $0.00', () => {
    // 5-1/2" wide, so its scarf pieces (5-5/8") are too wide for A and it stays unplaced (fu 560).
    const p = purchase([pine('long', 200, 5.5)], shopWith({ pine: { mode: 'piece', stock: [A] } }));
    expect(p.totalLabel).toBe('Estimated materials: — (1 part not placed)');
  });

  it('buys an end-grain part as a two-glue-up panel (fu 561), never as long grain', () => {
    // Grain through the thickness: real stock cannot yield it along the board. Strip 3/4 + 1/4 = 1"; N = ⌈5.125 / 0.75⌉ = 7;
    // panel 3/4 × 20-1/8 × (7 + 6/8 + 1 = 8-3/4), too wide for A → 4 strips (20.125/4 + 1/8 ≤ 5-1/2).
    const eg = createBoard({ id: 'eg', name: 'eg', material: 'pine', length: 20, width: 5, thickness: 0.75, grain: 'thickness' });
    const p = purchase([eg, pine('ok', 30, 3)], shopWith({ pine: { mode: 'piece', stock: [A] } }));
    expect(p.entries[0]!.notes[0]).toBe('eg (3/4" × 5" × 20"): end grain — glue a long-grain panel 3/4" × 20-1/8" × 8-3/4", crosscut 7 strips 1" wide, turn them end grain up and glue them side by side');
    expect(p.entries[0]!.notes[1]).toMatch(/^eg panel \(.*\): glue up from 4 strips/);
    expect(p.entries[0]!.unplaceable).toBe(0);
    expect(p.entries[0]!.lines).toEqual(['Buy 1 × 1×6 × 8′ · $12.00']);
  });
});

describe('validateShop', () => {
  it('carries a material this build does not know through untouched, unflagged (final review)', () => {
    // A newer build's custom material must survive this build's next save.
    const ash = { mode: 'board-foot', pricePerBoardFoot: 6, wasteFactor: 1.4, future: true };
    const r = validateShop({ layout: 1, materials: { ash, oak: { mode: 'board-foot', pricePerBoardFoot: 8, wasteFactor: 1.5 } } });
    expect(r.ok).toBe(true);
    expect(r.settings.extra).toEqual({ ash });
    expect(r.settings.materials).not.toHaveProperty('ash');
    expect(defaultShop()).not.toHaveProperty('extra');
  });

  it('defaults when absent or unreadable, and flags it', () => {
    expect(validateShop(null)).toEqual({ settings: defaultShop(), ok: false, surfacingOk: true, currencyOk: true });
    expect(validateShop({ layout: 2, materials: {} })).toEqual({ settings: defaultShop(), ok: false, surfacingOk: true, currencyOk: true });
  });
  it('gives a material missing from the stored value its default without flagging', () => {
    const r = validateShop({ layout: 1, materials: { oak: { mode: 'board-foot', pricePerBoardFoot: 8, wasteFactor: 1.5 } } });
    expect(r.ok).toBe(true);
    expect(r.settings.materials.oak).toEqual({ mode: 'board-foot', pricePerBoardFoot: 8, wasteFactor: 1.5 });
    expect(r.settings.materials.pine).toEqual(defaultShop().materials.pine);
  });
  it('refuses a waste factor outside [1, 3] rather than clamping, and flags it', () => {
    for (const wasteFactor of [0.9, 3.01]) {
      const r = validateShop({ layout: 1, materials: { oak: { mode: 'board-foot', pricePerBoardFoot: 8, wasteFactor } } });
      expect(r.ok).toBe(false);
      expect(r.settings.materials.oak).toEqual(defaultShop().materials.oak);
    }
    expect(validateShop({ layout: 1, materials: { oak: { mode: 'board-foot', pricePerBoardFoot: 8, wasteFactor: 3 } } }).ok).toBe(true);
  });
  it('drops a malformed stock board and re-mints a missing or duplicate id', () => {
    const r = validateShop({ layout: 1, materials: { pine: { mode: 'piece', stock: [
      { id: 'a', thickness: 0.75, width: 5.5, length: 96, price: 12 },
      { id: 'a', thickness: 0.75, width: 3.5, length: 96, price: null },
      { thickness: 0.75, width: 1.5, length: 72, price: 2 },
      { id: 'bad', thickness: 0, width: 1.5, length: 72, price: 2 },
      { id: 'neg', thickness: 0.75, width: 1.5, length: 72, price: -1 },
    ] } } });
    const stock = (r.settings.materials.pine as { stock: StockBoard[] }).stock;
    expect(stock.map((s) => s.id)).toEqual(['a', 's1', 's2']);
    expect(stock.map((s) => s.width)).toEqual([5.5, 3.5, 1.5]);
  });
  it('keeps sheet goods in sheet mode', () => {
    const r = validateShop({ layout: 1, materials: { plywood: { mode: 'board-foot', pricePerBoardFoot: 1, wasteFactor: 1.2 } } });
    expect(r.ok).toBe(false);
    expect(r.settings.materials.plywood).toEqual({ mode: 'sheet', pricePerSheet: null });
  });
});

describe('custom materials in the shop (custom materials spec §2.5, amended)', () => {
  it('defaults a custom solid to board feet and a custom sheet to sheets', () => {
    expect(defaultBuying('m-s-ash1')).toEqual({ mode: 'board-foot', pricePerBoardFoot: null, wasteFactor: 1.3 });
    expect(defaultBuying('m-p-hb48')).toEqual({ mode: 'sheet', pricePerSheet: null });
  });
  it('validates a custom id by its kind and keeps it in materials, never in extra', () => {
    const { settings, ok } = validateShop({ layout: 1, materials: {
      'm-s-ash1': { mode: 'board-foot', pricePerBoardFoot: 9, wasteFactor: 1.4 },
      'm-p-hb48': { mode: 'sheet', pricePerSheet: 22 },
      'future-key': { anything: true },
    } });
    expect(ok).toBe(true);
    expect(settings.materials['m-s-ash1']).toEqual({ mode: 'board-foot', pricePerBoardFoot: 9, wasteFactor: 1.4 });
    expect(settings.materials['m-p-hb48']).toEqual({ mode: 'sheet', pricePerSheet: 22 });
    expect(settings.extra).toEqual({ 'future-key': { anything: true } });
  });
  it('a custom entry of the wrong mode for its kind takes its default and flags the read', () => {
    const { settings, ok } = validateShop({ layout: 1, materials: { 'm-p-hb48': { mode: 'board-foot', pricePerBoardFoot: 3, wasteFactor: 1.3 } } });
    expect(ok).toBe(false);
    expect(settings.materials['m-p-hb48']).toEqual({ mode: 'sheet', pricePerSheet: null });
  });
  it('labels a custom material in Buying by the catalog', () => {
    const ash = { id: 'm-s-ash1', label: 'Ash', color: '#d8c8a8', kind: 'solid' as const };
    const d = { ...createDocument(), boards: [createBoard({ id: 'a', name: 'A', material: 'm-s-ash1' })], materials: [ash] } as FlatDocument;
    const p = buildPurchase(d, buildCutList(d), defaultShop());
    expect(p.entries[0]!.label).toBe('Ash');
    expect(p.entries[0]!.mode).toBe('board-foot');
  });
});

describe('nominal default stock (custom materials spec §5.4)', () => {
  it('a nominal custom solid defaults to dimensional lumber by the piece, no prices', () => {
    const b = defaultBuying('m-s-spf1', true);
    expect(b.mode).toBe('piece');
    const names = (b as Extract<typeof b, { mode: 'piece' }>).stock.map((s) => `${nominalName(s.thickness, s.width, IMPERIAL)} ${s.length}`);
    expect(names).toEqual([
      ...['1×2', '1×3', '1×4', '1×6', '1×8', '1×10', '1×12'].map((n) => `${n} 96`),
      ...['2×2', '2×3', '2×4', '2×6', '2×8', '2×10', '2×12'].flatMap((n) => [96, 120, 144].map((l) => `${n} ${l}`)),
      '4×4 96',
    ]);
    expect((b as Extract<typeof b, { mode: 'piece' }>).stock.every((s) => s.price === null)).toBe(true);
    expect(new Set((b as Extract<typeof b, { mode: 'piece' }>).stock.map((s) => s.id)).size).toBe(29);
  });
  it('pine keeps its 1× boards at 6′ and 8′ and adds the nominal 2× and 4×4 sizes (fu 360)', () => {
    const b = defaultBuying('pine') as Extract<MaterialBuying, { mode: 'piece' }>;
    const names = b.stock.map((s) => `${nominalName(s.thickness, s.width, IMPERIAL)} ${s.length}`);
    expect(names).toEqual([
      ...['1×2', '1×3', '1×4', '1×6', '1×8', '1×10', '1×12'].flatMap((n) => [72, 96].map((l) => `${n} ${l}`)),
      ...['2×2', '2×3', '2×4', '2×6', '2×8', '2×10', '2×12'].flatMap((n) => [96, 120, 144].map((l) => `${n} ${l}`)),
      '4×4 96',
    ]);
    expect(b.stock.every((s) => s.price === null)).toBe(true);
    expect(new Set(b.stock.map((s) => s.id)).size).toBe(36);
    // The 1× ids are pine's own, as before.
    expect(b.stock[0]!.id).toBe('s1.5x72');
  });
  it('a 2×4 in built-in pine buys a 2×4 by default (fu 360)', () => {
    const d = docOf([pine('stud', 30, 3.5, 1.5)]);
    const p = buildPurchase(d, buildCutList(d), defaultShop());
    expect(p.entries[0]!.notes).toEqual([]);
    expect(p.entries[0]!.lines[0]).toMatch(/^Buy 1 × 2×4 × 8′/);
  });
  it('a 38 × 89 mm part in a METRIC pine project buys a 2×4 too, with no plane note (fu 360, as found)', () => {
    const d = { ...docOf([pine('stud', 610 / 25.4, 89 / 25.4, 38 / 25.4)]), units: { display: 'metric-mm' as const, precision: 16 } };
    const p = buildPurchase(d, buildCutList(d), defaultShop());
    expect(p.entries[0]!.notes).toEqual([]);
    expect(p.entries[0]!.lines[0]).toMatch(/^Buy 1 × 2×4 × 8′/);
  });
  it('the flag changes nothing for pine, sheets or a non-nominal solid', () => {
    expect(defaultBuying('pine', true)).toEqual(defaultBuying('pine'));
    expect(defaultBuying('m-v-bb55', true)).toEqual({ mode: 'sheet', pricePerSheet: null });
    expect(defaultBuying('m-s-ash1')).toEqual({ mode: 'board-foot', pricePerBoardFoot: null, wasteFactor: 1.3 });
  });
});

describe('Buying names nominal sizes (custom materials spec §5.3)', () => {
  const spf = { id: 'm-s-spf1', label: 'SPF', color: '#e0c890', kind: 'solid' as const, nominal: true as const };
  const doc = (boards: Board[], materials: CustomMaterial[] = [spf]) => ({ ...createDocument(), boards, materials }) as FlatDocument;
  const run = (d: FlatDocument, shop = defaultShop()) => buildPurchase(d, buildCutList(d), shop);

  it('a nominal material with no stored entry buys from the nominal list and names it', () => {
    const d = doc([createBoard({ id: 'a', name: 'Stud', material: 'm-s-spf1', length: 90, width: 3.5, thickness: 1.5 })]);
    expect(run(d).entries[0]!.lines).toEqual(['Buy 1 × 2×4 × 8′ · no price']);
  });
  it('pine stock reads 1×4 × 6′; a size that is not a section reads as before', () => {
    const d = doc([createBoard({ id: 'a', name: 'Rail', material: 'pine', length: 24, width: 3.5, thickness: 0.75 })], []);
    expect(run(d).entries[0]!.lines[0]).toMatch(/^Buy 1 × 1×4 × 6′ · /);
    const shop = defaultShop();
    shop.materials.pine = { mode: 'piece', stock: [{ id: 'odd', thickness: 0.75, width: 3.4, length: 100, price: null }] };
    const d2 = doc([createBoard({ id: 'a', name: 'Rail', material: 'pine', length: 24, width: 3, thickness: 0.75 })], []);
    expect(run(d2, shop).entries[0]!.lines[0]).toMatch(/^Buy 1 × 3\/4" × 3-.*" × 100" · /);
  });
  it('a non-whole-foot nominal board keeps its exact length', () => {
    const shop = defaultShop();
    shop.materials['m-s-spf1'] = { mode: 'piece', stock: [{ id: 'x', thickness: 1.5, width: 3.5, length: 100, price: null }] };
    const d = doc([createBoard({ id: 'a', name: 'Stud', material: 'm-s-spf1', length: 90, width: 3.5, thickness: 1.5 })]);
    expect(run(d, shop).entries[0]!.lines).toEqual(['Buy 1 × 2×4 × 100" · no price']);
  });
  it('an oak by-the-piece entry of the same section is NOT named (oak is not nominal)', () => {
    const shop = defaultShop();
    shop.materials.oak = { mode: 'piece', stock: [{ id: 'o', thickness: 0.75, width: 3.5, length: 96, price: null }] };
    const d = doc([createBoard({ id: 'a', name: 'Rail', material: 'oak', length: 24, width: 3.5, thickness: 0.75 })], []);
    expect(run(d, shop).entries[0]!.lines[0]).toMatch(/^Buy 1 × 3\/4" × 3-1\/2" × 96" · /);
  });
  it('the layout title takes the name; the SVG sheet label stays on actual dimensions (inv 19)', () => {
    const d = doc([createBoard({ id: 'a', name: 'Rail', material: 'pine', length: 24, width: 3.5, thickness: 0.75 })], []);
    const l = run(d).entries[0]!.layouts[0]!;
    expect(l.title).toBe('1×4 × 6′ — board');
    expect(l.nesting.sheet).toBe('3/4" × 3-1/2" × 72"');
  });
});

describe('Buying in a metric project (metric display chunk 2)', () => {
  const MM: Units = { display: 'metric-mm', precision: 16 };
  const inch = (mm: number) => mm / 25.4;
  const metric = (boards: Board[], shop: ShopSettings) => {
    const doc = { ...docOf(boards), units: MM };
    return buildPurchase(doc, buildCutList(doc), shop);
  };
  it('a nominal stock line keeps its name, adds mm; a part note reads mm', () => {
    const shop = shopWith({ pine: { mode: 'piece', stock: [D] } });
    const p = metric([pine('stud', 24, 3.5, 1.5), pine('wide', inch(600), inch(300), 1.5)], shop);
    // wide → 4 strips 38 × 78 × 625 mm (300/3 + 3.2 = 103 > 89; 300/4 + 3.2 = 78). Board 1: stud and two strips (73.49"; a
    // third makes 98.24" > 96"); board 2: the other two.
    expect(p.entries[0]!.lines).toEqual(['Buy 2 × 2×4 × 8\u2032 (38 × 89 × 2438 mm) \u00b7 $16.00']);
    expect(p.entries[0]!.notes).toEqual(['wide (38 × 300 × 600 mm): glue up from 4 strips, 38 × 78 × 625 mm \u2014 no pine stock is 300 mm wide']);
  });
  it('plane note: trade stock with mm, part in mm', () => {
    const p = metric([pine('half', 20, 3, 0.5)], shopWith({ pine: { mode: 'piece', stock: [A] } }));
    expect(p.entries[0]!.notes).toEqual(['half: plane 3/4" (19 mm) stock to 13 mm']);
  });
  it('no plane note when stock and part read the same whole mm', () => {
    const p = metric([pine('same', 20, 3, inch(19))], shopWith({ pine: { mode: 'piece', stock: [A] } }));
    expect(p.entries[0]!.notes).toEqual([]);
  });
  it('no plane note in IMPERIAL either when stock and part read the same (0.748" reads 3/4"; fu 359)', () => {
    const p = purchase([pine('same', 20, 3, 0.748)], shopWith({ pine: { mode: 'piece', stock: [A] } }));
    expect(p.entries[0]!.notes).toEqual([]);
  });
  it('an imperial part a 1/16" (one display step) under its stock reads differently, and keeps its note (fu 359)', () => {
    const p = purchase([pine('thin', 20, 3, 0.75 - 1 / 16)], shopWith({ pine: { mode: 'piece', stock: [A] } }));
    expect(p.entries[0]!.notes).toEqual(['thin: plane 3/4" stock to 11/16"']);
  });
  it('a non-nominal stock size reads as a trade size with mm in brackets', () => {
    // A unpriced, so the part is not glued in place of planing (fu 558 second half; see 'goes to thicker stock' above).
    const E = size('E', 1, 7.25, 96, 20);
    const p = metric([pine('wide', 30, 6)], shopWith({ pine: { mode: 'piece', stock: [{ ...A, price: null }, E] } }));
    expect(p.entries[0]!.lines).toEqual(['Buy 1 × 1" × 7-1/4" × 96" (25 × 184 × 2438 mm) \u00b7 $20.00']);
  });
});

describe('metric parts fit the stock they read the same as (fu 354)', () => {
  const MM: Units = { display: 'metric-mm', precision: 16 };
  const mm = (n: number) => n / 25.4;
  const metric = (boards: Board[], shop: ShopSettings) => {
    const doc = { ...docOf(boards), units: MM };
    return buildPurchase(doc, buildCutList(doc), shop);
  };
  it('a 38 × 89 × 600 mm part is bought as a 2×4', () => {
    const shop = shopWith({ pine: { mode: 'piece', stock: [D] } });
    const p = metric([pine('stud', mm(600), mm(89), mm(38))], shop);
    expect(p.entries[0]!.unplaceable).toBe(0);
    expect(p.entries[0]!.lines[0]).toContain('2×4 × 8′ (38 × 89 × 2438 mm)');
  });
  it('a 286 mm shelf is bought as 1×12; 287 mm is glued up from two (glue-ups spec §4)', () => {
    const E = size('E', 0.75, 11.25, 96, 30);
    const shop = shopWith({ pine: { mode: 'piece', stock: [E] } });
    const fits = metric([pine('shelf', mm(600), mm(286), mm(19))], shop).entries[0]!;
    expect(fits.unplaceable).toBe(0);
    expect(fits.notes.join(' ')).not.toContain('glue up');
    // 287/2 + 3.2 = 147 mm ≤ 286.
    const glued = metric([pine('shelf', mm(600), mm(287), mm(19))], shop).entries[0]!;
    expect(glued.unplaceable).toBe(0);
    expect(glued.notes[0]).toContain('glue up from 2 strips');
  });
  it('decimal mm: what is NAMED a 2×4 is BOUGHT as one (89.45 reads 89); 89.5 reads 90 and is glued up from two', () => {
    const shop = shopWith({ pine: { mode: 'piece', stock: [D] } });
    expect(nominalName(mm(38), mm(89.45), MM)).toBe('2×4');
    expect(metric([pine('stud', mm(600), mm(89.45), mm(38))], shop).entries[0]!.unplaceable).toBe(0);
    const glued = metric([pine('stud', mm(600), mm(89.5), mm(38))], shop).entries[0]!;
    expect(glued.unplaceable).toBe(0);
    expect(glued.notes[0]).toContain('glue up from 2 strips');
  });
  it('a part reading thicker than the stock is not bought from it: 19.5 mm (reads 20) skips 3/4" stock', () => {
    const shop = shopWith({ pine: { mode: 'piece', stock: [A, size('F', 1, 5.5, 96, 20)] } });
    const p = metric([pine('board', mm(600), mm(100), mm(19.5))], shop);
    expect(p.entries[0]!.lines[0]).toContain('1" × 5-1/2" × 96" (25 × 140 × 2438 mm)');
    expect(p.entries[0]!.notes.join(' ')).toContain('plane 1" (25 mm) stock to 20 mm');
  });
  it('the half-mm boundary: 64 mm reads as 2-1/2" (63.5) — a 2×3 — and fits 2×3 stock', () => {
    const shop = shopWith({ pine: { mode: 'piece', stock: [size('G', 1.5, 2.5, 96, 6)] } });
    expect(nominalName(mm(38), mm(64), MM)).toBe('2×3');
    expect(metric([pine('rail', mm(600), mm(64), mm(38))], shop).entries[0]!.unplaceable).toBe(0);
  });
  it('a running sum is one bound: two 1219 mm parts plus kerf do not share a 96" (2438 mm) board', () => {
    const shop = shopWith({ pine: { mode: 'piece', stock: [D] } });
    const p = metric([pine('a', mm(1219), mm(89), mm(38)), pine('b', mm(1219), mm(89), mm(38))], shop);
    expect(p.entries[0]!.lines[0]).toContain('Buy 2 ×');
  });
  it('imperial stays exact: a 3.504" part fits no 2×4 — it is glued up from two (glue-ups spec §4), never bought as one', () => {
    const shop = shopWith({ pine: { mode: 'piece', stock: [D] } });
    const e = purchase([pine('stud', 24, mm(89), 1.5)], shop).entries[0]!;
    expect(e.notes[0]).toContain('glue up from 2 strips');
    expect(e.unplaceable).toBe(0);
  });
});

describe('gluePlan below a bound (fu 558 second half)', () => {
  const ALLOW = createDocument('T').stock;
  // S 3/4" × 7-1/4" × 96, Bd 1" × 11-1/4" × 96. Shelf 3/4 × 10 × 36: strips 37" long; at 3/4": 10/2 + 1/8 = 5.125 ≤ 7.25 → 2.
  const S = size('S', 0.75, 7.25, 96, null);
  const Bd = size('Bd', 1, 11.25, 96, null);
  it('plans only thinner than the bound', () => {
    const g = gluePlan(pine('Shelf', 36, 10), [S, Bd], IMPERIAL, ALLOW, 1) as GluePlan;
    expect(g.thickness).toBe(0.75);
    expect(g.strips.map((s) => [s.width, s.length])).toEqual([[5.125, 37], [5.125, 37]]);
    expect(g.others).toEqual([]);
  });
  it('the bound excludes its own thickness: with only 1" stock there is no plan below 1"', () => {
    expect(gluePlan(pine('Shelf', 36, 10), [Bd], IMPERIAL, ALLOW, 1)).toBe('too long');
  });
  it('no bound is today: 20" wide → 2 strips at 1" by default, 3 at 3/4" in others', () => {
    // At 1": 20/2 + 1/8 = 10.125 ≤ 11.25 → 2. At 3/4": 20/3 + 1/8 = 6.79 ≤ 7.25 → 3 (2 would be 10.125 > 7.25).
    const g = gluePlan(pine('Top', 36, 20), [S, Bd], IMPERIAL, ALLOW) as GluePlan;
    expect([g.thickness, g.strips.length]).toEqual([1, 2]);
    expect(g.others.map((o) => [o.thickness, o.strips.length])).toEqual([[0.75, 3]]);
  });
});

describe('gluePlan (glue-ups spec §4)', () => {
  const pineStock = (defaultBuying('pine') as { stock: StockBoard[] }).stock;
  const ALLOW = createDocument('T').stock;
  it('splits the worked example into two strips 1/8" wider than half and 1" longer', () => {
    // Default pine: widest 3/4" × 11-1/4" (72 and 96 long). 22/2 + 1/8 = 11.125 ≤ 11.25.
    const g = gluePlan(pine('Top', 40, 22), pineStock, IMPERIAL, ALLOW) as GluePlan;
    expect(g.thickness).toBe(0.75);
    expect(g.across).toBe(22);
    expect(g.strips.map((s) => [s.id, s.name, s.length, s.width, s.thickness, s.grain]))
      .toEqual([['Top#glue:1', 'Top strip 1 of 2', 41, 11.125, 0.75, 'length'], ['Top#glue:2', 'Top strip 2 of 2', 41, 11.125, 0.75, 'length']]);
  });
  it('22-1/4" is still two strips (an exact fit); 22-1/2" is three', () => {
    expect((gluePlan(pine('T', 40, 22.25), pineStock, IMPERIAL, ALLOW) as GluePlan).strips).toHaveLength(2);
    expect((gluePlan(pine('T', 40, 22.5), pineStock, IMPERIAL, ALLOW) as GluePlan).strips.map((s) => s.width)).toEqual([7.625, 7.625, 7.625]);
  });
  it('reads the grain footprint: a part grained across its width splits along its length', () => {
    // length 8, width 30, grain 'width' → along 30, across 8 → with A: 2 strips 4.125 × 31.
    const gw = gluePlan(createBoard({ id: 'w', name: 'w', material: 'pine', length: 8, width: 30, thickness: 0.75, grain: 'width' }), [A], IMPERIAL, ALLOW) as GluePlan;
    expect(gw.across).toBe(8);
    expect(gw.strips.map((s) => [s.length, s.width, s.grain])).toEqual([[31, 4.125, 'length'], [31, 4.125, 'length']]);
  });
  it('caps the strip count at GLUE_MAX_STRIPS (fu 564): 33" from 1-1/2" stock is 24 strips; 33.1" would be 25, refused', () => {
    // 33/24 + 1/8 = 1.5, an exact fit; 33.1/24 + 1/8 = 1.504 > 1.5. (Uncapped, 48" was 35 strips.)
    expect(GLUE_MAX_STRIPS).toBe(24);
    expect((gluePlan(pine('B', 40, 33), [size('X', 0.75, 1.5, 96, null)], IMPERIAL, ALLOW) as GluePlan).strips).toHaveLength(24);
    expect(gluePlan(pine('B', 40, 33.1), [size('X', 0.75, 1.5, 96, null)], IMPERIAL, ALLOW)).toBe('too many');
  });
  it('stops counting at the cap: a size barely wider than the allowance refuses at once (fu 564, the review\'s stall)', () => {
    // Uncapped, 22" from a 1/8" + 1e-9 width would count to ~1e10 strips and stall the cut list.
    const t0 = performance.now();
    expect(gluePlan(pine('p', 40, 22), [size('N', 0.75, 0.125 + 1e-9, 96, null)], IMPERIAL, ALLOW)).toBe('too many');
    expect(performance.now() - t0).toBeLessThan(500);
  });
  it('fewest strips wins across thicknesses (fu 564): 16 strips of 3/4" × 1-1/2" lose to 2 from 1-1/2" × 11-1/4"', () => {
    // Strips need 81": at 3/4" only S (1-1/2 × 96) is long enough → 22/16 + 1/8 = 1.5 → 16; at 1-1/2", T → 2.
    const g = gluePlan(pine('p', 80, 22), [size('S', 0.75, 1.5, 96, null), size('W', 0.75, 11.25, 72, null), size('T', 1.5, 11.25, 96, null)], IMPERIAL, ALLOW) as GluePlan;
    expect(g.thickness).toBe(1.5);
    expect(g.strips).toHaveLength(2);
  });
  it('a tie in strip count goes to the thinner stock (less to plane)', () => {
    const g = gluePlan(pine('p', 40, 22), [size('P', 0.75, 11.25, 96, null), size('Q', 1, 11.25, 96, null)], IMPERIAL, ALLOW) as GluePlan;
    expect([g.thickness, g.strips.length]).toEqual([0.75, 2]);
  });
  it('takes the thinnest thickness with a size long enough for the strips', () => {
    // C (3/4" × 5-1/2" × 72") is shorter than Ls = 81; F (1" × 5-1/2" × 96") is not.
    expect((gluePlan(pine('wide', 80, 8), [C, size('F', 1, 5.5, 96, 20)], IMPERIAL, ALLOW) as GluePlan).thickness).toBe(1);
  });
  it('refuses `too long` when no size is long enough for the strips (Ls = 96.5 > 96)', () => {
    expect(gluePlan(pine('p', 95.5, 20), [size('G', 0.75, 11.25, 96, null)], IMPERIAL, ALLOW)).toBe('too long');
  });
  it('fits a metric strip in whole mm: 300 mm across from 89 mm stock is 4 strips (78 mm), not 3 (103 mm)', () => {
    expect((gluePlan(pine('m', 600 / 25.4, 300 / 25.4, 1.5), [D], { display: 'metric-mm', precision: 16 }, ALLOW) as GluePlan).strips).toHaveLength(4);
    // A strip reading the stock's own whole mm fits: 172.05/2 + 3.175 = 89.2 mm reads 89, as D's 88.9 mm does → 2 strips (a raw
    // comparison would say 89.2 > 88.9 and take 3).
    expect((gluePlan(pine('m2', 600 / 25.4, 172.05 / 25.4, 1.5), [D], { display: 'metric-mm', precision: 16 }, ALLOW) as GluePlan).strips).toHaveLength(2);
  });
  it('reports every other qualifying thickness with its own fewest strips, thinner first (fu 558)', () => {
    // Strips need 37". 3/4": W (11-1/4) → 20/2 + 1/8 = 10.125 → 2. 1": N (7-1/4) → 20/3 + 1/8 = 6.7917 → 3.
    // 1-1/2": H (3-1/2 × 72, long enough) → 20/n + 1/8 ≤ 3.5 → n ≥ 5.93 → 6.
    const g = gluePlan(pine('Top', 36, 20), [size('W', 0.75, 11.25, 96, 45), size('N', 1, 7.25, 96, 20), size('H', 1.5, 3.5, 72, 5)], IMPERIAL, ALLOW) as GluePlan;
    expect([g.thickness, g.strips.length]).toEqual([0.75, 2]);
    expect(g.others.map((o) => [o.thickness, o.strips.length])).toEqual([[1, 3], [1.5, 6]]);
    expect(g.others[0]!.strips.map((s) => [s.id, s.name, s.length, s.thickness])).toEqual([
      ['Top#glue:1', 'Top strip 1 of 3', 37, 0.75], ['Top#glue:2', 'Top strip 2 of 3', 37, 0.75], ['Top#glue:3', 'Top strip 3 of 3', 37, 0.75]]);
    expect(g.others[0]!.strips[0]!.width).toBeCloseTo(20 / 3 + 0.125, 12);
  });
  it('a thickness over the cap, or with nothing long enough, is not among the others (fu 558)', () => {
    // 3/4": X (1-1/2) → 33.1/24 + 1/8 > 1.5 → over the cap. 1": Y → 33.1/2 + 1/8 = 16.675 > 11.25; 33.1/3 + 1/8 = 11.158 → 3.
    // 1-1/2": Z is 36" long, shorter than the 41" strips.
    const g = gluePlan(pine('B', 40, 33.1), [size('X', 0.75, 1.5, 96, null), size('Y', 1, 11.25, 96, null), size('Z', 1.5, 11.25, 36, null)], IMPERIAL, ALLOW) as GluePlan;
    expect([g.thickness, g.strips.length]).toEqual([1, 3]);
    expect(g.others).toEqual([]);
  });
  it('glueStripPart parses the part id before the LAST tag', () => {
    expect(glueStripPart('a/b#glue:3')).toBe('a/b');
    expect(glueStripPart('x#glue:1#glue:2')).toBe('x#glue:1');
    expect(glueStripPart('Shelf#band:length-min')).toBeNull();
  });
});

describe('byThePiece glues up a too-wide part, and only that (glue-ups spec §3–§5)', () => {
  it('the worked example: a 22" pine top is two strips on one 1×12 × 8′', () => {
    // 22/2 + 1/8 = 11.125 ≤ 11.25; 41 + 1/8 + 41 = 82.125 > 72, so the 96" board stays after the swap-down.
    const p = purchase([pine('Top', 40, 22)], defaultShop());
    expect(p.entries[0]!.lines).toEqual(['Buy 1 × 1×12 × 8′ · no price']);
    expect(p.entries[0]!.notes).toEqual(['Top (3/4" × 22" × 40"): glue up from 2 strips, 3/4" × 11-1/8" × 41" — no pine stock is 22" wide']);
    expect(p.entries[0]!.unplaceable).toBe(0);
    expect(p.entries[0]!.layouts.flatMap((l) => l.nesting.sheets.flatMap((sh) => sh.parts.map((q) => q.name)))).toEqual(['Top strip 1 of 2', 'Top strip 2 of 2']);
  });

  it('glues up at the thinnest thickness long enough, with the planing note after the glue note', () => {
    // C (72") is shorter than the 81" strips; F (1" × 5-1/2" × 96"): 81 + 1/8 + 81 > 96 and a second shelf 8.375 > 5.5 → 2 F.
    const F = size('F', 1, 5.5, 96, 20);
    const p = purchase([pine('wide', 80, 8)], shopWith({ pine: { mode: 'piece', stock: [C, F] } }));
    expect(p.entries[0]!.lines).toEqual(['Buy 2 × 1" × 5-1/2" × 96" · $40.00']);
    expect(p.entries[0]!.notes).toEqual(['wide (3/4" × 8" × 80"): glue up from 2 strips, 3/4" × 4-1/8" × 81" — no pine stock is 8" wide', 'wide: plane 1" stock to 3/4"']);
  });

  it('keeps the refusal when no stock is long enough for the strips, and says why', () => {
    const p = purchase([pine('p', 95.5, 20)], shopWith({ pine: { mode: 'piece', stock: [size('G', 0.75, 11.25, 96, null)] } }));
    expect(p.entries[0]!.notes).toEqual(['p (3/4" × 20" × 95-1/2") fits no pine stock — too wide, and too long to glue up (strips need 1" to trim)']);
    expect(p.entries[0]!.unplaceable).toBe(1);
  });

  it('swaps the strips down to a cheaper, narrower size that still holds them', () => {
    // Widest 9-1/4 (I) → 2 strips 5-1/8 × 41; both fit one I (82.125); the cheapest holder is A (5-1/2 ≥ 5-1/8), $12.
    const I = size('I', 0.75, 9.25, 96, 30);
    const p = purchase([pine('t', 40, 10)], shopWith({ pine: { mode: 'piece', stock: [A, B, I] } }));
    expect(p.entries[0]!.lines).toEqual(['Buy 1 × 1×6 × 8′ · $12.00']);
  });

  it('two identical tops each get their own strips (glue-ups Review Focus 2)', () => {
    // 4 strips 4-1/8 × 31: one A's shelf holds three (93.25 ≤ 96); the fourth needs a second shelf (8.375 > 5.5) → a second A.
    const p = purchase([pine('t1', 30, 8), pine('t2', 30, 8)], shopWith({ pine: { mode: 'piece', stock: [A] } }));
    expect(p.entries[0]!.lines).toEqual(['Buy 2 × 1×6 × 8′ · $24.00']);
    expect(p.entries[0]!.layouts.flatMap((l) => l.nesting.sheets.flatMap((sh) => sh.parts.map((q) => q.boardId))).sort())
      .toEqual(['t1#glue:1', 't1#glue:2', 't2#glue:1', 't2#glue:2']);
    expect(p.entries[0]!.notes.filter((n) => n.includes('glue up from 2 strips'))).toHaveLength(2);
  });

  it('never glues up a too-long part, even where narrow long stock could make it (glue-ups spec §3)', () => {
    // X (3/4 × 8 × 48) holds the 6" width but is short → `too long`. Y (3/4 × 3 × 96) could make 3 strips 2-1/8 × 81; not done.
    // Since fu 560 the too-long rail is SCARFED from X instead: 2 pieces 6-1/8 × (80 + 1 + 6)/2 = 43-1/2, one per X — never strips.
    const p = purchase([pine('rail', 80, 6)], shopWith({ pine: { mode: 'piece', stock: [size('X', 0.75, 8, 48, 10), size('Y', 0.75, 3, 96, 5)] } }));
    expect(p.entries[0]!.notes).toEqual(['rail (3/4" × 6" × 80"): scarf from 2 pieces, 3/4" × 6-1/8" × 43-1/2", 1:8 scarfs (6" laps) — no pine stock is 80" long']);
    expect(p.entries[0]!.unplaceable).toBe(0);
    const placed = p.entries[0]!.layouts.flatMap((l) => l.nesting.sheets.flatMap((sh) => sh.parts.map((q) => q.boardId)));
    expect(placed).toEqual(['rail#glue:1', 'rail#glue:2']);
    expect(p.entries[0]!.layouts.map((l) => [l.key, l.nesting.sheets.length])).toEqual([['X', 2]]);
  });

  it('refuses a part that would take more than 24 strips, and says so (fu 564)', () => {
    const p = purchase([pine('p', 40, 33.1)], shopWith({ pine: { mode: 'piece', stock: [size('X', 0.75, 1.5, 96, null)] } }));
    expect(p.entries[0]!.notes).toEqual(['p (3/4" × 33-1/8" × 40") fits no pine stock — too wide, and it would take more than 24 strips to glue up']);
    expect(p.entries[0]!.unplaceable).toBe(1);
  });

  it('glues up from thicker stock when it takes fewer strips, with the planing note (fu 564)', () => {
    // 16 strips of 3/4" × 1-1/2" lose to 2 from 1-1/2" × 11-1/4" × 96 (each 11-1/8 × 81; two shelves 22.375 > 11.25 → 2 boards).
    const p = purchase([pine('p', 80, 22)], shopWith({ pine: { mode: 'piece', stock: [size('S', 0.75, 1.5, 96, null), size('W', 0.75, 11.25, 72, null), size('T', 1.5, 11.25, 96, null)] } }));
    expect(p.entries[0]!.notes).toEqual(['p (3/4" × 22" × 80"): glue up from 2 strips, 3/4" × 11-1/8" × 81" — no pine stock is 22" wide', 'p: plane 1-1/2" stock to 3/4"']);
    expect(p.entries[0]!.layouts.flatMap((l) => l.nesting.sheets)).toHaveLength(2);
  });

  it('an end-grain part is never glued as long-grain strips of ITSELF: only its panel is (fu 561)', () => {
    // N = ⌈8.125 / 0.75⌉ = 11; panel 3/4 × 20-1/8 × (11 + 10/8 + 1 = 13-1/4); its strips are `eg#glue:p1#glue:k`.
    const eg = createBoard({ id: 'eg', name: 'eg', material: 'pine', length: 20, width: 8, thickness: 0.75, grain: 'thickness' });
    const p = purchase([eg], shopWith({ pine: { mode: 'piece', stock: [A] } }));
    expect(p.entries[0]!.notes[0]).toBe('eg (3/4" × 8" × 20"): end grain — glue a long-grain panel 3/4" × 20-1/8" × 13-1/4", crosscut 11 strips 1" wide, turn them end grain up and glue them side by side');
    const placed = p.entries[0]!.layouts.flatMap((l) => l.nesting.sheets.flatMap((sh) => sh.parts.map((q) => q.boardId)));
    expect(placed.length).toBeGreaterThan(0);
    for (const id of placed) expect(id).toMatch(/^eg#glue:p1#glue:\d+$/);
    expect(p.entries[0]!.unplaceable).toBe(0);
  });

  it('glues up a banded panel\'s CORE, and never glues its edging strip', () => {
    // A 1/4" band on one long edge: core 22-3/8 − 1/4 = 22-1/8 → 2 strips 11-3/16 (the full 22-3/8 would need 3: 11.3125 > 11.25).
    const band = { id: 'wb', name: 'Walnut edging', kind: 'solid' as const, thickness: 0.25, lengthAllowance: 0.5, material: 'walnut', widthAllowance: 0.0625 };
    const top = createBoard({ id: 'Top', name: 'Top', material: 'pine', length: 40, width: 22.375, thickness: 0.75,
      bands: [{ side: { across: 'width', from: 'min' }, type: 'wb' }] });
    // Walnut by the piece, too narrow for the strip's 1/4" + allowance: the strip is "too wide", which must stay a refusal.
    const shop = shopWith({ walnut: { mode: 'piece', stock: [size('W', 1, 0.2, 96, null)] } });
    const doc = { ...docOf([top]), bandTypes: [band] };
    const p = buildPurchase(doc, buildCutList(doc), shop);
    const pineEntry = p.entries.find((e) => e.material === 'pine')!;
    expect(pineEntry.notes).toEqual(['Top (3/4" × 22-1/8" × 40"): glue up from 2 strips, 3/4" × 11-3/16" × 41" — no pine stock is 22-1/8" wide']);
    const walnut = p.entries.find((e) => e.material === 'walnut')!;
    expect(walnut.notes).toHaveLength(1);
    expect(walnut.notes[0]).toMatch(/fits no walnut stock — too wide$/);
    expect(walnut.unplaceable).toBe(1);
  });

  it('never laminates an edging strip (fu 559): too thick stays a plain refusal', () => {
    // The strip is 3/4 + 1/16 = 13/16" thick: too thick for 3/4" walnut, which two layers would make up but for the gate.
    const band = { id: 'wb', name: 'Walnut edging', kind: 'solid' as const, thickness: 0.25, lengthAllowance: 0.5, material: 'walnut', widthAllowance: 0.0625 };
    const top = createBoard({ id: 'Top', name: 'Top', material: 'pine', length: 40, width: 10, thickness: 0.75,
      bands: [{ side: { across: 'width', from: 'min' }, type: 'wb' }] });
    const doc = { ...docOf([top]), bandTypes: [band] };
    const p = buildPurchase(doc, buildCutList(doc), shopWith({ walnut: { mode: 'piece', stock: [size('W', 0.75, 5.5, 96, null)] } }));
    const walnut = p.entries.find((e) => e.material === 'walnut')!;
    expect(walnut.notes).toHaveLength(1);
    expect(walnut.notes[0]).toMatch(/fits no walnut stock — too thick$/);
    expect(walnut.unplaceable).toBe(1);
  });

  it('never scarfs an edging strip (fu 560): too long stays a plain refusal', () => {
    // The strip is 100-1/2" long: too long for the 96" walnut (1" thick, wide enough), which two scarfed pieces would make up but for the gate.
    const band = { id: 'wb', name: 'Walnut edging', kind: 'solid' as const, thickness: 0.25, lengthAllowance: 0.5, material: 'walnut', widthAllowance: 0.0625 };
    const top = createBoard({ id: 'Top', name: 'Top', material: 'pine', length: 100, width: 10, thickness: 0.75,
      bands: [{ side: { across: 'width', from: 'min' }, type: 'wb' }] });
    const doc = { ...docOf([top]), bandTypes: [band] };
    const p = buildPurchase(doc, buildCutList(doc), shopWith({ walnut: { mode: 'piece', stock: [size('W', 1, 5.5, 96, null)] } }));
    const walnut = p.entries.find((e) => e.material === 'walnut')!;
    expect(walnut.notes).toHaveLength(1);
    expect(walnut.notes[0]).toMatch(/fits no walnut stock — too long$/);
    expect(walnut.unplaceable).toBe(1);
  });
});

describe('Buying buys the splines (splined miters spec §6)', () => {
  const AUTO = { count: 1, kerf: null, depth: null, stops: [null, null] as [null, null], through: false, material: null };
  /** The splined frame (splineFixtures.ts) in `material`; its 4 splines are <long> (exact: the slot's) × 3/4 × 1/8. */
  function frame(material: string, splinedToo = true): FlatDocument {
    const doc = { ...createDocument('F'), boards: frameParts().map((b) => ({ ...b, material })) };
    if (!splinedToo) return flatDocument(doc);
    const p = splinePlan(doc, FRAME, AUTO);
    if (typeof p === 'string') throw new Error(p);
    return flatDocument(applySplines(doc, p));
  }
  const buy = (doc: FlatDocument, shop = defaultShop()) => {
    const list = buildCutList(doc);
    return { list, p: buildPurchase(doc, list, shop) };
  };
  const placedIds = (p: ReturnType<typeof buildPurchase>) =>
    p.entries.flatMap((e) => e.layouts.flatMap((l) => l.nesting.sheets.flatMap((s) => s.parts.map((q) => q.boardId))));

  it('by the piece (pine): each spline is a piece packed onto the stock with the parts, its planing note once', () => {
    const { list, p } = buy(frame('pine'));
    const pieces = list.splines!.pieces.map((b) => b.id);
    expect(pieces).toHaveLength(4);
    expect(placedIds(p)).toEqual(expect.arrayContaining([...pieces, 'L', 'R', 'T', 'B']));
    expect(placedIds(p)).toHaveLength(8);
    const n = list.splines!.rows[0]!.number;
    expect(p.entries[0]!.notes.filter((s) => s.includes('Splines'))).toEqual([`Splines, row ${n}: resaw or plane 3/4" stock to 1/8", then cut the splines across its grain`]);
  });

  it('never scarfs or laminates a spline piece (fu 559, 560): too long and too thick stay plain refusals', () => {
    // The walnut splines are 3/4 (along the grain) × 1-7/16 × 1/8; the frame stays pine (default list). Walnut 3/4 × 3 × 1/2: too
    // short → plain `too long` (ungated, it would read `… more than 24 pieces to scarf`). Walnut 1/16 × 3 × 96: too thin → plain
    // `too thick` (ungated, two 1/16" layers would laminate it).
    const doc = { ...createDocument('F'), boards: frameParts().map((b) => ({ ...b, material: 'pine' })) };
    const plan = splinePlan(doc, FRAME, { ...AUTO, material: 'walnut' });
    if (typeof plan === 'string') throw new Error(plan);
    const splined = flatDocument(applySplines(doc, plan));
    for (const [stock, why] of [[size('W', 0.75, 3, 0.5, null), 'too long'], [size('W', 0.0625, 3, 96, null), 'too thick']] as const) {
      const shop = defaultShop();
      shop.materials.walnut = { mode: 'piece', stock: [stock] };
      const walnut = buy(splined, shop).p.entries.find((e) => e.material === 'walnut')!;
      expect(walnut.notes.length).toBeGreaterThan(0);
      for (const n of walnut.notes) expect(n).toMatch(new RegExp(`fits no walnut stock — ${why}$`));
      expect(walnut.unplaceable).toBe(4);
    }
  });

  it('only a spline\'s note is said once: two other parts printing one note keep both (nothing else is merged)', () => {
    // Unreachable through the app (flat names are unique, inv 8), so a same-named pair is the only way to show the merge is
    // the splines' alone.
    const p = purchase([pine('a', 20, 3, 0.5), { ...pine('b', 20, 3, 0.5), name: 'a' }], defaultShop());
    expect(p.entries[0]!.notes).toEqual(['a: plane 3/4" stock to 1/2"', 'a: plane 3/4" stock to 1/2"']);
  });

  it('a spline is never glued up from strips: a 12"-tall case-mitered pine box\'s splines (grain across, too wide) say so plainly', () => {
    // The box's case miters run 12" up the corners, so each spline is ~11" across its grain: wider than any pine stock listed,
    // the case that would send a part to the glue-up path. A spline is one piece of cross-grain stock; gluing it up is wrong.
    const doc = { ...createDocument('Box'), boards: boxParts(0.75, 12).map((b) => ({ ...b, material: 'pine' })) };
    const plan = splinePlan(doc, BOX, AUTO);
    if (typeof plan === 'string') throw new Error(plan);
    const { list, p } = buy(flatDocument(applySplines(doc, plan)));
    expect(list.splines!.pieces).toHaveLength(4);
    const notes = p.entries.flatMap((e) => e.notes);
    const splineNotes = notes.filter((n) => n.startsWith('Splines'));
    expect(splineNotes.filter((n) => n.includes('glue up'))).toEqual([]);
    expect(notes.filter((n) => n.includes('glue up'))).toHaveLength(4);   // the 12"-wide box parts still glue up
    expect(splineNotes.some((n) => /fits no pine stock — too wide$/.test(n))).toBe(true);
    expect(placedIds(p).filter((id) => list.splines!.pieces.some((b) => b.id === id || id.startsWith(`${b.id}#`)))).toEqual([]);
  });

  it('by the piece: the unsplined frame packs only its four parts (the splines are what was added)', () => {
    expect(placedIds(buy(frame('pine', false)).p)).toHaveLength(4);
  });

  it('by the board foot (oak): the splines FOLD into the 3/4" line they are resawn from, named, net × waste, priced (fu 786)', () => {
    // fu 271: finished-thickness pricing, as this test was written
    const shop = shopWith({ oak: { mode: 'board-foot', pricePerBoardFoot: 1000, wasteFactor: 1.3, rough: false } });
    const { list, p } = buy(frame('oak'), shop);
    const net = list.splines!.pieces.reduce((n, b) => n + b.length * b.width * b.thickness, 0);
    const parts = list.groups[0]!.stockInches;
    const lines = p.entries[0]!.lines;
    expect(lines).toHaveLength(1);
    const bf = (x: number) => (x / 144).toFixed(2);
    const total = parts + net;
    expect(lines[0]).toBe(`Oak — 3/4" with the 1/8" splines: buy ${bf(total * 1.3)} bd ft (${bf(total)} bd ft net × 1.3) · $${((total * 1.3 / 144) * 1000).toFixed(2)}`);
    const plain = buy(frame('oak', false), shop).p;
    expect(plain.entries[0]!.lines[0]!.startsWith('Oak — 3/4": ')).toBe(true);
    expect(p.entries[0]!.cost! - plain.entries[0]!.cost!).toBeCloseTo((net * 1.3 / 144) * 1000, 9);
  });

  it('fu 786: the THINNEST group at least as thick takes them; a thinner one never does; what is bought adds up', () => {
    // fu 271: finished-thickness pricing, as this test was written
    const shop = shopWith({ oak: { mode: 'board-foot', pricePerBoardFoot: 10, wasteFactor: 1.3, rough: false } });
    const f = frame('oak');
    const panel = (id: string, t: number, x: number) => createBoard({ id, name: id, material: 'oak', length: 10, width: 4, thickness: t, position: [x, 0, 40] });
    // A 1/2" and a 1/16" part beside the 3/4" frame: the 1/8" splines come out of the 1/2" board, never the 1/16" one.
    const doc: FlatDocument = { ...f, boards: [...f.boards, panel('half', 0.5, 0), panel('thin', 0.0625, 20)] };
    const list = buildCutList(doc);
    const bought = new Map<string, number>();
    const lines = buildPurchase(doc, list, shop, [], bought).entries[0]!.lines;
    const labels = lines.map((l) => l.split(':')[0]);
    expect(labels).toEqual(list.groups.map((g) => (g.thickness === 0.5 ? `${g.label} with the 1/8" splines` : g.label)));
    expect(labels).toContain('Oak — 1/2" with the 1/8" splines');
    const net = list.splines!.pieces.reduce((n, b) => n + b.length * b.width * b.thickness, 0);
    const parts = list.groups.reduce((n, g) => n + g.stockInches, 0);
    expect(bought.get('oak')).toBeCloseTo((parts + net) * 1.3, 9);
  });

  it('by the sheet (plywood): the splines nest on their own sheet (another thickness never shares one)', () => {
    const shop = shopWith({ plywood: { mode: 'sheet', pricePerSheet: 20 } });
    const { list, p } = buy(frame('plywood'), shop);
    const e = p.entries[0]!;
    expect(e.lines.at(-1)).toBe('Plywood — 1/8" splines: buy 1 sheet · $20.00');
    expect(e.layouts).toHaveLength(1);
    expect(e.layouts[0]!.nesting.sheets[0]!.parts.map((q) => q.boardId).sort()).toEqual(list.splines!.pieces.map((b) => b.id).sort());
    const plain = buy(frame('plywood', false), shop).p;
    expect(plain.entries[0]!.layouts).toEqual([]);
    expect(e.cost! - plain.entries[0]!.cost!).toBe(20);
  });
});

describe('Buying buys a spline of its OWN material (through splines spec §6a)', () => {
  const AUTO = { count: 1, kerf: null, depth: null, stops: [null, null] as [null, null], through: false, material: null as string | null };
  function maple(spline: string): FlatDocument {
    const doc = { ...createDocument('F'), boards: frameParts().map((b) => ({ ...b, material: 'maple' })) };
    const p = splinePlan(doc, FRAME, { ...AUTO, material: spline });
    if (typeof p === 'string') throw new Error(p);
    return flatDocument(applySplines(doc, p));
  }
  const buy = (doc: FlatDocument, shop: ShopSettings) => buildPurchase(doc, buildCutList(doc), shop);

  it('board foot: a walnut entry with a splines line, the maple entry untouched', () => {
    // fu 271: finished-thickness pricing, as this test was written
    const shop = shopWith({ walnut: { mode: 'board-foot', pricePerBoardFoot: 10, wasteFactor: 1.2, rough: false } });
    const p = buy(maple('walnut'), shop);
    expect(p.entries.map((e) => e.material)).toEqual(['maple', 'walnut']);
    expect(p.entries[1]!.lines).toHaveLength(1);
    expect(p.entries[1]!.lines[0]).toMatch(/^Walnut — 1\/8" splines: buy /);
  });
  it('by the piece: the splines are pieces on a walnut entry', () => {
    const shop = shopWith({ walnut: { mode: 'piece', stock: [{ id: 'w', thickness: 0.75, width: 6, length: 96, price: null }] } });
    const p = buy(maple('walnut'), shop);
    const e = p.entries.find((x) => x.material === 'walnut')!;
    expect(e.layouts.flatMap((l) => l.nesting.sheets.flatMap((s) => s.parts))).toHaveLength(4);
  });
  it('sheet: a plywood spline gets its own sheet line', () => {
    const shop = shopWith({ plywood: { mode: 'sheet', pricePerSheet: 20 } });
    const e = buy(maple('plywood'), shop).entries.find((x) => x.material === 'plywood')!;
    expect(e.lines).toEqual(['Plywood — 1/8" splines: buy 1 sheet · $20.00']);
  });
});

describe('a through spline\'s blank never reads short in Buying (C9, final review fix 5)', () => {
  // A 4-1/16"-tall case-mitered box, through slots by hand: each blank is the part's width, 4-1/16", which a 1/4" display
  // precision would print to the NEAREST tick as 4" — short. A through piece's length is rounded UP (`ceilToTick`): 4-1/4".
  const coarse = imperialAt(4);
  const through = (parts: Board[]): Board[] => parts.map((b) => ({ ...b, miterSlots: (['min', 'max'] as const).map((end) => {
    const f = slotFace(b, end)!;
    return { id: `t${end}`, end, through: true as const, insetFrom: 'min' as const, inset: (f.V - 0.125) / 2, short: 0.125, depth: 0.375 };
  }) }));
  const docAt = (boards: Board[], units: Units): FlatDocument => ({ ...createDocument('Box'), units, stock: { ...createDocument('Box').stock, kerf: 0.125 }, boards: boards.map((b) => ({ ...b, material: 'pine' })) });
  const splinePlaced = (p: ReturnType<typeof buildPurchase>) =>
    p.entries.flatMap((e) => e.layouts.flatMap((l) => l.nesting.sheets.flatMap((s) => s.parts))).filter((q) => q.boardId.startsWith('#spline:'));

  it('the pieces, their nesting labels and the board-foot line read 4-1/4", never 4"; the row stays exact', () => {
    const doc = docAt(through(boxParts(0.75, 4.0625)), coarse);
    const list = buildCutList(doc);
    expect(list.splines!.rows.map((r) => r.long)).toEqual([4.0625]);
    expect(list.splines!.rows[0]!.line.startsWith('4 × 4-1/4" × 3/4"')).toBe(true);   // splineRowLine's own ceil
    expect(list.splines!.pieces.map((b) => b.length)).toEqual([4.25, 4.25, 4.25, 4.25]);
    const placed = splinePlaced(buildPurchase(doc, list, defaultShop()));
    expect(placed).toHaveLength(4);
    for (const q of placed) expect(q.dims).toMatch(/^4-1\/4" × 3\/4"( turned)?$/);
    // fu 271: finished-thickness pricing, as this test was written
    const shop = shopWith({ pine: { mode: 'board-foot', pricePerBoardFoot: null, wasteFactor: 1, rough: false } });
    const net = 4 * 4.25 * 0.75 * 0.125;
    const line = buildPurchase(doc, list, shop).entries[0]!.lines.at(-1)!;
    expect(line).toContain('with the 1/4" splines: ');
    expect(line).toContain(`(${((list.groups[0]!.stockInches + net) / 144).toFixed(2)} bd ft net`);
  });
  it('at 1/16" the blank is already on the grid: the pieces are 4-1/16", unchanged', () => {
    const doc = docAt(through(boxParts(0.75, 4.0625)), IMPERIAL);
    expect(buildCutList(doc).splines!.pieces.map((b) => b.length)).toEqual([4.0625, 4.0625, 4.0625, 4.0625]);
  });
  it('a STOPPED spline\'s piece is its exact length at any precision', () => {
    const stopped = boxParts(0.75, 4.25).map((b) => ({ ...b, miterSlots: (['min', 'max'] as const).map((end): MiterSlot => {
      const f = slotFace(b, end)!;
      return { id: `s${end}`, end, stationFrom: 'min', station: 0.0625, long: 4.0625, insetFrom: 'min', inset: (f.V - 0.125) / 2, short: 0.125, depth: 0.375 };
    }) }));
    const doc = docAt(stopped, coarse);
    expect(buildCutList(doc).splines!.pieces.map((b) => b.length)).toEqual([4.0625, 4.0625, 4.0625, 4.0625]);
  });
});

describe('Buying buys the keys (keyed miters spec §6, C6; TS C14)', () => {
  const ONE = { count: 1, kerf: 0.125, depth: 0.5, material: null as string | null };
  /** The frame (splineFixtures.ts) in `material`, keyed once per corner: four keys, blanks 1/2" × 1" × 1/8" (grain across). */
  function frame(material: string, keyedToo = true, key: string | null = null): FlatDocument {
    const doc = { ...createDocument('F'), boards: frameParts().map((b) => ({ ...b, material })) };
    if (!keyedToo) return flatDocument(doc);
    const p = keyPlan(doc, FRAME, { ...ONE, material: key });
    if (typeof p === 'string') throw new Error(p);
    return flatDocument(applyKeys(doc, p));
  }
  const buy = (doc: FlatDocument, shop = defaultShop()) => {
    const list = buildCutList(doc);
    return { list, p: buildPurchase(doc, list, shop) };
  };
  const placedIds = (p: ReturnType<typeof buildPurchase>) =>
    p.entries.flatMap((e) => e.layouts.flatMap((l) => l.nesting.sheets.flatMap((s) => s.parts.map((q) => q.boardId))));

  it('by the piece (pine): each key blank is a piece packed with the parts, its planing note said once', () => {
    const { list, p } = buy(frame('pine'));
    const pieces = list.keys!.pieces.map((b) => b.id);
    expect(pieces).toHaveLength(4);
    expect(placedIds(p)).toEqual(expect.arrayContaining([...pieces, 'L', 'R', 'T', 'B']));
    expect(placedIds(p)).toHaveLength(8);
    const n = list.keys!.rows[0]!.number;
    expect(p.entries[0]!.notes.filter((s) => s.includes('Keys'))).toEqual([`Keys, row ${n}: resaw or plane 3/4" stock to 1/8", then cut the keys with the grain across the joint`]);
  });

  it('a key blank is never glued up from strips: on stock narrower than the blank it says it fits no stock', () => {
    const shop = shopWith({ pine: { mode: 'piece', stock: [size('N', 0.75, 0.25, 96, 1)] } });
    const { list, p } = buy(frame('pine'), shop);
    const notes = p.entries.flatMap((e) => e.notes);
    const keyNotes = notes.filter((n) => n.startsWith('Keys'));
    expect(keyNotes.filter((n) => n.includes('glue up'))).toEqual([]);
    expect(keyNotes.some((n) => /fits no pine stock — too wide$/.test(n))).toBe(true);
    expect(placedIds(p).filter((id) => list.keys!.pieces.some((b) => b.id === id || id.startsWith(`${b.id}#`)))).toEqual([]);
  });

  it('by the board foot (oak): the keys FOLD into the 3/4" line, named, net × waste, priced (fu 786)', () => {
    // fu 271: finished-thickness pricing, as this test was written
    const shop = shopWith({ oak: { mode: 'board-foot', pricePerBoardFoot: 1000, wasteFactor: 1.3, rough: false } });
    const { list, p } = buy(frame('oak'), shop);
    const net = list.keys!.pieces.reduce((n, b) => n + b.length * b.width * b.thickness, 0);
    expect(net).toBe(4 * 0.5 * 1 * 0.125);
    const lines = p.entries[0]!.lines;
    expect(lines).toHaveLength(1);
    const bf = (x: number) => (x / 144).toFixed(2);
    const total = list.groups[0]!.stockInches + net;
    expect(lines[0]).toBe(`Oak — 3/4" with the 1/8" keys: buy ${bf(total * 1.3)} bd ft (${bf(total)} bd ft net × 1.3) · $${((total * 1.3 / 144) * 1000).toFixed(2)}`);
  });

  it('walnut keys in a maple frame buy walnut (a key-only material), the maple entry untouched', () => {
    // fu 271: finished-thickness pricing, as this test was written
    const shop = shopWith({ walnut: { mode: 'board-foot', pricePerBoardFoot: 10, wasteFactor: 1.2, rough: false } });
    const p = buy(frame('maple', true, 'walnut'), shop).p;
    expect(p.entries.map((e) => e.material)).toEqual(['maple', 'walnut']);
    expect(p.entries[1]!.lines).toHaveLength(1);
    expect(p.entries[1]!.lines[0]).toMatch(/^Walnut — 1\/8" keys: buy /);
    expect(p.entries[0]).toEqual(buy(frame('maple', false), shop).p.entries[0]);
  });

  it('by the sheet (plywood): the keys nest on their own sheet', () => {
    const shop = shopWith({ plywood: { mode: 'sheet', pricePerSheet: 20 } });
    const { list, p } = buy(frame('plywood'), shop);
    const e = p.entries[0]!;
    expect(e.lines.at(-1)).toBe('Plywood — 1/8" keys: buy 1 sheet · $20.00');
    expect(e.layouts.map((l) => l.key)).toEqual(['keys|0.125']);
    expect(e.layouts[0]!.nesting.sheets[0]!.parts.map((q) => q.boardId).sort()).toEqual(list.keys!.pieces.map((b) => b.id).sort());
  });

  it('a splined frame beside a keyed one: one line naming the splines, then the keys (fu 786)', () => {
    // fu 271: finished-thickness pricing, as this test was written
    const shop = shopWith({ oak: { mode: 'board-foot', pricePerBoardFoot: 10, wasteFactor: 1.3, rough: false } });
    const sp = { ...createDocument('F'), boards: frameParts().map((b) => ({ ...b, material: 'oak' })) };
    const plan = splinePlan(sp, FRAME, { count: 1, kerf: null, depth: null, stops: [null, null], through: false, material: null });
    if (typeof plan === 'string') throw new Error(plan);
    const keyedBoards = frame('oak').boards.map((b) => ({ ...b, id: `${b.id}k`, name: `${b.name} k`, position: [b.position[0] + 30, b.position[1], b.position[2]] as Board['position'] }));
    const doc: FlatDocument = { ...createDocument('F'), boards: [...(applySplines(sp, plan).boards as Board[]), ...keyedBoards] };
    const lines = buy(doc, shop).p.entries[0]!.lines;
    expect(lines.map((l) => l.split(':')[0])).toEqual(['Oak — 3/4" with the 1/8" splines and the 1/8" keys']);
  });
});
