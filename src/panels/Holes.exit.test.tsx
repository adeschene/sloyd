import { afterEach, describe, expect, it } from 'vitest';
import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useStore } from '../store/store';
import { createBoard, createDocument } from '../document/document';
import type { Board, HoleRow } from '../document/document';
import { Properties } from './Properties';
import { defaultBoltAndNut } from '../document/holes';

// fu 572, far-side counterbore spec §6: the too-deep refusal of a headed through row, by its words.
const ROW: HoleRow = { id: 'h1', face: 'thickness', from: 'max', diameter: 11 / 32, depth: 'through', along: 'length', alongFrom: 'min', station: 5, count: 1, pitch: 0, acrossFrom: 'min', inset: 2, head: 'counterbore', headDiameter: 7 / 8, headDepth: 3 / 8 };
const open = (row: HoleRow, thickness: number) => {
  const b = createBoard({ id: 'side', name: 'Side', length: 30, width: 11.25, thickness, holes: [row] });
  useStore.getState().replaceDocument({ ...createDocument('T'), boards: [b] });
  useStore.getState().selectBoard(b.id);
  render(<Properties />);
};
const rows = () => (useStore.getState().doc.boards[0] as Board).holes;
const depthField = () => screen.getByLabelText('Head depth');
const type = async (user: ReturnType<typeof userEvent.setup>, v: string) => { await user.clear(depthField()); await user.type(depthField(), `${v}{Enter}`); };

afterEach(cleanup);

describe('the heads-meet refusal', () => {
  it('with a far-side counterbore: the counterbores would meet; nothing stored', async () => {
    const user = userEvent.setup();
    open({ ...ROW, exitHead: 'counterbore', exitHeadDiameter: 7 / 8, exitHeadDepth: 3 / 8 }, 1);
    const before = rows();
    await type(user, '5/8');   // 5/8 + 3/8 touches the 1" thickness
    expect(rows()).toBe(before);
    expect(screen.getByRole('alert').textContent).toBe('The counterbores would meet inside the thickness.');
  });
  it('without one: the counterbore would run through', async () => {
    const user = userEvent.setup();
    open(ROW, 1);
    const before = rows();
    await type(user, '1');
    expect(rows()).toBe(before);
    expect(screen.getByRole('alert').textContent).toBe('The counterbore would run through the thickness.');
  });
});

const EXIT = { exitHead: 'counterbore', exitHeadDiameter: 7 / 8, exitHeadDepth: 3 / 8 } as const;
const FAR = 'Counterbore the far side';

describe('the far-side checkbox and fields', () => {
  it('shown on a headed through row; ticking stores the default; unticking removes all three keys', async () => {
    const user = userEvent.setup();
    open(ROW, 1.5);
    await user.click(screen.getByLabelText(FAR));
    expect(rows()[0]).toMatchObject(EXIT);
    expect(screen.getByLabelText('Far diameter')).toBeInTheDocument();
    expect(screen.getByLabelText('Far depth')).toBeInTheDocument();
    await user.click(screen.getByLabelText(FAR));
    for (const k of ['exitHead', 'exitHeadDiameter', 'exitHeadDepth']) expect(rows()[0]).not.toHaveProperty(k);
    expect(screen.queryByLabelText('Far diameter')).toBeNull();
  });
  it('Far diameter and Far depth edit the stored values', async () => {
    const user = userEvent.setup();
    open({ ...ROW, ...EXIT }, 1.5);
    const dia = screen.getByLabelText('Far diameter');
    await user.clear(dia); await user.type(dia, '1{Enter}');
    const dep = screen.getByLabelText('Far depth');
    await user.clear(dep); await user.type(dep, '1/2{Enter}');
    expect(rows()[0]).toMatchObject({ exitHeadDiameter: 1, exitHeadDepth: 1 / 2 });
  });
  it('hidden on a blind row, a headless row, and where no default fits', () => {
    open({ ...ROW, depth: 1 }, 1.5);
    expect(screen.queryByLabelText(FAR)).toBeNull();
    cleanup();
    const { head: _h, headDiameter: _d, headDepth: _p, ...headless } = ROW;
    open(headless as HoleRow, 1.5);
    expect(screen.queryByLabelText(FAR)).toBeNull();
    cleanup();
    open({ ...ROW, headDepth: 15 / 16 }, 1);   // 1/16" left: no room
    expect(screen.queryByLabelText(FAR)).toBeNull();
  });
  it('an existing exit keeps its checkbox even where no default would fit', () => {
    open({ ...ROW, headDepth: 15 / 16, exitHead: 'counterbore', exitHeadDiameter: 7 / 8, exitHeadDepth: 1 / 32 }, 2);
    expect(screen.getByLabelText(FAR)).toBeChecked();
  });
  it('Through off and Head None are refused on an exit row, which stays as it was', async () => {
    const user = userEvent.setup();
    open({ ...ROW, ...EXIT }, 1.5);
    const before = rows();
    await user.selectOptions(screen.getByLabelText('Head'), '');
    expect(rows()).toBe(before);
    expect(screen.getByRole('alert').textContent).toBe('Remove the far-side counterbore before removing the head.');
    cleanup();
    open({ ...ROW, ...EXIT }, 1.5);
    const before2 = rows();
    await user.click(screen.getByLabelText('Through'));
    expect(rows()).toBe(before2);
    expect(screen.getByRole('alert').textContent).toBe('Remove the far-side counterbore before making the hole blind.');
  });
});

