import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MaterialsDialog, type FreshStores } from './MaterialsDialog';
import { defaultShop, type MaterialBuying, type ShopSettings } from '../document/purchase';
import type { SavePlan } from './materialsDraft';
import type { CustomMaterial, HardwareType } from '../document/types';

// fu 1033: Save plans against what is stored NOW (`readFresh`), applying only this Save's changes.
type SaveOut = { shop: ShopSettings; plan: SavePlan };
const hinge: HardwareType = { id: 'hl-hinge', name: 'Hinge', packSize: 2, pricePerPack: 3 };
const pull: HardwareType = { id: 'hl-pull', name: 'Pull', packSize: 1, pricePerPack: 4 };
const glide: HardwareType = { id: 'hl-glide', name: 'Glide', packSize: 4, pricePerPack: 1 };
const oak: CustomMaterial = { id: 'm-s-oak1', label: 'Red oak', color: '#aa7744', kind: 'solid' };
const ash: CustomMaterial = { id: 'm-s-ash1', label: 'Ash', color: '#ccbb99', kind: 'solid' };
const teak: CustomMaterial = { id: 'm-s-teak', label: 'Teak', color: '#996633', kind: 'solid' };

const freshOf = (over: Partial<FreshStores> = {}): FreshStores => ({
  shop: { settings: defaultShop(), readFailed: false },
  materials: { materials: [], readFailed: false },
  hardware: { types: [], readFailed: false },
  joint: { types: [], readFailed: false },
  bands: { types: [], readFailed: false },
  ...over,
});
const open = (props: { shop?: ShopSettings; project?: CustomMaterial[]; library?: CustomMaterial[]; hardwareTypes?: HardwareType[]; hardwareLibrary?: HardwareType[]; libraryReadFailed?: boolean; hardwareLibraryReadFailed?: boolean; jointHardware?: HardwareType[]; jointHardwareReadFailed?: boolean }, fresh: FreshStores) => {
  const onSave = vi.fn(async (_: SaveOut) => null as string | null);
  const onClose = vi.fn();
  const readFresh = vi.fn(async () => fresh);
  const el = (p: typeof props) => (
    <MaterialsDialog shop={p.shop ?? defaultShop()} readFailed={false} project={p.project ?? []} library={p.library ?? []} libraryReadFailed={p.libraryReadFailed ?? false}
      locked={false} newFor={null} hardwareTypes={p.hardwareTypes ?? []} hardwareLibrary={p.hardwareLibrary ?? []}
      hardwareLibraryReadFailed={p.hardwareLibraryReadFailed ?? false} jointHardware={p.jointHardware ?? []} jointHardwareReadFailed={p.jointHardwareReadFailed ?? false}
      readFresh={readFresh} onSave={onSave} onClose={onClose} />
  );
  const r = render(el(props));
  return { onSave, onClose, rerender: (p: typeof props) => r.rerender(el(p)) };
};
const saveBtn = () => screen.getByRole('button', { name: 'Save' });
const price = (label: string, value: string) => fireEvent.change(screen.getByRole('textbox', { name: `${label}: price per board foot` }), { target: { value } });
const saved = async (onSave: ReturnType<typeof open>['onSave']) => {
  fireEvent.click(saveBtn());
  await waitFor(() => expect(onSave).toHaveBeenCalled());
  return onSave.mock.calls[0]![0];
};
afterEach(cleanup);

