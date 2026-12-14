import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MaterialsDialog, type FreshStores } from './MaterialsDialog';
import { defaultShop, type ShopSettings } from '../document/purchase';
import { BUILT_IN_BAND } from '../document/banding';
import type { BandType } from '../document/types';
import type { SavePlan } from './materialsDraft';

// fu 1027: the shop's Rough sizes table in Lumber & prices.
type SaveOut = { shop: ShopSettings; plan: SavePlan };
const fixed = { project: [], library: [], libraryReadFailed: false, locked: false, newFor: null };
type Props = Parameters<typeof MaterialsDialog>[0];
const open = (shop: ShopSettings = defaultShop(), readFresh?: () => Promise<FreshStores>, over: Partial<Props> = {}) => {
  const onSave = vi.fn(async (_: SaveOut) => null as string | null);
  render(<MaterialsDialog shop={shop} readFailed={false} {...fixed} onSave={onSave} onClose={() => {}} {...(readFresh ? { readFresh } : {})} {...over} />);
  return onSave;
};
const section = () => within(screen.getByRole('group', { name: 'Rough sizes' }));
const PRICES_FAILED = 'Saved prices could not be read; showing defaults. Saving will replace them.';
const TABLE_FAILED = 'Your saved rough sizes could not be read; showing the standard sizes. Saving will replace them.';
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

  it('a planed size at its bought size is refused: the message names the row in the section, marks it, and Save is off', () => {
    open();
    fireEvent.change(planed(1), { target: { value: '1' } });
    expect(section().getByText('Rough size 1: its planed thickness must be less than its bought thickness.')).toBeInTheDocument();
    // Once, in the section: not again in the dialog's shared refusal line.
    expect(screen.getAllByText('Rough size 1: its planed thickness must be less than its bought thickness.')).toHaveLength(1);
    expect(planed(1)).toHaveAttribute('aria-invalid', 'true');
    expect(bought(1)).not.toHaveAttribute('aria-invalid');
    expect(screen.queryByText(/^Fix the highlighted fields/)).toBeNull();
    expect(saveBtn()).toBeDisabled();
  });

  it('two rows that read the same bought size name both and mark their bought fields (fu 1050 (a), (c))', () => {
    open();
    fireEvent.change(bought(3), { target: { value: '1.001' } });
    fireEvent.change(planed(3), { target: { value: '3/4' } });
    expect(section().getByText('Rough sizes 1 and 3 are bought at the same thickness.')).toBeInTheDocument();
    expect(bought(1)).toHaveAttribute('aria-invalid', 'true');
    expect(bought(3)).toHaveAttribute('aria-invalid', 'true');
    expect(planed(3)).not.toHaveAttribute('aria-invalid');
    expect(saveBtn()).toBeDisabled();
  });

  it('a band refusal no longer hides the table\'s: both show (fu 1050 (c))', () => {
    const walnutTape: BandType = { id: 'b-wal', name: 'Walnut tape', kind: 'tape', thickness: 0.02, lengthAllowance: 0.5, tapeWidth: 0.875, pricePerFoot: 0.5 };
    const cherryTape: BandType = { ...walnutTape, id: 'b-che', name: 'Cherry tape' };
    open(defaultShop(), undefined, { bandTypes: [BUILT_IN_BAND], bandLibrary: [walnutTape, cherryTape] });
    fireEvent.change(screen.getByRole('textbox', { name: 'Cherry tape: name' }), { target: { value: 'Walnut tape' } });
    fireEvent.change(planed(2), { target: { value: '2' } });
    expect(screen.getByText('Your library already has a band type called "Walnut tape" — rename one first.')).toBeInTheDocument();
    expect(section().getByText('Rough size 2: its planed thickness must be less than its bought thickness.')).toBeInTheDocument();
    expect(saveBtn()).toBeDisabled();
  });

  it('a damaged stored table alone says so in its section, not that the prices failed (fu 1050 (b))', () => {
    open(defaultShop(), undefined, { surfacingReadFailed: true });
    expect(section().getByText(TABLE_FAILED)).toBeInTheDocument();
    expect(screen.queryByText(PRICES_FAILED)).toBeNull();
    expect(rows()).toHaveLength(7);
  });

  it('prices that failed say so once, and the table says nothing (fu 1050 (b))', () => {
    render(<MaterialsDialog shop={defaultShop()} readFailed {...fixed} onSave={vi.fn()} onClose={() => {}} />);
    expect(screen.getByText(PRICES_FAILED)).toBeInTheDocument();
    expect(screen.queryByText(TABLE_FAILED)).toBeNull();
  });

  it('a price Save over a damaged table replaces it with the standard, as the notice says (fu 1050 (b))', async () => {
    const readFresh = async (): Promise<FreshStores> => ({
      // The re-read finds the same damage: the standard (no table) is what validateShop gave.
      shop: { settings: defaultShop(), readFailed: false },
      materials: { materials: [], readFailed: false },
      hardware: { types: [], readFailed: false },
      joint: { types: [], readFailed: false },
      bands: { types: [], readFailed: false },
    });
    const onSave = open(defaultShop(), readFresh, { surfacingReadFailed: true });
    fireEvent.change(screen.getByRole('textbox', { name: 'Oak: price per board foot' }), { target: { value: '8.50' } });
    const shop = await saved(onSave);
    expect(shop.materials.oak).toMatchObject({ pricePerBoardFoot: 8.5 });
    expect('surfacing' in shop).toBe(false);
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
    expect(section().getByText('Keep at least one rough size.')).toBeInTheDocument();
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
