import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import { useStore } from '../store/store';
import { createBoard, createDocument } from '../document/document';
import type { Board, Definition, HardwareType, HardwareUse, HoleRow, Instance, SloydDocument } from '../document/document';
import { Properties } from './Properties';
import { holeLine } from '../document/holeText';
import { worldParts } from '../document/tree';
import { HARDWARE_LINK_POINTER } from '../document/hardware';

const TYPES: HardwareType[] = [
  { id: 'h1', name: 'Hinge', packSize: 1, pricePerPack: null },
  { id: 'h2', name: 'Pull', packSize: 1, pricePerPack: null },
];
const plain = (over: Partial<Board> = {}) => createBoard({ id: 'a', name: 'Door', length: 30, width: 12, thickness: 0.75, ...over });
const inst = (id: string, name: string): Instance => ({ id, name, definition: 'd1', position: [0, 0, 0], rotation: 0 });
const def = (hardware: HardwareUse[] = []): Definition => ({ id: 'd1', boards: [], instances: [], hardware });
const load = (over: Partial<SloydDocument>) => {
  useStore.getState().replaceDocument({ ...createDocument('T'), hardwareTypes: TYPES, ...over });
};
const open = (over: Partial<SloydDocument>, select: string | null = 'a', onNew = () => {}) => {
  load(over);
  if (select) useStore.getState().selectBoard(select);
  render(<Properties onNewHardwareType={onNew} />);
};
const hw = () => (useStore.getState().doc.boards[0] as Board).hardware;
const undoDepth = () => useStore.getState().past.length;
const add = async (user: ReturnType<typeof userEvent.setup>, name: string) => {
  await user.click(screen.getByRole('button', { name: '+ Add hardware' }));
  await user.click(screen.getByRole('button', { name }));
};

afterEach(() => { vi.restoreAllMocks(); act(() => useStore.getState().setExplode(0)); });

