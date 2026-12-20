import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MaterialsDialog, type FreshStores } from './MaterialsDialog';
import { defaultShop, type ShopSettings } from '../document/purchase';
import type { SavePlan } from './materialsDraft';

// fu 270: the shop's currency in Materials & prices.
type SaveOut = { shop: ShopSettings; plan: SavePlan };
const fixed = { project: [], library: [], libraryReadFailed: false, locked: false, newFor: null };
type Props = Parameters<typeof MaterialsDialog>[0];
const open = (shop: ShopSettings = defaultShop(), over: Partial<Props> = {}, readFresh?: () => Promise<FreshStores>) => {
  const onSave = vi.fn(async (_: SaveOut) => null as string | null);
  render(<MaterialsDialog shop={shop} readFailed={false} {...fixed} onSave={onSave} onClose={() => {}} {...(readFresh ? { readFresh } : {})} {...over} />);
  return onSave;
};
const picker = () => screen.getByRole('combobox', { name: 'Currency' }) as HTMLSelectElement;
const saved = async (onSave: ReturnType<typeof open>) => {
  fireEvent.click(screen.getByRole('button', { name: 'Save' }));
  await waitFor(() => expect(onSave).toHaveBeenCalled());
  return onSave.mock.calls[0]![0].shop;
};
const RELABEL = 'Changing the currency relabels your prices; it does not convert them.';
const CODE_FAILED = 'Your saved currency could not be read; showing US dollars. Saving will replace it.';

afterEach(cleanup);

describe('MaterialsDialog — Currency (fu 270)', () => {
  it('opens on US dollars with the relabel note, and the price labels say $', () => {
    open();
    expect(picker().value).toBe('USD');
    expect(screen.getByText(RELABEL)).toBeInTheDocument();
    expect(screen.getAllByText(/^Price per bd ft \(\$\)$/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/^Price per sheet \(\$\)$/).length).toBeGreaterThan(0);
    expect(screen.queryByText(CODE_FAILED)).toBeNull();
  });

  it('offers the listed currencies by name and code', () => {
    open();
    const codes = [...picker().options].map((o) => o.value);
    expect(codes).toEqual(['USD', 'CAD', 'GBP', 'EUR', 'AUD', 'NZD', 'CHF', 'SEK', 'NOK', 'DKK', 'JPY']);
    expect(screen.getByRole('option', { name: 'British pound (GBP)' })).toBeInTheDocument();
  });

  it('a pick relabels the price fields at once and saves; the prices themselves are untouched', async () => {
    const shop = defaultShop();
    shop.materials.oak = { mode: 'board-foot', pricePerBoardFoot: 7.25, wasteFactor: 1.5 };
    const onSave = open(shop);
    fireEvent.change(picker(), { target: { value: 'GBP' } });
    expect(screen.getAllByText(/^Price per bd ft \(£\)$/).length).toBeGreaterThan(0);
    expect(screen.queryAllByText(/^Price per bd ft \(\$\)$/)).toHaveLength(0);
    const out = await saved(onSave);
    expect(out.currency).toBe('GBP');
    expect(out.materials.oak).toEqual({ mode: 'board-foot', pricePerBoardFoot: 7.25, wasteFactor: 1.5 });
  });

  it('an untouched currency saves what is stored now, not what the dialog opened with (fu 1033)', async () => {
    const fresh: FreshStores = {
      shop: { settings: { ...defaultShop(), currency: 'EUR' }, readFailed: false },
      materials: { materials: [], readFailed: false }, hardware: { types: [], readFailed: false },
      joint: { types: [], readFailed: false }, bands: { types: [], readFailed: false },
    };
    const onSave = open({ ...defaultShop(), currency: 'CAD' }, {}, async () => fresh);
    expect(picker().value).toBe('CAD');
    expect((await saved(onSave)).currency).toBe('EUR');
  });

  it('changed back to dollars stores no currency', async () => {
    const onSave = open({ ...defaultShop(), currency: 'CAD' });
    fireEvent.change(picker(), { target: { value: 'USD' } });
    expect('currency' in (await saved(onSave))).toBe(false);
  });

  it("a stored code not on the list is shown as itself and kept by a Save", async () => {
    const onSave = open({ ...defaultShop(), currency: 'MXN' });
    expect(picker().value).toBe('MXN');
    expect(screen.getByRole('option', { name: 'MXN' })).toBeInTheDocument();
    expect((await saved(onSave)).currency).toBe('MXN');
  });

  it('a malformed stored currency says so', () => {
    open(defaultShop(), { currencyReadFailed: true });
    expect(screen.getByText(CODE_FAILED)).toBeInTheDocument();
    expect(picker().value).toBe('USD');
  });

  it('stays usable while the project is locked (exploded): the currency is not the project\'s', () => {
    open(defaultShop(), { locked: true });
    expect(picker()).toBeEnabled();
  });

  it('the fix-the-fields line no longer says dollars', () => {
    open();
    fireEvent.change(screen.getAllByRole('textbox', { name: /: price per board foot$/ })[0]!, { target: { value: 'abc' } });
    expect(screen.getByText(/^Fix the highlighted fields: prices are numbers \(or empty\)/)).toBeInTheDocument();
  });
});
