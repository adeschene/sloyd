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

  it('a selection with an assembly has no group Hardware section', () => {
    const doc = assemblyDoc();
    useStore.getState().replaceDocument({ ...doc, hardwareTypes: TYPES });
    act(() => { useStore.getState().selectItem(doc.instances[0]!.id, false); useStore.getState().selectItem(doc.boards[0]!.id, true); });
    render(<Properties onNewHardwareType={() => {}} />);
    expect(screen.queryByRole('heading', { name: 'Hardware' })).toBeNull();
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