describe('the Hardware section (hardware spec §5.1)', () => {
  it('a refused or no-op add leaves no pending focus to steal later', async () => {
    const user = userEvent.setup();
    open({ boards: [plain()] });
    const real = useStore.getState().setHardware;
    act(() => useStore.setState({ setHardware: () => {} }));
    await add(user, 'Hinge');
    act(() => useStore.setState({ setHardware: real }));
    act(() => useStore.getState().setHardware({ kind: 'part', id: 'a' }, 'h1', 2));
    expect(screen.getByLabelText('Hinge')).not.toHaveFocus();
  });

  it('an empty holder shows only + Add hardware ▾; choosing Hinge writes count 1 and focuses the count', async () => {
    const user = userEvent.setup();
    open({ boards: [plain()] });
    expect(screen.getByRole('heading', { name: 'Hardware' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Remove' })).toBeNull();
    await add(user, 'Hinge');
    expect(hw()).toEqual([{ type: 'h1', count: 1 }]);
    const field = screen.getByLabelText('Hinge');
    expect(field).toHaveFocus();
    expect(field).toHaveValue('1');
  });

  it.each(['0', '2.5', '-1', '1000', '1e3', ''])('count refusal %j: the field errors, keeps focus, the doc is untouched', async (typed) => {
    const user = userEvent.setup();
    open({ boards: [plain({ hardware: [{ type: 'h1', count: 3 }] })] });
    const before = useStore.getState().doc;
    const field = screen.getByLabelText('Hinge');
    await user.clear(field);
    if (typed) await user.type(field, typed);
    await user.keyboard('{Enter}');
    expect(field).toHaveAttribute('aria-invalid', 'true');
    expect(field).toHaveFocus();
    expect(useStore.getState().doc).toBe(before);
  });

  it('a non-numeric entry says the hardware words', async () => {
    const user = userEvent.setup();
    open({ boards: [plain({ hardware: [{ type: 'h1', count: 3 }] })] });
    const field = screen.getByLabelText('Hinge');
    await user.clear(field);
    await user.type(field, '2.5{Enter}');
    expect(screen.getByText('Enter a whole number, 1 to 999')).toBeInTheDocument();
  });

  it('a valid count commits as one undo entry', async () => {
    const user = userEvent.setup();
    open({ boards: [plain({ hardware: [{ type: 'h1', count: 3 }] })] });
    const n = undoDepth();
    const field = screen.getByLabelText('Hinge');
    await user.clear(field);
    await user.type(field, '999{Enter}');
    expect(hw()).toEqual([{ type: 'h1', count: 999 }]);
    expect(undoDepth()).toBe(n + 1);
  });

  it('Remove deletes the entry as one undo entry', async () => {
    const user = userEvent.setup();
    open({ boards: [plain({ hardware: [{ type: 'h1', count: 3 }] })] });
    const n = undoDepth();
    await user.click(screen.getByRole('button', { name: 'Remove' }));
    expect(hw()).toEqual([]);
    expect(undoDepth()).toBe(n + 1);
    expect(screen.queryByLabelText('Hinge')).toBeNull();
  });

  it('a type already on the holder is greyed Already added and not clickable', async () => {
    const user = userEvent.setup();
    open({ boards: [plain({ hardware: [{ type: 'h1', count: 3 }] })] });
    const before = useStore.getState().doc;
    await user.click(screen.getByRole('button', { name: '+ Add hardware' }));
    const item = screen.getByRole('button', { name: /^Hinge/ });
    expect(item).toBeDisabled();
    expect(item).toHaveTextContent('Already added');
    await user.click(item);
    expect(useStore.getState().doc).toBe(before);
    expect(screen.getByRole('button', { name: 'Pull' })).toBeEnabled();
  });

  it('New hardware type… calls onNewHardwareType', async () => {
    const user = userEvent.setup();
    const onNew = vi.fn();
    open({ boards: [plain()] }, 'a', onNew);
    await user.click(screen.getByRole('button', { name: '+ Add hardware' }));
    await user.click(screen.getByRole('button', { name: 'New hardware type…' }));
    expect(onNew).toHaveBeenCalledTimes(1);
  });

  it('an assembly placed twice with [{h1, 3}] reads Counted once per copy (2): 6 Hinge in all.', () => {
    open({ instances: [inst('i1', 'Cab'), { ...inst('i2', 'Cab 2') }], definitions: [def([{ type: 'h1', count: 3 }])] }, 'i1');
    expect(screen.getByRole('heading', { name: 'Hardware' })).toBeInTheDocument();
    expect(screen.getByText('Counted once per copy (2): 6 Hinge in all.')).toBeInTheDocument();
  });

  it('two types are totalled per type, never summed together (fu 412, the user\'s ruling)', () => {
    const three = [inst('i1', 'Drawer'), inst('i2', 'Drawer 2'), inst('i3', 'Drawer 3')];
    open({ instances: three, definitions: [def([{ type: 'h2', count: 1 }, { type: 'h1', count: 2 }])] }, 'i1');
    expect(screen.getByText('Counted once per copy (3): 3 Pull, 6 Hinge in all.')).toBeInTheDocument();
  });

  it('a part placed once shows no per-copy note', () => {
    open({ boards: [plain({ hardware: [{ type: 'h1', count: 3 }] })] });
    expect(screen.queryByText(/Counted once per copy/)).toBeNull();
  });

  it('the empty state at the root edits the project under Project hardware', async () => {
    const user = userEvent.setup();
    open({ boards: [plain()] }, null);
    expect(screen.getByText('Select a part to edit it.')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Project hardware' })).toBeInTheDocument();
    await add(user, 'Pull');
    expect(useStore.getState().doc.hardware).toEqual([{ type: 'h2', count: 1 }]);
  });

  it('with an assembly open the empty state edits its definition under <name> hardware', async () => {
    const user = userEvent.setup();
    load({ instances: [inst('i1', 'Cab')], definitions: [def()] });
    act(() => useStore.getState().openAssembly('i1'));
    render(<Properties onNewHardwareType={() => {}} />);
    expect(screen.getByRole('heading', { name: 'Cab hardware' })).toBeInTheDocument();
    await add(user, 'Hinge');
    const s = useStore.getState().doc;
    expect(s.definitions[0]!.hardware).toEqual([{ type: 'h1', count: 1 }]);
    expect(s.hardware).toEqual([]);
  });

  it('exploded disables the section inside the edit lock', () => {
    open({ boards: [plain({ hardware: [{ type: 'h1', count: 3 }] })] });
    act(() => useStore.getState().setExplode(1));
    const lock = screen.getByRole('heading', { name: 'Hardware' }).closest('fieldset.edit-lock')!;
    expect(lock).toBeDisabled();
    for (const b of within(lock as HTMLElement).getAllByRole('button')) expect(b).toBeDisabled();
    expect(screen.getByLabelText('Hinge')).toBeDisabled();
  });
});

describe('the Hardware section on a shaped part (inv 43)', () => {
  it('renders for a linked part and a count edit lands on the Shape', async () => {
    const user = userEvent.setup();
    load({ boards: [plain({ id: 'a', name: 'A', hardware: [{ type: 'h1', count: 2 }] }), plain({ id: 'b', name: 'B', hardware: [{ type: 'h1', count: 2 }] })] });
    act(() => { useStore.getState().linkBoards(['a', 'b']); useStore.getState().selectBoard('a'); });
    expect(useStore.getState().doc.shapes).toHaveLength(1);
    render(<Properties onNewHardwareType={() => {}} />);
    const field = screen.getByLabelText('Hinge');
    expect(field).toHaveValue('2');
    await user.clear(field);
    await user.type(field, '7{Enter}');
    expect(useStore.getState().doc.shapes[0]!.hardware).toEqual([{ type: 'h1', count: 7 }]);
  });
});

describe('link lines (hardware-from-holes spec §4.3)', () => {
  // Code review R15 (fixture inventory): this row once had `across: 3` (a field HoleRow lacks) and no `from` or `inset`, cast
  // `as never`, so the line's "(row: …)" text was built from a row the loader drops. Typed now; the row text is asserted.
  const row: HoleRow = { id: 'r1', face: 'thickness', from: 'min', along: 'length', acrossFrom: 'min', alongFrom: 'min', inset: 3, station: 2, count: 4, pitch: 2, diameter: 0.25, depth: 'through' };
  const linked = () => plain({ holes: [row], hardware: [{ type: 'h2', count: 2, row: 'r1' }, { type: 'h1', count: 1 }] });
  it('a link is a read-only line with no count field; typed entries stay editable', () => {
    open({ boards: [linked()] });
    expect(screen.getByLabelText('Hinge')).toBeInTheDocument();
    expect(screen.queryByLabelText('Pull')).toBeNull();
    expect(screen.getByText(/^Pull — 2 per hole × 4 holes = 8 \(row: /)).toBeInTheDocument();
    const part = useStore.getState().doc.boards[0] as Board;
    expect(screen.getByText(`Pull — 2 per hole × 4 holes = 8 (row: ${holeLine(part, part.holes[0]!, useStore.getState().doc.units)})`)).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Remove' })).toHaveLength(1);
    // fu 668: where the link is changed.
    expect(screen.getByText(HARDWARE_LINK_POINTER)).toBeInTheDocument();
  });
  it('fu 668: no link, no pointer', () => {
    open({ boards: [linked()].map((b) => ({ ...b, hardware: (b.hardware ?? []).filter((u: HardwareUse) => u.row === undefined) })) });
    expect(screen.queryByText(/per hole/)).toBeNull();
    expect(screen.queryByText(HARDWARE_LINK_POINTER)).toBeNull();
  });
  it('a type with only a link is still offered in Add hardware', async () => {
    const user = userEvent.setup();
    open({ boards: [linked()] });
    await add(user, 'Pull');
    expect(hw()).toContainEqual({ type: 'h2', count: 1 });
  });
  it('an assembly shows no link lines', () => {
    open({ boards: [], definitions: [def()], instances: [inst('i1', 'Cabinet')] }, null);
    expect(screen.queryByText(/per hole/)).toBeNull();
  });
});

describe('the per-copy note counts links too (final review I2, M1)', () => {
  const row = { id: 'r1', face: 'thickness', from: 'min', along: 'length', acrossFrom: 'min', alongFrom: 'min', inset: 3, station: 2, count: 4, pitch: 2, diameter: 0.25, depth: 'through' };
  const twice = (hardware: HardwareUse[]): Partial<SloydDocument> => ({
    instances: [inst('i1', 'Cab'), inst('i2', 'Cab 2')],
    definitions: [{ ...def(), boards: [plain({ holes: [row as never], hardware })] }],
  });
  const openIn = (over: Partial<SloydDocument>) => {
    load(over);
    act(() => { useStore.getState().openAssembly('i1'); useStore.getState().selectBoard('i1/a'); });
    render(<Properties onNewHardwareType={() => {}} />);
  };
  it('a typed Pull 2 and 2 per hole on a row of 4, placed twice: 20 Pull in all', () => {
    openIn(twice([{ type: 'h2', count: 2 }, { type: 'h2', count: 2, row: 'r1' }]));
    expect(screen.getByText('Counted once per copy (2): 20 Pull in all.')).toBeInTheDocument();
  });
  it('a link-only part placed twice shows the note', () => {
    openIn(twice([{ type: 'h2', count: 2, row: 'r1' }]));
    expect(screen.getByText('Counted once per copy (2): 16 Pull in all.')).toBeInTheDocument();
  });
  it('a typed-only part placed twice reads exactly as before', () => {
    openIn(twice([{ type: 'h1', count: 3 }, { type: 'h2', count: 1 }]));
    expect(screen.getByText('Counted once per copy (2): 6 Hinge, 2 Pull in all.')).toBeInTheDocument();
  });
  it('on a MIRRORED instance the link line describes the row as the Holes panel does (the world part)', () => {
    const over: Partial<SloydDocument> = { instances: [{ ...inst('i1', 'Cab'), mirrored: true }],
      definitions: [{ ...def(), boards: [plain({ holes: [row as never], hardware: [{ type: 'h2', count: 2, row: 'r1' }] })] }] };
    load(over);
    const doc = useStore.getState().doc;
    const world = worldParts(doc).find((b) => b.id === 'i1/a')!;
    const stored = doc.definitions[0]!.boards[0] as Board;
    const worldText = holeLine(world, world.holes[0]!, doc.units);
    expect(worldText).not.toBe(holeLine(stored, stored.holes[0]!, doc.units));   // the frames read differently
    openIn(over);
    expect(screen.getByText(`Pull — 2 per hole × 4 holes = 8 (row: ${worldText})`)).toBeInTheDocument();
  });
});

describe('the Hardware menu lists the hardware library (fu 405)', () => {
  const GLIDE: HardwareType = { id: 'hl-glide', name: 'Glide', packSize: 4, pricePerPack: 2 };
  const openLib = (lib: HardwareType[]) => {
    load({ boards: [plain()] });
    useStore.getState().selectBoard('a');
    render(<Properties onNewHardwareType={() => {}} hardwareLibrary={lib} />);
  };
  it('project types, then the library type with its detail, then New hardware type…; a pick adopts and uses in one undo entry, focusing the count', async () => {
    const user = userEvent.setup();
    openLib([GLIDE]);
    await user.click(screen.getByRole('button', { name: '+ Add hardware' }));
    const names = screen.getAllByRole('button').map((b) => b.textContent ?? '').filter((x) => /Hinge|Pull|Glide|New hardware/.test(x));
    expect(names.map((x) => x.replace(/From your library/, '').replace(/Already added/, '').trim())).toEqual(['Hinge', 'Pull', 'Glide', 'New hardware type…']);
    expect(screen.getByRole('button', { name: /Glide/ })).toHaveTextContent('From your library');
    const n = undoDepth();
    await user.click(screen.getByRole('button', { name: /Glide/ }));
    expect(useStore.getState().doc.hardwareTypes.map((t) => t.id)).toContain('hl-glide');
    expect(hw()).toEqual([{ type: 'hl-glide', count: 1 }]);
    expect(undoDepth()).toBe(n + 1);
    expect(screen.getByLabelText('Glide')).toHaveFocus();
    act(() => useStore.getState().undo());
    expect(useStore.getState().doc.hardwareTypes.map((t) => t.id)).toEqual(['h1', 'h2']);
    expect(hw()).toEqual([]);
  });
  it('a library type whose name a project type holds is not offered', async () => {
    const user = userEvent.setup();
    openLib([{ ...GLIDE, id: 'hl-x', name: 'hinge' }]);
    await user.click(screen.getByRole('button', { name: '+ Add hardware' }));
    expect(screen.queryByText('From your library')).toBeNull();
  });
});