describe('the Bolt and nut preset', () => {
  it('listed on 1-1/2" stock, adds defaultBoltAndNut, with its detail', async () => {
    const user = userEvent.setup();
    const b = createBoard({ id: 'side', name: 'Side', length: 30, width: 11.25, thickness: 1.5 });
    useStore.getState().replaceDocument({ ...createDocument('T'), boards: [b] });
    useStore.getState().selectBoard('side');
    render(<Properties />);
    await user.click(screen.getByRole('button', { name: '+ Add hole' }));
    expect(screen.getByText('5/16" bolt, 7/8" counterbores both sides')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Bolt and nut' }));
    const { id: _id, ...row } = rows()[0];
    expect(row).toEqual(defaultBoltAndNut(b, false));
    const doc = useStore.getState().doc;
    expect(doc.hardwareTypes.map((t) => t.name)).toEqual(['5/16" × 1" hex bolts', '5/16" nuts', '5/16" washers']);
    const board = doc.boards[0] as Board;
    expect(board.hardware).toEqual(doc.hardwareTypes.map((t) => ({ type: t.id, count: 1, row: rows()[0].id })));
  });
  it('absent on exactly 7/8" stock (the heads touch)', async () => {
    const user = userEvent.setup();
    const b = createBoard({ id: 'side', name: 'Side', length: 30, width: 11.25, thickness: 7 / 8 });
    useStore.getState().replaceDocument({ ...createDocument('T'), boards: [b] });
    useStore.getState().selectBoard('side');
    render(<Properties />);
    await user.click(screen.getByRole('button', { name: '+ Add hole' }));
    expect(screen.queryByRole('button', { name: 'Bolt and nut' })).toBeNull();
  });
  it('absent on 3/4" stock', async () => {
    const user = userEvent.setup();
    const b = createBoard({ id: 'side', name: 'Side', length: 30, width: 11.25, thickness: 0.75 });
    useStore.getState().replaceDocument({ ...createDocument('T'), boards: [b] });
    useStore.getState().selectBoard('side');
    render(<Properties />);
    await user.click(screen.getByRole('button', { name: '+ Add hole' }));
    expect(screen.queryByRole('button', { name: 'Bolt and nut' })).toBeNull();
  });
});

describe('the Hinge cup after the Bolt and nut preset (fu 1090, fu 1015 (d))', () => {
  it('still defaults to New Hinge type, and one press creates and links a Hinge type', async () => {
    const user = userEvent.setup();
    const b = createBoard({ id: 'side', name: 'Side', length: 20, width: 15, thickness: 1.5 });
    useStore.getState().replaceDocument({ ...createDocument('T'), boards: [b] });
    useStore.getState().selectBoard('side');
    render(<Properties />);
    await user.click(screen.getByRole('button', { name: '+ Add hole' }));
    await user.click(screen.getByRole('button', { name: 'Bolt and nut' }));
    expect(useStore.getState().doc.hardwareTypes).toHaveLength(3);
    await user.click(screen.getByRole('button', { name: '+ Add hole' }));
    const choice = screen.getByLabelText('Hinge cup takes') as HTMLSelectElement;
    expect(choice.selectedOptions[0]!.textContent).toBe('New Hinge type');
    await user.click(screen.getByRole('button', { name: 'Hinge cup' }));
    const types = useStore.getState().doc.hardwareTypes;
    expect(types).toHaveLength(4);
    const hinge = types.find((t) => t.name === 'Hinge')!;
    expect((useStore.getState().doc.boards[0] as Board).hardware.some((h) => h.type === hinge.id)).toBe(true);
  });
});

describe('the presets take the library version (fu 1094)', () => {
  const LIB = [
    { id: 'lib-hinge', name: 'Hinge', packSize: 2, pricePerPack: 4.5 },
    { id: 'lib-nut', name: '5/16" nuts', packSize: 50, pricePerPack: 7 },
  ];
  const start = () => {
    const b = createBoard({ id: 'side', name: 'Side', length: 20, width: 15, thickness: 1.5 });
    useStore.getState().replaceDocument({ ...createDocument('T'), boards: [b] });
    useStore.getState().selectBoard('side');
    render(<Properties hardwareLibrary={LIB} />);
  };
  it('Bolt and nut adopts the library nut, priced', async () => {
    const user = userEvent.setup();
    start();
    await user.click(screen.getByRole('button', { name: '+ Add hole' }));
    await user.click(screen.getByRole('button', { name: 'Bolt and nut' }));
    expect(useStore.getState().doc.hardwareTypes[1]).toEqual(LIB[1]);
  });
  it('Hinge cup adopts the library Hinge, and the next cup defaults to linking it', async () => {
    const user = userEvent.setup();
    start();
    await user.click(screen.getByRole('button', { name: '+ Add hole' }));
    await user.click(screen.getByRole('button', { name: 'Hinge cup' }));
    expect(useStore.getState().doc.hardwareTypes).toEqual([LIB[0]]);
    expect((useStore.getState().doc.boards[0] as Board).hardware.map((h) => h.type)).toEqual(['lib-hinge']);
    // Move the cup aside so the preset fits again and its picker shows (the picker is the cup's, only while it fits).
    const { id, ...cup } = rows()[0];
    act(() => { useStore.getState().updateHoleRow('side', id, { ...cup, station: cup.station + 8 }); });
    const choice = screen.getByLabelText('Hinge cup takes') as HTMLSelectElement;
    expect(choice.value).toBe('lib-hinge');
  });
});

describe('the Hinge cup after Bolt and nut took a library version in another case (fu 1094 review)', () => {
  it('still defaults to New Hinge type', async () => {
    const user = userEvent.setup();
    const b = createBoard({ id: 'side', name: 'Side', length: 20, width: 15, thickness: 1.5 });
    useStore.getState().replaceDocument({ ...createDocument('T'), boards: [b] });
    useStore.getState().selectBoard('side');
    render(<Properties hardwareLibrary={[{ id: 'lib-b', name: '5/16" × 1" Hex Bolts', packSize: 1, pricePerPack: 0.4 }, { id: 'lib-n', name: '5/16" Nuts', packSize: 1, pricePerPack: 0.2 }]} />);
    await user.click(screen.getByRole('button', { name: '+ Add hole' }));
    await user.click(screen.getByRole('button', { name: 'Bolt and nut' }));
    expect(useStore.getState().doc.hardwareTypes.map((t) => t.name)).toEqual(['5/16" × 1" Hex Bolts', '5/16" Nuts', '5/16" washers']);
    await user.click(screen.getByRole('button', { name: '+ Add hole' }));
    const choice = screen.getByLabelText('Hinge cup takes') as HTMLSelectElement;
    expect(choice.selectedOptions[0]!.textContent).toBe('New Hinge type');
  });
});
