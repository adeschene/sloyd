import { createBoard, createDocument, buildCutList } from './document';
import type { Board, FlatDocument, HardwareType } from './types';
import { BAND_SIDES, BUILT_IN_BAND } from './bandModel';
import type { HardwareTotal } from './hardware';
import { buildPurchase, defaultShop, mergeShop, validateShop, type MaterialBuying, type ShopSettings } from './purchase';

// fu 270: the shop's currency. Helpers copied from purchase.surfacing.test.ts (never import a test file).
const W: MaterialBuying = { mode: 'board-foot', pricePerBoardFoot: 10, wasteFactor: 1.3 };
const shopIn = (currency?: string): ShopSettings => {
  const s = defaultShop();
  return { ...s, materials: { ...s.materials, walnut: W }, ...(currency ? { currency } : {}) };
};
const docOf = (boards: Board[]): FlatDocument => ({ ...createDocument('T'), boards });
const walnut = (id: string) => createBoard({ id, name: id, material: 'walnut', length: 48, width: 6, thickness: 0.75 });
const buy = (shop: ShopSettings) => { const d = docOf([walnut('a')]); return buildPurchase(d, buildCutList(d), shop); };

describe('Buying prints the shop currency (fu 270)', () => {
  it('no currency is US dollars, exactly as before', () => {
    const p = buy(shopIn());
    expect(p.entries[0]!.lines[0]).toMatch(/ · \$\d+\.\d\d$/);
    expect(p.totalLabel).toMatch(/^Estimated materials: \$\d+\.\d\d$/);
  });

  it('pounds: every line and the total, the same numbers (a relabel, never a conversion)', () => {
    const usd = buy(shopIn());
    const gbp = buy(shopIn('GBP'));
    expect(gbp.entries[0]!.lines[0]).toBe(usd.entries[0]!.lines[0]!.replace('$', '£'));
    expect(gbp.totalLabel).toBe(usd.totalLabel.replace('$', '£'));
    expect(gbp.total).toBe(usd.total);
  });
});

describe('every priced line of Buying takes the currency (fu 270)', () => {
  const euros = (s: ShopSettings): ShopSettings => ({ ...s, currency: 'EUR' });
  it('by the piece', () => {
    const s = shopIn();
    const shop = { ...s, materials: { ...s.materials, walnut: { mode: 'piece' as const, stock: [{ id: 's0', thickness: 0.75, width: 8, length: 96, price: 30 }] } } };
    const d = docOf([walnut('a')]);
    expect(buildPurchase(d, buildCutList(d), euros(shop)).entries[0]!.lines[0]).toMatch(/ · €30\.00$/);
  });
  it('by the sheet', () => {
    const s = shopIn();
    const shop = { ...s, materials: { ...s.materials, plywood: { mode: 'sheet' as const, pricePerSheet: 50 } } };
    const d = docOf([createBoard({ id: 'p', name: 'p', material: 'plywood', length: 30, width: 12, thickness: 0.75 })]);
    expect(buildPurchase(d, buildCutList(d), euros(shop)).entries[0]!.lines[0]).toMatch(/ · €50\.00$/);
  });
  it('band tape', () => {
    const tape = { ...BUILT_IN_BAND, pricePerFoot: 0.3 };
    const shelf = { ...createBoard({ id: 'a', name: 'a', length: 30, width: 12, thickness: 0.75, material: 'plywood' }), bands: BAND_SIDES.map((side) => ({ side, type: tape.id })) };
    const d = { ...createDocument('T'), boards: [shelf], bandTypes: [tape] } as FlatDocument;
    expect(buildPurchase(d, buildCutList(d), euros(shopIn())).banding!.lines).toEqual(['Iron-on veneer, 7/8" wide: buy 8′ · €2.40']);
  });
  it('hardware', () => {
    const hinge: HardwareType = { id: 'h', name: 'Euro hinge', packSize: 1, pricePerPack: 4.5 };
    const hw: HardwareTotal[] = [{ type: hinge, total: 8, uses: [] }];
    const d = docOf([]);
    const p = buildPurchase(d, buildCutList(d), euros(shopIn()), hw);
    expect(p.hardware!.lines).toEqual(['Euro hinge: buy 8 · €36.00']);
    expect(p.totalLabel).toBe('Estimated materials: €36.00');
  });
});

describe('validateShop — currency (fu 270)', () => {
  it('keeps a well-formed code', () => {
    const v = validateShop(shopIn('EUR'));
    expect(v.settings.currency).toBe('EUR');
    expect(v).toMatchObject({ ok: true, surfacingOk: true, currencyOk: true });
  });

  it('a shop with none reads as none, unflagged', () => {
    const v = validateShop(shopIn());
    expect('currency' in v.settings).toBe(false);
    expect(v.currencyOk).toBe(true);
  });

  it('a malformed code is dropped (US dollars) and flagged on its own; the prices still read', () => {
    for (const bad of ['eur', 'EURO', '', 7, null, ['GBP']]) {
      const v = validateShop({ ...shopIn(), currency: bad });
      expect('currency' in v.settings).toBe(false);
      expect(v).toMatchObject({ ok: true, surfacingOk: true, currencyOk: false });
      expect(v.settings.materials.walnut).toEqual(W);
    }
  });

  it('a wholly damaged value reports ok alone', () => {
    expect(validateShop('x')).toMatchObject({ ok: false, currencyOk: true });
  });
});

describe('mergeShop — currency follows fu 1033 (fu 270)', () => {
  it("this Save's currency only when the person changed it, else what is stored now", () => {
    const fresh = shopIn('CAD');
    expect(mergeShop(fresh, shopIn('GBP'), new Set(), false, true).currency).toBe('GBP');
    expect(mergeShop(fresh, shopIn('GBP'), new Set(), false, false).currency).toBe('CAD');
    expect(mergeShop(fresh, shopIn('GBP'), new Set()).currency).toBe('CAD');
    // Changed back to dollars: stored as nothing, whichever way dollars arrive.
    expect('currency' in mergeShop(fresh, shopIn(), new Set(), false, true)).toBe(false);
    expect('currency' in mergeShop(fresh, shopIn('USD'), new Set(), false, true)).toBe(false);
  });
});
