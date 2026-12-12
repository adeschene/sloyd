import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MaterialsDialog, type FreshStores } from './MaterialsDialog';
import { defaultShop, type ShopSettings } from '../document/purchase';
import type { SavePlan } from './materialsDraft';
import type { HardwareType } from '../document/types';

// fu 1032: remembered joint-hardware prices in Materials & prices.
type SaveOut = { shop: ShopSettings; plan: SavePlan };
const bis: HardwareType = { id: 'b', name: '#20 biscuits', packSize: 100, pricePerPack: 12, biscuit: '20' };
const domino: HardwareType = { id: 'rd', name: 'Domino 8x40', packSize: 30, pricePerPack: 15, domino: '8x40' };
const biscuitMem: HardwareType = { id: 'rb', name: '#10', packSize: 50, pricePerPack: 9, biscuit: '10', weight: 0.02 };

const open = (props: { hardwareTypes?: HardwareType[]; jointHardware?: HardwareType[]; jointReadFailed?: boolean }, fresh?: FreshStores['joint']) => {
  const onSave = vi.fn(async (_: SaveOut) => null as string | null);
  const readFresh = fresh ? async (): Promise<FreshStores> => ({
    shop: { settings: defaultShop(), readFailed: false }, materials: { materials: [], readFailed: false },
    hardware: { types: [], readFailed: false }, joint: fresh, bands: { types: [], readFailed: false },
  }) : undefined;
  render(
    <MaterialsDialog shop={defaultShop()} readFailed={false} project={[]} library={[]} libraryReadFailed={false} locked={false} newFor={null}
      hardwareTypes={props.hardwareTypes ?? []} jointHardware={props.jointHardware ?? []} jointHardwareReadFailed={props.jointReadFailed ?? false}
      readFresh={readFresh} onSave={onSave} onClose={() => {}} />,
  );
  return onSave;
};
const saved = async (onSave: ReturnType<typeof open>) => {
  fireEvent.click(screen.getByRole('button', { name: 'Save' }));
  await waitFor(() => expect(onSave).toHaveBeenCalled());
  return onSave.mock.calls[0]![0];
};
afterEach(cleanup);

describe('MaterialsDialog remembered joint prices (fu 1032)', () => {
  it('Add to library remembers a marked project type; Save writes it', async () => {
    const onSave = open({ hardwareTypes: [bis] });
    expect(screen.getByText('Not in your library')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Add to library' }));
    const { plan } = await saved(onSave);
    expect(plan.jointHardware).toHaveLength(1);
    expect(plan.jointHardware![0]).toMatchObject({ biscuit: '20', packSize: 100, pricePerPack: 12 });
    expect(plan.hardwareLibrary).toBeNull();
  });

  it('a remembered Domino row has a text name and no weight field; a biscuit one has a weight', () => {
    open({ jointHardware: [domino, biscuitMem] });
    expect(screen.queryByRole('textbox', { name: 'Domino 8x40: name' })).toBeNull();
    expect(screen.getByText('Domino 8x40')).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Domino 8x40: price per pack' })).toBeInTheDocument();
    expect(screen.queryByRole('textbox', { name: 'Domino 8x40: weight each' })).toBeNull();
    expect(screen.getByRole('textbox', { name: '#10: weight each' })).toBeInTheDocument();
  });

  it('editing and deleting remembered rows reaches the plan', async () => {
    const onSave = open({ jointHardware: [domino, biscuitMem] });
    fireEvent.change(screen.getByRole('textbox', { name: 'Domino 8x40: price per pack' }), { target: { value: '18' } });
    fireEvent.click(screen.getByRole('button', { name: 'Delete #10 from your library' }));
    expect((await saved(onSave)).plan.jointHardware).toEqual([{ ...domino, pricePerPack: 18 }]);
  });

  it('a fresh joint read that failed writes nothing and says so', async () => {
    const onSave = open({ jointHardware: [domino] }, { types: [], readFailed: true });
    fireEvent.click(screen.getByRole('button', { name: 'Delete Domino 8x40 from your library' }));
    const { plan } = await saved(onSave);
    expect(plan.jointHardware).toBeNull();
    expect(plan.unwritten).toEqual({ library: false, hardwareLibrary: false, jointHardware: true });
  });

  it("another tab's entry survives a Save of an edit to a different one", async () => {
    const onSave = open({ jointHardware: [domino] }, { types: [domino, biscuitMem], readFailed: false });
    fireEvent.change(screen.getByRole('textbox', { name: 'Domino 8x40: price per pack' }), { target: { value: '18' } });
    expect((await saved(onSave)).plan.jointHardware).toEqual([{ ...domino, pricePerPack: 18 }, biscuitMem]);
  });

  it('an unreadable store shows no notes and a status line', () => {
    open({ hardwareTypes: [bis], jointReadFailed: true });
    expect(screen.queryByText('Not in your library')).toBeNull();
    expect(screen.getByRole('status')).toHaveTextContent(/joint hardware prices could not be read/);
  });
});
