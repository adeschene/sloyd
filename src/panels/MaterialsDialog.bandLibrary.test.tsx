import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MaterialsDialog, type FreshStores } from './MaterialsDialog';
import { defaultShop, type ShopSettings } from '../document/purchase';
import { BUILT_IN_BAND } from '../document/banding';
import type { BandType, CustomMaterial } from '../document/types';
import type { SavePlan } from './materialsDraft';

// fu 399 (band library spec §2): the Edge banding section holds the browser's band LIBRARY, the Hardware section's shape.
type SaveOut = { shop: ShopSettings; plan: SavePlan };
type Props = Parameters<typeof MaterialsDialog>[0];
const tape: BandType = { id: 'b-tape', name: 'Tape', kind: 'tape', thickness: 0.02, lengthAllowance: 0.5, tapeWidth: 0.875, pricePerFoot: 0.4 };
const walnutTape: BandType = { id: 'b-wal', name: 'Walnut tape', kind: 'tape', thickness: 0.02, lengthAllowance: 0.5, tapeWidth: 0.875, pricePerFoot: 0.5 };
const cherryTape: BandType = { id: 'b-che', name: 'Cherry tape', kind: 'tape', thickness: 0.02, lengthAllowance: 0.5, tapeWidth: 0.875, pricePerFoot: 0.6 };
const teak: CustomMaterial = { id: 'm-s-teak', label: 'Teak', color: '#996633', kind: 'solid' };
const teakEdging: BandType = { id: 'b-teak', name: 'Teak edging', kind: 'solid', thickness: 0.25, lengthAllowance: 0.5, material: 'm-s-teak', widthAllowance: 0.0625 };
const solids = ['pine', 'oak', 'maple', 'walnut', 'cherry'];

const open = (over: Partial<Props> = {}) => {
  const onSave = vi.fn(async (_: SaveOut) => null as string | null);
  const onClose = vi.fn();
  const el = (p: Partial<Props>) => (
    <MaterialsDialog shop={defaultShop()} readFailed={false} project={[]} library={[]} libraryReadFailed={false}
      locked={false} newFor={null} bandTypes={[BUILT_IN_BAND, tape]} parts={[]} solids={solids} onSave={onSave} onClose={onClose} {...over} {...p} />
  );
  const r = render(el({}));
  return { onSave, onClose, rerender: (p: Partial<Props>) => r.rerender(el(p)) };
};
const freshOf = (bands: FreshStores['bands']): FreshStores => ({
  shop: { settings: defaultShop(), readFailed: false },
  materials: { materials: [], readFailed: false },
  hardware: { types: [], readFailed: false },
  joint: { types: [], readFailed: false },
  bands,
});
const section = () => within(screen.getByRole('group', { name: 'Edge banding' }));
const saveBtn = () => screen.getByRole('button', { name: 'Save' });
const saved = async (onSave: ReturnType<typeof open>['onSave']) => {
  fireEvent.click(saveBtn());
  await waitFor(() => expect(onSave).toHaveBeenCalled());
  return onSave.mock.calls[0]![0].plan;
};
const before = (a: Element, b: Element) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;
afterEach(cleanup);