describe('MaterialsDialog saves onto what is stored now (fu 1033)', () => {
  describe('hardware library', () => {
    it("another tab's added hardware type survives", async () => {
      const { onSave } = open({ hardwareLibrary: [hinge, pull] }, freshOf({ hardware: { types: [hinge, pull, glide], readFailed: false } }));
      fireEvent.change(screen.getByRole('textbox', { name: 'Pull: pack size' }), { target: { value: '5' } });
      expect((await saved(onSave)).plan.hardwareLibrary).toEqual([hinge, { ...pull, packSize: 5 }, glide]);
    });
    it("another tab's deleted library entry stays deleted when untouched", async () => {
      const { onSave } = open({ hardwareLibrary: [hinge, pull] }, freshOf({ hardware: { types: [hinge], readFailed: false } }));
      fireEvent.change(screen.getByRole('textbox', { name: 'Hinge: pack size' }), { target: { value: '6' } });
      expect((await saved(onSave)).plan.hardwareLibrary).toEqual([{ ...hinge, packSize: 6 }]);
    });
    it('an edited library row whose entry another tab deleted comes back with the edit', async () => {
      const { onSave } = open({ hardwareLibrary: [hinge, pull] }, freshOf({ hardware: { types: [hinge], readFailed: false } }));
      fireEvent.change(screen.getByRole('textbox', { name: 'Pull: price per pack' }), { target: { value: '8' } });
      expect((await saved(onSave)).plan.hardwareLibrary).toEqual([hinge, { ...pull, pricePerPack: 8 }]);
    });
    it('a library row this Save deleted is removed from the fresh list', async () => {
      const { onSave } = open({ hardwareLibrary: [hinge, pull] }, freshOf({ hardware: { types: [hinge, pull, glide], readFailed: false } }));
      fireEvent.click(screen.getByRole('button', { name: 'Delete Pull from your library' }));
      expect((await saved(onSave)).plan.hardwareLibrary).toEqual([hinge, glide]);
    });
    it('a fresh read that failed writes no hardware library', async () => {
      const { onSave } = open({ hardwareLibrary: [hinge, pull] }, freshOf({ hardware: { types: [], readFailed: true } }));
      fireEvent.click(screen.getByRole('button', { name: 'Delete Pull from your library' }));
      const plan = (await saved(onSave)).plan;
      expect(plan.hardwareLibrary).toBeNull();
      expect(plan.unwritten).toEqual({ library: false, hardwareLibrary: true, jointHardware: false });
    });
    it('a clash only the fresh list creates refuses, calls nothing and stays open', async () => {
      const mine: HardwareType = { id: 'p-glide', name: 'Glide', packSize: 1, pricePerPack: null };
      const { onSave, onClose } = open({ hardwareTypes: [mine], hardwareLibrary: [] }, freshOf({ hardware: { types: [glide], readFailed: false } }));
      fireEvent.click(screen.getByRole('button', { name: 'Add to library' }));
      fireEvent.click(saveBtn());
      expect(await screen.findByText('Your library already has a hardware type called "Glide" — rename one first.')).toBeInTheDocument();
      expect(onSave).not.toHaveBeenCalled();
      expect(onClose).not.toHaveBeenCalled();
      expect(saveBtn()).not.toBeDisabled();
    });
  });

  describe('material library', () => {
    it("another tab's added material survives", async () => {
      const { onSave } = open({ library: [oak] }, freshOf({ materials: { materials: [oak, teak], readFailed: false } }));
      fireEvent.change(screen.getByRole('textbox', { name: 'Red oak: name' }), { target: { value: 'White oak' } });
      expect((await saved(onSave)).plan.library).toEqual([{ ...oak, label: 'White oak' }, teak]);
    });
    it("another tab's deleted material stays deleted when untouched", async () => {
      const { onSave } = open({ library: [oak, ash] }, freshOf({ materials: { materials: [oak], readFailed: false } }));
      fireEvent.change(screen.getByRole('textbox', { name: 'Red oak: name' }), { target: { value: 'White oak' } });
      expect((await saved(onSave)).plan.library).toEqual([{ ...oak, label: 'White oak' }]);
    });
    it('an edited library row whose material another tab deleted comes back with the edit', async () => {
      const { onSave } = open({ library: [oak, ash] }, freshOf({ materials: { materials: [oak], readFailed: false } }));
      fireEvent.change(screen.getByRole('textbox', { name: 'Ash: name' }), { target: { value: 'White ash' } });
      expect((await saved(onSave)).plan.library).toEqual([oak, { ...ash, label: 'White ash' }]);
    });
    it('a library row this Save deleted is removed from the fresh list', async () => {
      const { onSave } = open({ library: [oak, ash] }, freshOf({ materials: { materials: [oak, ash, teak], readFailed: false } }));
      fireEvent.click(screen.getByRole('button', { name: 'Delete Ash from your library' }));
      expect((await saved(onSave)).plan.library).toEqual([oak, teak]);
    });
    it('a fresh read that failed writes no material library', async () => {
      const { onSave } = open({ library: [oak, ash] }, freshOf({ materials: { materials: [], readFailed: true } }));
      fireEvent.click(screen.getByRole('button', { name: 'Delete Ash from your library' }));
      const plan = (await saved(onSave)).plan;
      expect(plan.library).toBeNull();
      expect(plan.unwritten).toEqual({ library: true, hardwareLibrary: false, jointHardware: false });
    });
    it('an untouched library with a failed fresh read reports nothing', async () => {
      const { onSave } = open({ library: [oak] }, freshOf({ materials: { materials: [], readFailed: true } }));
      price('Walnut', '12');
      expect((await saved(onSave)).plan.unwritten).toBeUndefined();
    });
    it('a clash only the fresh list creates refuses and calls nothing', async () => {
      const { onSave, onClose } = open({ library: [oak, ash] }, freshOf({ materials: { materials: [oak, ash, teak], readFailed: false } }));
      fireEvent.change(screen.getByRole('textbox', { name: 'Ash: name' }), { target: { value: 'Teak' } });
      fireEvent.click(saveBtn());
      expect(await screen.findByText(/rename one first/)).toBeInTheDocument();
      expect(onSave).not.toHaveBeenCalled();
      expect(onClose).not.toHaveBeenCalled();
    });
  });

  describe('prices', () => {
    const bf = (p: number): MaterialBuying => ({ mode: 'board-foot', pricePerBoardFoot: p, wasteFactor: 1.3 });
    it('an untouched default-drafted price keeps the fresh value', async () => {
      const given = defaultShop();
      delete given.materials.oak;
      const fresh = defaultShop();
      fresh.materials.oak = bf(9);
      const { onSave } = open({ shop: given }, freshOf({ shop: { settings: fresh, readFailed: false } }));
      price('Walnut', '14');
      const out = await saved(onSave);
      expect(out.shop.materials.oak).toEqual(bf(9));
      expect(out.shop.materials.walnut).toEqual(bf(14));
    });
    it("an untouched stored price keeps another tab's newer value, and extra comes from fresh", async () => {
      const given = defaultShop();
      given.materials.oak = bf(5);
      const fresh = defaultShop();
      fresh.materials.oak = bf(6);
      fresh.extra = { zz: 1 };
      const { onSave } = open({ shop: given }, freshOf({ shop: { settings: fresh, readFailed: false } }));
      price('Walnut', '14');
      const out = await saved(onSave);
      expect(out.shop.materials.oak).toEqual(bf(6));
      expect(out.shop.extra).toEqual({ zz: 1 });
    });
  });

  it('rows do not change when props change while open', () => {
    const { rerender } = open({ hardwareLibrary: [hinge] }, freshOf());
    expect(screen.queryByRole('textbox', { name: 'Glide: name' })).toBeNull();
    act(() => rerender({ hardwareLibrary: [hinge, glide] }));
    expect(screen.queryByRole('textbox', { name: 'Glide: name' })).toBeNull();
    expect(screen.getByRole('textbox', { name: 'Hinge: name' })).toBeInTheDocument();
  });

  // Final review I1: the read-failed props are LIVE (another tab can make a store unreadable while the dialog is open);
  // Save judges the user's edit and what was writable by the OPEN-time flags, so the edit is reported, never dropped.
  describe('a store that turns unreadable while the dialog is open', () => {
    const domino: HardwareType = { id: 'rd', name: 'Domino 8x40', packSize: 30, pricePerPack: 15, domino: '8x40' };
    it('material library: an edit is reported unwritten and nothing is written', async () => {
      const { onSave, rerender } = open({ library: [oak, ash] }, freshOf({ materials: { materials: [], readFailed: true } }));
      fireEvent.click(screen.getByRole('button', { name: 'Delete Ash from your library' }));
      act(() => rerender({ library: [], libraryReadFailed: true }));
      const plan = (await saved(onSave)).plan;
      expect(plan.library).toBeNull();
      expect(plan.unwritten).toEqual({ library: true, hardwareLibrary: false, jointHardware: false });
    });
    it('hardware library: an edit is reported unwritten and nothing is written', async () => {
      const { onSave, rerender } = open({ hardwareLibrary: [hinge, pull] }, freshOf({ hardware: { types: [], readFailed: true } }));
      fireEvent.click(screen.getByRole('button', { name: 'Delete Pull from your library' }));
      act(() => rerender({ hardwareLibrary: [], hardwareLibraryReadFailed: true }));
      const plan = (await saved(onSave)).plan;
      expect(plan.hardwareLibrary).toBeNull();
      expect(plan.unwritten).toEqual({ library: false, hardwareLibrary: true, jointHardware: false });
    });
    it('remembered joint prices: an edit is reported unwritten and nothing is written', async () => {
      const { onSave, rerender } = open({ jointHardware: [domino] }, freshOf({ joint: { types: [], readFailed: true } }));
      fireEvent.click(screen.getByRole('button', { name: 'Delete Domino 8x40 from your library' }));
      act(() => rerender({ jointHardware: [], jointHardwareReadFailed: true }));
      const plan = (await saved(onSave)).plan;
      expect(plan.jointHardware).toBeNull();
      expect(plan.unwritten).toEqual({ library: false, hardwareLibrary: false, jointHardware: true });
    });
  });

  describe('a store unreadable at open stays read-only when another tab makes it readable', () => {
    const bis: HardwareType = { id: 'b', name: '#20 biscuits', packSize: 100, pricePerPack: 12, biscuit: '20' };
    const proj: HardwareType = { id: 'p-glide', name: 'Glide', packSize: 1, pricePerPack: 2 };
    it('material library: Add material, Delete and Add to library stay disabled', () => {
      const { rerender } = open({ library: [], libraryReadFailed: true }, freshOf());
      expect(screen.getByRole('button', { name: 'Add material' })).toBeDisabled();
      act(() => rerender({ library: [oak], libraryReadFailed: false }));
      expect(screen.getByRole('button', { name: 'Add material' })).toBeDisabled();
      expect(screen.getByText(/saved materials could not be read/)).toBeInTheDocument();
    });
    it('hardware library: Add to library is not offered', () => {
      const { rerender } = open({ hardwareTypes: [proj], hardwareLibraryReadFailed: true }, freshOf());
      expect(screen.queryByRole('button', { name: 'Add to library' })).toBeNull();
      act(() => rerender({ hardwareTypes: [proj], hardwareLibrary: [], hardwareLibraryReadFailed: false }));
      expect(screen.queryByRole('button', { name: 'Add to library' })).toBeNull();
    });
    it('remembered joint prices: Add to library is not offered', () => {
      const { rerender } = open({ hardwareTypes: [bis], jointHardwareReadFailed: true }, freshOf());
      expect(screen.queryByRole('button', { name: 'Add to library' })).toBeNull();
      act(() => rerender({ hardwareTypes: [bis], jointHardware: [], jointHardwareReadFailed: false }));
      expect(screen.queryByRole('button', { name: 'Add to library' })).toBeNull();
    });
  });

  it('an open-time plan that refuses still counts as an edit when the store turns unreadable', async () => {
    const twin = { ...oak, id: 'm-s-oak2' };
    const { onSave, rerender } = open({ project: [twin], library: [oak] }, freshOf({ materials: { materials: [], readFailed: true } }));
    fireEvent.click(screen.getByRole('button', { name: 'Add to library' }));
    act(() => rerender({ project: [twin], library: [], libraryReadFailed: true }));
    const plan = (await saved(onSave)).plan;
    expect(plan.library).toBeNull();
    expect(plan.unwritten).toEqual({ library: true, hardwareLibrary: false, jointHardware: false });
  });

});
