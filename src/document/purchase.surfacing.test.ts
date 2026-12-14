import { createBoard, createDocument, buildCutList } from './document';
import type { Board, FlatDocument } from './types';
import {
  buildPurchase, defaultShop, mergeShop, roughName, STANDARD_SURFACING, surfacingFault, validateShop,
  type MaterialBuying, type RoughSize, type ShopSettings,
} from './purchase';
import { IMPERIAL, formatLength, type Units } from '../units/length';

// fu 1027: the shop's rough-sizes table. Helpers copied from purchaseRough.test.ts (never import a test file).
const METRIC = { display: 'metric-mm', precision: 16 } as Units;
const W: MaterialBuying = { mode: 'board-foot', pricePerBoardFoot: 10, wasteFactor: 1.3 };
const shopWith = (surfacing?: RoughSize[]): ShopSettings => {
  const s = defaultShop();
  return { ...s, materials: { ...s.materials, walnut: W }, ...(surfacing ? { surfacing } : {}) };
};
const docOf = (boards: Board[]): FlatDocument => ({ ...createDocument('T'), boards });
const walnut = (id: string, t: number) => createBoard({ id, name: id, material: 'walnut', length: 48, width: 6, thickness: t });
const buy = (doc: FlatDocument, shop: ShopSettings) => buildPurchase(doc, buildCutList(doc), shop);
const headOf = (t: number, surfacing?: RoughSize[]) => {
  const p = buy(docOf([walnut('a', t)]), shopWith(surfacing));
  return { head: p.entries[0]!.lines[0]!.split(':')[0]!, notes: p.entries[0]!.notes };
};
const standard = () => STANDARD_SURFACING.map((r) => ({ ...r }));

describe('STANDARD_SURFACING is fu 271\'s table, exactly', () => {
  it('seven rows, bought → planed', () => {
    expect(STANDARD_SURFACING).toEqual([
      { tally: 1, surfaced: 13 / 16 }, { tally: 1.25, surfaced: 17 / 16 }, { tally: 1.5, surfaced: 21 / 16 },
      { tally: 2, surfaced: 28 / 16 }, { tally: 2.5, surfaced: 35 / 16 }, { tally: 3, surfaced: 44 / 16 }, { tally: 4, surfaced: 60 / 16 },
    ]);
  });
});

describe('surfacingFault (the ONE rule the dialog and the store share)', () => {
  const planedFault = (n: number) => `Rough size ${n}: its planed thickness must be less than its bought thickness.`;
  it('a valid table is clean', () => expect(surfacingFault(standard())).toBeNull());
  it('no rows', () => expect(surfacingFault([])).toEqual({ message: 'Keep at least one rough size.', rows: [] }));
  it('a planed thickness at or over its bought one names its row (fu 1050 (c))', () => {
    expect(surfacingFault([{ tally: 1, surfaced: 1 }])).toEqual({ message: planedFault(1), rows: [0] });
    expect(surfacingFault([{ tally: 2, surfaced: 1.5 }, { tally: 1, surfaced: 1.1 }])).toEqual({ message: planedFault(2), rows: [1] });
  });
  it('two rows bought at the same thickness name both, in the order given (fu 1050 (c))', () => {
    expect(surfacingFault([{ tally: 1, surfaced: 0.8 }, { tally: 2, surfaced: 1.5 }, { tally: 1, surfaced: 0.75 }]))
      .toEqual({ message: 'Rough sizes 1 and 3 are bought at the same thickness.', rows: [0, 2] });
  });
  it('the same bought thickness is the same as the table reads it, to 1/64" (fu 1050 (a))', () => {
    const same = (a: number, b: number) => surfacingFault([{ tally: a, surfaced: 0.5 }, { tally: b, surfaced: 0.5 }]);
    // An ulp apart, both `1-1/4"` (the entry's `31.75mm` example measured exact; any float drift is this case).
    const drift = 1.25 + 2 * Number.EPSILON;
    expect(drift).not.toBe(1.25);
    expect(same(1.25, drift)?.rows).toEqual([0, 1]);
    // 1" and 1.001" both read `1"`.
    expect(same(1, 1.001)?.rows).toEqual([0, 1]);
    // 1/64" apart reads apart.
    expect(same(1, 1 + 1 / 64)).toBeNull();
  });
});

describe('roughName', () => {
  it('quarters when the bought thickness is a whole number of quarter inches', () => {
    expect(roughName(1, IMPERIAL)).toBe('4/4');
    expect(roughName(1.75, IMPERIAL)).toBe('7/4');
    expect(roughName(1.75, METRIC)).toBe('7/4');
  });
  it('a length otherwise, in the document units', () => {
    expect(roughName(27 / 25.4, METRIC)).toBe(formatLength(27 / 25.4, METRIC));
  });
});

