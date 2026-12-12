import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MaterialsDialog, type FreshStores } from './MaterialsDialog';
import { defaultShop, type ShopSettings } from '../document/purchase';
import type { SavePlan } from './materialsDraft';

// fu 1027: the shop's Rough sizes table in Lumber & prices.
type SaveOut = { shop: ShopSettings; plan: SavePlan };
const fixed = { project: [], library: [], libraryReadFailed: false, locked: false, newFor: null };
const open = (shop: ShopSettings = defaultShop(), readFresh?: () => Promise<FreshStores>) => {
  const onSave = vi.fn(async (_: SaveOut) => null as string | null);
  render(<MaterialsDialog shop={shop} readFailed={false} {...fixed} onSave={onSave} onClose={() => {}} {...(readFresh ? { readFresh } : {})} />);
  return onSave;
};
const bought = (n: number) => screen.getByRole('textbox', { name: `Rough size ${n}: bought` }) as HTMLInputElement;
const planed = (n: number) => screen.getByRole('textbox', { name: `Rough size ${n}: planed to` }) as HTMLInputElement;
const rows = () => screen.queryAllByRole('textbox', { name: /^Rough size \d+: bought$/ });
const saveBtn = () => screen.getByRole('button', { name: 'Save' });
const saved = async (onSave: ReturnType<typeof open>) => {
  fireEvent.click(saveBtn());
  await waitFor(() => expect(onSave).toHaveBeenCalled());
  return onSave.mock.calls[0]![0].shop;
};

afterEach(cleanup);

describe('MaterialsDialog — Rough sizes (fu 1027)', () => {
  it('shows the standard seven, in inches, each with its name', () => {
    open();
    expect(screen.getByRole('group', { name: 'Rough sizes' })).toBeInTheDocument();
    expect(rows()).toHaveLength(7);
    expect(bought(1).value).toBe('1"');
    expect(planed(1).value).toBe('13/16"');
    expect(screen.getByText('4/4')).toBeInTheDocument();
    expect(screen.getByText('16/4')).toBeInTheDocument();
  });

  it('an untouched table saves nothing', async () => {
    const shop = await saved(open());
    expect('surfacing' in shop).toBe(false);
  });

  it('an edited table saves, sorted; an added row names itself', async () => {
    const onSave = open();
    fireEvent.change(planed(1), { target: { value: '3/4' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add rough size' }));
    fireEvent.change(bought(8), { target: { value: '1-3/4' } });
    fireEvent.change(planed(8), { target: { value: '1-1/2' } });
    expect(screen.getByText('7/4')).toBeInTheDocument();
    const shop = await saved(onSave);
    expect(shop.surfacing![0]).toEqual({ tally: 1, surfaced: 0.75 });
    expect(shop.surfacing!.map((r) => r.tally)).toEqual([1, 1.25, 1.5, 1.75, 2, 2.5, 3, 4]);
  });

  it('a planed size at its bought size is refused: the message shows and Save is off', () => {
    open();
    fireEvent.change(planed(1), { target: { value: '1' } });
    expect(screen.getByText('Each planed thickness must be less than its bought thickness.')).toBeInTheDocument();
    expect(saveBtn()).toBeDisabled();
  });

  it('a field that does not parse is marked and Save is off', () => {
    open();
    fireEvent.change(bought(2), { target: { value: 'abc' } });
    expect(bought(2)).toHaveAttribute('aria-invalid', 'true');
    expect(saveBtn()).toBeDisabled();
  });

  it('removing every row is refused', () => {
    open();
    for (let n = 7; n >= 1; n--) fireEvent.click(screen.getByRole('button', { name: `Remove rough size ${n}` }));
    expect(screen.getByText('Keep at least one rough size.')).toBeInTheDocument();
    expect(saveBtn()).toBeDisabled();
  });

  it('a stored table shows; Reset to standard then Save removes it', async () => {
    const onSave = open({ ...defaultShop(), surfacing: [{ tally: 1, surfaced: 0.75 }] });
    expect(rows()).toHaveLength(1);
    expect(planed(1).value).toBe('3/4"');
    fireEvent.click(screen.getByRole('button', { name: 'Reset to standard' }));
    expect(rows()).toHaveLength(7);
    const shop = await saved(onSave);
    expect('surfacing' in shop).toBe(false);
  });

  it('an untouched table keeps whatever is stored NOW (another tab saved one since open)', async () => {
    const now: ShopSettings = { ...defaultShop(), surfacing: [{ tally: 2, surfaced: 1.5 }] };
    const readFresh = async (): Promise<FreshStores> => ({
      shop: { settings: now, readFailed: false },
      materials: { materials: [], readFailed: false },
      hardware: { types: [], readFailed: false },
      joint: { types: [], readFailed: false },
      bands: { types: [], readFailed: false },
    });
    const shop = await saved(open(defaultShop(), readFresh));
    expect(shop.surfacing).toEqual([{ tally: 2, surfaced: 1.5 }]);
  });
});
