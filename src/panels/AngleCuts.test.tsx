import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useStore } from '../store/store';
import { chamferCut, createBoard, createDocument, miterRatio, taperCut } from '../document/document';
import type { AngleCut, Board } from '../document/document';
import { Properties } from './Properties';
import { AngleCuts } from './AngleCuts';
import { IMPERIAL, formatLength } from '../units/length';
import { squareStoolDocument } from '../document/stoolFixture';
import { worldParts } from '../document/tree';
import { withDovetails } from '../document/dovetailModel';
import { dovetailMoveClear } from '../document/dovetailText';

const leg = (over: Partial<Board> = {}) => createBoard({ id: 'leg', name: 'Leg', length: 28, width: 2, thickness: 2, ...over });
const open = (b: Board) => {
  useStore.getState().replaceDocument({ ...createDocument('T'), boards: [b] });
  useStore.getState().selectBoard('leg');
  render(<Properties />);
};
const addMenu = async (user: ReturnType<typeof userEvent.setup>, item: string) => {
  await user.click(screen.getByRole('button', { name: '+ Add' }));
  await user.click(screen.getByRole('button', { name: item }));
};
const cuts = () => (useStore.getState().doc.boards[0] as Board).angleCuts;

describe('the Angles section', () => {
  it('Taper four faces adds four rows in one undo entry; Taper two faces adds two (fu 278)', async () => {
    const user = userEvent.setup();
    open(leg());
    const before = useStore.getState().past.length;
    await addMenu(user, 'Taper four faces');
    expect(cuts().map((c) => `${c.face}|${c.from}`)).toEqual(['width|min', 'width|max', 'thickness|min', 'thickness|max']);
    expect(useStore.getState().past.length).toBe(before + 1);
    expect(screen.getAllByLabelText('Starts')).toHaveLength(4);
    act(() => useStore.getState().undo());
    expect(cuts()).toEqual([]);
    await addMenu(user, 'Taper two faces');
    expect(cuts().map((c) => `${c.face}|${c.from}`)).toEqual(['width|min', 'thickness|min']);
  });
  it('adds a taper and edits it in shop numbers', async () => {
    const user = userEvent.setup();
    open(leg());
    await addMenu(user, 'Taper');
    expect(screen.getByText(/^Taper 1\/2" off the width face \(min side\)/)).toBeInTheDocument();
    const start = screen.getByLabelText('Starts');
    await user.clear(start); await user.type(start, '20{Enter}');
    expect(cuts()[0]!.points).toEqual([[0, 0.5], [20, 0]]);
  });
  it('refuses a removal larger than the face, and keeps the stored value', async () => {
    const user = userEvent.setup();
    open(leg());
    await addMenu(user, 'Taper');
    const amount = screen.getByLabelText('Removes at that end');
    await user.clear(amount); await user.type(amount, '3{Enter}');
    expect(cuts()[0]!.points[0]![1]).toBe(0.5);
  });
  it('notes a taper that removes nothing at this size', () => {
    const c: AngleCut = { id: 'a1', kind: 'taper', face: 'width', from: 'min', along: 'length', alongFrom: 'min', points: [[0, 0], [5, -1]] };
    open(leg({ angleCuts: [c] }));
    expect(screen.getByText('This taper removes nothing at this size.')).toBeInTheDocument();
  });
  it('shows a hand-edited miter as its line with a remove button and no controls', () => {
    const c: AngleCut = { id: 'a1', kind: 'miter', face: 'length', from: 'min', along: 'width', alongFrom: 'min', points: [[0, 0], [2, 2]] };
    open(leg({ angleCuts: [c] }));
    expect(screen.getByText(/^Miter 45\.0°/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Remove angle cut/ })).toBeInTheDocument();
    expect(screen.queryByLabelText('Starts')).toBeNull();
  });
  it('a hand-edited OFFSET miter shows its line and Remove, no controls that would rewrite it (fu 297)', () => {
    const c: AngleCut = { id: 'a1', kind: 'miter', face: 'length', from: 'min', along: 'width', alongFrom: 'min', points: [[0, 0.5], [2, 2.5]] };
    open(leg({ angleCuts: [c] }));
    expect(screen.getByRole('button', { name: /Remove angle cut/ })).toBeInTheDocument();
    expect(screen.queryByLabelText('Long point')).toBeNull();
    expect(screen.queryByLabelText('Angle')).toBeNull();
  });
  it('a COMPOUND miter on a leaning part shows its bench line and Remove only: its planner cut it to its neighbours', () => {
    const c: AngleCut = { id: 'a1', kind: 'miter', face: 'length', from: 'max', along: 'width', alongFrom: 'min', points: [[0, 0], [2, 0.5]], across: { rise: 0.25, from: 'min' } };
    open(leg({ posture: 'upright', lean: { x: 0.1, z: 0, face: 'width' }, angleCuts: [c] }));
    expect(screen.getByText('Compound miter at the length max end: 14.0° across the width, 14.0° across the thickness, long corner at the width min side and the thickness min side (saw: miter 14.0°, blade tilt 13.6°)')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Remove angle cut \(Compound miter/ })).toBeInTheDocument();
    for (const label of ['End', 'Across', 'Long point', 'Angle']) expect(screen.queryByLabelText(label), label).toBeNull();
  });
  it('Clear lean on a levelled square-set leg keeps its compound ends; each row is then edited as any compound miter (fu 470)', async () => {
    const user = userEvent.setup();
    useStore.getState().replaceDocument(squareStoolDocument());
    const fr = () => worldParts(useStore.getState().doc).find((b) => b.name === 'Front right')!;
    const before = fr().angleCuts;
    expect(before.every((c) => c.across)).toBe(true);
    useStore.getState().selectBoard(fr().id);
    render(<Properties />);
    await user.click(screen.getByRole('button', { name: 'Clear lean' }));
    expect(fr().lean).toBeUndefined();
    expect(fr().angleCuts).toEqual(before);
    expect(screen.getByText('Compound miter at the length min end: 12.0° across the width, 8.0° across the thickness, long corner at the width max side and the thickness max side (saw: miter 12.0°, blade tilt 7.8°)')).toBeInTheDocument();
    expect(screen.getByText('Compound miter at the length max end: 12.0° across the width, 8.0° across the thickness, long corner at the width min side and the thickness min side (saw: miter 12.0°, blade tilt 7.8°)')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /^Remove angle cut \(Compound miter/ })).toHaveLength(2);
    for (const label of ['End', 'Across', 'Long point', 'Angle', 'Long side of the tilt']) expect(screen.getAllByLabelText(label), label).toHaveLength(2);
    expect(screen.getAllByText('The long corner stands 1/16" in from the end.')).toHaveLength(2); // Level the ends rounds the length up
  });
  it('a taper past its thinned face may move to a face it overruns by less, never by more (fu 296)', async () => {
    const user = userEvent.setup();
    open(leg());
    act(() => useStore.getState().addAngleCuts('leg', [taperCut({ face: 'width', from: 'min', end: 'min', start: 21, amount: 0.5 })]));
    act(() => useStore.getState().updateBoard('leg', { width: 0.4, thickness: 0.45 }));   // 0.1 over the width
    expect(screen.getByText('This taper removes more than the width at this size.')).toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText('Face'), 'Thickness face — min side');   // 0.05 over: less
    expect(cuts()[0]).toMatchObject({ face: 'thickness' });
    act(() => useStore.getState().updateBoard('leg', { width: 0.3 }));                     // the width: 0.2 over
    await user.selectOptions(screen.getByLabelText('Face'), 'Width face — min side');
    expect(cuts()[0]).toMatchObject({ face: 'thickness' });
    expect(screen.getByRole('alert')).toHaveTextContent('Removes more than the width — reduce the removal first.');
  });
  it('refuses a face change that would remove more than the new face', async () => {
    const user = userEvent.setup();
    open(leg({ width: 4, thickness: 1 }));
    act(() => useStore.getState().addAngleCuts('leg', [taperCut({ face: 'width', from: 'min', end: 'min', start: 21, amount: 1.5 })]));
    await user.selectOptions(screen.getByLabelText('Face'), 'Thickness face — min side');
    expect(cuts()[0]).toMatchObject({ face: 'width', from: 'min' });
    expect(cuts()[0]!.points[0]![1]).toBe(1.5);
    expect(screen.getByRole('alert')).toHaveTextContent('Removes more than the thickness — reduce the removal first.');
  });
  it('keeps one hook order when a row\'s cut changes kind in place (taper → miter → taper)', () => {
    const taper: AngleCut = { id: 'a1', kind: 'taper', face: 'width', from: 'min', along: 'length', alongFrom: 'min', points: [[0, 0.5], [20, 0]] };
    const miter: AngleCut = { id: 'a1', kind: 'miter', face: 'length', from: 'min', along: 'width', alongFrom: 'min', points: [[0, 0], [2, 2]] };
    const { rerender } = render(<AngleCuts board={leg({ angleCuts: [taper] })} />);
    expect(screen.getByLabelText('Starts')).toBeInTheDocument();
    rerender(<AngleCuts board={leg({ angleCuts: [miter] })} />);
    expect(screen.getByText(/^Miter 45\.0°/)).toBeInTheDocument();
    rerender(<AngleCuts board={leg({ angleCuts: [taper] })} />);
    expect(screen.getByLabelText('Starts')).toBeInTheDocument();
  });
});