describe('validateShop reads a stored table', () => {
  const stored = (surfacing: unknown) => ({ ...shopWith(), surfacing });
  it('no table: none, ok', () => {
    const v = validateShop(shopWith());
    expect(v).toMatchObject({ ok: true, surfacingOk: true });
    expect('surfacing' in v.settings).toBe(false);
  });
  it('a valid table is kept, sorted by bought thickness', () => {
    const v = validateShop(stored([{ tally: 2, surfaced: 1.75 }, { tally: 1, surfaced: 0.8 }]));
    expect(v.ok).toBe(true);
    expect(v.settings.surfacing).toEqual([{ tally: 1, surfaced: 0.8 }, { tally: 2, surfaced: 1.75 }]);
  });
  it('a damaged table is dropped (standard) and says so', () => {
    for (const bad of [[{ tally: 1, surfaced: 1 }], [{ tally: '1', surfaced: 0.8 }], [], 'x', [{ tally: -1, surfaced: -2 }]]) {
      const v = validateShop(stored(bad));
      expect(v.ok).toBe(true);
      expect(v.surfacingOk).toBe(false);
      expect('surfacing' in v.settings).toBe(false);
    }
  });
  it('a table that only near-duplicates a bought thickness is damaged too (fu 1050 (a))', () => {
    const v = validateShop(stored([{ tally: 1, surfaced: 0.8 }, { tally: 1.001, surfaced: 0.8 }]));
    expect(v).toMatchObject({ ok: true, surfacingOk: false });
    expect('surfacing' in v.settings).toBe(false);
  });
  it('a damaged entry with a good table: the prices failed, not the table (fu 1050 (b))', () => {
    const raw = { ...stored([{ tally: 2, surfaced: 1.5 }]), materials: { ...shopWith().materials, walnut: { mode: 'board-foot', pricePerBoardFoot: -1, wasteFactor: 1.3 } } };
    const v = validateShop(raw);
    expect(v).toMatchObject({ ok: false, surfacingOk: true });
    expect(v.settings.surfacing).toEqual([{ tally: 2, surfaced: 1.5 }]);
  });
  it('a wholly unreadable value is the prices failure alone: the table is not reported twice (fu 1050 (b))', () => {
    expect(validateShop('x')).toMatchObject({ ok: false, surfacingOk: true });
  });
});

describe('mergeShop and the table', () => {
  const fresh = shopWith([{ tally: 1, surfaced: 0.75 }]);
  const saved = shopWith([{ tally: 2, surfaced: 1.5 }]);
  it('changed in this Save: the saved table (none removes it)', () => {
    expect(mergeShop(fresh, saved, new Set(), true).surfacing).toEqual([{ tally: 2, surfaced: 1.5 }]);
    expect('surfacing' in mergeShop(fresh, shopWith(), new Set(), true)).toBe(false);
  });
  it('untouched: whatever is stored now', () => {
    expect(mergeShop(fresh, saved, new Set()).surfacing).toEqual([{ tally: 1, surfaced: 0.75 }]);
    expect('surfacing' in mergeShop(shopWith(), saved, new Set(), false)).toBe(false);
  });
});

describe('Buying reads the shop\'s table', () => {
  it('standard: a 1-1/4" part is 6/4', () => expect(headOf(1.25).head).toBe('Walnut — 6/4 (1-1/4" parts)'));
  it('a 7/4 row takes it when 6/4 planes too thin', () => {
    const t = standard();
    t[2] = { tally: 1.5, surfaced: 18 / 16 };
    expect(headOf(1.25, [...t, { tally: 1.75, surfaced: 1.5 }]).head).toBe('Walnut — 7/4 (1-1/4" parts)');
  });
  it('the smallest bought size that holds the part, even when planed sizes do not rise', () => {
    const t = standard();
    t[1] = { tally: 1.25, surfaced: 0.5 };
    expect(headOf(7 / 8, t).head).toBe('Walnut — 6/4 (7/8" parts)');
  });
  it('the past-the-table note names the thickest row', () => {
    expect(headOf(5).notes).toEqual(['Walnut — 5": thicker than 16/4 planes to, priced at its own thickness']);
    expect(headOf(1.9, standard().slice(0, 4)).notes).toEqual(['Walnut — 1-7/8": thicker than 8/4 planes to, priced at its own thickness']);
  });
  it('when planed sizes do not rise, the note names the row that planes thickest, never one thicker than the part (review M1)', () => {
    // 4/4 planes to 13/16", 5/4 only to 1/2": a 7/8" part fits neither, and is thinner than 5/4.
    expect(headOf(7 / 8, [{ tally: 1, surfaced: 13 / 16 }, { tally: 1.25, surfaced: 0.5 }]).notes)
      .toEqual(['Walnut — 7/8": thicker than 4/4 planes to, priced at its own thickness']);
  });
  it('no table prints exactly what the standard table prints', () => {
    const doc = docOf([walnut('a', 0.75), walnut('b', 1.5), walnut('c', 5)]);
    expect(buy(doc, shopWith()).entries).toEqual(buy(doc, shopWith(standard())).entries);
  });
});
