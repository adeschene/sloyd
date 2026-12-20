import { fireEvent, render, screen } from '@testing-library/react';
import { useStore } from '../store/store';
import { createBoard, createDocument } from '../document/document';
import { defaultShop, type ShopSettings } from '../document/purchase';
import { CutList } from './CutList';

// fu 1136 (a) (piece prices spec P4, P5): the per-board fields and the store's one writer.
const narrow = { id: 'n', thickness: 0.75, width: 4, length: 96, price: 20 };
const wide = { id: 'w', thickness: 0.75, width: 8, length: 96, price: 30 };
const shop = (): ShopSettings => {
  const s = defaultShop();
  return { ...s, materials: { ...s.materials, walnut: { mode: 'piece', stock: [narrow, wide] } } };
};
// The refusal's words (module-private in projectPrices.ts: the store reads it through pieceSizeRefusal).
const PROJECT_PRICE_NO_SIZE = 'Only a solid bought by the piece has a price per board.';
const load = () => useStore.getState().replaceDocument({
  ...createDocument('T'), boards: [createBoard({ id: 'a', name: 'Top', material: 'walnut', length: 48, width: 6, thickness: 0.75 })],
});
const prices = () => useStore.getState().doc.prices;
const WIDE = /^This project's price per 3\/4" × 8" × \S+ board \(\$\)$/;
const NARROW = /^This project's price per 3\/4" × 4" × \S+ board \(\$\)$/;
const type = (label: RegExp, text: string) => {
  const f = screen.getByLabelText(label);
  fireEvent.focus(f);
  fireEvent.change(f, { target: { value: text } });
  fireEvent.blur(f);
};
beforeEach(load);

describe('the per-board fields (P5)', () => {
  it('a piece-bought material shows one field per size it buys, the browser price as placeholder, and no per-bd-ft field', () => {
    render(<CutList onClose={() => {}} shop={shop()} />);
    expect((screen.getByLabelText(WIDE) as HTMLInputElement).placeholder).toBe('30');
    expect(screen.queryByLabelText(NARROW)).toBeNull();
    expect(screen.queryByLabelText("This project's price per bd ft ($)")).toBeNull();
  });
  it('a typed price commits as ONE undo entry with the stock size; Buying reprices and says so; emptying removes it', () => {
    render(<CutList onClose={() => {}} shop={shop()} />);
    type(WIDE, '25');
    expect(prices()).toEqual([{ material: 'walnut', size: { thickness: 0.75, width: 8, length: 96 }, price: 25 }]);
    expect(screen.getByText(/^Priced at this project's \$25\.00 per 3\/4" × 8" × \S+ board \(this browser: \$30\.00\)\.$/)).toBeInTheDocument();
    type(WIDE, '');
    expect(prices()).toEqual([]);
    useStore.getState().undo();
    useStore.getState().undo();
    expect(prices()).toEqual([]);
    expect(useStore.getState().canUndo()).toBe(false);
  });
  it('a priced size the purchase no longer buys keeps its field, so it can be seen and cleared', () => {
    useStore.getState().setProjectPrice('walnut', 9, { thickness: 0.75, width: 4, length: 96 });
    render(<CutList onClose={() => {}} shop={shop()} />);
    expect((screen.getByLabelText(NARROW) as HTMLInputElement).value).toBe('9');
    type(NARROW, '');
    expect(prices()).toEqual([]);
  });
  it('a smaller unpriced size its notes name (fu 273) gets a field; pricing it buys it', () => {
    useStore.getState().replaceDocument({
      ...createDocument('T'), boards: [createBoard({ id: 'a', name: 'Top', material: 'walnut', length: 48, width: 3.5, thickness: 0.75 })],
    });
    const s = shop();
    (s.materials.walnut as { stock: { price: number | null }[] }).stock[0]!.price = null;
    render(<CutList onClose={() => {}} shop={s} />);
    expect(screen.getByText(/a 3\/4" × 4" × \S+ would hold its parts \(no price set\)/)).toBeInTheDocument();
    expect((screen.getByLabelText(NARROW) as HTMLInputElement).placeholder).toBe('No price');
    type(NARROW, '5');
    expect(screen.getByText(/^Buy 1 × 3\/4" × 4" × \S+ · \$5\.00$/)).toBeInTheDocument();
  });
  it('a stored per-bd-ft price on a piece-bought material keeps its field (fu 265 D3)', () => {
    useStore.getState().setProjectPrice('walnut', 12);
    render(<CutList onClose={() => {}} shop={shop()} />);
    expect((screen.getByLabelText("This project's price per bd ft ($)") as HTMLInputElement).value).toBe('12');
  });
});

describe('the store (P4)', () => {
  it('a sized price and the unsized one are separate entries; re-pricing a size keeps its stored size', () => {
    const set = useStore.getState().setProjectPrice;
    expect(set('walnut', 12)).toBeNull();
    expect(set('walnut', 25, { thickness: 0.75, width: 8, length: 96 })).toBeNull();
    expect(set('walnut', 26, { thickness: 0.75 + 1e-12, width: 8, length: 96 })).toBeNull();
    expect(prices()).toEqual([{ material: 'walnut', price: 12 }, { material: 'walnut', size: { thickness: 0.75, width: 8, length: 96 }, price: 26 }]);
  });
  it('an unchanged price writes nothing', () => {
    const set = useStore.getState().setProjectPrice;
    set('walnut', 25, { thickness: 0.75, width: 8, length: 96 });
    const doc = useStore.getState().doc;
    expect(set('walnut', 25, { thickness: 0.75, width: 8, length: 96 })).toBeNull();
    expect(useStore.getState().doc).toBe(doc);
  });
  it('refuses a sized price on a sheet good, or at a size that is not one, and writes nothing', () => {
    useStore.getState().replaceDocument({ ...createDocument('T'), boards: [createBoard({ id: 'p', name: 'Back', material: 'plywood', length: 30, width: 12, thickness: 0.75 })] });
    const set = useStore.getState().setProjectPrice;
    expect(set('plywood', 5, { thickness: 0.75, width: 48, length: 96 })).toBe(PROJECT_PRICE_NO_SIZE);
    expect(set('walnut', 5, { thickness: 0, width: 4, length: 96 })).toBe(PROJECT_PRICE_NO_SIZE);
    expect(prices()).toEqual([]);
  });
});