describe('miters in the Angles section (spec §7, chunk 2)', () => {
  const rail = (over: Partial<Board> = {}) => leg({ length: 24, width: 2.5, thickness: 0.75, ...over });
  it('adds a miter from + Add ▾', async () => {
    const user = userEvent.setup();
    open(rail());
    await addMenu(user, 'Miter');
    expect(screen.getByText('Miter 45.0° across the width at the length max end, long point on the width min side')).toBeInTheDocument();
  });
  it('adds a miter at both ends as one undo entry (Review Focus 3)', async () => {
    const user = userEvent.setup();
    open(rail());
    const before = useStore.getState().past.length;
    await addMenu(user, 'Miter both ends');
    expect(cuts()).toHaveLength(2);
    expect(useStore.getState().past.length).toBe(before + 1);
    act(() => useStore.getState().undo());
    expect(cuts()).toHaveLength(0);
  });
  it('still adds a taper from the menu', async () => {
    const user = userEvent.setup();
    open(rail());
    await addMenu(user, 'Taper');
    expect(screen.getByText(/^Taper /)).toBeInTheDocument();
  });
  it('edits the angle exactly: 22.5 stores run × tan, 45 stores run', async () => {
    const user = userEvent.setup();
    open(rail());
    await addMenu(user, 'Miter');
    const angle = screen.getByLabelText('Angle');
    await user.clear(angle); await user.type(angle, '22.5{Enter}');
    expect(cuts()[0]!.points[1]).toEqual([2.5, 2.5 * Math.tan(Math.PI / 8)]);
    await user.clear(angle); await user.type(angle, '45{Enter}');
    expect(cuts()[0]!.points[1]).toEqual([2.5, 2.5]);
  });
  it('changing only the long-point side keeps depth === run (Review Focus 1)', async () => {
    const user = userEvent.setup();
    open(rail());
    await addMenu(user, 'Miter');
    await user.selectOptions(screen.getByLabelText('Long point'), 'max');
    expect(cuts()[0]).toMatchObject({ alongFrom: 'max', points: [[0, 0], [2.5, 2.5]] });
  });
  it('a rail shortened past its miter: noted, and edits that go no deeper are taken (fu 296)', async () => {
    const user = userEvent.setup();
    open(rail());
    await addMenu(user, 'Miter');
    act(() => useStore.getState().updateBoard('leg', { length: 2 }));   // 45° across 2-1/2" now passes the 2" length
    expect(screen.getByText('This miter removes more than the length at this size.')).toBeInTheDocument();
    // Long point changes no depth: taken (was refused, the angle unreduced).
    await user.selectOptions(screen.getByLabelText('Long point'), 'max');
    expect(cuts()[0]).toMatchObject({ alongFrom: 'max' });
    expect(screen.queryByRole('alert')).toBeNull();
    // Across the thickness, 3/4" deep: it fits again, and the note goes.
    await user.selectOptions(screen.getByLabelText('Across'), 'thickness');
    expect(cuts()[0]).toMatchObject({ along: 'thickness' });
    expect(screen.queryByText(/at this size/)).toBeNull();
    // Back across the width would pass the length again from a cut that fits: refused, as before.
    await user.selectOptions(screen.getByLabelText('Across'), 'width');
    expect(cuts()[0]).toMatchObject({ along: 'thickness' });
    expect(screen.getByRole('alert')).toHaveTextContent('Removes more than the length — reduce the angle first.');
  });
  it('a bevel whose part was made too thin for it: noted, and a long-point edit is taken (fu 296)', async () => {
    const user = userEvent.setup();
    open(rail());
    await addMenu(user, 'Bevel');
    const stored = cuts()[0]!;
    act(() => useStore.getState().updateBoard('leg', { width: 0.1 }));
    expect(screen.getByText(/^This bevel removes more than the width at this size\.$/)).toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText('Long point'), 'max');
    expect(cuts()[0]).not.toEqual(stored);
    expect(screen.queryByRole('alert')).toBeNull();
  });
  it('refuses switching across to a side whose depth would pass the length (Review Focus 2)', async () => {
    const user = userEvent.setup();
    open(rail({ length: 2 }));
    act(() => useStore.getState().addAngleCuts('leg', [{ kind: 'miter', face: 'length', from: 'max', along: 'thickness', alongFrom: 'min', points: [[0, 0], [0.75, 0.75]] }]));
    const stored = cuts()[0]!;
    await user.selectOptions(screen.getByLabelText('Across'), 'width');
    expect(cuts()[0]).toEqual(stored);
    expect(screen.getByRole('alert')).toHaveTextContent('Removes more than the length — reduce the angle first.');
  });
  it('states a max the field accepts: 85 on a 24 x 2-1/2 rail reads 84.0 and 84.0 commits (fu 293)', async () => {
    const user = userEvent.setup();
    open(rail());
    await addMenu(user, 'Miter');
    const angle = screen.getByLabelText('Angle');
    await user.clear(angle); await user.type(angle, '85{Enter}');
    expect(screen.getByRole('alert')).toHaveTextContent('Must be at most 84.0°');
    await user.clear(angle); await user.type(angle, '84.0{Enter}');
    expect(screen.queryByRole('alert')).toBeNull();
    expect(cuts()[0]!.points[1]![1]).toBeCloseTo(2.5 * Math.tan(84 * Math.PI / 180), 9);
  });
  it('withholds the miter presets on a part wider than long; a rail has all three (fu 296)', async () => {
    const user = userEvent.setup();
    open(leg({ length: 2, width: 3, thickness: 0.75 }));
    await user.click(screen.getByRole('button', { name: '+ Add' }));
    expect(screen.getByRole('button', { name: 'Taper' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Miter' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Miter both ends' })).toBeNull();
  });
  it('offers Taper, Miter and Miter both ends on a 24 x 2-1/2 rail', async () => {
    const user = userEvent.setup();
    open(rail());
    await user.click(screen.getByRole('button', { name: '+ Add' }));
    for (const n of ['Taper', 'Miter', 'Miter both ends']) expect(screen.getByRole('button', { name: n })).toBeInTheDocument();
  });
});

