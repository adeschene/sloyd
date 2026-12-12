import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useStore } from '../store/store';
import { createBoard, createDocument } from '../document/document';
import type { Board, HardwareType, HardwareUse, HoleRow, SloydDocument } from '../document/document';
import { Properties } from './Properties';
import { worldParts } from '../document/tree';
import { HARDWARE_LINK_POINTER } from '../document/hardware';
import { assemblyDoc } from '../document/treeFixtures';

const TYPES: HardwareType[] = [
  { id: 'h-screw', name: 'Screw', packSize: 1, pricePerPack: null },
  { id: 'h-hinge', name: 'Hinge', packSize: 1, pricePerPack: null },
];
const part = (id: string, hardware: HardwareUse[] = [], over: Partial<Board> = {}) =>
  createBoard({ id, name: id, length: 30, width: 4, thickness: 0.75, hardware, ...over });
const ROW: HoleRow = { id: 'r1', face: 'width', from: 'min', diameter: 0.25, depth: 0.5, along: 'length', alongFrom: 'min',
  station: 2, count: 2, pitch: 3, acrossFrom: 'min', inset: 0.875 };
const open = (boards: Board[], extra: Partial<SloydDocument> = {}) => {
  useStore.getState().replaceDocument({ ...createDocument('T'), hardwareTypes: TYPES, boards, ...extra });
  act(() => boards.forEach((b, i) => useStore.getState().selectItem(b.id, i > 0)));
  render(<Properties onNewHardwareType={() => {}} />);
};
const hw = () => worldParts(useStore.getState().doc).map((b) => b.hardware);
const depth = () => useStore.getState().past.length;
const addType = async (user: ReturnType<typeof userEvent.setup>, name: string) => {
  await user.click(screen.getByRole('button', { name: '+ Add hardware' }));
  await user.click(screen.getByRole('button', { name }));
};

