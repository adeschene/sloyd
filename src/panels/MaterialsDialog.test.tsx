import { StrictMode } from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { ReactElement } from 'react';
import { MaterialsDialog } from './MaterialsDialog';
import { defaultBuying, defaultShop, type ShopSettings } from '../document/purchase';
import type { SavePlan } from './materialsDraft';
import { EXPLODED_TITLE } from './ViewportControls';
import { BUILT_IN_BAND } from '../document/banding';
import { useStore } from '../store/store';
import { createDocument } from '../document/document';
import type { Board, CustomMaterial, HardwareType } from '../document/types';
import { biscuitFrame } from '../document/biscuitFixtures';
import { BISCUIT_TYPE_NOTE } from '../document/biscuitText';
import { CAM_TYPE_NOTE } from '../document/camJointText';
import { DOMINO_TYPE_NOTE } from '../document/looseTenonText';
import { dominoDoorFrame } from '../document/looseTenonFixtures';
import { HARDWARE_LINK_REMOVAL, hardwareTotals, hardwareUsedBy } from '../document/hardware';

type SaveOut = { shop: ShopSettings; plan: SavePlan };
const fixed = { project: [], library: [], libraryReadFailed: false, locked: false, newFor: null };
const setup = (over: Partial<{ readFailed: boolean; save: boolean }> = {}) => {
  const onSave = vi.fn(async (_: SaveOut) => (over.save ?? true ? null : 'Could not save your prices: this browser is not letting Sloyd store settings.'));
  const onClose = vi.fn();
  render(<MaterialsDialog shop={defaultShop()} readFailed={over.readFailed ?? false} {...fixed} onSave={onSave} onClose={onClose} />);
  return { onSave, onClose };
};
const field = (name: string) => screen.getByRole('textbox', { name });
const saveBtn = () => screen.getByRole('button', { name: 'Save' });