describe('bevels and chamfers in the Angles section (chunk 3)', () => {
  const plank = (over: Partial<Board> = {}) => leg({ length: 20, width: 3, thickness: 0.75, ...over });
  it('adds a bevel and a chamfer from + Add ▾', async () => {
    const user = userEvent.setup();
    open(plank());
    await addMenu(user, 'Bevel');
    expect(screen.getByText(/^Bevel 15\.0° off the width face \(max side\)/)).toBeInTheDocument();
    await addMenu(user, 'Chamfer');
    expect(screen.getByText(/^Chamfer 1\/8" on the edge between/)).toBeInTheDocument();
  });
  it('edits a bevel angle exactly (45 → depth === run)', async () => {
    const user = userEvent.setup();
    open(plank());
    await addMenu(user, 'Bevel');
    const angle = screen.getByLabelText('Angle');
    await user.clear(angle); await user.type(angle, '45{Enter}');
    expect(cuts()[0]!.points[1]).toEqual([0.75, 0.75]);
  });
  it('refuses moving a steep bevel to a face too thin for it (Review Focus 4)', async () => {
    const user = userEvent.setup();
    open(plank({ width: 0.5, thickness: 3 }));
    act(() => useStore.getState().addAngleCuts('leg', [{ kind: 'bevel', face: 'thickness', from: 'min', along: 'width', alongFrom: 'min', points: [[0, 0], [0.5, 0.5 * Math.tan(Math.PI / 6)]] }]));
    const stored = cuts()[0]!;
    await user.selectOptions(screen.getByLabelText('Face'), 'Width face — max side');
    expect(cuts()[0]).toEqual(stored);
    expect(screen.getByRole('alert')).toHaveTextContent('Removes more than the width — reduce the angle first.');
  });
  const chamferOn = (b: Board, e: { face: 'length' | 'width' | 'thickness'; from: 'min' | 'max'; along: 'length' | 'width' | 'thickness'; alongFrom: 'min' | 'max' }, leg: number) => {
    open(b);
    act(() => useStore.getState().addAngleCuts('leg', [chamferCut({ ...e, legFace: leg, legAlong: leg }, b)]));
  };
  it('edits a chamfer edge and each leg; refuses a leg past its face (Review Focus 3)', async () => {
    const user = userEvent.setup();
    open(plank());
    await addMenu(user, 'Chamfer');
    await user.selectOptions(screen.getByLabelText('Edge'), 'Width min side · thickness max side');
    expect(cuts()[0]).toMatchObject({ face: 'width', from: 'min', along: 'thickness', alongFrom: 'max' });
    const wide = screen.getByLabelText('Into the width');
    await user.clear(wide); await user.type(wide, '1-1/2{Enter}');
    expect(cuts()[0]!.points).toEqual([[0, 1.5], [0.125, 0]]);              // only its own leg
    const deep = screen.getByLabelText('Into the thickness');
    await user.clear(deep); await user.type(deep, '1/2{Enter}');
    expect(cuts()[0]!.points).toEqual([[0, 1.5], [0.5, 0]]);
    await user.clear(deep); await user.type(deep, '1{Enter}');
    expect(screen.getByRole('alert')).toHaveTextContent('Must be at most 3/4"');
    expect(cuts()[0]!.points).toEqual([[0, 1.5], [0.5, 0]]);
  });
  it('an unequal chamfer shows both legs — no mixed field (fu 298)', () => {
    const b = plank();
    open({ ...b, angleCuts: [{ id: 'c1', ...chamferCut({ face: 'width', from: 'max', along: 'thickness', alongFrom: 'max', legFace: 1.5, legAlong: 0.5 }, b) }] });
    expect(screen.getByLabelText('Into the width')).toHaveValue(formatLength(1.5, IMPERIAL));
    expect(screen.getByLabelText('Into the thickness')).toHaveValue(formatLength(0.5, IMPERIAL));
  });
  it('a leg a resize pushed past its part may be reduced, never deepened, and the other leg is untouched (fu 296)', async () => {
    const user = userEvent.setup();
    chamferOn(plank({ width: 3, thickness: 0.75 }), { face: 'width', from: 'max', along: 'thickness', alongFrom: 'max' }, 0.5);
    act(() => useStore.getState().updateBoard('leg', { thickness: 0.4 }));     // the thickness leg: 0.1 over
    const deep = screen.getByLabelText('Into the thickness');
    await user.clear(deep); await user.type(deep, '0.45{Enter}');           // still over, but less: allowed
    expect(cuts()[0]!.points).toEqual([[0, 0.5], [0.45, 0]]);
    await user.clear(deep); await user.type(deep, '0.6{Enter}');            // deeper than stored: refused
    expect(screen.getByRole('alert')).toHaveTextContent('Must be at most');
    expect(cuts()[0]!.points).toEqual([[0, 0.5], [0.45, 0]]);
  });
  it('a chamfer bigger than its thinned edge: noted, and may move to an edge it overruns no further (fu 296)', async () => {
    const user = userEvent.setup();
    chamferOn(plank({ width: 3, thickness: 0.75 }), { face: 'width', from: 'max', along: 'thickness', alongFrom: 'max' }, 0.5);
    act(() => useStore.getState().updateBoard('leg', { thickness: 0.4 }));   // the thickness leg: 0.1 over
    expect(screen.getByText('This chamfer is bigger than its edge at this size.')).toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText('Edge'), 'Width min side · thickness max side');   // the same 0.1 over
    expect(cuts()[0]).toMatchObject({ face: 'width', from: 'min', along: 'thickness', alongFrom: 'max' });
    expect(screen.queryByRole('alert')).toBeNull();
  });
  it('refuses an edge change whose legs exceed the new edge (along-leg half), and a legal move clears the alert', async () => {
    const user = userEvent.setup();
    chamferOn(plank({ width: 3, thickness: 0.75 }), { face: 'length', from: 'max', along: 'width', alongFrom: 'max' }, 1);
    const stored = cuts()[0]!;
    const past = useStore.getState().past.length;
    const edge = screen.getByLabelText('Edge') as HTMLSelectElement;
    const before = edge.value;
    await user.selectOptions(edge, 'Width max side · thickness max side');
    expect(cuts()[0]).toEqual(stored);
    expect(useStore.getState().past.length).toBe(past);
    expect((screen.getByLabelText('Edge') as HTMLSelectElement).value).toBe(before);
    expect(screen.getByRole('alert')).toHaveTextContent('Removes more than the thickness — reduce the leg into the thickness first.');
    await user.selectOptions(screen.getByLabelText('Edge'), 'Length min end · width max side');
    expect(cuts()[0]).toMatchObject({ face: 'length', from: 'min', along: 'width', alongFrom: 'max' });
    expect(screen.queryByRole('alert')).toBeNull();
  });
  it('refuses an edge change whose legs exceed the new edge (face-leg half)', async () => {
    const user = userEvent.setup();
    chamferOn(plank({ width: 1, thickness: 3 }), { face: 'length', from: 'max', along: 'thickness', alongFrom: 'max' }, 2);
    const stored = cuts()[0]!;
    await user.selectOptions(screen.getByLabelText('Edge'), 'Width max side · thickness max side');
    expect(cuts()[0]).toEqual(stored);
    expect(screen.getByRole('alert')).toHaveTextContent('Removes more than the width — reduce the leg into the width first.');
  });
  it('withholds Bevel when the default 15 degrees would be deeper than the width (fu 296 sibling)', async () => {
    const user = userEvent.setup();
    open(plank({ width: 0.1, thickness: 0.75 }));
    await user.click(screen.getByRole('button', { name: '+ Add' }));
    expect(screen.getByRole('button', { name: 'Taper' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Chamfer' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Bevel' })).toBeNull();
  });
  it('keeps a chamfer editable after the part is resized below its legs', () => {
    const b = plank();
    const c = { id: 'c1', ...chamferCut({ face: 'width', from: 'max', along: 'thickness', alongFrom: 'max', legFace: 0.125, legAlong: 0.125 }, b) };
    open({ ...b, thickness: 0.1, angleCuts: [c] });
    expect(screen.getByText(/^Chamfer 1\/8" on the edge between/)).toBeInTheDocument();
    expect(screen.getByLabelText('Edge')).toBeInTheDocument();
    expect(screen.getByLabelText('Into the width')).toBeInTheDocument();
    expect(screen.getByLabelText('Into the thickness')).toBeInTheDocument();
  });
  it('Raised panel adds four unequal chamfers in one undo entry (fu 298)', async () => {
    const user = userEvent.setup();
    open(plank({ length: 20, width: 12 }));
    const before = useStore.getState().past.length;
    await addMenu(user, 'Raised panel');
    expect(cuts()).toHaveLength(4);
    expect(useStore.getState().past.length).toBe(before + 1);
    expect(screen.getAllByLabelText('Into the thickness').map((el) => (el as HTMLInputElement).value))
      .toEqual(Array(4).fill(formatLength(0.5, IMPERIAL)));
  });
  it('withholds Raised panel under 1/2" thick', async () => {
    const user = userEvent.setup();
    open(plank({ thickness: 0.375 }));
    await user.click(screen.getByRole('button', { name: '+ Add' }));
    expect(screen.getByRole('button', { name: 'Chamfer' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Raised panel' })).toBeNull();
  });
  it('the Raised panel detail reads the project units (presets minors 3)', async () => {
    const user = userEvent.setup();
    open(plank({ length: 20, width: 12 }));
    await user.click(screen.getByRole('button', { name: '+ Add' }));
    expect(screen.getByText('Bevel the four front edges, leaving a 1/4" tongue')).toBeInTheDocument();
    await user.keyboard('{Escape}');
    act(() => useStore.getState().setUnitsDisplay('metric-mm'));
    await user.click(screen.getByRole('button', { name: '+ Add' }));
    expect(screen.getByText('Bevel the four front edges, leaving a 6 mm tongue')).toBeInTheDocument();
  });
  it('a metric Raised panel stores exact inches and shows mm (Review Focus 1)', async () => {
    const user = userEvent.setup();
    open(plank({ length: 20, width: 12 }));
    act(() => useStore.getState().setUnitsDisplay('metric-mm'));
    await addMenu(user, 'Raised panel');
    expect(cuts()[0]!.points).toEqual([[0, 1.5], [0.5, 0]]);
    expect(screen.getAllByLabelText('Into the width')[0]).toHaveValue(formatLength(1.5, { display: 'metric-mm', precision: 16 }));
  });
  it('a hand-edited bevel the row cannot show gets its line and a remove button only', () => {
    const c: AngleCut = { id: 'a1', kind: 'bevel', face: 'width', from: 'max', along: 'length', alongFrom: 'min', points: [[0, 0], [10, 1]] };
    open(plank({ angleCuts: [c] }));
    expect(screen.getByText(/^Bevel /)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Remove angle cut/ })).toBeInTheDocument();
    expect(screen.queryByLabelText('Angle')).toBeNull();
    expect(screen.queryByLabelText('Face')).toBeNull();
  });
});

describe('chamfer edge options (fu 299, fu 300)', () => {
  it('lists twelve short options in the bench vocabulary, a length side named as an end', async () => {
    const user = userEvent.setup();
    open(leg());
    await addMenu(user, 'Chamfer');
    const options = [...(screen.getByLabelText('Edge') as HTMLSelectElement).options].map((o) => o.textContent!);
    expect(options).toHaveLength(12);
    expect(new Set(options).size).toBe(12);
    expect(options).toContain('Width max side · thickness max side');
    expect(options).toContain('Length min end · width max side');
    expect(options.every((t) => !/length (min|max) side/.test(t))).toBe(true);
    expect(Math.max(...options.map((t) => t.length))).toBeLessThanOrEqual(36);
  });
});

describe('a refused update on a dovetailed part (joints on featured parts, spec §4.2)', () => {
  it('a taper edited to run into the joint: the row\'s alert shows the sentence and the field resyncs to the stored value on blur', async () => {
    const user = userEvent.setup();
    // Tails at the min end (zone length [0, 3/4]); a taper at the FAR end, 10" long, is clear of it.
    const part = withDovetails(leg({ name: 'Leg', angleCuts: [{ id: 'a1', ...taperCut({ face: 'width', from: 'min', end: 'max', amount: 0.25, start: 10 }) } as AngleCut] }),
      [{ id: 'd1', dim: 'length', end: 'min', role: 'tails', count: 3, slope: 8, pin: 0.25, depth: 0.75 }]);
    open(part);
    const start = screen.getByLabelText('Starts') as HTMLInputElement;
    const shown = start.value;
    await user.clear(start); await user.type(start, '27.5{Enter}');
    expect(screen.getByRole('alert')).toHaveTextContent(dovetailMoveClear('Leg'));
    await user.keyboard('{Escape}');   // a refused typed entry keeps its text and focus; Escape restores the last good value
    expect((screen.getByLabelText('Starts') as HTMLInputElement).value).toBe(shown);
    expect(cuts()[0]!.points).toEqual(part.angleCuts[0]!.points);
    expect(useStore.getState().past.length).toBe(0);
  });
});

describe('Make it stopped on an Angles chamfer row (fu 894)', () => {
  const top = (over: Partial<Board> = {}) => createBoard({ id: 'leg', name: 'Top', length: 30, width: 12, thickness: 1, ...over });
  const withChamfer = (e: Parameters<typeof chamferCut>[0], over: Partial<Board> = {}) => {
    const b = top(over);
    return { ...b, angleCuts: [{ ...chamferCut(e, b), id: 'a1' } as AngleCut] };
  };
  const EDGE = { face: 'width', from: 'max', along: 'thickness', alongFrom: 'max', legFace: 0.25, legAlong: 0.5 } as const;
  const button = () => screen.queryByRole('button', { name: 'Make it stopped' });

  it('replaces the row with a stopped chamfer profile (its Reach and Depth), one undo entry; undo brings the row back', async () => {
    const user = userEvent.setup();
    open(withChamfer(EDGE));
    expect(button()).toBeEnabled();
    expect(button()).toHaveAttribute('title', `Replace with a stopped chamfer under Profiles, ${formatLength(3, IMPERIAL)} in from each end`);
    const before = useStore.getState().past.length;
    await user.click(button()!);
    expect(cuts()).toEqual([]);
    const profiles = (useStore.getState().doc.boards[0] as Board).profiles;
    expect(profiles).toMatchObject([{ kind: 'chamfer', face: 'max', size: 0.25, depth: 0.5 }]);
    expect(useStore.getState().past.length).toBe(before + 1);
    expect(button()).toBeNull();
    expect(screen.getByLabelText('Reach')).toBeInTheDocument();
    expect(screen.getByLabelText('Depth')).toBeInTheDocument();
    act(() => useStore.getState().undo());
    expect(cuts()).toHaveLength(1);
    expect((useStore.getState().doc.boards[0] as Board).profiles).toEqual([]);
    expect(button()).toBeEnabled();
  });

  it('shows no button on a vertical arris (no profile runs there) or on another kind', () => {
    open(withChamfer({ face: 'length', from: 'max', along: 'width', alongFrom: 'max', legFace: 0.25, legAlong: 0.25 }));
    expect(screen.getByText('Chamfer')).toBeInTheDocument();
    expect(button()).toBeNull();
  });

  it('is withheld with its reason when the stopped chamfer would not fit (fu 388): another profile on that edge', () => {
    const b = withChamfer(EDGE);
    const side = { across: 'width', from: 'max' } as const;
    open({ ...b, profiles: [{ id: 'q1', face: 'max', kind: 'roundover', size: 0.25, fillet: 0, facing: 'face', run: { start: { side, through: 'min' }, end: { side: { ...side }, through: 'max' } } }] });
    expect(button()).toBeDisabled();
    expect(screen.getByText("Can't make it stopped: overlaps another profile on this edge.")).toBeInTheDocument();
  });
});

describe('a miter\'s tilt (typed compound miters, fu 470)', () => {
  const typed = async (user: ReturnType<typeof userEvent.setup>, label: string, text: string) => {
    const f = screen.getByLabelText(label);
    await user.clear(f); await user.type(f, `${text}{Enter}`);
  };
  const miter = async (user: ReturnType<typeof userEvent.setup>, over: Partial<Board> = {}) => {
    open(leg({ width: 3, thickness: 1, ...over }));
    await addMenu(user, 'Miter');
    await typed(user, 'Angle', '30');
  };
  it('typing a tilt makes the compound cut, its side is chosen, and 0 takes it back to the plain miter', async () => {
    const user = userEvent.setup();
    await miter(user);
    const plain = cuts()[0]!;
    expect(screen.queryByLabelText('Long side of the tilt')).toBeNull();
    await typed(user, 'Tilt across the thickness', '20');
    expect(cuts()[0]!.across).toEqual({ rise: miterRatio(20), from: 'min' });
    expect(screen.getByText('Compound miter at the length max end: 30.0° across the width, 20.0° across the thickness, long corner at the width min side and the thickness min side (saw: miter 30.0°, blade tilt 17.5°)')).toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText('Long side of the tilt'), 'max');
    expect(cuts()[0]!.across).toEqual({ rise: miterRatio(20), from: 'max' });
    await user.selectOptions(screen.getByLabelText('Long point'), 'max');
    await user.selectOptions(screen.getByLabelText('End'), 'min');
    expect(cuts()[0]).toMatchObject({ from: 'min', alongFrom: 'max', across: { from: 'max' } });
    await user.selectOptions(screen.getByLabelText('Across'), 'thickness');
    expect(cuts()[0]!.along).toBe('thickness');
    expect(screen.getByLabelText('Tilt across the width')).toHaveValue('20.0°');
    await user.selectOptions(screen.getByLabelText('Across'), 'width');
    await user.selectOptions(screen.getByLabelText('End'), 'max');
    await user.selectOptions(screen.getByLabelText('Long point'), 'min');
    await typed(user, 'Tilt across the thickness', '0');
    expect(cuts()[0]).toEqual(plain); // exactly: cut list rows match to the last bit (inv 18)
  });
  it('the two slopes together never pass the length, and a tilt stops at 45°', async () => {
    const user = userEvent.setup();
    await miter(user, { length: 3.25, thickness: 3 }); // 3 tan 30° = 1.732 of the 3-1/4" length
    await typed(user, 'Tilt across the thickness', '28'); // 1.595: past it
    expect(cuts()[0]!.across).toBeUndefined();
    await user.keyboard('{Escape}');
    await typed(user, 'Tilt across the thickness', '26'); // 1.463
    expect(cuts()[0]!.across).toBeDefined();
    await typed(user, 'Angle', '32'); // 1.875 + 1.463
    expect(screen.getByRole('alert')).toHaveTextContent('30.7°'); // the most the tilt leaves it: atan((3.25 - 1.463) / 3)
    expect(cuts()[0]!.points[1]![1] - cuts()[0]!.points[0]![1]).toBeCloseTo(3 * miterRatio(30), 9);
    act(() => useStore.getState().updateBoard('leg', { length: 28 }));
    await user.keyboard('{Escape}');
    await typed(user, 'Tilt across the thickness', '46');
    expect(cuts()[0]!.across!.rise).toBeCloseTo(miterRatio(26), 12);
  });
  it('a long corner a resize moved off the end is said, and one press puts it back', async () => {
    const user = userEvent.setup();
    await miter(user);
    await typed(user, 'Tilt across the thickness', '45');
    act(() => useStore.getState().updateBoard('leg', { thickness: 0.5 }));
    expect(screen.getByText('The long corner stands 1/4" in from the end.')).toBeInTheDocument();
    act(() => useStore.getState().updateBoard('leg', { thickness: 1.5 }));
    expect(screen.getByText('The cut starts 1/4" past the long corner, which leaves a flat there.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Cut to the long corner' }));
    expect(screen.queryByText(/past the long corner/)).toBeNull();
    expect(cuts()[0]!.points[0]![1]).toBeCloseTo(0.75, 12);
    act(() => useStore.getState().updateBoard('leg', { thickness: 1.52 })); // 0.01" off: nothing a bench can see
    expect(screen.queryByRole('button', { name: 'Cut to the long corner' })).toBeNull();
  });
  it('a leaning part\'s plain miter offers no tilt', () => {
    open(leg({ posture: 'upright', lean: { x: 0.1, z: 0, face: 'width' }, angleCuts: [{ id: 'm', kind: 'miter', face: 'length', from: 'max', along: 'width', alongFrom: 'min', points: [[0, 0], [2, 1]] }] }));
    expect(screen.getByLabelText('Angle')).toBeInTheDocument();
    expect(screen.queryByLabelText('Tilt across the thickness')).toBeNull();
  });
});

describe('Cut to fit on a bare end (fu 1209 (b))', () => {
  const rail = (over: Partial<Board> = {}) => createBoard({ id: 'leg', name: 'Rail', posture: 'on-edge', length: 18, width: 3, thickness: 0.75, position: [0, 12, -0.375], ...over });
  const post = createBoard({ id: 'p', name: 'Post', posture: 'upright', length: 28, width: 3, thickness: 3, position: [20, 0, -1.5] });
  const openTwo = (b: Board) => {
    useStore.getState().replaceDocument({ ...createDocument('T'), boards: [b, post] });
    useStore.getState().selectBoard('leg');
    render(<Properties />);
  };
  it('offers the one end that meets a part, says what it does, and does it in one undo entry', async () => {
    const user = userEvent.setup();
    openTwo(rail());
    await user.click(screen.getByRole('button', { name: '+ Add' }));
    expect(screen.queryByRole('button', { name: 'Cut the min end to fit' })).toBeNull();
    expect(screen.getByText("To Post's face: a square end; Rail gets 2\" longer.")).toBeInTheDocument();
    const before = useStore.getState().past.length;
    await user.click(screen.getByRole('button', { name: 'Cut the max end to fit' }));
    expect((useStore.getState().doc.boards[0] as Board).length).toBe(20);
    expect(useStore.getState().past.length).toBe(before + 1);
    await user.click(screen.getByRole('button', { name: '+ Add' }));
    expect(screen.queryByRole('button', { name: 'Cut the max end to fit' })).toBeNull();
  });
  it('names the miter short enough for a menu, a compound one too, above the presets', async () => {
    const user = userEvent.setup();
    const lean = (x: number, z: number) => ({ x, z, face: 'width' as const, ...(z ? { square: true as const } : {}) });
    openTwo(rail());
    act(() => useStore.getState().replaceDocument({ ...useStore.getState().doc, boards: [rail(), { ...post, lean: lean(0.15, 0) }] }));
    act(() => useStore.getState().selectBoard('leg'));
    await user.click(screen.getByRole('button', { name: '+ Add' }));
    expect(screen.getByText(/^To Post's face: a miter of 8\.5°; Rail gets .* longer\.$/)).toBeInTheDocument();
    const items = [...document.querySelectorAll('.add-angle .popover-item-label')].map((x) => x.textContent);
    expect(items.slice(0, 2)).toEqual(['Cut the max end to fit', 'Taper']);
    act(() => useStore.getState().replaceDocument({ ...useStore.getState().doc, boards: [rail(), { ...post, lean: lean(0.15, 0.1) }] }));
    act(() => useStore.getState().selectBoard('leg'));
    if (!screen.queryByText('Taper')) await user.click(screen.getByRole('button', { name: '+ Add' }));
    expect(screen.getByText(/^To Post's face: a compound miter; Rail gets .* longer\.$/)).toBeInTheDocument();
  });
  it('a refusal is the item\'s own second line, and it cannot be pressed', async () => {
    const user = userEvent.setup();
    openTwo(rail({ cuts: [{ id: 'n', face: 'width', from: 'min', across: 'thickness', offset: 17.25, width: 0.75, depth: 1, stopMin: 0, stopMax: 0 }] }));
    await user.click(screen.getByRole('button', { name: '+ Add' }));
    expect(screen.getByRole('button', { name: 'Cut the max end to fit' })).toBeDisabled();
    expect(screen.getByText('Rail has a rectangular cut at its length max end — move or remove it before cutting that end to fit.')).toBeInTheDocument();
  });
});
