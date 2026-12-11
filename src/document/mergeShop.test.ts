import { defaultShop, mergeShop, type MaterialBuying, type ShopSettings } from './purchase';

const bf = (price: number): MaterialBuying => ({ mode: 'board-foot', pricePerBoardFoot: price, wasteFactor: 1.3 });
const shopOf = (materials: Record<string, MaterialBuying>, extra?: Record<string, unknown>): ShopSettings =>
  ({ layout: 1, materials, ...(extra ? { extra } : {}) });

describe('mergeShop (fu 1033)', () => {
  it('a changed id takes the saved entry', () => {
    const out = mergeShop(shopOf({ oak: bf(5) }), shopOf({ oak: bf(7) }), new Set(['oak']));
    expect(out.materials.oak).toEqual(bf(7));
  });
  it('an unchanged id keeps the fresh entry', () => {
    const out = mergeShop(shopOf({ oak: bf(5), walnut: bf(9) }), shopOf({ oak: bf(1), walnut: bf(2) }), new Set(['walnut']));
    expect(out.materials.oak).toEqual(bf(5));
    expect(out.materials.walnut).toEqual(bf(2));
  });
  it('an id changed in saved but absent there is removed', () => {
    const out = mergeShop(shopOf({ oak: bf(5), walnut: bf(9) }), shopOf({ walnut: bf(9) }), new Set(['oak']));
    expect('oak' in out.materials).toBe(false);
    expect(out.materials.walnut).toEqual(bf(9));
  });
  it('extra comes from fresh, and is absent when fresh has none', () => {
    expect(mergeShop(shopOf({}, { zz: 1 }), shopOf({}, { yy: 2 }), new Set()).extra).toEqual({ zz: 1 });
    expect('extra' in mergeShop(shopOf({}), shopOf({}, { yy: 2 }), new Set())).toBe(false);
  });
  it('a fresh-only id survives, and a changed id fresh lacks is added', () => {
    const out = mergeShop(shopOf({ cherry: bf(4) }), shopOf({ oak: bf(7) }), new Set(['oak']));
    expect(out.materials).toEqual({ cherry: bf(4), oak: bf(7) });
    expect(out.layout).toBe(1);
    expect(Object.keys(mergeShop(defaultShop(), defaultShop(), new Set()).materials).length).toBeGreaterThan(3);
  });
});