describe('MaterialsDialog — prices', () => {
  describe('rough lumber (fu 271)', () => {
    const box = () => screen.getByRole('checkbox', { name: 'Walnut: rough lumber' }) as HTMLInputElement;
    const saveWith = async (shop: ShopSettings) => {
      const onSave = vi.fn(async (_: SaveOut) => null as string | null);
      render(<MaterialsDialog shop={shop} readFailed={false} {...fixed} onSave={onSave} onClose={() => {}} />);
      return onSave;
    };
    it('is checked by default; unchecking stores rough: false', async () => {
      const onSave = await saveWith(defaultShop());
      expect(box().checked).toBe(true);
      fireEvent.click(box());
      fireEvent.click(saveBtn());
      await waitFor(() => expect(onSave).toHaveBeenCalled());
      const w = onSave.mock.calls[0]![0].shop.materials.walnut as { rough?: boolean };
      expect(w).toEqual({ mode: 'board-foot', pricePerBoardFoot: null, wasteFactor: 1.3, rough: false });
    });
    it('a stored rough: false renders unchecked; checking it stores no key', async () => {
      const shop = defaultShop();
      shop.materials.walnut = { mode: 'board-foot', pricePerBoardFoot: 9, wasteFactor: 1.3, rough: false };
      const onSave = await saveWith(shop);
      expect(box().checked).toBe(false);
      fireEvent.click(box());
      fireEvent.click(saveBtn());
      await waitFor(() => expect(onSave).toHaveBeenCalled());
      const w = onSave.mock.calls[0]![0].shop.materials.walnut!;
      expect('rough' in w).toBe(false);
    });
    it('a material stored By the piece, switched to the board foot, shows rough checked and saves no rough key', async () => {
      const shop = defaultShop();
      shop.materials.walnut = { mode: 'piece', stock: [{ id: 's1', length: 96, width: 6, thickness: 1, price: 20 }] };
      const onSave = await saveWith(shop);
      fireEvent.change(screen.getByRole('combobox', { name: 'Walnut: bought' }), { target: { value: 'board-foot' } });
      expect(box().checked).toBe(true);
      fireEvent.click(saveBtn());
      await waitFor(() => expect(onSave).toHaveBeenCalled());
      const w = onSave.mock.calls[0]![0].shop.materials.walnut!;
      expect(w.mode).toBe('board-foot');
      expect('rough' in w).toBe(false);
    });
    it('keeps the setting when switched to By the piece and back', async () => {
      const onSave = await saveWith(defaultShop());
      fireEvent.click(box());
      const mode = screen.getByRole('combobox', { name: 'Walnut: bought' });
      fireEvent.change(mode, { target: { value: 'piece' } });
      fireEvent.change(mode, { target: { value: 'board-foot' } });
      expect(box().checked).toBe(false);
      fireEvent.click(saveBtn());
      await waitFor(() => expect(onSave).toHaveBeenCalled());
      expect(onSave.mock.calls[0]![0].shop.materials.walnut).toMatchObject({ mode: 'board-foot', rough: false });
    });
  });

  it('saves an edited board-foot price and closes', async () => {
    const { onSave, onClose } = setup();
    fireEvent.change(field('Oak: price per board foot'), { target: { value: '8.50' } });
    fireEvent.click(saveBtn());
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(onSave.mock.calls[0]![0].shop.materials.oak).toEqual({ mode: 'board-foot', pricePerBoardFoot: 8.5, wasteFactor: 1.3 });
  });

  it('refuses invalid input rather than clamping: Save is disabled while any field is bad', () => {
    setup();
    // 400 digits read as Infinity (code review R4): not a price.
    for (const v of ['-1', 'abc', '9'.repeat(400)]) {
      fireEvent.change(field('Oak: price per board foot'), { target: { value: v } });
      expect(saveBtn()).toBeDisabled();
      expect(field('Oak: price per board foot')).toHaveAttribute('aria-invalid', 'true');
    }
    fireEvent.change(field('Oak: price per board foot'), { target: { value: '' } });
    fireEvent.change(field('Oak: waste factor'), { target: { value: '3.5' } });
    expect(saveBtn()).toBeDisabled();
    fireEvent.change(field('Oak: waste factor'), { target: { value: '3' } });
    expect(saveBtn()).toBeEnabled();
  });

  it('switches a material to by-the-piece, adds and removes sizes', async () => {
    const { onSave } = setup();
    fireEvent.change(screen.getByRole('combobox', { name: 'Oak: bought' }), { target: { value: 'piece' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add oak size' }));
    expect(saveBtn()).toBeDisabled(); // the new size has no width yet
    fireEvent.change(field('Oak size 1: width'), { target: { value: '5 1/2' } });
    fireEvent.change(field('Oak size 1: price'), { target: { value: '22' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add oak size' }));
    fireEvent.click(screen.getByRole('button', { name: 'Remove Oak size 2' }));
    fireEvent.click(saveBtn());
    await waitFor(() => expect(onSave).toHaveBeenCalled());
    expect(onSave.mock.calls[0]![0].shop.materials.oak).toEqual({ mode: 'piece', stock: [
      { id: expect.any(String), thickness: 0.75, width: 5.5, length: 96, price: 22 },
    ] });
  });

  it('shows pine\'s default sizes, parses them back exactly, and resets one material', async () => {
    const { onSave } = setup();
    // Defaults run width-major: 1½×72, 1½×96, 2½×72, 2½×96, 3½×72, 3½×96, 5½×72 → size 7 is 5½ wide.
    expect(field('Pine size 7: width')).toHaveValue('5-1/2"');
    fireEvent.change(field('Pine size 1: price'), { target: { value: '4' } });
    fireEvent.click(screen.getByRole('button', { name: 'Reset pine to defaults' }));
    fireEvent.click(saveBtn());
    await waitFor(() => expect(onSave).toHaveBeenCalled());
    expect(onSave.mock.calls[0]![0].shop.materials.pine).toEqual(defaultShop().materials.pine);
  });

  it('says when stored prices could not be read, and when saving fails', async () => {
    const { onClose } = setup({ readFailed: true, save: false });
    expect(screen.getByText(/could not be read; showing defaults/)).toBeInTheDocument();
    fireEvent.click(saveBtn());
    expect(await screen.findByText(/Could not save/)).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('cancels without saving', () => {
    const { onSave, onClose } = setup();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onClose).toHaveBeenCalled();
    expect(onSave).not.toHaveBeenCalled();
  });

  it('keeps a material\'s settings when its mode is switched away and back (final review)', async () => {
    const shop = defaultShop();
    shop.materials.oak = { mode: 'board-foot', pricePerBoardFoot: 9, wasteFactor: 1.5 };
    shop.extra = { ash: { mode: 'board-foot', pricePerBoardFoot: 6, wasteFactor: 1.4 } };
    const onSave = vi.fn(async (_: SaveOut) => null as string | null);
    render(<MaterialsDialog shop={shop} readFailed={false} {...fixed} onSave={onSave} onClose={() => {}} />);
    const mode = (name: string) => screen.getByRole('combobox', { name });
    // Unsaved edits first: only the stash (not the stored value) can bring these back.
    fireEvent.change(field('Pine size 1: price'), { target: { value: '4' } });
    fireEvent.change(field('Oak: price per board foot'), { target: { value: '11' } });
    // Pine: by the piece → board foot → by the piece keeps all 36 sizes and the edit.
    fireEvent.change(mode('Pine: bought'), { target: { value: 'board-foot' } });
    fireEvent.change(mode('Pine: bought'), { target: { value: 'piece' } });
    expect(screen.getAllByRole('textbox', { name: /^Pine size \d+: width$/ })).toHaveLength(36);
    expect(field('Pine size 1: price')).toHaveValue('4');
    // Oak: board foot ($9, 1.5) → by the piece → board foot keeps both.
    fireEvent.change(mode('Oak: bought'), { target: { value: 'piece' } });
    fireEvent.change(mode('Oak: bought'), { target: { value: 'board-foot' } });
    expect(field('Oak: price per board foot')).toHaveValue('11');
    expect(field('Oak: waste factor')).toHaveValue('1.5');
    fireEvent.click(saveBtn());
    await waitFor(() => expect(onSave).toHaveBeenCalled());
    const saved = onSave.mock.calls[0]![0].shop;
    const pineDefault = defaultShop().materials.pine as { mode: 'piece'; stock: { price: number | null }[] };
    expect(saved.materials.pine).toEqual({ ...pineDefault, stock: pineDefault.stock.map((x, i) => (i === 0 ? { ...x, price: 4 } : x)) });
    expect(saved.materials.oak).toEqual({ mode: 'board-foot', pricePerBoardFoot: 11, wasteFactor: 1.5 });
    expect(saved.extra).toEqual(shop.extra); // a material this build does not know is carried through
  });

  it('Save keeps stored custom-material entries the dialog does not edit (task 3 review)', async () => {
    const shop = defaultShop();
    shop.materials['m-s-ash1'] = { mode: 'board-foot', pricePerBoardFoot: 9, wasteFactor: 1.4 };
    const onSave = vi.fn(async (_: SaveOut) => null as string | null);
    render(<MaterialsDialog shop={shop} readFailed={false} {...fixed} onSave={onSave} onClose={() => {}} />);
    fireEvent.change(field('Oak: price per board foot'), { target: { value: '8' } });
    fireEvent.click(saveBtn());
    await waitFor(() => expect(onSave).toHaveBeenCalled());
    const saved = onSave.mock.calls[0]![0].shop;
    expect(saved.materials['m-s-ash1']).toEqual({ mode: 'board-foot', pricePerBoardFoot: 9, wasteFactor: 1.4 });
    expect(saved.materials.oak).toEqual({ mode: 'board-foot', pricePerBoardFoot: 8, wasteFactor: 1.3 });
  });
});

const ash = { id: 'm-s-ash1', label: 'Ash', color: '#d8c8a8', kind: 'solid' as const };
const libAsh = { id: 'm-s-ash2', label: 'Ash', color: '#ccbb99', kind: 'solid' as const };
const open = (over: Partial<Parameters<typeof MaterialsDialog>[0]> = {}) => {
  const onSave = vi.fn(async (_: { shop: ShopSettings; plan: SavePlan }) => null as string | null);
  const onClose = vi.fn();
  render(<MaterialsDialog shop={defaultShop()} readFailed={false} project={[]} library={[]} libraryReadFailed={false}
    locked={false} newFor={null} onSave={onSave} onClose={onClose} {...over} />);
  return { onSave, onClose };
};

describe('MaterialsDialog — definitions (custom materials spec §4.1)', () => {
  it('adds a material: Save sends it to the library and its default prices', async () => {
    const { onSave } = open();
    fireEvent.click(screen.getByRole('button', { name: 'Add material' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'New material: name' }), { target: { value: 'Sapele' } });
    fireEvent.click(saveBtn());
    await waitFor(() => expect(onSave).toHaveBeenCalled());
    const { plan, shop } = onSave.mock.calls[0]![0];
    expect(plan.library).toHaveLength(1);
    expect(plan.library![0]).toMatchObject({ label: 'Sapele', kind: 'solid' });
    expect(plan.project).toEqual([]);
    expect(shop.materials[plan.library![0]!.id]).toEqual({ mode: 'board-foot', pricePerBoardFoot: null, wasteFactor: 1.3 });
  });
  it('refuses a duplicate label and disables Save', () => {
    open({ project: [ash] });
    fireEvent.click(screen.getByRole('button', { name: 'Add material' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'New material: name' }), { target: { value: ' ash' } });
    expect(screen.getByText('Another material is already called "Ash".')).toBeInTheDocument();
    expect(saveBtn()).toBeDisabled();
  });
  it('New material… opens with a new row and assigns it on Save', async () => {
    const { onSave } = open({ newFor: { ids: ['a'], kind: 'solid' } });
    expect(document.activeElement).toBe(screen.getByRole('textbox', { name: 'New material: name' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'New material: name' }), { target: { value: 'Sapele' } });
    fireEvent.click(saveBtn());
    await waitFor(() => expect(onSave).toHaveBeenCalled());
    expect(onSave.mock.calls[0]![0].plan.assign).toMatchObject({ ids: ['a'] });
  });
  it('a new row can switch to a sheet kind; its prices follow it to the new id', async () => {
    const { onSave } = open({ newFor: { ids: ['a'], kind: 'sheet-veneered' } });
    expect(screen.getByRole('textbox', { name: 'New material: sheet length' })).toHaveValue('96');
    fireEvent.change(screen.getByRole('combobox', { name: 'New material: kind' }), { target: { value: 'sheet-plain' } });
    fireEvent.change(screen.getByRole('textbox', { name: 'New material: name' }), { target: { value: 'Hardboard' } });
    fireEvent.click(saveBtn());
    await waitFor(() => expect(onSave).toHaveBeenCalled());
    const { plan, shop } = onSave.mock.calls[0]![0];
    expect(plan.assign!.material).toMatch(/^m-p-/);
    expect(shop.materials[plan.assign!.material]).toEqual({ mode: 'sheet', pricePerSheet: null });
    expect(Object.keys(shop.materials).filter((k) => k.startsWith('m-v-'))).toEqual([]);
  });
  it('an unsaved new row can be removed: it and its prices leave the Save', async () => {
    const { onSave } = open();
    fireEvent.click(screen.getByRole('button', { name: 'Add material' }));
    fireEvent.click(screen.getByRole('button', { name: 'Remove New material' }));
    expect(screen.queryByRole('textbox', { name: 'New material: name' })).toBeNull();
    expect(saveBtn()).toBeEnabled();
    fireEvent.click(saveBtn());
    await waitFor(() => expect(onSave).toHaveBeenCalled());
    const { plan, shop } = onSave.mock.calls[0]![0];
    expect(plan).toEqual({ project: [], library: null, assign: null, bandTypes: null, hardwareTypes: null, hardwareLibrary: null, jointHardware: null, bandLibrary: null });
    expect(Object.keys(shop.materials).sort()).toEqual(Object.keys(defaultShop().materials).sort());
  });
  it('the remove button names the typed label; the New material… row has none; it is off while locked', () => {
    const props = { shop: defaultShop(), readFailed: false, project: [], library: [], libraryReadFailed: false,
      newFor: { ids: ['a'], kind: 'solid' as const }, onSave: async () => null, onClose: () => {} };
    const { rerender } = render(<MaterialsDialog {...props} locked={false} />);
    // Not the piece sizes' own "Remove <label> size N" buttons.
    const removes = () => screen.queryAllByRole('button', { name: /^Remove (?!.* size \d+$)/ }).map((b) => b.getAttribute('aria-label'));
    expect(removes()).toEqual([]);
    fireEvent.click(screen.getByRole('button', { name: 'Add material' }));
    const names = screen.getAllByRole('textbox', { name: 'New material: name' });
    fireEvent.change(names[1]!, { target: { value: 'Iroko' } });
    expect(removes()).toEqual(['Remove Iroko']);
    rerender(<MaterialsDialog {...props} locked={true} />);
    expect(screen.getByRole('button', { name: 'Remove Iroko' })).toBeDisabled();
  });
  it('a solid new row switched to a sheet starts the sheet\'s prices, not the solid\'s draft', async () => {
    const { onSave } = open();
    fireEvent.click(screen.getByRole('button', { name: 'Add material' }));
    fireEvent.change(field('New material: price per board foot'), { target: { value: '5' } });
    fireEvent.change(screen.getByRole('combobox', { name: 'New material: kind' }), { target: { value: 'sheet-veneered' } });
    expect(field('New material: price per sheet')).toHaveValue('');
    fireEvent.change(screen.getByRole('textbox', { name: 'New material: name' }), { target: { value: 'Baltic birch' } });
    fireEvent.click(saveBtn());
    await waitFor(() => expect(onSave).toHaveBeenCalled());
    const { plan, shop } = onSave.mock.calls[0]![0];
    expect(shop.materials[plan.library![0]!.id]).toEqual({ mode: 'sheet', pricePerSheet: null });
  });
  it("glass is priced by the square foot, and a project's own material called Glass does not block the Save (glass spec G3)", async () => {
    const own: CustomMaterial = { id: 'm-p-mine1', label: 'Glass', color: '#ffffff', kind: 'sheet-plain', sheet: { length: 48, width: 36 } };
    const { onSave } = open({ project: [own] });
    const f = field('Glass: price per square foot');
    expect(screen.getByLabelText('Glass: price per square foot').closest('label')!.textContent).toBe('Price per sq ft ($)');
    fireEvent.change(f, { target: { value: 'x' } });
    expect(saveBtn()).toBeDisabled();
    fireEvent.change(f, { target: { value: '12.5' } });
    fireEvent.click(saveBtn());
    await waitFor(() => expect(onSave).toHaveBeenCalled());
    expect(onSave.mock.calls[0]![0].shop.materials.glass).toEqual({ mode: 'area', pricePerSquareFoot: 12.5 });
  });
  it('shows one "Ash" note pair for an imported clash and refuses Add to library', () => {
    open({ project: [ash], library: [libAsh] });
    expect(screen.getByText(/Same name as a project material/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Add to library' }));
    expect(screen.getByText('Your library already has a material called "Ash" — rename one first.')).toBeInTheDocument();
    expect(saveBtn()).toBeDisabled();
  });
  it('locked (exploded): definitions disabled, Save sends prices only', async () => {
    const { onSave } = open({ project: [ash], locked: true });
    expect(screen.getByRole('textbox', { name: 'Ash: name' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Add material' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Add material' })).toHaveAttribute('title', EXPLODED_TITLE);
    expect(screen.getByRole('textbox', { name: 'Ash: name' })).toHaveAttribute('title', EXPLODED_TITLE);
    fireEvent.change(field('Oak: price per board foot'), { target: { value: '8' } });
    fireEvent.click(saveBtn());
    await waitFor(() => expect(onSave).toHaveBeenCalled());
    expect(onSave.mock.calls[0]![0].plan).toEqual({ project: [], library: null, assign: null, bandTypes: null, hardwareTypes: null, hardwareLibrary: null, jointHardware: null, bandLibrary: null });
  });
  it('stays open and shows the message when the save reports a failure', async () => {
    const { onSave, onClose } = open({ project: [ash] });
    onSave.mockResolvedValueOnce('Could not save your material library: …');
    fireEvent.change(screen.getByRole('textbox', { name: 'Ash: name' }), { target: { value: 'White ash' } });
    fireEvent.click(saveBtn());
    expect(await screen.findByText('Could not save your material library: …')).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
  });
  it('unreadable library: library-only controls are disabled, project rows still edit (task 6 carry-over)', async () => {
    const walnut = { id: 'm-s-wal1', label: 'Black walnut', color: '#5a3a28', kind: 'solid' as const };
    const { onSave } = open({ project: [ash], library: [walnut], libraryReadFailed: true });
    expect(screen.getByText('Your saved materials could not be read; the library will not be changed.')).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Black walnut: name' })).toBeDisabled();
    expect(screen.getByLabelText('Black walnut: colour')).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Delete Black walnut from your library' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Add to library' })).toBeDisabled();
    // A brand-new material would only ever reach the library, so it cannot be added either.
    expect(screen.getByRole('button', { name: 'Add material' })).toBeDisabled();
    fireEvent.change(screen.getByRole('textbox', { name: 'Ash: name' }), { target: { value: 'White ash' } });
    fireEvent.click(saveBtn());
    await waitFor(() => expect(onSave).toHaveBeenCalled());
    expect(onSave.mock.calls[0]![0].plan).toMatchObject({ project: [{ id: 'm-s-ash1', label: 'White ash' }], library: null });
  });
  it('unreadable library: New material… still makes the project material', async () => {
    const { onSave } = open({ libraryReadFailed: true, newFor: { ids: ['a'], kind: 'solid' } });
    fireEvent.change(screen.getByRole('textbox', { name: 'New material: name' }), { target: { value: 'Sapele' } });
    fireEvent.click(saveBtn());
    await waitFor(() => expect(onSave).toHaveBeenCalled());
    expect(onSave.mock.calls[0]![0].plan).toMatchObject({ project: [{ label: 'Sapele' }], library: null, assign: { ids: ['a'] } });
  });
  it('deletes a library-only material, and Undo delete brings it back', async () => {
    const walnut = { id: 'm-s-wal1', label: 'Black walnut', color: '#5a3a28', kind: 'solid' as const };
    const { onSave } = open({ library: [walnut, libAsh] });
    fireEvent.click(screen.getByRole('button', { name: 'Delete Black walnut from your library' }));
    expect(screen.getByRole('button', { name: 'Undo delete' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Delete Ash from your library' }));
    fireEvent.click(screen.getAllByRole('button', { name: 'Undo delete' })[1]!);
    fireEvent.click(saveBtn());
    await waitFor(() => expect(onSave).toHaveBeenCalled());
    expect(onSave.mock.calls[0]![0].plan.library).toEqual([libAsh]);
  });
  it('Use library version replaces the project copy with the library\'s', async () => {
    const { onSave } = open({ project: [ash], library: [{ ...ash, color: '#aabbcc' }] });
    expect(screen.getByText('Differs from your library')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Use library version' }));
    expect(screen.queryByText('Differs from your library')).toBeNull();
    fireEvent.click(saveBtn());
    await waitFor(() => expect(onSave).toHaveBeenCalled());
    expect(onSave.mock.calls[0]![0].plan.project).toEqual([{ ...ash, color: '#aabbcc' }]);
  });
  it('a custom material\'s stored price shows in its row and saves back', async () => {
    const shop = defaultShop();
    shop.materials['m-s-ash1'] = { mode: 'board-foot', pricePerBoardFoot: 9, wasteFactor: 1.4 };
    const { onSave } = open({ shop, project: [ash] });
    expect(field('Ash: price per board foot')).toHaveValue('9');
    fireEvent.change(field('Ash: price per board foot'), { target: { value: '10' } });
    fireEvent.click(saveBtn());
    await waitFor(() => expect(onSave).toHaveBeenCalled());
    expect(onSave.mock.calls[0]![0].shop.materials['m-s-ash1']).toEqual({ mode: 'board-foot', pricePerBoardFoot: 10, wasteFactor: 1.4 });
  });
  it('after a partial failure the assigned new row is a stored material: no kind select, no second assign (fix round 1)', async () => {
    let rerender: (ui: ReactElement) => void = () => {};
    const props = (project: typeof ash[]) => ({ shop: defaultShop(), readFailed: false, project, library: [], libraryReadFailed: false,
      locked: false, newFor: { ids: ['a'], kind: 'solid' as const }, onClose: () => {} });
    // App applies the project edit before the failed browser write resolves: the props change first.
    const onSave = vi.fn(async ({ plan }: { shop: ShopSettings; plan: SavePlan }) => {
      rerender(<MaterialsDialog {...props(plan.project as typeof ash[])} onSave={onSave} />);
      return 'Could not save your prices: …';
    });
    ({ rerender } = render(<MaterialsDialog {...props([])} onSave={onSave} />));
    fireEvent.change(screen.getByRole('textbox', { name: 'New material: name' }), { target: { value: 'Sapele' } });
    fireEvent.click(saveBtn());
    expect(await screen.findByText('Could not save your prices: …')).toBeInTheDocument();
    const first = onSave.mock.calls[0]![0].plan.assign!.material;
    await waitFor(() => expect(screen.queryByRole('combobox', { name: /kind/ })).toBeNull());
    fireEvent.change(screen.getByRole('textbox', { name: 'Sapele: name' }), { target: { value: 'Red sapele' } });
    // A material added now is a library material: "New material…" was spent on the first Save.
    fireEvent.click(screen.getByRole('button', { name: 'Add material' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'New material: name' }), { target: { value: 'Iroko' } });
    // No longer the assigned row, so it can be taken back out.
    expect(screen.getByRole('button', { name: 'Remove Iroko' })).toBeEnabled();
    fireEvent.click(saveBtn());
    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(2));
    expect(onSave.mock.calls[1]![0].plan).toMatchObject({ assign: null, project: [{ id: first, label: 'Red sapele' }] });
  });
});

describe('Sold in nominal sizes (custom materials spec §5)', () => {
  it('a new solid with the switch on starts from the nominal stock list and saves nominal: true', async () => {
    const { onSave } = open();
    fireEvent.click(screen.getByRole('button', { name: 'Add material' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'New material: name' }), { target: { value: 'SPF' } });
    fireEvent.click(screen.getByRole('checkbox', { name: 'New material: sold in nominal sizes' }));
    fireEvent.click(saveBtn());
    await waitFor(() => expect(onSave).toHaveBeenCalled());
    const { plan, shop } = onSave.mock.calls[0]![0];
    const m = plan.library![0]!;
    expect(m.nominal).toBe(true);
    expect(shop.materials[m.id]).toEqual(defaultBuying(m.id, true));
  });
  it('a new row\'s price draft follows its switch: defaults each way, edits and stash dropped', async () => {
    const { onSave } = open();
    fireEvent.click(screen.getByRole('button', { name: 'Add material' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'New material: name' }), { target: { value: 'SPF' } });
    fireEvent.change(field('New material: price per board foot'), { target: { value: '5' } });
    fireEvent.change(screen.getByRole('combobox', { name: 'New material: bought' }), { target: { value: 'piece' } });
    const box = screen.getByRole('checkbox', { name: 'New material: sold in nominal sizes' });
    fireEvent.click(box);
    // The stash was cleared: going back to board foot does not resurrect the $5 typed before the switch.
    fireEvent.change(screen.getByRole('combobox', { name: 'New material: bought' }), { target: { value: 'board-foot' } });
    expect(field('New material: price per board foot')).toHaveValue('');
    fireEvent.change(field('New material: price per board foot'), { target: { value: '7' } });
    fireEvent.click(box);
    expect(field('New material: price per board foot')).toHaveValue('');
    fireEvent.click(saveBtn());
    await waitFor(() => expect(onSave).toHaveBeenCalled());
    const { plan, shop } = onSave.mock.calls[0]![0];
    expect(plan.library![0]).not.toHaveProperty('nominal');
    expect(shop.materials[plan.library![0]!.id]).toEqual(defaultBuying('m-s-x', false));
  });
  it('a nominal row\'s defaults are the nominal stock list: by the piece from board foot, and Reset', () => {
    const spf = { id: 'm-s-spf1', label: 'SPF', color: '#e0c890', kind: 'solid' as const, nominal: true as const };
    const shop = defaultShop();
    shop.materials['m-s-spf1'] = { mode: 'board-foot', pricePerBoardFoot: 3, wasteFactor: 1.3 };
    open({ project: [spf], shop });
    const n = (defaultBuying('m-s-spf1', true) as { stock: unknown[] }).stock.length;
    const widths = () => screen.getAllByRole('textbox', { name: /^SPF size \d+: width$/ });
    fireEvent.change(screen.getByRole('combobox', { name: 'SPF: bought' }), { target: { value: 'piece' } });
    expect(widths()).toHaveLength(n);
    fireEvent.change(widths()[0]!, { target: { value: '9' } });
    fireEvent.click(screen.getByRole('button', { name: 'Reset spf to defaults' }));
    expect(widths()).toHaveLength(n);
    expect(widths()[0]).not.toHaveValue('9');
  });
  it('a stored nominal material with no stored prices opens on the nominal stock list', () => {
    const spf = { id: 'm-s-spf1', label: 'SPF', color: '#e0c890', kind: 'solid' as const, nominal: true as const };
    open({ project: [spf] });
    const n = (defaultBuying('m-s-spf1', true) as { stock: unknown[] }).stock.length;
    expect(screen.getAllByRole('textbox', { name: /^SPF size \d+: width$/ })).toHaveLength(n);
  });
  it('the switch is offered only for solid kinds', () => {
    open({ project: [{ id: 'm-v-bb55', label: 'Baltic birch', color: '#e8d8b8', kind: 'sheet-veneered', sheet: { length: 60, width: 60 } }] });
    expect(screen.queryByRole('checkbox', { name: 'Baltic birch: sold in nominal sizes' })).toBeNull();
  });
  it('the switch is off while locked, and for a library-only row while the library is unreadable', () => {
    const walnut = { id: 'm-s-wal1', label: 'Black walnut', color: '#5a3a28', kind: 'solid' as const };
    const props = { shop: defaultShop(), readFailed: false, project: [ash], library: [walnut], newFor: null,
      onSave: async () => null, onClose: () => {} };
    const { rerender } = render(<MaterialsDialog {...props} libraryReadFailed={true} locked={false} />);
    const box = (n: string) => screen.getByRole('checkbox', { name: `${n}: sold in nominal sizes` });
    expect(box('Ash')).toBeEnabled();
    expect(box('Black walnut')).toBeDisabled();
    rerender(<MaterialsDialog {...props} libraryReadFailed={false} locked={true} />);
    expect(box('Ash')).toBeDisabled();
    expect(box('Ash')).toHaveAttribute('title', EXPLODED_TITLE);
  });
  it('turning a stored material off keeps its stock list and saves nominal off', async () => {
    const spf = { id: 'm-s-spf1', label: 'SPF', color: '#e0c890', kind: 'solid' as const, nominal: true as const };
    const shop = defaultShop();
    shop.materials['m-s-spf1'] = defaultBuying('m-s-spf1', true);
    const { onSave } = open({ project: [spf], shop });
    fireEvent.click(screen.getByRole('checkbox', { name: 'SPF: sold in nominal sizes' }));
    fireEvent.click(saveBtn());
    await waitFor(() => expect(onSave).toHaveBeenCalled());
    const out = onSave.mock.calls[0]![0];
    expect(out.plan.project[0]).not.toHaveProperty('nominal');
    expect(out.shop.materials['m-s-spf1']).toEqual(defaultBuying('m-s-spf1', true));
  });
});

describe('MaterialsDialog — the Edge banding section (edge banding spec §5.2)', () => {
  const mapleBand = { id: 'm', name: 'Maple edging', kind: 'solid' as const, thickness: 0.25, lengthAllowance: 0.5, material: 'maple', widthAllowance: 0.0625 };
  const bandTypes = [BUILT_IN_BAND, mapleBand];
  const solids = ['pine', 'oak', 'maple', 'walnut', 'cherry'];
  const openBands = (over: Partial<Parameters<typeof MaterialsDialog>[0]> = {}) => open({ bandTypes, parts: [], solids, ...over });
  const section = () => within(screen.getByRole('group', { name: 'Edge banding' }));

  it('lists the built-in and the project\'s band types', () => {
    openBands();
    expect(section().getByRole('textbox', { name: 'Iron-on veneer: name' })).toHaveValue('Iron-on veneer');
    expect(section().getByRole('textbox', { name: 'Maple edging: name' })).toHaveValue('Maple edging');
    expect(section().getByRole('textbox', { name: 'Maple edging: thickness' })).toHaveValue('1/4"');
    expect(section().getByRole('combobox', { name: 'Maple edging: material' })).toHaveValue('maple');
    expect(section().getByRole('textbox', { name: 'Iron-on veneer: tape width' })).toHaveValue('7/8"');
  });

  it('+ Add band type ▾ → Solid adds a row, saved with the list', async () => {
    const { onSave } = openBands();
    fireEvent.click(section().getByRole('button', { name: '+ Add band type ▾' }));
    fireEvent.click(section().getByRole('button', { name: 'Solid' }));
    expect(section().getByRole('textbox', { name: 'Solid edging: name' })).toHaveValue('Solid edging');
    fireEvent.click(saveBtn());
    await waitFor(() => expect(onSave).toHaveBeenCalled());
    const plan = onSave.mock.calls[0]![0].plan;
    expect(plan.bandTypes).toHaveLength(3);
    expect(plan.bandTypes![2]).toMatchObject({ kind: 'solid', name: 'Solid edging', thickness: 0.25, material: 'maple', widthAllowance: 0.0625 });
  });

  it('newBand: "New solid edging…" opens with a new Solid row, its name focused, saved with the list', async () => {
    const { onSave } = openBands({ newBand: 'solid' });
    const name = section().getByRole('textbox', { name: 'Solid edging: name' });
    expect(name).toHaveValue('Solid edging');
    expect(name).toHaveFocus();
    fireEvent.click(saveBtn());
    await waitFor(() => expect(onSave).toHaveBeenCalled());
    const plan = onSave.mock.calls[0]![0].plan;
    expect(plan.bandTypes).toHaveLength(3);
    expect(plan.bandTypes![2]).toMatchObject({ kind: 'solid', name: 'Solid edging', thickness: 0.25 });
  });

  it('newBand focuses the new row under StrictMode too (initializers run twice there)', () => {
    const onSave = vi.fn(async () => null as string | null);
    render(<StrictMode><MaterialsDialog shop={defaultShop()} readFailed={false} project={[]} library={[]} libraryReadFailed={false}
      locked={false} newFor={null} newBand="solid" bandTypes={bandTypes} parts={[]} solids={solids} onSave={onSave} onClose={() => {}} /></StrictMode>);
    expect(section().getAllByRole('textbox', { name: 'Solid edging: name' })).toHaveLength(1);
    expect(section().getByRole('textbox', { name: 'Solid edging: name' })).toHaveFocus();
  });

  it('without newBand no row is added and the sheet keeps focus', () => {
    openBands();
    expect(section().queryByRole('textbox', { name: 'Solid edging: name' })).toBeNull();
  });

  it('an edited thickness saves the edited list', async () => {
    const { onSave } = openBands();
    fireEvent.change(section().getByRole('textbox', { name: 'Maple edging: thickness' }), { target: { value: '3/8' } });
    fireEvent.click(saveBtn());
    await waitFor(() => expect(onSave).toHaveBeenCalled());
    expect(onSave.mock.calls[0]![0].plan.bandTypes).toEqual([BUILT_IN_BAND, { ...mapleBand, thickness: 0.375 }]);
  });

  it('an untouched dialog plans no band types', async () => {
    const { onSave } = openBands();
    fireEvent.click(saveBtn());
    await waitFor(() => expect(onSave).toHaveBeenCalled());
    expect(onSave.mock.calls[0]![0].plan.bandTypes).toBeNull();
  });

  it('a zero solid thickness disables Save and shows the refusal', () => {
    openBands();
    fireEvent.change(section().getByRole('textbox', { name: 'Maple edging: thickness' }), { target: { value: '0' } });
    expect(saveBtn()).toBeDisabled();
    expect(screen.getByText('Solid edging needs a thickness.')).toBeInTheDocument();
  });

  it('the built-in row has no delete; a project type can be deleted', async () => {
    const { onSave } = openBands();
    expect(section().queryByRole('button', { name: 'Delete Iron-on veneer' })).toBeNull();
    fireEvent.click(section().getByRole('button', { name: 'Delete Maple edging' }));
    fireEvent.click(saveBtn());
    await waitFor(() => expect(onSave).toHaveBeenCalled());
    expect(onSave.mock.calls[0]![0].plan.bandTypes).toEqual([BUILT_IN_BAND]);
  });

  it('every band control is disabled when locked, and Save plans no band types', async () => {
    const { onSave } = openBands({ locked: true });
    const controls = [
      ...section().getAllByRole('textbox'), ...section().getAllByRole('combobox'), ...section().getAllByRole('button'),
    ];
    expect(controls.length).toBeGreaterThan(0);
    expect(section().getByRole('button', { name: '+ Add band type ▾' })).toBeDisabled();
    expect(section().getByRole('button', { name: 'Delete Maple edging' })).toBeDisabled();
    for (const c of controls) expect(c).toBeDisabled();
    fireEvent.click(saveBtn());
    await waitFor(() => expect(onSave).toHaveBeenCalled());
    expect(onSave.mock.calls[0]![0].plan.bandTypes).toBeNull();
  });

  it('the footer note says band types live in this browser and in each project that uses them (fu 399)', () => {
    openBands();
    expect(screen.getByText(/Your materials, hardware types, band types and prices are stored in this browser; each project also keeps a copy of the materials, hardware types and band types it uses\. Undo reverts the project's copies, not your libraries or material prices\./)).toBeInTheDocument();
  });
});

describe('MaterialsDialog — band rows after a partial failure (task 9 review)', () => {
  it('a saved new band type becomes a stored row, and a second Save plans no band types', async () => {
    let rerender: (ui: ReactElement) => void = () => {};
    const props = (bandTypes: SavePlan['bandTypes'] & object) => ({ shop: defaultShop(), readFailed: false, project: [], library: [],
      libraryReadFailed: false, locked: false, newFor: null, onClose: () => {}, bandTypes, parts: [], solids: ['maple'] });
    // App applies the project edit before the failed browser write resolves: the props change first.
    const onSave = vi.fn(async ({ plan }: { shop: ShopSettings; plan: SavePlan }) => {
      if (plan.bandTypes) rerender(<MaterialsDialog {...props(plan.bandTypes)} onSave={onSave} />);
      return 'Could not save your prices: …';
    });
    ({ rerender } = render(<MaterialsDialog {...props([BUILT_IN_BAND])} onSave={onSave} />));
    fireEvent.click(screen.getByRole('button', { name: '+ Add band type ▾' }));
    fireEvent.click(screen.getByRole('button', { name: 'Solid' }));
    expect(screen.getByRole('button', { name: 'Remove Solid edging' })).toBeInTheDocument();
    fireEvent.click(saveBtn());
    expect(await screen.findByText('Could not save your prices: …')).toBeInTheDocument();
    expect(onSave.mock.calls[0]![0].plan.bandTypes).toHaveLength(2);
    // Now a stored row: Delete, not Remove.
    await waitFor(() => expect(screen.getByRole('button', { name: 'Delete Solid edging' })).toBeInTheDocument());
    expect(screen.queryByRole('button', { name: 'Remove Solid edging' })).toBeNull();
    fireEvent.click(saveBtn());
    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(2));
    expect(onSave.mock.calls[1]![0].plan.bandTypes).toBeNull();
  });
});

describe('MaterialsDialog — the Hardware section (hardware spec §5.2)', () => {
  const hinge: HardwareType = { id: 'h', name: 'Hinge', packSize: 2, pricePerPack: 3.5 };
  const screws: HardwareType = { id: 's', name: 'Screw', packSize: 100, pricePerPack: null };
  const section = () => within(screen.getByRole('group', { name: 'Hardware' }));
  const openHw = (over: Partial<Parameters<typeof MaterialsDialog>[0]> = {}) =>
    open({ hardwareTypes: [hinge, screws], hardwareUsedBy: () => 0, ...over });
  const addPreset = (name: string) => {
    fireEvent.click(section().getByRole('button', { name: '+ Add hardware type ▾' }));
    fireEvent.click(section().getByRole('button', { name }));
  };

  it('lists the project\'s hardware types', () => {
    openHw();
    expect(section().getByRole('textbox', { name: 'Hinge: name' })).toHaveValue('Hinge');
    expect(section().getByRole('textbox', { name: 'Hinge: pack size' })).toHaveValue('2');
    expect(section().getByRole('textbox', { name: 'Hinge: price per pack' })).toHaveValue('3.5');
    expect(section().getByRole('textbox', { name: 'Screw: price per pack' })).toHaveValue('');
  });
  // Fu 522 (hardware weight spec §6): `Weight each` after Price per pack, in the project's units; none on a Domino or dowel type.
  it('a Weight each field: shown in the project\'s units, typed, saved in pounds; a bad one refuses Save', async () => {
    const { onSave } = openHw({ hardwareTypes: [{ ...hinge, weight: 0.125 }, screws] });
    expect(section().getByRole('textbox', { name: 'Hinge: weight each' })).toHaveValue('2 oz');
    expect(section().getByRole('textbox', { name: 'Screw: weight each' })).toHaveValue('');
    fireEvent.change(section().getByRole('textbox', { name: 'Screw: weight each' }), { target: { value: '0' } });
    expect(saveBtn()).toBeDisabled();
    expect(section().getByRole('textbox', { name: 'Screw: weight each' })).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByText('Weight each must be above 0 and at most 100 lb, or empty.')).toBeInTheDocument();
    fireEvent.change(section().getByRole('textbox', { name: 'Screw: weight each' }), { target: { value: '0.1' } });
    fireEvent.click(saveBtn());
    await waitFor(() => expect(onSave).toHaveBeenCalled());
    expect(onSave.mock.calls[0]![0].plan.hardwareTypes).toEqual([{ ...hinge, weight: 0.125 }, { ...screws, weight: 0.1 / 16 }]);
  });
  it('metric: a stored weight reads in grams; no Weight each field on a Domino- or dowel-marked type', () => {
    const dom: HardwareType = { id: 'd', name: 'Dominos', packSize: 100, pricePerPack: null, domino: '5x30' };
    const dow: HardwareType = { id: 'w', name: 'Dowels', packSize: 100, pricePerPack: null, dowel: 0.375 };
    const bis: HardwareType = { id: 'b', name: '#20 biscuits', packSize: 100, pricePerPack: null, biscuit: '20' };
    openHw({ hardwareTypes: [{ ...hinge, weight: 0.125 }, dom, dow, bis], units: { display: 'metric-mm', precision: 16 } });
    expect(section().getByRole('textbox', { name: 'Hinge: weight each' })).toHaveValue('57 g');
    expect(section().queryByRole('textbox', { name: 'Dominos: weight each' })).toBeNull();
    expect(section().queryByRole('textbox', { name: 'Dowels: weight each' })).toBeNull();
    expect(section().getByRole('textbox', { name: '#20 biscuits: weight each' })).toHaveValue('');
  });
  it('a preset adds a prefilled row, saved with the list', async () => {
    const { onSave } = openHw();
    addPreset('Shelf pin');
    expect(section().getByRole('textbox', { name: 'Shelf pin: pack size' })).toHaveValue('20');
    fireEvent.click(saveBtn());
    await waitFor(() => expect(onSave).toHaveBeenCalled());
    const plan = onSave.mock.calls[0]![0].plan;
    expect(plan.hardwareTypes).toHaveLength(3);
    expect(plan.hardwareTypes![2]).toMatchObject({ name: 'Shelf pin', packSize: 20, pricePerPack: null });
  });
  it('a second Hinge preset is named Hinge 2', () => {
    openHw({ hardwareTypes: [] });
    addPreset('Hinge');
    addPreset('Hinge');
    expect(section().getByRole('textbox', { name: 'Hinge: name' })).toHaveValue('Hinge');
    expect(section().getByRole('textbox', { name: 'Hinge 2: name' })).toHaveValue('Hinge 2');
  });
  it('a bad pack size or price refuses and turns Save off; empty price saves null', async () => {
    const { onSave } = openHw();
    for (const v of ['0', '1.5', '10001']) {
      fireEvent.change(section().getByRole('textbox', { name: 'Hinge: pack size' }), { target: { value: v } });
      expect(saveBtn()).toBeDisabled();
      expect(section().getByRole('textbox', { name: 'Hinge: pack size' })).toHaveAttribute('aria-invalid', 'true');
      expect(screen.getByText('Pack size must be a whole number from 1 to 10000.')).toBeInTheDocument();
    }
    fireEvent.change(section().getByRole('textbox', { name: 'Hinge: pack size' }), { target: { value: '4' } });
    fireEvent.change(section().getByRole('textbox', { name: 'Hinge: price per pack' }), { target: { value: '-1' } });
    expect(saveBtn()).toBeDisabled();
    fireEvent.change(section().getByRole('textbox', { name: 'Hinge: price per pack' }), { target: { value: '' } });
    fireEvent.click(saveBtn());
    await waitFor(() => expect(onSave).toHaveBeenCalled());
    expect(onSave.mock.calls[0]![0].plan.hardwareTypes).toEqual([{ ...hinge, packSize: 4, pricePerPack: null }, screws]);
  });
  it('Delete is refused while used, and deletes an unused type', async () => {
    const { onSave } = openHw({ hardwareUsedBy: (id: string) => (id === 'h' ? 3 : 0) });
    fireEvent.click(section().getByRole('button', { name: 'Delete Hinge' }));
    expect(screen.getByText('Used by 3 — remove it from them first.')).toBeInTheDocument();
    expect(saveBtn()).toBeDisabled();
    fireEvent.click(section().getByRole('button', { name: 'Undo delete' }));
    fireEvent.click(section().getByRole('button', { name: 'Delete Screw' }));
    fireEvent.click(saveBtn());
    await waitFor(() => expect(onSave).toHaveBeenCalled());
    expect(onSave.mock.calls[0]![0].plan.hardwareTypes).toEqual([hinge]);
  });
  it('fu 668: a type used through a hole-row link says where links are removed', () => {
    openHw({ hardwareUsedBy: (id: string) => (id === 'h' ? 2 : 0), hardwareLinkedBy: (id: string) => (id === 'h' ? 1 : 0) });
    fireEvent.click(section().getByRole('button', { name: 'Delete Hinge' }));
    expect(screen.getByText(`Used by 2 — remove it from them first; ${HARDWARE_LINK_REMOVAL}`)).toBeInTheDocument();
  });
  it('an untouched dialog plans no hardware types', async () => {
    const { onSave } = openHw();
    fireEvent.click(saveBtn());
    await waitFor(() => expect(onSave).toHaveBeenCalled());
    expect(onSave.mock.calls[0]![0].plan.hardwareTypes).toBeNull();
  });
  it('newHardware opens with a new Other row, its name focused (also under StrictMode)', async () => {
    const onSave = vi.fn(async (_: SaveOut) => null as string | null);
    render(<StrictMode><MaterialsDialog shop={defaultShop()} readFailed={false} project={[]} library={[]} libraryReadFailed={false}
      locked={false} newFor={null} newHardware hardwareTypes={[hinge]} hardwareUsedBy={() => 0} onSave={onSave} onClose={() => {}} /></StrictMode>);
    expect(section().getAllByRole('textbox', { name: 'Other: name' })).toHaveLength(1);
    expect(section().getByRole('textbox', { name: 'Other: name' })).toHaveFocus();
    fireEvent.click(saveBtn());
    await waitFor(() => expect(onSave).toHaveBeenCalled());
    expect(onSave.mock.calls[0]![0].plan.hardwareTypes![1]).toMatchObject({ name: 'Other', packSize: 1, pricePerPack: null });
  });
  it('the whole section is disabled when locked, and Save plans no hardware types', async () => {
    const { onSave } = openHw({ locked: true });
    for (const c of [...section().getAllByRole('textbox'), ...section().getAllByRole('button')]) expect(c).toBeDisabled();
    fireEvent.click(saveBtn());
    await waitFor(() => expect(onSave).toHaveBeenCalled());
    expect(onSave.mock.calls[0]![0].plan.hardwareTypes).toBeNull();
  });
  it('one Save carries a band type edit and a hardware type edit as ONE undo entry', async () => {
    useStore.getState().replaceDocument({ ...createDocument('HW'), hardwareTypes: [hinge], bandTypes: [BUILT_IN_BAND] });
    const onSave = vi.fn(async ({ plan }: SaveOut) => {
      useStore.getState().applyMaterials(plan.project, plan.assign ?? undefined, plan.bandTypes ?? undefined, plan.hardwareTypes ?? undefined);
      return null as string | null;
    });
    render(<MaterialsDialog shop={defaultShop()} readFailed={false} project={[]} library={[]} libraryReadFailed={false}
      locked={false} newFor={null} bandTypes={[BUILT_IN_BAND]} hardwareTypes={[hinge]} hardwareUsedBy={() => 0} onSave={onSave} onClose={() => {}} />);
    const past = useStore.getState().past.length;
    fireEvent.change(screen.getByRole('textbox', { name: 'Iron-on veneer: thickness' }), { target: { value: '1/32' } });
    fireEvent.change(section().getByRole('textbox', { name: 'Hinge: pack size' }), { target: { value: '6' } });
    fireEvent.click(saveBtn());
    await waitFor(() => expect(onSave).toHaveBeenCalled());
    const s = useStore.getState();
    expect(s.past.length).toBe(past + 1);
    expect(s.doc.hardwareTypes[0]!.packSize).toBe(6);
    expect(s.doc.bandTypes[0]!.thickness).toBe(1 / 32);
    s.undo();
    expect(useStore.getState().doc.hardwareTypes[0]!.packSize).toBe(2);
    expect(useStore.getState().doc.bandTypes[0]!.thickness).toBe(BUILT_IN_BAND.thickness);
  });
});

describe('MaterialsDialog — a marked biscuit type (biscuits spec §7; Review Focus 2)', () => {
  const marked: HardwareType = { id: 'b', name: '#10 biscuit', packSize: 100, pricePerPack: 12, biscuit: '10' };
  const hinge: HardwareType = { id: 'h', name: 'Hinge', packSize: 2, pricePerPack: 3.5 };
  const section = () => within(screen.getByRole('group', { name: 'Hardware' }));
  const frameDoc = (slots: boolean) => ({ ...createDocument('Frame'), hardwareTypes: [hinge, marked],
    boards: biscuitFrame('10').map((b) => { if (slots) return b; const { miterSlots: _m, ...rest } = b; return rest as Board; }) });
  const openFrame = (slots: boolean) => {
    useStore.getState().replaceDocument(frameDoc(slots));
    const doc = useStore.getState().doc;
    const onSave = vi.fn(async (_: SaveOut) => null);
    render(<MaterialsDialog shop={defaultShop()} readFailed={false} {...fixed} hardwareTypes={doc.hardwareTypes}
      hardwareUsedBy={(id) => hardwareUsedBy(useStore.getState().doc, id)} onSave={onSave} onClose={() => {}} />);
    return { onSave };
  };

  it('the marked row shows its note; an ordinary row does not', () => {
    openFrame(true);
    expect(section().getAllByText(BISCUIT_TYPE_NOTE)).toHaveLength(1);
  });
  it('Review Focus 2: editing ANOTHER type\'s price and saving keeps the marker and the count of 4', async () => {
    const { onSave } = openFrame(true);
    fireEvent.change(section().getByRole('textbox', { name: 'Hinge: price per pack' }), { target: { value: '9' } });
    fireEvent.click(saveBtn());
    await waitFor(() => expect(onSave).toHaveBeenCalled());
    const plan = onSave.mock.calls[0]![0].plan;
    act(() => useStore.getState().applyMaterials(plan.project, plan.assign ?? undefined, plan.bandTypes ?? undefined, plan.hardwareTypes ?? undefined));
    const doc = useStore.getState().doc;
    expect(doc.hardwareTypes.find((t) => t.id === 'h')!.pricePerPack).toBe(9);
    expect(doc.hardwareTypes.find((t) => t.id === 'b')!.biscuit).toBe('10');
    expect(hardwareTotals(doc).find((t) => t.type.id === 'b')!.total).toBe(4);
  });
  it('Delete is refused with the Used by sentence while joints exist, and allowed once every biscuit slot is gone', async () => {
    openFrame(true);
    fireEvent.click(section().getByRole('button', { name: 'Delete #10 biscuit' }));
    expect(screen.getByText('Used by 1 — remove it from them first.')).toBeInTheDocument();
    expect(saveBtn()).toBeDisabled();
    cleanup();
    const { onSave } = openFrame(false);
    fireEvent.click(section().getByRole('button', { name: 'Delete #10 biscuit' }));
    fireEvent.click(saveBtn());
    await waitFor(() => expect(onSave).toHaveBeenCalled());
    expect(onSave.mock.calls[0]![0].plan.hardwareTypes).toEqual([hinge]);
  });
  it('ruling R17: with the frame pulled apart (no joint left, every slot kept) Delete is still refused', () => {
    const apart = biscuitFrame('10').map((b, i) => ({ ...b, position: [b.position[0] + 50 * i, b.position[1], b.position[2]] as [number, number, number] }));
    useStore.getState().replaceDocument({ ...createDocument('Frame'), hardwareTypes: [hinge, marked], boards: apart });
    expect(hardwareTotals(useStore.getState().doc)).toEqual([]);
    const doc = useStore.getState().doc;
    render(<MaterialsDialog shop={defaultShop()} readFailed={false} {...fixed} hardwareTypes={doc.hardwareTypes}
      hardwareUsedBy={(id) => hardwareUsedBy(useStore.getState().doc, id)} onSave={vi.fn(async (_: SaveOut) => null)} onClose={() => {}} />);
    fireEvent.click(section().getByRole('button', { name: 'Delete #10 biscuit' }));
    expect(screen.getByText('Used by 1 — remove it from them first.')).toBeInTheDocument();
    expect(saveBtn()).toBeDisabled();
  });
});

describe('MaterialsDialog — a marked Domino type (Dominos spec §7, as the biscuit note; final review #3)', () => {
  const marked: HardwareType = { id: 'd', name: 'Dominos 5 × 30', packSize: 100, pricePerPack: null, domino: '5x30' };
  const hinge: HardwareType = { id: 'h', name: 'Hinge', packSize: 2, pricePerPack: 3.5 };
  const section = () => within(screen.getByRole('group', { name: 'Hardware' }));
  const open = () => {
    useStore.getState().replaceDocument({ ...createDocument('Frame'), hardwareTypes: [hinge, marked], boards: dominoDoorFrame('5x30').boards as Board[] });
    const doc = useStore.getState().doc;
    render(<MaterialsDialog shop={defaultShop()} readFailed={false} {...fixed} hardwareTypes={doc.hardwareTypes}
      hardwareUsedBy={(id) => hardwareUsedBy(useStore.getState().doc, id)} onSave={vi.fn(async (_: SaveOut) => null)} onClose={() => {}} />);
  };

  it('the marked row shows its note (not the biscuit one); an ordinary row does not', () => {
    open();
    expect(section().getAllByText(DOMINO_TYPE_NOTE)).toHaveLength(1);
    expect(section().queryByText(BISCUIT_TYPE_NOTE)).toBeNull();
  });
  it('a deleted marked row hides its note', () => {
    useStore.getState().replaceDocument({ ...createDocument('Empty'), hardwareTypes: [hinge, marked] });
    render(<MaterialsDialog shop={defaultShop()} readFailed={false} {...fixed} hardwareTypes={[hinge, marked]}
      hardwareUsedBy={(id) => hardwareUsedBy(useStore.getState().doc, id)} onSave={vi.fn(async (_: SaveOut) => null)} onClose={() => {}} />);
    fireEvent.click(section().getByRole('button', { name: 'Delete Dominos 5 × 30' }));
    expect(section().queryByText(DOMINO_TYPE_NOTE)).toBeNull();
  });
});

describe('MaterialsDialog — the marked cam type (fu 600)', () => {
  it('shows `Counted from the cam locks` under the marked row only, and keeps its Weight each field', () => {
    const cams: HardwareType = { id: 'c', name: 'Cam fittings', packSize: 100, pricePerPack: null, cam: true };
    const hinge: HardwareType = { id: 'h', name: 'Hinge', packSize: 2, pricePerPack: 3.5 };
    render(<MaterialsDialog shop={defaultShop()} readFailed={false} {...fixed} hardwareTypes={[hinge, cams]}
      hardwareUsedBy={() => 0} onSave={vi.fn(async (_: SaveOut) => null)} onClose={() => {}} />);
    const section = within(screen.getByRole('group', { name: 'Hardware' }));
    expect(section.getAllByText(CAM_TYPE_NOTE)).toHaveLength(1);
    expect(section.getByRole('textbox', { name: 'Cam fittings: weight each' })).toBeInTheDocument();
  });
});

describe('MaterialsDialog — the hardware library (hardware library spec §2)', () => {
  const hinge: HardwareType = { id: 'h', name: 'Hinge', packSize: 2, pricePerPack: 3.5 };
  const pull: HardwareType = { id: 'p', name: 'Pull', packSize: 1, pricePerPack: 1.23456789, weight: 0.123456789 };
  const lib: HardwareType = { ...hinge, pricePerPack: 9.87654321 };
  const section = () => within(screen.getByRole('group', { name: 'Hardware' }));
  const openLib = (over: Partial<Parameters<typeof MaterialsDialog>[0]> = {}) =>
    open({ hardwareTypes: [hinge], hardwareLibrary: [lib, pull], hardwareUsedBy: () => 0, ...over });

  it('shows the Your library heading and library rows; the project row says it differs', () => {
    openLib();
    expect(section().getByText('Your library')).toBeInTheDocument();
    expect(section().getByRole('textbox', { name: 'Pull: name' })).toHaveValue('Pull');
    expect(section().getByText(/Differs from your library/)).toBeInTheDocument();
  });
  it('Use library version then Save: the project takes the entry exactly; the library is unchanged', async () => {
    const { onSave } = openLib();
    fireEvent.click(section().getByRole('button', { name: 'Use library version' }));
    expect(section().getByRole('textbox', { name: 'Hinge: price per pack' })).toHaveValue('9.87654321');
    fireEvent.click(saveBtn());
    await waitFor(() => expect(onSave).toHaveBeenCalled());
    const plan = onSave.mock.calls[0]![0].plan;
    expect(plan.hardwareTypes).toEqual([lib]);
    expect(plan.hardwareLibrary).toBeNull();
  });
  it('an untouched library row writes back exactly; an edited one plans the library only', async () => {
    const { onSave } = openLib();
    fireEvent.change(section().getByRole('textbox', { name: 'Pull: pack size' }), { target: { value: '5' } });
    fireEvent.click(saveBtn());
    await waitFor(() => expect(onSave).toHaveBeenCalled());
    const plan = onSave.mock.calls[0]![0].plan;
    expect(plan.hardwareTypes).toBeNull();
    expect(plan.hardwareLibrary).toEqual([lib, { ...pull, packSize: 5 }]);
  });
  it('Add to library and a library row\'s Delete', async () => {
    const { onSave } = openLib({ hardwareTypes: [hinge, { id: 's', name: 'Screw', packSize: 100, pricePerPack: null }], hardwareLibrary: [pull] });
    fireEvent.click(section().getAllByRole('button', { name: 'Add to library' })[0]!);
    fireEvent.click(section().getByRole('button', { name: 'Delete Pull from your library' }));
    fireEvent.click(saveBtn());
    await waitFor(() => expect(onSave).toHaveBeenCalled());
    expect(onSave.mock.calls[0]![0].plan.hardwareLibrary).toEqual([hinge]);
  });
  it('a refusal keeps Save off and shows its text', () => {
    openLib({ hardwareTypes: [], hardwareLibrary: [hinge, pull] });
    fireEvent.change(section().getByRole('textbox', { name: 'Pull: name' }), { target: { value: 'hinge' } });
    expect(section().queryByText(/rename one first/)).toBeNull();
    expect(screen.getByText('Your library already has a hardware type called "hinge" — rename one first.')).toBeInTheDocument();
    expect(saveBtn()).toBeDisabled();
  });
  it('an added type and the newHardware row render before the Your library heading', () => {
    openLib({ newHardware: true });
    const before = (el: HTMLElement, heading: HTMLElement) => Boolean(el.compareDocumentPosition(heading) & Node.DOCUMENT_POSITION_FOLLOWING);
    const heading = () => section().getByText('Your library');
    expect(before(section().getByRole('textbox', { name: 'Other: name' }), heading())).toBe(true);
    fireEvent.click(section().getByRole('button', { name: '+ Add hardware type ▾' }));
    fireEvent.click(section().getByRole('button', { name: 'Screw' }));
    expect(before(section().getByRole('textbox', { name: 'Screw: name' }), heading())).toBe(true);
    expect(before(section().getByRole('textbox', { name: 'Pull: name' }), heading())).toBe(false);
  });
  it('a failed read shows the line and no library rows, and plans no library', async () => {
    const { onSave } = openLib({ hardwareLibraryReadFailed: true });
    expect(screen.getByText('Your hardware library could not be read, so it is left as it is.')).toBeInTheDocument();
    expect(section().queryByRole('textbox', { name: 'Pull: name' })).toBeNull();
    expect(section().queryByText(/library/i, { selector: 'button' })).toBeNull();
    fireEvent.change(section().getByRole('textbox', { name: 'Hinge: pack size' }), { target: { value: '4' } });
    fireEvent.click(saveBtn());
    await waitFor(() => expect(onSave).toHaveBeenCalled());
    expect(onSave.mock.calls[0]![0].plan.hardwareLibrary).toBeNull();
    expect(onSave.mock.calls[0]![0].plan.hardwareTypes).toEqual([{ ...hinge, packSize: 4 }]);
  });
  it('exploded: no library plan', async () => {
    const { onSave } = openLib({ locked: true });
    fireEvent.click(saveBtn());
    await waitFor(() => expect(onSave).toHaveBeenCalled());
    expect(onSave.mock.calls[0]![0].plan.hardwareLibrary).toBeNull();
  });
  it('a marked project row never enters the hardware library (its remembered price is the joint store\'s, fu 1032)', async () => {
    const dowel = { id: 'd', name: 'Dowel 8', packSize: 50, pricePerPack: 6, dowel: 8 };
    const { onSave } = openLib({ hardwareTypes: [dowel], hardwareLibrary: [] });
    fireEvent.change(section().getByRole('textbox', { name: 'Dowel 8: price per pack' }), { target: { value: '7' } });
    fireEvent.click(saveBtn());
    await waitFor(() => expect(onSave).toHaveBeenCalled());
    expect(onSave.mock.calls[0]![0].plan.hardwareLibrary).toBeNull();
  });
});