describe('MaterialsDialog — the band library (fu 399)', () => {
  it('with only the built-in and an empty library the section reads exactly as before', () => {
    open({ bandTypes: [BUILT_IN_BAND], bandLibrary: [] });
    // Master's text content (inputs carry no text): no heading, note, button or line was added.
    expect(screen.getByRole('group', { name: 'Edge banding' }).textContent)
      .toBe('Edge bandingNameTapeThicknessLength allowanceTape widthPrice per foot+ Add band type ▾');
  });

  it('library rows follow the project rows under Your library; the built-in is never one', () => {
    open({ bandLibrary: [walnutTape, { ...BUILT_IN_BAND, name: 'Stray' }] });
    const heading = section().getByRole('heading', { name: 'Your library' });
    expect(before(section().getByRole('textbox', { name: 'Tape: name' }), heading)).toBe(true);
    expect(before(heading, section().getByRole('textbox', { name: 'Walnut tape: name' }))).toBe(true);
    expect(section().queryByRole('textbox', { name: 'Stray: name' })).toBeNull();
    expect(section().getAllByRole('textbox', { name: 'Iron-on veneer: name' })).toHaveLength(1);
  });

  it('+ Add band type ▾ adds its row above Your library', () => {
    open({ bandLibrary: [walnutTape] });
    fireEvent.click(section().getByRole('button', { name: '+ Add band type ▾' }));
    fireEvent.click(section().getByRole('button', { name: 'Tape' }));
    const added = section().getByRole('button', { name: /^Remove / });
    expect(before(added, section().getByRole('heading', { name: 'Your library' }))).toBe(true);
  });

  it('New solid edging… focuses the new row, not a library row', () => {
    open({ bandLibrary: [walnutTape], newBand: 'solid' });
    const name = section().getByRole('textbox', { name: 'Solid edging: name' });
    expect(name).toHaveFocus();
    expect(before(name, section().getByRole('heading', { name: 'Your library' }))).toBe(true);
  });

  it('a project row not in the library: Not in your library + Add to library, and Save sends it into the library', async () => {
    const { onSave } = open({ bandLibrary: [walnutTape] });
    expect(section().getByText(/Not in your library/)).toBeInTheDocument();
    fireEvent.click(section().getByRole('button', { name: 'Add to library' }));
    expect(section().getByRole('button', { name: 'Add to library' })).toHaveAttribute('aria-pressed', 'true');
    const plan = await saved(onSave);
    expect(plan.bandLibrary).toEqual([walnutTape, tape]);
    expect(plan.bandTypes).toBeNull();
  });

  it('an untouched dialog writes no band library', async () => {
    const { onSave } = open({ bandLibrary: [walnutTape] });
    const plan = await saved(onSave);
    expect(plan.bandLibrary).toBeNull();
    expect(plan.unwritten).toBeUndefined();
  });

  it("editing a library row's price sends it updated and leaves the project's band types alone", async () => {
    const { onSave } = open({ bandLibrary: [walnutTape, cherryTape] });
    fireEvent.change(section().getByRole('textbox', { name: 'Walnut tape: price per foot' }), { target: { value: '0.75' } });
    const plan = await saved(onSave);
    expect(plan.bandLibrary).toEqual([{ ...walnutTape, pricePerFoot: 0.75 }, cherryTape]);
    expect(plan.bandTypes).toBeNull();
  });

  it("Use library version writes the entry's exact numbers to the project", async () => {
    // Off the 1/64" display grid: an untouched field must write the stored number, never its display (inv 5).
    const lib: BandType = { ...tape, thickness: 0.0213, tapeWidth: 0.9001, pricePerFoot: 1 / 3 };
    const { onSave } = open({ bandLibrary: [lib] });
    expect(section().getByText(/Differs from your library/)).toBeInTheDocument();
    fireEvent.click(section().getByRole('button', { name: 'Use library version' }));
    expect(section().queryByText(/Differs from your library/)).toBeNull();
    const plan = await saved(onSave);
    expect(plan.bandTypes).toEqual([BUILT_IN_BAND, lib]);
    expect(plan.bandLibrary).toBeNull();
  });

  it('a library entry on a wood this project lacks: the note reads so and offers no button; with the wood in the project it does and Save succeeds', async () => {
    const mine: BandType = { ...teakEdging, material: 'maple' };
    const lib: BandType = { ...teakEdging, thickness: 0.3 };
    open({ bandTypes: [BUILT_IN_BAND, mine], bandLibrary: [lib] });
    expect(section().getByText('Differs from your library — its wood is not in this project')).toBeInTheDocument();
    expect(section().queryByRole('button', { name: 'Use library version' })).toBeNull();
    cleanup();
    const { onSave } = open({ bandTypes: [BUILT_IN_BAND, mine], bandLibrary: [lib], solids: [...solids, 'm-s-teak'] });
    fireEvent.click(section().getByRole('button', { name: 'Use library version' }));
    const plan = await saved(onSave);
    expect(plan.bandTypes).toEqual([BUILT_IN_BAND, lib]);
  });

  describe('Use library version brings the wood in (fu 1041)', () => {
    const mine: BandType = { ...teakEdging, material: 'maple' };
    const lib: BandType = { ...teakEdging, thickness: 0.3 };
    it('the wood in the material library: the button shows, the row says the wood comes in, and Save carries both', async () => {
      const { onSave } = open({ bandTypes: [BUILT_IN_BAND, mine], bandLibrary: [lib], library: [teak] });
      expect(section().queryByText(/its wood is not in this project/)).toBeNull();
      fireEvent.click(section().getByRole('button', { name: 'Use library version' }));
      expect(section().getByText('Teak comes into this project on Save.')).toBeInTheDocument();
      expect(section().getByRole('combobox', { name: 'Teak edging: material' })).toHaveDisplayValue('Teak');
      const plan = await saved(onSave);
      expect(plan.bandTypes).toEqual([BUILT_IN_BAND, lib]);
      expect(plan.project).toEqual([teak]);
    });
    it('switching the wood back to a project one takes the note and the wood back out', async () => {
      const { onSave } = open({ bandTypes: [BUILT_IN_BAND, mine], bandLibrary: [lib], library: [teak] });
      fireEvent.click(section().getByRole('button', { name: 'Use library version' }));
      fireEvent.change(section().getByRole('combobox', { name: 'Teak edging: material' }), { target: { value: 'oak' } });
      expect(section().queryByText(/comes into this project/)).toBeNull();
      const plan = await saved(onSave);
      expect(plan.project).toEqual([]);
    });
    it('an unreadable material library, or a label clash, keeps the old note and no button', () => {
      open({ bandTypes: [BUILT_IN_BAND, mine], bandLibrary: [lib], library: [teak], libraryReadFailed: true });
      expect(section().getByText('Differs from your library — its wood is not in this project')).toBeInTheDocument();
      cleanup();
      open({ bandTypes: [BUILT_IN_BAND, mine], bandLibrary: [lib], library: [teak], project: [{ ...teak, id: 'm-s-tk2' }], solids: [...solids, 'm-s-tk2'] });
      expect(section().queryByRole('button', { name: 'Use library version' })).toBeNull();
    });
  });

  describe('the remembered built-in (fu 1039)', () => {
    const remembered: BandType = { ...BUILT_IN_BAND, tapeWidth: 0.8125, pricePerFoot: 0.35 };
    it('a price typed on Iron-on veneer is remembered under its id; an untouched one says nothing', async () => {
      const { onSave } = open({ bandTypes: [BUILT_IN_BAND], bandLibrary: [] });
      expect(section().queryByText(/library/)).toBeNull();
      fireEvent.change(section().getByRole('textbox', { name: 'Iron-on veneer: price per foot' }), { target: { value: '0.35' } });
      expect(section().getByText(/Not in your library/)).toBeInTheDocument();
      const plan = await saved(onSave);
      expect(plan.bandLibrary).toEqual([{ ...BUILT_IN_BAND, pricePerFoot: 0.35 }]);
      expect(plan.bandTypes).toEqual([{ ...BUILT_IN_BAND, pricePerFoot: 0.35 }]);
    });
    it('a project whose Iron-on veneer differs offers Use library version, and it is never a library row', async () => {
      const { onSave } = open({ bandTypes: [BUILT_IN_BAND], bandLibrary: [remembered] });
      expect(section().queryByText('Your library')).toBeNull();
      expect(section().getAllByRole('textbox', { name: 'Iron-on veneer: name' })).toHaveLength(1);
      fireEvent.click(section().getByRole('button', { name: 'Use library version' }));
      const plan = await saved(onSave);
      expect(plan.bandTypes).toEqual([remembered]);
      expect(plan.bandLibrary).toBeNull();
    });
    // fu 1044: a generated project's built-in has only the remembered price and allowance; a library tape differing in a
    // judged field reads Differs, and a Save that leaves the row alone never writes the project's copy over the library's.
    it('a generated project\'s filled built-in reads Differs, and a Save that leaves it alone keeps the library entry', async () => {
      const renamed: BandType = { ...BUILT_IN_BAND, name: 'Birch tape', tapeWidth: 0.75, lengthAllowance: 1, pricePerFoot: 0.35 };
      const filled: BandType = { ...BUILT_IN_BAND, lengthAllowance: 1, pricePerFoot: 0.35 };
      const { onSave } = open({ bandTypes: [filled, tape], bandLibrary: [renamed] });
      expect(section().getByText(/Differs from your library/)).toBeInTheDocument();
      expect(section().getByRole('button', { name: 'Use library version' })).toBeInTheDocument();
      fireEvent.change(section().getByRole('textbox', { name: 'Tape: price per foot' }), { target: { value: '0.9' } });
      const plan = await saved(onSave);
      expect(plan.bandTypes).toEqual([filled, { ...tape, pricePerFoot: 0.9 }]);
      // The remembered entry is kept as it was (the edited Tape row joins the library, fu 399's rule for an edited row).
      expect(plan.bandLibrary).toEqual([renamed, { ...tape, pricePerFoot: 0.9 }]);
    });
  });

  it('deleting a library row marks it (Undo delete), with no usage refusal, and sends it removed', async () => {
    const { onSave } = open({ bandLibrary: [walnutTape, cherryTape] });
    fireEvent.click(section().getByRole('button', { name: 'Delete Walnut tape from your library' }));
    expect(section().getByRole('button', { name: 'Undo delete' })).toBeInTheDocument();
    fireEvent.click(section().getByRole('button', { name: 'Undo delete' }));
    fireEvent.click(section().getByRole('button', { name: 'Delete Walnut tape from your library' }));
    expect(saveBtn()).toBeEnabled();
    const plan = await saved(onSave);
    expect(plan.bandLibrary).toEqual([cherryTape]);
    expect(plan.bandTypes).toBeNull();
  });

  it('a library row named like a project type says so, and the project row names the clash', () => {
    open({ bandLibrary: [{ ...walnutTape, name: 'Tape' }] });
    expect(section().getByText('Same name as a project band type')).toBeInTheDocument();
    expect(section().getByText('Your library has another band type called "Tape"')).toBeInTheDocument();
    // A clash only notes; nothing refuses an untouched Save.
    expect(saveBtn()).toBeEnabled();
  });

  it('a library row renamed into another entry refuses Save with the sentence', () => {
    open({ bandLibrary: [walnutTape, cherryTape] });
    fireEvent.change(section().getByRole('textbox', { name: 'Cherry tape: name' }), { target: { value: 'Walnut tape' } });
    expect(saveBtn()).toBeDisabled();
    expect(screen.getByText('Your library already has a band type called "Walnut tape" — rename one first.')).toBeInTheDocument();
  });

  it('a failed read: the line, no library rows, notes or buttons, and no library write', async () => {
    const { onSave } = open({ bandLibrary: [walnutTape], bandLibraryReadFailed: true });
    expect(section().getByText('Your band library could not be read, so it is left as it is.')).toBeInTheDocument();
    expect(section().queryByRole('heading', { name: 'Your library' })).toBeNull();
    expect(section().queryByRole('textbox', { name: 'Walnut tape: name' })).toBeNull();
    expect(section().queryByText(/Not in your library/)).toBeNull();
    expect(section().queryByRole('button', { name: 'Add to library' })).toBeNull();
    fireEvent.change(section().getByRole('textbox', { name: 'Tape: price per foot' }), { target: { value: '0.9' } });
    const plan = await saved(onSave);
    expect(plan.bandLibrary).toBeNull();
    expect(plan.unwritten).toBeUndefined();
    expect(plan.bandTypes).toEqual([BUILT_IN_BAND, { ...tape, pricePerFoot: 0.9 }]);
  });

  it("a solid library row on a library-only wood reads the wood's label, never its id", () => {
    open({ bandLibrary: [teakEdging], library: [teak] });
    const select = section().getByRole('combobox', { name: 'Teak edging: material' }) as HTMLSelectElement;
    expect(select).toHaveValue('m-s-teak');
    expect(select.selectedOptions[0]!.textContent).toBe('Teak');
    // Switching away keeps the entry's own wood offered.
    fireEvent.change(select, { target: { value: 'oak' } });
    expect(within(select).getByRole('option', { name: 'Teak' })).toBeInTheDocument();
  });

  it('the wood note: a project solid on a custom wood the material library lacks', () => {
    const x: CustomMaterial = { id: 'm-s-x', label: 'Ipe', color: '#553311', kind: 'solid' };
    const ipeEdging: BandType = { ...teakEdging, id: 'b-ipe', name: 'Ipe edging', material: 'm-s-x' };
    open({ bandTypes: [BUILT_IN_BAND, ipeEdging], project: [x], solids: [...solids, 'm-s-x'], bandLibrary: [ipeEdging] });
    expect(section().getByText('Its wood is not in your material library, so other projects cannot use this edging.')).toBeInTheDocument();
  });

  it('no wood note when the wood is in the material library, or when the material library could not be read', () => {
    const x: CustomMaterial = { id: 'm-s-x', label: 'Ipe', color: '#553311', kind: 'solid' };
    const ipeEdging: BandType = { ...teakEdging, id: 'b-ipe', name: 'Ipe edging', material: 'm-s-x' };
    const props = { bandTypes: [BUILT_IN_BAND, ipeEdging], project: [x], solids: [...solids, 'm-s-x'], bandLibrary: [ipeEdging] };
    open({ ...props, library: [x] });
    expect(section().queryByText(/Its wood is not in your material library/)).toBeNull();
    cleanup();
    open({ ...props, libraryReadFailed: true });
    expect(section().queryByText(/Its wood is not in your material library/)).toBeNull();
  });

  describe('two tabs (fu 1033)', () => {
    it("another tab's added entry survives this Save", async () => {
      const readFresh = vi.fn(async () => freshOf({ types: [walnutTape, cherryTape], readFailed: false }));
      const { onSave } = open({ bandLibrary: [walnutTape], readFresh });
      fireEvent.change(section().getByRole('textbox', { name: 'Walnut tape: price per foot' }), { target: { value: '0.75' } });
      expect((await saved(onSave)).bandLibrary).toEqual([{ ...walnutTape, pricePerFoot: 0.75 }, cherryTape]);
    });
    it('a fresh read that failed after the user edited the library: not written, reported', async () => {
      const readFresh = vi.fn(async () => freshOf({ types: [], readFailed: true }));
      const { onSave } = open({ bandLibrary: [walnutTape], readFresh });
      fireEvent.change(section().getByRole('textbox', { name: 'Walnut tape: price per foot' }), { target: { value: '0.75' } });
      const plan = await saved(onSave);
      expect(plan.bandLibrary).toBeNull();
      expect(plan.unwritten).toEqual({ library: false, hardwareLibrary: false, jointHardware: false, bandLibrary: true });
    });
    it('a fresh read that failed with no library edit reports nothing', async () => {
      const readFresh = vi.fn(async () => freshOf({ types: [], readFailed: true }));
      const { onSave } = open({ bandLibrary: [walnutTape], readFresh });
      const plan = await saved(onSave);
      expect(plan.bandLibrary).toBeNull();
      expect(plan.unwritten).toBeUndefined();
    });
    it('a library unreadable at open stays read-only when the Save-time read succeeds', async () => {
      const readFresh = vi.fn(async () => freshOf({ types: [walnutTape], readFailed: false }));
      const { onSave } = open({ bandLibrary: [], bandLibraryReadFailed: true, readFresh });
      // An edited project row is an auto-write candidate: only the open-time flag keeps it out of the library.
      fireEvent.change(section().getByRole('textbox', { name: 'Tape: price per foot' }), { target: { value: '0.9' } });
      const plan = await saved(onSave);
      expect(plan.bandTypes).toEqual([BUILT_IN_BAND, { ...tape, pricePerFoot: 0.9 }]);
      expect(plan.bandLibrary).toBeNull();
      expect(plan.unwritten).toBeUndefined();
    });
    it('a clash only the fresh list creates refuses, calls nothing and stays open', async () => {
      const readFresh = vi.fn(async () => freshOf({ types: [{ ...walnutTape, id: 'b-other', name: 'Tape' }], readFailed: false }));
      const { onSave, onClose } = open({ bandLibrary: [], readFresh });
      fireEvent.click(section().getByRole('button', { name: 'Add to library' }));
      fireEvent.click(saveBtn());
      expect(await screen.findByText('Your library already has a band type called "Tape" — rename one first.')).toBeInTheDocument();
      expect(onSave).not.toHaveBeenCalled();
      expect(onClose).not.toHaveBeenCalled();
    });
  });

  it('exploded: no band library write', async () => {
    const { onSave, rerender } = open({ bandLibrary: [walnutTape] });
    fireEvent.click(section().getByRole('button', { name: 'Add to library' }));
    rerender({ locked: true });
    const plan = await saved(onSave);
    expect(plan.bandLibrary).toBeNull();
    expect(plan.bandTypes).toBeNull();
  });

  it('after a Save that reported a failed write, an added entry the library still lacks keeps Add to library; library rows stay', async () => {
    let calls = 0;
    const onSave = vi.fn(async (_: SaveOut) => (++calls === 1 ? 'Could not save your band library: …' : null));
    render(<MaterialsDialog shop={defaultShop()} readFailed={false} project={[]} library={[]} libraryReadFailed={false}
      locked={false} newFor={null} bandTypes={[BUILT_IN_BAND, tape]} parts={[]} solids={solids} bandLibrary={[walnutTape]} onSave={onSave} onClose={() => {}} />);
    fireEvent.click(section().getByRole('button', { name: 'Add to library' }));
    fireEvent.click(saveBtn());
    expect(await screen.findByText('Could not save your band library: …')).toBeInTheDocument();
    await waitFor(() => expect(section().getByRole('button', { name: 'Add to library' })).toHaveAttribute('aria-pressed', 'true'));
    // The rebase is library-aware: the library-only row is still listed under Your library.
    expect(section().getByRole('textbox', { name: 'Walnut tape: name' })).toBeInTheDocument();
    fireEvent.click(saveBtn());
    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(2));
    expect(onSave.mock.calls[1]![0].plan.bandLibrary).toEqual([walnutTape, tape]);
  });
});