describe('SelectionHardware (fu 407)', () => {
  it('shows only the Add menu with no hardware, then Add gives every part 1', async () => {
    const user = userEvent.setup();
    open([part('a'), part('b'), part('c')]);
    expect(screen.queryByLabelText('Screw')).toBeNull();
    await addType(user, 'Screw');
    expect(hw()).toEqual([[{ type: 'h-screw', count: 1 }], [{ type: 'h-screw', count: 1 }], [{ type: 'h-screw', count: 1 }]]);
    expect(screen.getByLabelText('Screw')).toHaveValue('1');
    expect(screen.queryByText(/on \d of \d parts/)).toBeNull();
  });

  it('a mixed count: an untouched focus and blur writes nothing; typing 2 sets all in one undo entry', async () => {
    const user = userEvent.setup();
    open([part('a', [{ type: 'h-screw', count: 3 }]), part('b', [{ type: 'h-screw', count: 1 }]), part('c', [{ type: 'h-screw', count: 1 }])]);
    const field = screen.getByLabelText('Screw');
    expect(field).toHaveValue('');
    expect(field).toHaveAttribute('placeholder', 'mixed');
    const doc = useStore.getState().doc;
    const d = depth();
    await user.click(field);
    await user.tab();
    expect(useStore.getState().doc).toBe(doc);
    expect(depth()).toBe(d);
    await user.click(field);
    await user.type(field, '2{Enter}');
    expect(hw()).toEqual([[{ type: 'h-screw', count: 2 }], [{ type: 'h-screw', count: 2 }], [{ type: 'h-screw', count: 2 }]]);
    expect(depth()).toBe(d + 1);
  });

  it('a type on 2 of 3 parts: the note, a mixed field; Add fills only the third; then Already added', async () => {
    const user = userEvent.setup();
    open([part('a', [{ type: 'h-screw', count: 4 }]), part('b', [{ type: 'h-screw', count: 4 }]), part('c')]);
    expect(screen.getByText('on 2 of 3 parts')).toBeInTheDocument();
    expect(screen.getByLabelText('Screw')).toHaveValue('');
    await addType(user, 'Screw');
    expect(hw()).toEqual([[{ type: 'h-screw', count: 4 }], [{ type: 'h-screw', count: 4 }], [{ type: 'h-screw', count: 1 }]]);
    await user.click(screen.getByRole('button', { name: '+ Add hardware' }));
    expect(screen.getByRole('button', { name: /^Screw/ })).toBeDisabled();
    expect(screen.getByRole('button', { name: /^Screw/ })).toHaveTextContent('Already added');
  });

  it('Remove clears the type from every selected part', async () => {
    const user = userEvent.setup();
    open([part('a', [{ type: 'h-screw', count: 4 }]), part('b', [{ type: 'h-screw', count: 2 }])]);
    await user.click(screen.getByRole('button', { name: 'Remove Screw from the selected parts' }));
    expect(hw()).toEqual([[], []]);
  });

  it('a hole-row link shows the pointer note', () => {
    open([part('a', [{ type: 'h-screw', count: 1, row: 'r1' }], { holes: [{ ...ROW }] }), part('b')]);
    expect(screen.getByText(HARDWARE_LINK_POINTER)).toBeInTheDocument();
  });

  it('typing the count every part already has makes no undo entry', async () => {
    const user = userEvent.setup();
    open([part('a', [{ type: 'h-screw', count: 2 }]), part('b', [{ type: 'h-screw', count: 2 }])]);
    const d = depth();
    const field = screen.getByLabelText('Screw');
    await user.clear(field);
    await user.type(field, '2{Enter}');
    expect(depth()).toBe(d);
  });

  it('a stranded type shows its id as the name and can be removed', async () => {
    const user = userEvent.setup();
    open([part('a', [{ type: 'h-gone', count: 2 }]), part('b')]);
    expect(screen.getByLabelText('h-gone')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Remove h-gone from the selected parts' }));
    expect(hw()).toEqual([[], []]);
  });

});

describe('SelectionHardware with assemblies (fu 1030: an assembly takes it on its OWN list)', () => {
  // assemblyDoc: root part r1; assembly i1 → d1 (b1, b2, nested i2 → d2).
  const openAsm = (ids: string[], over: (d: SloydDocument) => SloydDocument = (d) => d) => {
    useStore.getState().replaceDocument(over({ ...assemblyDoc(), hardwareTypes: TYPES }));
    act(() => ids.forEach((id, i) => useStore.getState().selectItem(id, i > 0)));
    render(<Properties onNewHardwareType={() => {}} />);
  };
  const defHw = (id: string) => useStore.getState().doc.definitions.find((d) => d.id === id)!.hardware;
  const withD1 = (hardware: HardwareUse[]) => (d: SloydDocument) =>
    ({ ...d, definitions: d.definitions.map((x) => (x.id === 'd1' ? { ...x, hardware } : x)) });
  const partHw = (id: string) => worldParts(useStore.getState().doc).find((b) => b.id === id)!.hardware;

  it("shows the section; Add puts 1 on the part and on the assembly's own list", async () => {
    const user = userEvent.setup();
    openAsm(['i1', 'r1']);
    expect(screen.getByRole('heading', { name: 'Hardware' })).toBeInTheDocument();
    const n = depth();
    await addType(user, 'Screw');
    expect(partHw('r1')).toEqual([{ type: 'h-screw', count: 1 }]);
    expect(defHw('d1')).toEqual([{ type: 'h-screw', count: 1 }]);
    expect(partHw('i1/b1')).toEqual([]);
    expect(partHw('i1/b2')).toEqual([]);
    expect(depth()).toBe(n + 1);
    expect(screen.getByLabelText('Screw')).toHaveValue('1');
  });

  it('with an assembly the caption counts items, and Remove names them', async () => {
    const user = userEvent.setup();
    openAsm(['i1', 'r1'], withD1([{ type: 'h-hinge', count: 2 }]));
    const field = screen.getByLabelText('Hinge');
    expect(field).toHaveValue('');
    expect(field).toHaveAttribute('placeholder', 'mixed');
    expect(screen.getByText('on 1 of 2 items')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Remove Hinge from the selected items' }));
    expect(defHw('d1')).toEqual([]);
  });

  it('two copies of one assembly agree: no caption, and the type is Already added', async () => {
    const user = userEvent.setup();
    openAsm(['i1', 'i9'], (d) => withD1([{ type: 'h-hinge', count: 2 }])({
      ...d, instances: [...d.instances, { ...d.instances[0]!, id: 'i9', name: 'Drawer (1)', position: [40, 0, 0] }] }));
    expect(screen.getByLabelText('Hinge')).toHaveValue('2');
    expect(screen.queryByText(/on \d of \d/)).toBeNull();
    await user.click(screen.getByRole('button', { name: '+ Add hardware' }));
    expect(screen.getByRole('button', { name: /^Hinge/ })).toBeDisabled();
  });
});

describe('SelectionHardware lists the hardware library (fu 405)', () => {
  it('a library pick adopts the type and gives the parts that lack it 1, in one undo entry; a clashing name is absent', async () => {
    const user = userEvent.setup();
    const boards = [part('a'), part('b')];
    useStore.getState().replaceDocument({ ...createDocument('T'), hardwareTypes: TYPES, boards });
    act(() => boards.forEach((b, i) => useStore.getState().selectItem(b.id, i > 0)));
    render(<Properties onNewHardwareType={() => {}} hardwareLibrary={[
      { id: 'hl-glide', name: 'Glide', packSize: 1, pricePerPack: null }, { id: 'hl-s', name: 'SCREW', packSize: 1, pricePerPack: null }]} />);
    await user.click(screen.getByRole('button', { name: '+ Add hardware' }));
    expect(screen.queryByRole('button', { name: /SCREW/ })).toBeNull();
    const n = depth();
    await user.click(screen.getByRole('button', { name: /Glide/ }));
    expect(hw()).toEqual([[{ type: 'hl-glide', count: 1 }], [{ type: 'hl-glide', count: 1 }]]);
    expect(useStore.getState().doc.hardwareTypes.map((t) => t.id)).toContain('hl-glide');
    expect(depth()).toBe(n + 1);
  });
});
