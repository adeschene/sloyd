import { createBoard, createDocument, buildCutList } from './document';
import type { Board, FlatDocument } from './types';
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
    // Changed back to dollars: stored as nothing.
    expect('currency' in mergeShop(fresh, shopIn(), new Set(), false, true)).toBe(false);
  });
});
