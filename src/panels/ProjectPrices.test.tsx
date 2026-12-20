import { fireEvent, render, screen } from '@testing-library/react';
import { useStore } from '../store/store';
import { createBoard, createDocument } from '../document/document';
import type { CustomMaterial } from '../document/document';
import { defaultShop, type ShopSettings } from '../document/purchase';
import { PROJECT_PRICE_NO_MATERIAL, PROJECT_PRICE_REFUSED } from '../document/projectPrices';
import { CutList } from './CutList';
import { ProjectPriceField } from './ProjectPriceField';

// fu 265 (project prices spec D3, D4): the Buying field and the store's one writer.
const shop = (): ShopSettings => {
  const s = defaultShop();
  return { ...s, materials: { ...s.materials, walnut: { mode: 'board-foot', pricePerBoardFoot: 10, wasteFactor: 1.3, rough: false } } };
};
const LABEL = "This project's price per bd ft ($)";
const load = () => useStore.getState().replaceDocument({
  ...createDocument('T'), boards: [createBoard({ id: 'a', name: 'Top', material: 'walnut', length: 48, width: 6, thickness: 0.75 })],
});
const prices = () => useStore.getState().doc.prices;
const type = (text: string) => {
  const f = screen.getByLabelText(LABEL);
  fireEvent.focus(f);
  fireEvent.change(f, { target: { value: text } });
  fireEvent.blur(f);
};
beforeEach(load);

describe('the Buying field (D3)', () => {
  it('shows the browser price as its placeholder, empty for no project price', () => {
    render(<CutList onClose={() => {}} shop={shop()} />);
    const f = screen.getByLabelText(LABEL) as HTMLInputElement;
    expect(f.value).toBe('');
    expect(f.placeholder).toBe('10');
  });
  it('a typed price commits on blur as ONE undo entry; Buying reprices and says so; undo restores', () => {
    render(<CutList onClose={() => {}} shop={shop()} />);
    type('14');
    expect(prices()).toEqual([{ material: 'walnut', price: 14 }]);
    expect(screen.getByText("Priced at this project's $14.00 per bd ft (this browser: $10.00).")).toBeInTheDocument();
    useStore.getState().undo();
    expect(prices()).toEqual([]);
    expect(useStore.getState().canUndo()).toBe(false);
  });
  it('emptying the field removes the price', () => {
    render(<CutList onClose={() => {}} shop={shop()} />);
    type('14');
    type('');
    expect(prices()).toEqual([]);
  });
  it('a refused text marks the field and writes nothing', () => {
    render(<CutList onClose={() => {}} shop={shop()} />);
    type('-3');
    expect(prices()).toEqual([]);
    const f = screen.getByLabelText(LABEL);
    expect(f.getAttribute('aria-invalid')).toBe('true');
    expect(screen.getByRole('alert').textContent).toBe(PROJECT_PRICE_REFUSED);
  });
  it('an untouched blur writes nothing (inv 5)', () => {
    render(<CutList onClose={() => {}} shop={shop()} />);
    const f = screen.getByLabelText(LABEL);
    fireEvent.focus(f);
    fireEvent.blur(f);
    expect(useStore.getState().canUndo()).toBe(false);
  });
  it('the field alone: an untouched focus and blur never commits; Escape reverts without committing (inv 5)', () => {
    const onCommit = vi.fn(() => null);
    render(<ProjectPriceField label="P" value={14} placeholder="10" onCommit={onCommit} />);
    const f = screen.getByLabelText('P') as HTMLInputElement;
    fireEvent.focus(f);
    fireEvent.blur(f);
    fireEvent.focus(f);
    fireEvent.change(f, { target: { value: '20' } });
    fireEvent.keyDown(f, { key: 'Escape' });
    expect(onCommit).not.toHaveBeenCalled();
    expect(f.value).toBe('14');
  });
  it('locked while exploded (inv 47)', () => {
    useStore.getState().setExplode(0.5);
    render(<CutList onClose={() => {}} shop={shop()} />);
    expect((screen.getByLabelText(LABEL) as HTMLInputElement).closest('fieldset')!.disabled).toBe(true);
    expect(useStore.getState().setProjectPrice('walnut', 3)).toBeNull();
    expect(prices()).toEqual([]);
  });
});

describe('setProjectPrice (D4)', () => {
  it('refuses a price the loader would drop and a material the project cannot price', () => {
    expect(useStore.getState().setProjectPrice('walnut', -1)).toBe(PROJECT_PRICE_REFUSED);
    expect(useStore.getState().setProjectPrice('walnut', Number.NaN)).toBe(PROJECT_PRICE_REFUSED);
    expect(useStore.getState().setProjectPrice('teak', 3)).toBe(PROJECT_PRICE_NO_MATERIAL);
    expect(useStore.getState().setProjectPrice('m-s-ash01', 3)).toBe(PROJECT_PRICE_NO_MATERIAL);
    expect(prices()).toEqual([]);
  });
  it('a custom material the project carries can be priced', () => {
    const ash: CustomMaterial = { id: 'm-s-ash01', label: 'Ash', color: '#ccbb99', kind: 'solid' };
    useStore.getState().replaceDocument({ ...createDocument('T'), materials: [ash],
      boards: [createBoard({ id: 'c', name: 'Leg', material: ash.id, length: 10, width: 2, thickness: 2 })] });
    expect(useStore.getState().setProjectPrice(ash.id, 7)).toBeNull();
    expect(prices()).toEqual([{ material: ash.id, price: 7 }]);
  });
  it('replaces in place, keeps order; an unchanged value writes nothing', () => {
    const s = useStore.getState();
    s.setProjectPrice('walnut', 14);
    s.setProjectPrice('oak', 5);
    s.setProjectPrice('walnut', 15);
    expect(prices()).toEqual([{ material: 'walnut', price: 15 }, { material: 'oak', price: 5 }]);
    const before = useStore.getState().doc;
    s.setProjectPrice('walnut', 15);
    s.setProjectPrice('cherry', null);
    expect(useStore.getState().doc).toBe(before);
  });
});
