import { afterEach, vi } from 'vitest';
import { act, cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useStore } from '../store/store';
import { createBoard, createDocument, migrateDocument, worldParts } from '../document/document';
import type { Board, Mortise, RectTenon } from '../document/document';
import {
  DRAWBORE_TEXT, drawboreRefused, pegSheetNote, mortisePinFaultText, pinCoverNote, pinKept, tenonPinFaultText,
  MORTISE_FIT_DONE, mortiseFaultText, mortiseLine, rectTenonFaultText, rectTenonGrows, rectTenonLeaning, rectTenonLine, rectTenonShoulders,
  wedgesAcrossGrainNote,
} from '../document/rectTenonText';
import { rectTenonsOf, sameRectTenon } from '../document/rectTenons';
import { mortisePinFaults, mortisesOf } from '../document/mortises';
import { pinSense } from '../document/mortiseJoints';
import { applyApronPlan, linkedTableDocument, pairNamed } from '../document/apronTenonsFixture';
import { apronPlan, defaultTenon, defaultTenonLength, defaultTenonOffset, defaultTop } from '../document/aprons';
import type { SloydDocument } from '../document/types';
import { materialKind } from '../document/types';
import { IMPERIAL, formatLength } from '../units/length';
const METRIC = { display: 'metric-mm' as const, precision: 16 };
import { Properties } from './Properties';
import { RectTenons } from './RectTenons';

/** Apron tenons Task 6 (spec §5.4) and hand-placed tenons Task 6 (spec §3, §4, §5.2): the Tenons and Mortises sections. */
const tenon: RectTenon = { id: 't1', end: 'min', length: 0.5, width: 2, widthFrom: 'min', widthInset: 0.5, thickness: 0.25, thicknessFrom: 'min', thicknessInset: 0.25 };
const mortise: Mortise = { id: 'm1', face: 'width', from: 'min', along: 'length', alongFrom: 'max', station: 3, acrossFrom: 'min', inset: 0.5, long: 1, short: 0.25, depth: 0.625 };
const mortise2: Mortise = { ...mortise, id: 'm2', from: 'max', station: 6 };
const part = (over: Partial<Board> = {}) => createBoard({ id: 'p', name: 'Leg', length: 16, width: 1.5, thickness: 1.5, ...over });
const reset = () => useStore.setState({ selectedIds: [], hiddenIds: [], past: [], future: [], tool: 'select', grabbed: null,
  tapeAnchor: null, tapeHover: null, explode: 0, gesturing: false, gestureSnapshotTaken: false });
const openAll = (boards: Board[], id: string) => {
  reset();
  useStore.getState().replaceDocument(migrateDocument({ ...createDocument('T'), boards }));
  useStore.getState().selectBoard(id);
  render(<Properties />);
};
const open = (b: Board) => openAll([b], b.id);
const stored = () => useStore.getState().doc.boards[0] as Board;
const world = (id: string) => worldParts(useStore.getState().doc).find((b) => b.id === id)!;
const group = (name: string) => screen.getByRole('group', { name });
/** Types into a field and commits it with Enter. */
const type = async (user: ReturnType<typeof userEvent.setup>, input: HTMLElement, text: string) => {
  await user.clear(input);
  await user.type(input, `${text}{Enter}`);
};

/** A door frame (Task 5's): two upright stiles 30 × 3 × 3/4 at x = 0 and x = 17, an on-edge rail 14 × 3 × 3/4 between them. */
const stile = (id: string, name: string, x: number) =>
  createBoard({ id, name, posture: 'upright', length: 30, width: 3, thickness: 0.75, position: [x, 0, 0] });
const doorRail = () => createBoard({ id: 'r', name: 'Rail', posture: 'on-edge', length: 14, width: 3, thickness: 0.75, position: [3, 10, 0] });
const F = { length: 1, width: 2, thickness: 0.25, widthOffset: 0, thicknessOffset: 0 };
/** A 20 × 3 × 3/4 rail, standing alone. */
const rail = () => createBoard({ id: 'p', name: 'Rail', length: 20, width: 3, thickness: 0.75 });

describe('the Tenons and Mortises sections (apron tenons spec §5.4)', () => {
  it('a part with neither still shows both sections, each with its Add form', () => {
    open(part());
    const headings = screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent);
    expect(headings).toContain('Tenons');
    expect(headings).toContain('Mortises');
    expect(within(group('Add tenon')).getByRole('button', { name: 'Add tenon' })).toBeInTheDocument();
    expect(within(group('Add mortise')).getByRole('button', { name: 'Add mortise' })).toBeInTheDocument();
  });
  it('lists a tenon with the cut list\'s own line, after Round tenons', () => {
    const b = part({ rectTenons: [tenon] });
    open(b);
    const headings = screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent);
    expect(headings.findIndex((h) => h?.startsWith('Tenons'))).toBe(headings.indexOf('Round tenons') + 1);
    expect(screen.getByText(rectTenonLine(b, tenon, IMPERIAL))).toBeInTheDocument();
  });
  it('RectTenons lists a mortise and Remove deletes it in one undo entry (undo restores it)', async () => {
    const user = userEvent.setup();
    const b = part({ mortises: [mortise, mortise2] });
    open(b);
    expect(screen.getByText(mortiseLine(b, mortise, IMPERIAL, []))).toBeInTheDocument();
    const before = structuredClone(stored());
    await user.click(within(group('Mortise 1')).getByRole('button', { name: 'Remove' }));
    expect(stored().mortises).toEqual([mortise2]);
    expect(useStore.getState().past.length).toBe(1);
    act(() => useStore.getState().undo());
    expect(stored()).toEqual(before);
  });
  it('removing the last one of a kind drops the key (never [])', async () => {
    const user = userEvent.setup();
    open(part({ rectTenons: [tenon], mortises: [mortise] }));
    await user.click(within(group('Tenon at the length min end')).getByRole('button', { name: 'Remove' }));
    expect('rectTenons' in stored()).toBe(false);
    await user.click(within(group('Mortise 1')).getByRole('button', { name: 'Remove' }));
    expect('mortises' in stored()).toBe(false);
  });
  it('a removal is not refused for a stale id and does nothing while exploded', () => {
    open(part({ mortises: [mortise] }));
    act(() => useStore.getState().removeMortise('p', 'nope'));
    act(() => useStore.getState().removeRectTenon('p', 'nope'));
    expect(useStore.getState().past.length).toBe(0);
    act(() => useStore.getState().setExplode(1));
    act(() => useStore.getState().removeMortise('p', 'm1'));
    expect(stored().mortises).toEqual([mortise]);
    act(() => useStore.getState().setExplode(0));
  });
});

describe('Add tenon and tenon edits (hand-placed tenons spec §3)', () => {
  it('Add tenon with the defaults on a 20 × 3 × 3/4 rail: 1/4 × 2-1/2 × 1, centred; the rail grows to 21 in one undo entry', async () => {
    const user = userEvent.setup();
    open(rail());
    const form = group('Add tenon');
    expect(within(form).getByLabelText('Tenon thickness')).toHaveValue('1/4"');
    expect(within(form).getByLabelText('Tenon width')).toHaveValue('2-1/2"');
    expect(within(form).getByLabelText('Tenon length')).toHaveValue('1"');
    expect(within(form).getByLabelText('Offset toward the width max side')).toHaveValue('0"');
    expect(within(form).getByLabelText('Offset toward the thickness max side')).toHaveValue('0"');
    // The shoulders it would leave: 1/4" each width side, 1/4" each thickness side.
    const draft: RectTenon = { id: 'x', end: 'min', length: 1, width: 2.5, widthFrom: 'min', widthInset: 0.25, thickness: 0.25, thicknessFrom: 'min', thicknessInset: 0.25 };
    expect(within(form).getByText(rectTenonShoulders(rail(), draft, IMPERIAL)!)).toBeInTheDocument();
    await user.click(within(form).getByRole('button', { name: 'Add tenon' }));
    const ts = rectTenonsOf(stored());
    expect(ts).toEqual([{ ...draft, id: expect.any(String) }]);
    expect(stored().length).toBe(21);
    expect(useStore.getState().past.length).toBe(1);
    // The other end is still free: the End select now offers only it.
    const ends = within(group('Add tenon')).getByLabelText('Tenon end') as HTMLSelectElement;
    expect([...ends.options].map((o) => o.value)).toEqual(['max']);
  });
  it('typing Width 4 on the 3"-wide rail: the readout says the size words BEFORE the click, Add disabled, nothing stored (fu 749)', async () => {
    const user = userEvent.setup();
    open(rail());
    const form = group('Add tenon');
    expect(within(form).getByText(rectTenonGrows(1, IMPERIAL))).toBeInTheDocument();
    await type(user, within(form).getByLabelText('Tenon width'), '4');
    expect(within(form).getByText(rectTenonFaultText('size'))).toBeInTheDocument();
    expect(within(form).queryByText(rectTenonGrows(1, IMPERIAL))).toBeNull();
    // No negative shoulder printed beside the refusal (fu 744): the line is gone, not `Shoulders -1/2" …`.
    expect(within(form).queryByText(/^Shoulders /)).toBeNull();
    expect(within(form).getByRole('button', { name: 'Add tenon' })).toBeDisabled();
    expect('rectTenons' in stored()).toBe(false);
    expect(stored().length).toBe(20);
    expect(useStore.getState().past.length).toBe(0);
  });
  it('a signed offset: -1/8" toward the thickness max side stores the min flag with the smaller inset', async () => {
    const user = userEvent.setup();
    open(rail());
    const form = group('Add tenon');
    await type(user, within(form).getByLabelText('Offset toward the thickness max side'), '-1/8');
    expect(within(form).getByLabelText('Offset toward the thickness max side')).toHaveValue('-1/8"');
    await user.click(within(form).getByRole('button', { name: 'Add tenon' }));
    const t = rectTenonsOf(stored())[0]!;
    expect([t.thicknessFrom, t.thicknessInset]).toEqual(['min', 0.125]);
  });
  it('with both ends tenoned there is no Add form', () => {
    open(part({ rectTenons: [tenon, { ...tenon, id: 't2', end: 'max' }] }));
    expect(screen.queryByRole('group', { name: 'Add tenon' })).toBeNull();
  });
  it('a stored tenon\'s Length edit 1 → 1-1/2 moves the tip: the part grows by 1/2', async () => {
    const user = userEvent.setup();
    open(rail());
    act(() => { expect(useStore.getState().addRectTenon('p', 'max', F)).toBeNull(); });
    expect(stored().length).toBe(21);
    const row = group('Tenon at the length max end');
    expect(within(row).getByLabelText('Tenon width')).toHaveValue('2"');
    await type(user, within(row).getByLabelText('Tenon length'), '1-1/2');
    expect(stored().length).toBe(21.5);
    expect(rectTenonsOf(stored())[0]!.length).toBe(1.5);
    expect(useStore.getState().past.length).toBe(2);
  });
  it('fix round 1, metric: Add a tenon on a 20 × 45 mm part (a 20 mm thickness is one whose centred inset drifts an ulp through tenonOffset → tenonPlace), Length 25 → 30 → 25 mm: the tenon is its original exactly', async () => {
    const user = userEvent.setup();
    reset();
    useStore.getState().replaceDocument(migrateDocument({ ...createDocument('T'), units: METRIC,
      boards: [createBoard({ id: 'p', name: 'Rail', length: 500 / 25.4, width: 45 / 25.4, thickness: 20 / 25.4 })] }));
    useStore.getState().selectBoard('p');
    render(<Properties />);
    await user.click(within(group('Add tenon')).getByRole('button', { name: 'Add tenon' }));
    const original = rectTenonsOf(stored())[0]!;
    expect(original.length).toBe(25 / 25.4);
    const row = () => group(`Tenon at the length ${original.end} end`);
    await type(user, within(row()).getByLabelText('Tenon length'), '30');
    expect(rectTenonsOf(stored())[0]!.length).toBe(30 / 25.4);
    await type(user, within(row()).getByLabelText('Tenon length'), '25');
    const back = rectTenonsOf(stored())[0]!;
    expect(sameRectTenon(back, original)).toBe(true);
    expect(back).toEqual(original);
  });
  it('a stored tenon edit that adds a fault is refused at the field, stores nothing', async () => {
    const user = userEvent.setup();
    open(rail());
    act(() => { expect(useStore.getState().addRectTenon('p', 'max', F)).toBeNull(); });
    const before = structuredClone(stored());
    const row = group('Tenon at the length max end');
    await type(user, within(row).getByLabelText('Tenon width'), '3-1/4');
    expect(within(row).getByText(rectTenonFaultText('size'))).toBeInTheDocument();
    expect(stored()).toEqual(before);
  });
  it('a kept fault is noted under the tenon: it builds nothing', () => {
    // A tenon wider than the part leaves no shoulder: kept as stored, noted.
    open(part({ rectTenons: [{ ...tenon, width: 1.75, widthInset: 0 }] }));
    const row = group('Tenon at the length min end');
    expect(within(row).getByRole('status')).toHaveTextContent(rectTenonFaultText('size'));
    expect(within(row).getByRole('status')).toHaveTextContent('builds nothing');
  });
});

describe('Mortise to fit (hand-placed tenons spec §5.2)', () => {
  it('on the door: the readout names the stile, the click adds the mortise to it, then the readout says it is done', async () => {
    const user = userEvent.setup();
    openAll([stile('L', 'Left stile', 0), stile('R', 'Right stile', 17), doorRail()], 'r');
    act(() => { expect(useStore.getState().addRectTenon('r', 'max', F)).toBeNull(); });
    const row = group('Tenon at the length max end');
    expect(within(row).getByText('Cuts a 1/4" × 2", 1-1/16" deep mortise in Right stile')).toBeInTheDocument();
    const fit = within(row).getByRole('button', { name: 'Mortise to fit' });
    expect(fit).toBeEnabled();
    await user.click(fit);
    expect(mortisesOf(world('R'))).toHaveLength(1);
    expect(mortisesOf(world('L'))).toHaveLength(0);
    // The memo on `doc` recomputes: the same decision now refuses, and the button is disabled.
    const after = group('Tenon at the length max end');
    expect(within(after).getByText(MORTISE_FIT_DONE('Rail'))).toBeInTheDocument();
    expect(within(after).getByRole('button', { name: 'Mortise to fit' })).toBeDisabled();
  });
  it('Cut to fit (fu 739): offered beside a shoulder on no face, named and measured; gone once it is on one', async () => {
    const user = userEvent.setup();
    openAll([stile('L', 'Left stile', 0), stile('R', 'Right stile', 17), doorRail()], 'r');
    act(() => { useStore.getState().addRectTenon('r', 'max', F); });
    expect(screen.queryByRole('button', { name: 'Cut to fit' })).toBeNull();
    act(() => { useStore.getState().updateBoard('R', { position: [17.5, 0, 0] }); });
    expect(screen.getByText("Cut to fit puts the shoulder on Right stile's face: a square end; Rail gets 1/2\" longer.")).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Cut to fit' }));
    expect(screen.queryByRole('button', { name: 'Cut to fit' })).toBeNull();
    expect(screen.queryByText(/Cut to fit puts/)).toBeNull();
    expect(screen.getByRole('button', { name: 'Mortise to fit' })).toBeEnabled();
  });
  it('Fit again (fu 738): shown only for an empty mortise it can take; its sentence stands in for the refusal', async () => {
    const user = userEvent.setup();
    openAll([stile('L', 'Left stile', 0), stile('R', 'Right stile', 17), doorRail()], 'r');
    act(() => { useStore.getState().addRectTenon('r', 'max', F); });
    await user.click(screen.getByRole('button', { name: 'Mortise to fit' }));
    expect(screen.queryByRole('button', { name: 'Fit again' })).toBeNull();
    act(() => { useStore.getState().updateBoard('r', { position: [3, 11, 0] }); });
    expect(screen.getByText('Fit again replaces the empty mortise there: cuts a 1/4" × 2", 1-1/16" deep mortise in Right stile')).toBeInTheDocument();
    expect(screen.queryByText(/would meet another mortise/)).toBeNull();
    expect(screen.getByRole('button', { name: 'Mortise to fit' })).toBeDisabled();
    act(() => { useStore.getState().updateBoard('r', { position: [3, 18, 0] }); });
    expect(screen.getByRole('button', { name: 'Mortise to fit' })).toBeEnabled();
    expect(screen.getByText('Cuts a 1/4" × 2", 1-1/16" deep mortise in Right stile')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Fit again' }));
    expect(mortisesOf(world('R'))).toHaveLength(1);
    expect(screen.getByText(MORTISE_FIT_DONE('Rail'))).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Fit again' })).toBeNull();
  });
  it('a refusal is the readout and the button is disabled (a rail with no stile at its end)', () => {
    open(rail());
    act(() => { expect(useStore.getState().addRectTenon('p', 'max', F)).toBeNull(); });
    const row = group('Tenon at the length max end');
    const said = useStore.getState().mortiseToFitCheck('p', rectTenonsOf(stored())[0]!.id);
    expect(typeof said).toBe('string');
    expect(within(row).getByText(said as string)).toBeInTheDocument();
    expect(within(row).getByRole('button', { name: 'Mortise to fit' })).toBeDisabled();
  });
});

describe('Add mortise and mortise edits (hand-placed tenons spec §4)', () => {
  it('Add mortise with the defaults on a stile: its width min face, centred, 1 × 1/4, 1-1/16 deep, square', async () => {
    const user = userEvent.setup();
    open(createBoard({ id: 'p', name: 'Stile', posture: 'upright', length: 30, width: 3, thickness: 0.75 }));
    const form = group('Add mortise');
    expect(within(form).getByLabelText('Mortise face')).toHaveValue('width|min');
    expect(within(form).getByLabelText('Mortise along')).toHaveValue('length');
    expect(within(form).getByLabelText('Mortise station')).toHaveValue('15"');
    expect(within(form).getByLabelText('Mortise inset')).toHaveValue('3/8"');
    await user.click(within(form).getByRole('button', { name: 'Add mortise' }));
    expect(mortisesOf(stored())).toEqual([{ id: expect.any(String), face: 'width', from: 'min', along: 'length', alongFrom: 'min',
      station: 15, acrossFrom: 'min', inset: 0.375, long: 1, short: 0.25, depth: 1 + 1 / 16 }]);
    expect(useStore.getState().past.length).toBe(1);
  });
  it('the centred defaults follow Face and Along until typed; a Face onto the Along swaps them', async () => {
    const user = userEvent.setup();
    open(createBoard({ id: 'p', name: 'Stile', posture: 'upright', length: 30, width: 3, thickness: 0.75 }));
    const form = group('Add mortise');
    await user.selectOptions(within(form).getByLabelText('Mortise along'), 'thickness');
    expect(within(form).getByLabelText('Mortise station')).toHaveValue('3/8"');
    expect(within(form).getByLabelText('Mortise inset')).toHaveValue('15"');
    await user.selectOptions(within(form).getByLabelText('Mortise face'), 'thickness|max');
    expect(within(form).getByLabelText('Mortise along')).toHaveValue('width');
    expect(within(form).getByLabelText('Mortise station')).toHaveValue('1-1/2"');
  });
  it('a stored mortise edits Station, Inset and sizes; its line stays the bench line', async () => {
    const user = userEvent.setup();
    const b = part({ mortises: [mortise] });
    open(b);
    const row = group('Mortise 1');
    expect(within(row).getByText(mortiseLine(b, mortise, IMPERIAL, []))).toBeInTheDocument();
    await type(user, within(row).getByLabelText('Mortise station'), '4');
    expect(mortisesOf(stored())[0]!.station).toBe(4);
    await type(user, within(row).getByLabelText('Mortise depth'), '20');
    expect(within(row).getByRole('alert')).toBeInTheDocument();
    expect(mortisesOf(stored())[0]!.depth).toBe(0.625);
  });
});

describe('fix round 1 minors', () => {
  it('the Add mortise frame resets to its default when another part is selected', async () => {
    const user = userEvent.setup();
    // Rendered bare (Properties remounts per part with `key={board.id}`, which would hide the effect): one instance, two parts.
    reset();
    useStore.getState().replaceDocument(migrateDocument({ ...createDocument('T'), boards: [stile('L', 'Left stile', 0), stile('R', 'Right stile', 17)] }));
    const { rerender } = render(<RectTenons board={world('L')} />);
    await user.selectOptions(within(group('Add mortise')).getByLabelText('Mortise face'), 'thickness|max');
    expect(within(group('Add mortise')).getByLabelText('Mortise face')).toHaveValue('thickness|max');
    rerender(<RectTenons board={world('R')} />);
    expect(within(group('Add mortise')).getByLabelText('Mortise face')).toHaveValue('width|min');
    expect(within(group('Add mortise')).getByLabelText('Mortise along')).toHaveValue('length');
  });
  it('a Mortise to fit check that throws for a live part and tenon is rethrown, never shown as nothing', () => {
    reset();
    useStore.getState().replaceDocument(migrateDocument({ ...createDocument('T'), boards: [rail()] }));
    act(() => { expect(useStore.getState().addRectTenon('p', 'max', F)).toBeNull(); });
    useStore.getState().selectBoard('p');
    const real = useStore.getState().mortiseToFitCheck;
    useStore.setState({ mortiseToFitCheck: () => { throw new Error('boom'); } });
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      expect(() => render(<Properties />)).toThrow('boom');
    } finally {
      quiet.mockRestore();
      useStore.setState({ mortiseToFitCheck: real });
    }
  });
});

describe('exploded is read-only (inv 47)', () => {
  it('every control of both sections is enabled, then disabled while exploded', () => {
    openAll([stile('L', 'Left stile', 0), stile('R', 'Right stile', 17), doorRail()], 'r');
    act(() => { expect(useStore.getState().addRectTenon('r', 'max', F)).toBeNull(); });
    act(() => { expect(useStore.getState().addMortise('r', { face: 'thickness', from: 'min', along: 'length', alongFrom: 'min', station: 4,
      acrossFrom: 'min', inset: 1.5, long: 1, short: 0.25, depth: 0.25 })).toBeNull(); });
    const controls = () => ['Tenon at the length max end', 'Add tenon', 'Mortise 1', 'Add mortise'].flatMap((n) => {
      const g = group(n);
      return [...within(g).queryAllByRole('button'), ...within(g).queryAllByRole('textbox'), ...within(g).queryAllByRole('combobox')];
    });
    expect(controls().length).toBeGreaterThan(15);
    for (const c of controls()) expect(c).toBeEnabled();
    act(() => useStore.getState().setExplode(1));
    for (const c of controls()) expect(c).toBeDisabled();
    act(() => useStore.getState().setExplode(0));
  });
});

describe('copy review fu 737 and fu 749', () => {
  it('fu 749: on a LEANING part the Add form shows the lean refusal before the click and Add is disabled; nothing is stored', async () => {
    const user = userEvent.setup();
    open(createBoard({ id: 'p', name: 'Leg', posture: 'upright', length: 16, width: 1.5, thickness: 1.5, lean: { x: 0.1, z: 0, face: 'width' } }));
    const form = group('Add tenon');
    expect(within(form).getByText(rectTenonLeaning('Leg'))).toBeInTheDocument();
    expect(within(form).queryByText(/The part grows by/)).toBeNull();
    const add = within(form).getByRole('button', { name: 'Add tenon' });
    expect(add).toBeDisabled();
    await user.click(add);
    expect('rectTenons' in stored()).toBe(false);
    expect(useStore.getState().past.length).toBe(0);
  });
  it('a stored tenon is titled by its end (as Round tenons)', () => {
    open(part({ rectTenons: [tenon] }));
    expect(within(group('Tenon at the length min end')).getByText('Length min end')).toBeInTheDocument();
  });
  it('every stored-mortise field names the mortise', () => {
    open(part({ mortises: [mortise] }));
    const row = group('Mortise 1');
    for (const label of ['Mortise station', 'Mortise inset', 'Mortise length', 'Mortise width', 'Mortise depth']) {
      expect(within(row).getByLabelText(label)).toBeInTheDocument();
    }
    expect(within(row).getByLabelText('Mortise length')).toHaveValue('1"');
    expect(within(row).getByLabelText('Mortise width')).toHaveValue('1/4"');
  });
});


describe('the relation words (through-tenons spec §7.3)', () => {
  const trestle = (len: number) => {
    const m: Mortise = { id: 'm', face: 'width', from: 'max', along: 'length', alongFrom: 'min', station: 11.5, acrossFrom: 'min', inset: 0.75, long: 0.5, short: 0.5, through: true };
    const t: RectTenon = { id: 't0', end: 'min', length: len, width: 0.5, widthFrom: 'min', widthInset: 1.25, thickness: 0.5, thicknessFrom: 'min', thicknessInset: 0.125 };
    const post = createBoard({ id: 'a', name: 'Post A', posture: 'upright', length: 30, width: 1.5, thickness: 1.5, position: [-6.75, 0, -0.75], mortises: [m] });
    const rail = createBoard({ id: 'r', name: 'Rail', posture: 'on-edge', rotation: 0, length: 10.5 + len, width: 3, thickness: 0.75, position: [-5.25 - len, 10, -0.375], rectTenons: [t] });
    return { boards: [post, rail], tenon: t };
  };
  it('the Properties tenon line ends with proud/flush/short for a seated through tenon, and the cut list line does not', () => {
    const { boards, tenon: t } = trestle(1.75);
    openAll(boards, 'r');
    const line = rectTenonLine(world('r'), t, IMPERIAL);
    expect(screen.getByText(`${line}, proud 1/4"`)).toBeInTheDocument();
  });
  it('fu 752: a wedged tenon whose wedges spread across the post\'s grain is noted under its line, naming the post; along it, not', () => {
    const wedge = (grain: Board['grain']) => {
      const { boards } = trestle(1.75);
      return [{ ...boards[0]!, grain }, { ...boards[1]!, rectTenons: rectTenonsOf(boards[1]!).map((t) => ({ ...t, wedges: 1 as const, wedgeDepth: 0.5, wedgeKerf: 1 / 16 })) }];
    };
    openAll(wedge('width'), 'r');
    expect(screen.getByText(wedgesAcrossGrainNote('Post A'))).toBeInTheDocument();
    cleanup();
    openAll(wedge('length'), 'r');
    expect(screen.queryByText(wedgesAcrossGrainNote('Post A'))).toBeNull();
    expect(screen.getByText(/proud 1\/4"/)).toBeInTheDocument();
  });
  it('a tenon seated in no through mortise keeps the plain line', () => {
    const b = part({ rectTenons: [tenon] });
    open(b);
    expect(screen.getByText(rectTenonLine(b, tenon, IMPERIAL))).toBeInTheDocument();
  });
});

describe('Wedges and Through (through-tenons spec §6.1)', () => {
  const metricOpen = (b: Board) => {
    reset();
    useStore.getState().replaceDocument(migrateDocument({ ...createDocument('T'), units: METRIC, boards: [b] }));
    useStore.getState().selectBoard(b.id);
    render(<Properties />);
  };
  it('the Wedges select starts at None with no kerf fields; choosing 2 shows 3/4 of the length and a 1/16" kerf', async () => {
    const user = userEvent.setup();
    open(rail());
    const form = group('Add tenon');
    const select = within(form).getByLabelText('Tenon wedges') as HTMLSelectElement;
    expect([...select.options].map((o) => o.text)).toEqual(['None', '1', '2', '3']);
    expect(select).toHaveValue('0');
    expect(within(form).queryByLabelText('Tenon kerf depth')).toBeNull();
    expect(within(form).queryByLabelText('Tenon kerf width')).toBeNull();
    await user.selectOptions(select, '2');
    expect(within(form).getByLabelText('Tenon kerf depth')).toHaveValue('3/4"');
    expect(within(form).getByLabelText('Tenon kerf width')).toHaveValue('1/16"');
    // The depth follows the length until typed.
    await type(user, within(form).getByLabelText('Tenon length'), '1-1/2');
    expect(within(form).getByLabelText('Tenon kerf depth')).toHaveValue('1-1/8"');
    await user.selectOptions(select, '0');
    expect(within(form).queryByLabelText('Tenon kerf depth')).toBeNull();
  });
  it('metric: the kerf width defaults to 2 mm', async () => {
    const user = userEvent.setup();
    metricOpen(rail());
    const form = group('Add tenon');
    await user.selectOptions(within(form).getByLabelText('Tenon wedges'), '2');
    expect(within(form).getByLabelText('Tenon kerf width')).toHaveValue('2 mm');
  });
  it('Add tenon with 3 wedges stores the three fields; with None stores none', async () => {
    const user = userEvent.setup();
    open(rail());
    const form = group('Add tenon');
    await user.selectOptions(within(form).getByLabelText('Tenon wedges'), '3');
    await user.click(within(form).getByRole('button', { name: 'Add tenon' }));
    const t = rectTenonsOf(stored())[0]!;
    expect([t.wedges, t.wedgeDepth, t.wedgeKerf]).toEqual([3, 0.75, 1 / 16]);
    expect(screen.getByText(/3 wedge kerfs 3\/4" deep, 1\/16" kerf — make 3 wedges per tenon/)).toBeInTheDocument();
  });
  it('a stored wedged tenon: None removes the keys; a Length shrink under the kerf depth is refused at the field', async () => {
    const user = userEvent.setup();
    open(part({ length: 20, rectTenons: [{ ...tenon, length: 1, width: 1, thickness: 0.25, wedges: 2, wedgeDepth: 0.75, wedgeKerf: 1 / 16 }] }));
    const row = () => group('Tenon at the length min end');
    expect(within(row()).getByLabelText('Tenon kerf depth')).toHaveValue('3/4"');
    await type(user, within(row()).getByLabelText('Tenon length'), '1/2');
    expect(within(row()).getByRole('alert')).toHaveTextContent(rectTenonFaultText('wedges'));
    expect(rectTenonsOf(stored())[0]!.length).toBe(1);
    await user.selectOptions(within(row()).getByLabelText('Tenon wedges'), '0');
    const t = rectTenonsOf(stored())[0]!;
    expect(['wedges', 'wedgeDepth', 'wedgeKerf'].filter((k) => k in t)).toEqual([]);
    expect(useStore.getState().past.length).toBe(1);
  });
  // fu 1053 (schema 56 spec W7): the wedges' wood and fat end, shown only while Wedges is not None.
  const wedgedPart = (over: Partial<RectTenon> = {}) =>
    part({ length: 20, rectTenons: [{ ...tenon, length: 1, width: 1, thickness: 0.25, wedges: 2, wedgeDepth: 0.75, wedgeKerf: 1 / 16, widthInset: 0.25, ...over }] });
  it('fu 1053: Wedge wood lists Same as the part then the catalog; a pick stores the id, Same as the part removes it', async () => {
    const user = userEvent.setup();
    open(wedgedPart());
    const row = () => group('Tenon at the length min end');
    const wood = within(row()).getByLabelText('Wedge wood') as HTMLSelectElement;
    expect([...wood.options].map((o) => o.text).slice(0, 2)).toEqual(['Same as the part', 'Pine']);
    expect(Array.from(wood.options).map((o) => o.value)).not.toContain('glass');
    expect(wood).toHaveValue('');
    await user.selectOptions(wood, 'walnut');
    expect(rectTenonsOf(stored())[0]!.wedgeMaterial).toBe('walnut');
    await user.selectOptions(within(row()).getByLabelText('Wedge wood'), '');
    expect('wedgeMaterial' in rectTenonsOf(stored())[0]!).toBe(false);
    expect(useStore.getState().past.length).toBe(2);
  });
  it('fu 1053: Wedge fat end is blank for Auto; a typed length stores it; at or under the kerf is refused; blank clears it', async () => {
    const user = userEvent.setup();
    open(wedgedPart());
    const row = () => group('Tenon at the length min end');
    const fat = () => within(row()).getByLabelText('Wedge fat end');
    expect(fat()).toHaveValue('');
    await type(user, fat(), '1/4');
    expect(rectTenonsOf(stored())[0]!.wedgeFat).toBe(0.25);
    await type(user, fat(), '1/16');
    expect(within(row()).getByText('Type a length thicker than the kerf, or leave it blank for Auto.')).toBeInTheDocument();
    expect(rectTenonsOf(stored())[0]!.wedgeFat).toBe(0.25);
    await user.clear(fat());
    await user.type(fat(), '{Enter}');
    expect('wedgeFat' in rectTenonsOf(stored())[0]!).toBe(false);
  });
  it('fu 1053 (W3): widening the kerf to a typed fat end is refused at the field in the fat end\'s words', async () => {
    const user = userEvent.setup();
    open(wedgedPart({ wedgeFat: 1 / 8 }));
    const row = () => group('Tenon at the length min end');
    await type(user, within(row()).getByLabelText('Tenon kerf width'), '1/8');
    expect(within(row()).getByRole('alert')).toHaveTextContent(rectTenonFaultText('wedge-fat'));
    expect(rectTenonsOf(stored())[0]!.wedgeKerf).toBe(1 / 16);
  });
  it('fu 1053: None clears the wood and fat end with the kerfs; with None neither field shows', async () => {
    const user = userEvent.setup();
    open(wedgedPart({ wedgeMaterial: 'walnut', wedgeFat: 0.25 }));
    const row = () => group('Tenon at the length min end');
    expect(within(row()).getByLabelText('Wedge wood')).toHaveValue('walnut');
    expect(within(row()).getByLabelText('Wedge fat end')).toHaveValue('1/4"');
    await user.selectOptions(within(row()).getByLabelText('Tenon wedges'), '0');
    const t = rectTenonsOf(stored())[0]!;
    expect(['wedges', 'wedgeDepth', 'wedgeKerf', 'wedgeMaterial', 'wedgeFat'].filter((k) => k in t)).toEqual([]);
    expect(within(row()).queryByLabelText('Wedge wood')).toBeNull();
    expect(within(row()).queryByLabelText('Wedge fat end')).toBeNull();
    // and a later count keeps them gone (the part's own, Auto)
    await user.selectOptions(within(row()).getByLabelText('Tenon wedges'), '1');
    expect(within(row()).getByLabelText('Wedge wood')).toHaveValue('');
  });
  it('fu 1053: Add tenon stores a picked wood and fat end; dropping to None in the form drops them', async () => {
    const user = userEvent.setup();
    open(rail());
    const form = group('Add tenon');
    await user.selectOptions(within(form).getByLabelText('Tenon wedges'), '2');
    await user.selectOptions(within(form).getByLabelText('Wedge wood'), 'cherry');
    await type(user, within(form).getByLabelText('Wedge fat end'), '3/16');
    await user.click(within(form).getByRole('button', { name: 'Add tenon' }));
    expect(rectTenonsOf(stored())[0]).toMatchObject({ wedges: 2, wedgeMaterial: 'cherry', wedgeFat: 3 / 16 });
    const form2 = group('Add tenon');
    await user.selectOptions(within(form2).getByLabelText('Tenon wedges'), '2');
    await user.selectOptions(within(form2).getByLabelText('Wedge wood'), 'walnut');
    await user.selectOptions(within(form2).getByLabelText('Tenon wedges'), '0');
    await user.click(within(form2).getByRole('button', { name: 'Add tenon' }));
    const t = rectTenonsOf(stored())[1]!;
    expect(['wedges', 'wedgeMaterial', 'wedgeFat'].filter((k) => k in t)).toEqual([]);
  });
  const blind: Mortise = { ...mortise, depth: 0.625 };
  it('Through disables Depth and shows the derived depth; unchecking restores the blind depth, one undo entry each', async () => {
    const user = userEvent.setup();
    open(part({ mortises: [blind] }));
    const row = () => group('Mortise 1');
    expect(within(row()).getByLabelText('Mortise depth')).toBeEnabled();
    await user.click(within(row()).getByLabelText('Mortise through'));
    const m = mortisesOf(stored())[0]!;
    expect(m.through).toBe(true);
    expect('depth' in m).toBe(false);
    // The 1-1/2" part along the width face.
    expect(within(row()).getByLabelText('Mortise depth')).toBeDisabled();
    expect(within(row()).getByLabelText('Mortise depth')).toHaveValue('1-1/2"');
    expect(useStore.getState().past.length).toBe(1);
    await user.click(within(row()).getByLabelText('Mortise through'));
    const back = mortisesOf(stored())[0]!;
    expect('through' in back).toBe(false);
    expect(back.depth).toBe(0.625);
    expect(useStore.getState().past.length).toBe(2);
  });
  it('a depth typed on a blind mortise is the one Through OFF restores', async () => {
    const user = userEvent.setup();
    open(part({ mortises: [blind] }));
    const row = () => group('Mortise 1');
    await type(user, within(row()).getByLabelText('Mortise depth'), '3/4');
    await user.click(within(row()).getByLabelText('Mortise through'));
    await user.click(within(row()).getByLabelText('Mortise through'));
    expect(mortisesOf(stored())[0]!.depth).toBe(0.75);
  });
  it('Add mortise: Through disables Depth (shows the part\'s depth) and stores a mortise with no depth', async () => {
    const user = userEvent.setup();
    open(part());
    const form = group('Add mortise');
    await user.click(within(form).getByLabelText('Mortise through'));
    expect(within(form).getByLabelText('Mortise depth')).toBeDisabled();
    expect(within(form).getByLabelText('Mortise depth')).toHaveValue('1-1/2"');
    await user.click(within(form).getByRole('button', { name: 'Add mortise' }));
    const m = mortisesOf(stored())[0]!;
    expect(m.through).toBe(true);
    expect('depth' in m).toBe(false);
    expect(within(form).getByLabelText('Mortise through')).not.toBeChecked();
  });
  it('Through off that the store refuses shows its sentence on the mortise section and stays through', async () => {
    const user = userEvent.setup();
    // 3/4" thick: the 1-1/16" size default depth breaks out.
    open(part({ width: 0.75, thickness: 1.5, mortises: [{ ...mortise, through: true, depth: undefined } as Mortise] }));
    delete (stored().mortises![0] as { depth?: number }).depth;
    await user.click(within(group('Mortise 1')).getByLabelText('Mortise through'));
    expect(screen.getByRole('alert')).toHaveTextContent(mortiseFaultText('breaks-out'));
    expect(mortisesOf(stored())[0]!.through).toBe(true);
    expect(useStore.getState().past.length).toBe(0);
  });
  it('a refused typed depth is not the one Through off restores', async () => {
    const user = userEvent.setup();
    open(part({ mortises: [blind] }));
    const row = () => group('Mortise 1');
    await type(user, within(row()).getByLabelText('Mortise depth'), '9');
    await user.click(within(row()).getByLabelText('Mortise through'));
    await user.click(within(row()).getByLabelText('Mortise through'));
    expect(mortisesOf(stored())[0]!.depth).toBe(0.625);
  });
  it('a Wedges choice the store refuses shows its sentence', async () => {
    const user = userEvent.setup();
    open(part({ length: 20, rectTenons: [{ ...tenon, length: 1 / 16, width: 1, widthInset: 0.25, thickness: 0.25 }] }));
    await user.selectOptions(within(group('Tenon at the length min end')).getByLabelText('Tenon wedges'), '2');
    expect(screen.getByRole('alert')).toHaveTextContent(rectTenonFaultText('wedges'));
    expect(rectTenonsOf(stored())[0]!.wedges).toBeUndefined();
  });
  it('Add tenon is not left disabled by a refused kerf field once Wedges is None', async () => {
    const user = userEvent.setup();
    open(rail());
    const form = group('Add tenon');
    await user.selectOptions(within(form).getByLabelText('Tenon wedges'), '2');
    await type(user, within(form).getByLabelText('Tenon kerf depth'), 'abc');
    expect(within(form).getByRole('button', { name: 'Add tenon' })).toBeDisabled();
    await user.selectOptions(within(form).getByLabelText('Tenon wedges'), '0');
    expect(within(form).getByRole('button', { name: 'Add tenon' })).toBeEnabled();
  });
});

describe('Haunch (haunched tenons spec §6.1)', () => {
  const haunchOptions = (select: HTMLElement) => Array.from((select as HTMLSelectElement).options).map((o) => o.textContent);
  const keys = (t: RectTenon) => Object.keys(t).filter((k) => k.startsWith('haunch'));

  it('the Haunch select starts at None with no haunch fields; a side shows Haunch length (a third of the tenon, to the grid) and stops short 0', async () => {
    const user = userEvent.setup();
    open(rail());
    const form = group('Add tenon');
    const select = within(form).getByLabelText('Tenon haunch') as HTMLSelectElement;
    expect(select.value).toBe('');
    expect(haunchOptions(select)).toEqual(['None', 'Toward the width max side', 'Toward the width min side']);
    expect(within(form).queryByLabelText('Tenon haunch length')).toBeNull();
    await user.selectOptions(select, 'max');
    expect(within(form).getByLabelText('Tenon haunch length')).toHaveValue('5/16"');
    expect(within(form).getByLabelText('Tenon haunch stops short by')).toHaveValue('0"');
    await user.click(within(form).getByRole('button', { name: 'Add tenon' }));
    const t = rectTenonsOf(stored())[0]!;
    expect([t.haunchFrom, t.haunchInset, t.haunchLength]).toEqual(['max', 0, 0.3125]);
    expect(keys(t)).toEqual(['haunchFrom', 'haunchInset', 'haunchLength']);
  });

  it('the side offered first is the larger shoulder on a flat rail, and world-up on an on-edge one', async () => {
    const user = userEvent.setup();
    open(rail());
    // Offset toward the width max side: the min shoulder is the larger one.
    await type(user, within(group('Add tenon')).getByLabelText('Offset toward the width max side'), '1/4');
    expect(haunchOptions(within(group('Add tenon')).getByLabelText('Tenon haunch'))[1]).toBe('Toward the width min side');
    cleanup();
    open(createBoard({ id: 'e', name: 'Apron', posture: 'on-edge', length: 14, width: 3, thickness: 0.75 }));
    await type(user, within(group('Add tenon')).getByLabelText('Offset toward the width max side'), '1/4');
    // The same offset, but the width runs vertically: the first side is the top one, not the larger shoulder's.
    expect(haunchOptions(within(group('Add tenon')).getByLabelText('Tenon haunch'))).toEqual(['None', 'Toward the top edge', 'Toward the bottom edge']);
  });

  it('a stored haunched tenon: editing another field keeps the haunch; None removes all three keys in one undo entry', async () => {
    const user = userEvent.setup();
    const H = { haunchFrom: 'max' as const, haunchInset: 0, haunchLength: 0.5 };
    open(part({ length: 20, width: 3, rectTenons: [{ ...tenon, length: 1, ...H }] }));
    const row = () => group('Tenon at the length min end');
    expect(within(row()).getByLabelText('Tenon haunch')).toHaveValue('max');
    expect(within(row()).getByLabelText('Tenon haunch length')).toHaveValue('1/2"');
    await type(user, within(row()).getByLabelText('Tenon haunch stops short by'), '1/8');
    expect(rectTenonsOf(stored())[0]!.haunchInset).toBe(0.125);
    await type(user, within(row()).getByLabelText('Tenon thickness'), '3/8');
    expect(keys(rectTenonsOf(stored())[0]!)).toEqual(['haunchFrom', 'haunchInset', 'haunchLength']);
    const past = useStore.getState().past.length;
    await user.selectOptions(within(row()).getByLabelText('Tenon haunch'), '');
    expect(keys(rectTenonsOf(stored())[0]!)).toEqual([]);
    expect(useStore.getState().past.length).toBe(past + 1);
  });

  it('Tenon haunch stops short accepts 0 (to the edge): stored on a stopped haunch, and in the Add form', async () => {
    const user = userEvent.setup();
    open(part({ length: 20, width: 3, rectTenons: [{ ...tenon, length: 1, haunchFrom: 'max', haunchInset: 0.125, haunchLength: 0.5 }] }));
    const row = group('Tenon at the length min end');
    await type(user, within(row).getByLabelText('Tenon haunch stops short by'), '0');
    expect(within(row).queryByRole('alert')).toBeNull();
    expect(rectTenonsOf(stored())[0]!.haunchInset).toBe(0);
    cleanup();
    open(rail());
    const form = group('Add tenon');
    await user.selectOptions(within(form).getByLabelText('Tenon haunch'), 'max');
    await type(user, within(form).getByLabelText('Tenon haunch stops short by'), '0');
    expect(within(form).queryByRole('alert')).toBeNull();
    expect(within(form).getByRole('button', { name: 'Add tenon' })).toBeEnabled();
  });

  it('a Length shrink under the haunch is refused at the field with the haunch sentence', async () => {
    const user = userEvent.setup();
    open(part({ length: 20, width: 3, rectTenons: [{ ...tenon, length: 1, haunchFrom: 'max', haunchInset: 0, haunchLength: 0.5 }] }));
    await type(user, within(group('Tenon at the length min end')).getByLabelText('Tenon length'), '1/2');
    expect(within(group('Tenon at the length min end')).getByRole('alert')).toHaveTextContent(rectTenonFaultText('haunch'));
    expect(rectTenonsOf(stored())[0]!.length).toBe(1);
  });

  it('a Haunch choice the store refuses shows its sentence', async () => {
    const user = userEvent.setup();
    open(part({ length: 20, width: 3, rectTenons: [{ ...tenon, length: 1 / 16 }] }));
    await user.selectOptions(within(group('Tenon at the length min end')).getByLabelText('Tenon haunch'), 'max');
    expect(screen.getByRole('alert')).toHaveTextContent(rectTenonFaultText('haunch'));
    expect(keys(rectTenonsOf(stored())[0]!)).toEqual([]);
  });

  it('Add tenon shows the haunch refusal in place of the grow note and disables Add; a refused field is ignored once Haunch is None', async () => {
    const user = userEvent.setup();
    open(rail());
    const form = group('Add tenon');
    await user.selectOptions(within(form).getByLabelText('Tenon haunch'), 'max');
    await type(user, within(form).getByLabelText('Tenon haunch length'), '1');
    expect(within(form).getByText(rectTenonFaultText('haunch'))).toBeInTheDocument();
    expect(within(form).getByRole('button', { name: 'Add tenon' })).toBeDisabled();
    await type(user, within(form).getByLabelText('Tenon haunch length'), 'abc');
    await user.selectOptions(within(form).getByLabelText('Tenon haunch'), '');
    expect(within(form).getByRole('button', { name: 'Add tenon' })).toBeEnabled();
  });

  it('a stepped mortise shows its step in the bench line, read-only (no haunch control); the controls are locked while exploded', () => {
    const b = part({ length: 20, width: 3, mortises: [{ ...mortise, haunchSide: 'max', haunchLong: 0.5, haunchDepth: 0.25 }] });
    open(b);
    expect(screen.getByText(/with a 1\/2" haunch slot at the .*, 1\/4" deep/)).toBeInTheDocument();
    expect(within(group('Mortise 1')).queryByLabelText(/haunch/i)).toBeNull();
    act(() => useStore.getState().setExplode(1));
    expect(within(group('Add tenon')).getByLabelText('Tenon haunch')).toBeDisabled();
    act(() => useStore.getState().setExplode(0));
  });
});


describe('copy review fu 756: the panel passes the world to the words', () => {
  it('the Mortise to fit readout reads the slot at the top end for an upright receiver', () => {
    openAll([stile('L', 'Left stile', 0), stile('R', 'Right stile', 17), doorRail()], 'r');
    act(() => { expect(useStore.getState().addRectTenon('r', 'max', F)).toBeNull(); });
    act(() => {
      const d = useStore.getState().doc;
      const hauncher = (b: Board): Board => ({ ...b, rectTenons: rectTenonsOf(b).map((t) => ({ ...t, haunchFrom: 'max' as const, haunchInset: 0, haunchLength: 0.25 })) });
      useStore.getState().replaceDocument({ ...d, boards: d.boards.map((b) => (b.id === 'r' ? hauncher(b as Board) : b)) });
      useStore.getState().selectBoard('r');
    });
    const row = group('Tenon at the length max end');
    expect(within(row).getByText(/haunch slot at the (top|bottom) end, /)).toBeInTheDocument();
    expect(within(row).getByText(/haunch slot at the top end, /)).toBeInTheDocument();
  });
  it('a kept stepped-mortise fault is noted with the step sentence', () => {
    open(part({ mortises: [{ ...mortise, haunchSide: 'min', haunchLong: 0.75, haunchDepth: 0.75 }] }));
    expect(within(group('Mortise 1')).getByRole('status')).toHaveTextContent('The haunch slot must be shallower than the mortise.');
  });
});

describe('Tenon ends and Mortise ends (round-edged cut tenons fu 926, spec §8)', () => {
  const opts = (select: HTMLElement) => Array.from((select as HTMLSelectElement).options).map((o) => o.textContent);
  afterEach(() => cleanup());
  it('Add tenon: a Tenon edges select, Square / Round; Round adds a round tenon; Haunch disabled under Round', async () => {
    const user = userEvent.setup();
    open(rail());
    const form = group('Add tenon');
    const ends = within(form).getByLabelText('Tenon edges') as HTMLSelectElement;
    expect(opts(ends)).toEqual(['Square', 'Round']);
    expect(ends.value).toBe('square');
    await user.selectOptions(ends, 'round');
    expect(within(form).getByLabelText('Tenon haunch')).toBeDisabled();
    await user.click(within(form).getByRole('button', { name: 'Add tenon' }));
    expect(rectTenonsOf(stored())[0]!.ends).toBe('round');
  });
  it('a stored tenon: Round and back to Square through updateRectTenon; Ends disabled while a haunch is set', async () => {
    const user = userEvent.setup();
    open({ ...rail(), rectTenons: [{ ...tenon }] });
    const g = group('Tenon at the length min end');
    await user.selectOptions(within(g).getByLabelText('Tenon edges'), 'round');
    expect(rectTenonsOf(stored())[0]!.ends).toBe('round');
    expect(screen.getByText(/^Round-edged tenon /)).toBeTruthy();
    await user.selectOptions(within(group('Tenon at the length min end')).getByLabelText('Tenon edges'), 'square');
    expect('ends' in rectTenonsOf(stored())[0]!).toBe(false);
    cleanup();
    open({ ...rail(), rectTenons: [{ ...tenon, haunchFrom: 'max', haunchInset: 0, haunchLength: 0.25 }] });
    expect(within(group('Tenon at the length min end')).getByLabelText('Tenon edges')).toBeDisabled();
  });
  it('a length edit keeps ends (Review Focus 5)', () => {
    open({ ...rail(), rectTenons: [{ ...tenon, ends: 'round' }] });
    const t = rectTenonsOf(stored())[0]!;
    expect(useStore.getState().updateRectTenon('p', t.id, { length: 0.75, width: 2, thickness: 0.25, widthOffset: 0, thicknessOffset: 0, ends: 'round' })).toBeNull();
    expect(rectTenonsOf(stored())[0]!.ends).toBe('round');
    expect(rectTenonsOf(stored())[0]!.length).toBe(0.75);
  });
  it('a stored mortise: a Mortise ends select writes ends; Add mortise takes Round', async () => {
    const user = userEvent.setup();
    open(part({ mortises: [mortise] }));
    const g = group('Mortise 1');
    expect(opts(within(g).getByLabelText('Mortise ends'))).toEqual(['Square', 'Round']);
    await user.selectOptions(within(g).getByLabelText('Mortise ends'), 'round');
    expect(mortisesOf(stored())[0]!.ends).toBe('round');
    const add = group('Add mortise');
    await user.selectOptions(within(add).getByLabelText('Mortise ends'), 'round');
    await user.click(within(add).getByRole('button', { name: 'Add mortise' }));
    expect(mortisesOf(stored())[1]!.ends).toBe('round');
  });
  it('a stepped stored mortise: Mortise ends disabled', () => {
    open(part({ mortises: [{ ...mortise, haunchSide: 'max', haunchLong: 0.25, haunchDepth: 0.25 }] }));
    expect(within(group('Mortise 1')).getByLabelText('Mortise ends')).toBeDisabled();
  });
});

describe('Peg wood (fu 1067)', () => {
  afterEach(() => cleanup());
  const seatedDoor = () => {
    openAll([stile('L', 'Left stile', 0), stile('R', 'Right stile', 17), doorRail()], 'r');
    act(() => { expect(useStore.getState().addRectTenon('r', 'max', F)).toBeNull(); });
    act(() => { expect(useStore.getState().mortiseToFit('r', rectTenonsOf(world('r'))[0]!.id)).toBeNull(); });
  };
  const block = () => within(group('Tenon at the length max end')).getByRole('group', { name: DRAWBORE_TEXT.heading });
  const peg = () => within(block()).getByLabelText(DRAWBORE_TEXT.pegWood);
  const pegOf = () => mortisesOf(world('R'))[0]!.pegMaterial;
  const pin = async (user: ReturnType<typeof userEvent.setup>) => user.selectOptions(within(block()).getByLabelText(DRAWBORE_TEXT.pin), String(1 / 4));

  it('an unpinned joint shows no Peg wood select', () => {
    seatedDoor();
    expect(within(block()).queryByLabelText(DRAWBORE_TEXT.pegWood)).toBeNull();
  });

  it("lists Same as the mortised part, then the catalog's solid materials only", async () => {
    const user = userEvent.setup();
    seatedDoor();
    await pin(user);
    const values = within(peg()).getAllByRole('option').map((o) => (o as HTMLOptionElement).value);
    expect(values[0]).toBe('');
    expect(within(peg()).getAllByRole('option')[0]!).toHaveTextContent(DRAWBORE_TEXT.pegSame);
    expect(values.length).toBeGreaterThan(1);
    expect(values.slice(1).every((id) => materialKind(id) === 'solid')).toBe(true);
    expect(values.some((id) => id.startsWith('sheet-') || id === 'plywood')).toBe(false);
  });

  it('a pick stores the id on the mortise; Same as the mortised part removes it', async () => {
    const user = userEvent.setup();
    seatedDoor();
    await pin(user);
    const id = within(peg()).getAllByRole('option').map((o) => (o as HTMLOptionElement).value)[1]!;
    await user.selectOptions(peg(), id);
    expect(pegOf()).toBe(id);
    expect(peg()).toHaveValue(id);
    await user.selectOptions(peg(), '');
    expect(pegOf()).toBeUndefined();
  });

  it('every other pin control keeps the pick', async () => {
    const user = userEvent.setup();
    // A 1-1/2" Right stile: a stopped bore (bored from min, depth to the far cheek) leaves skin in it, which the 3/4" door's does not.
    openAll([stile('L', 'Left stile', 0), createBoard({ id: 'R', name: 'Right stile', posture: 'upright', length: 30, width: 3, thickness: 1.5, position: [17, 0, 0] }), doorRail()], 'r');
    act(() => { expect(useStore.getState().addRectTenon('r', 'max', F)).toBeNull(); });
    act(() => { expect(useStore.getState().mortiseToFit('r', rectTenonsOf(world('r'))[0]!.id)).toBeNull(); });
    await pin(user);
    const id = within(peg()).getAllByRole('option').map((o) => (o as HTMLOptionElement).value)[1]!;
    await user.selectOptions(peg(), id);
    const b = () => within(block());
    const halvesJson = () => JSON.stringify([mortisesOf(world('R')), rectTenonsOf(world('r'))]);
    // Each step must LAND (the stored halves change: a refused edit or a no-op would pass `kept` vacuously) and keep the pick.
    const step = async (act: () => Promise<unknown>) => {
      const was = halvesJson();
      await act();
      expect(halvesJson()).not.toBe(was);
      expect(screen.queryAllByRole('alert')).toHaveLength(0);
      expect(pegOf()).toBe(id);
      expect(peg()).toHaveValue(id);
    };
    await step(() => user.selectOptions(b().getByLabelText(DRAWBORE_TEXT.runs), 'stopped'));
    expect(mortisesOf(world('R'))[0]!.pinDepth).toBeDefined();
    await step(() => type(user, b().getByLabelText(DRAWBORE_TEXT.depth), '1-1/8'));
    expect(mortisesOf(world('R'))[0]!.pinDepth).toBe(1.125);
    await step(() => type(user, b().getByLabelText(DRAWBORE_TEXT.along), '-1/8'));
    expect(mortisesOf(world('R'))[0]!.pinOffset).toBe(-1 / 8);
    await step(() => user.selectOptions(b().getByLabelText(DRAWBORE_TEXT.runs), 'through'));
    expect('pinDepth' in mortisesOf(world('R'))[0]!).toBe(false);
    await step(() => user.selectOptions(b().getByLabelText(DRAWBORE_TEXT.pin), String(5 / 16)));
    await step(() => type(user, b().getByLabelText(DRAWBORE_TEXT.draw), '1/8'));
    await step(() => user.selectOptions(b().getByLabelText(DRAWBORE_TEXT.from), 'max'));
    await step(() => user.selectOptions(b().getByLabelText(DRAWBORE_TEXT.from), 'min'));
    await step(() => user.selectOptions(b().getByLabelText(DRAWBORE_TEXT.pins), 'two'));
    await step(() => type(user, b().getByLabelText(DRAWBORE_TEXT.spacing), '1/2'));
    await step(() => type(user, b().getByLabelText(DRAWBORE_TEXT.stagger), '1/16'));
    await step(() => user.selectOptions(b().getByLabelText(DRAWBORE_TEXT.pins), 'one'));
  });

  it('a pick whose material left the catalog reads Same as the mortised part, and a later pin change still works', async () => {
    const user = userEvent.setup();
    seatedDoor();
    await pin(user);
    const id = within(peg()).getAllByRole('option').map((o) => (o as HTMLOptionElement).value)[1]!;
    await user.selectOptions(peg(), id);
    // The document now stores an id the catalog does not know (a hand-edited file would be repaired on load; this is the render rule).
    act(() => useStore.setState((s) => ({ doc: { ...s.doc, boards: s.doc.boards.map((x) => (x.id === 'R'
      ? { ...x, mortises: mortisesOf(x as Board).map((q) => ({ ...q, pegMaterial: 'gone-wood' })) } : x)) } })));
    expect(peg()).toHaveValue('');
    await user.selectOptions(within(block()).getByLabelText(DRAWBORE_TEXT.pin), String(5 / 16));
    expect(screen.queryAllByRole('alert')).toHaveLength(0);
    expect(pegOf()).toBeUndefined();
  });

  it('choosing None removes the pin and the pick', async () => {
    const user = userEvent.setup();
    seatedDoor();
    await pin(user);
    await user.selectOptions(peg(), within(peg()).getAllByRole('option').map((o) => (o as HTMLOptionElement).value)[1]!);
    await user.selectOptions(within(block()).getByLabelText(DRAWBORE_TEXT.pin), '');
    expect(pegOf()).toBeUndefined();
    expect(mortisesOf(world('R'))[0]!.pinDiameter).toBeUndefined();
    expect(within(block()).queryByLabelText(DRAWBORE_TEXT.pegWood)).toBeNull();
  });
});

describe('Peg wood on a sheet-good mortised part (fu 1072)', () => {
  afterEach(() => cleanup());
  const seatedOn = (material: string) => {
    const R = createBoard({ id: 'R', name: 'Right stile', posture: 'upright', length: 30, width: 3, thickness: 0.75, position: [17, 0, 0], material });
    openAll([stile('L', 'Left stile', 0), R, doorRail()], 'r');
    act(() => { expect(useStore.getState().addRectTenon('r', 'max', F)).toBeNull(); });
    act(() => { expect(useStore.getState().mortiseToFit('r', rectTenonsOf(world('r'))[0]!.id)).toBeNull(); });
  };
  const block = () => within(group('Tenon at the length max end')).getByRole('group', { name: DRAWBORE_TEXT.heading });
  const pin = async (user: ReturnType<typeof userEvent.setup>) => user.selectOptions(within(block()).getByLabelText(DRAWBORE_TEXT.pin), String(1 / 4));
  const note = () => within(block()).queryByText(pegSheetNote('Plywood'));

  it('the note words the sheet by its catalog label', () => {
    expect(pegSheetNote('Plywood')).toBe('Plywood is a sheet, not solid wood: pick a solid wood for the pegs.');
  });

  it('an unpicked pin in a plywood part shows the note, as status', async () => {
    const user = userEvent.setup();
    seatedOn('plywood');
    expect(note()).toBeNull();
    await pin(user);
    expect(note()).not.toBeNull();
    expect(note()!).toHaveAttribute('role', 'status');
  });

  it('picking a solid peg wood removes the note; Same as the mortised part brings it back; the note writes nothing', async () => {
    const user = userEvent.setup();
    seatedOn('plywood');
    await pin(user);
    const before = useStore.getState().past.length;
    expect(note()).not.toBeNull();
    expect(useStore.getState().past.length).toBe(before);
    await user.selectOptions(within(block()).getByLabelText(DRAWBORE_TEXT.pegWood), 'walnut');
    expect(mortisesOf(world('R'))[0]!.pegMaterial).toBe('walnut');
    expect(note()).toBeNull();
    await user.selectOptions(within(block()).getByLabelText(DRAWBORE_TEXT.pegWood), '');
    expect(mortisesOf(world('R'))[0]!.pegMaterial).toBeUndefined();
    expect(note()).not.toBeNull();
  });

  it('a solid mortised part shows no note', async () => {
    const user = userEvent.setup();
    seatedOn('oak');
    await pin(user);
    expect(within(block()).queryByText(/is a sheet, not solid wood/)).toBeNull();
  });
});

describe('Drawbore pin (drawbore pins spec D6, D7; fu 711)', () => {
  afterEach(() => cleanup());
  /** The door with the rail's max-end tenon fitted into Right stile (seated). */
  const seatedDoor = () => {
    openAll([stile('L', 'Left stile', 0), stile('R', 'Right stile', 17), doorRail()], 'r');
    act(() => { expect(useStore.getState().addRectTenon('r', 'max', F)).toBeNull(); });
    act(() => { expect(useStore.getState().mortiseToFit('r', rectTenonsOf(world('r'))[0]!.id)).toBeNull(); });
  };
  const block = () => within(group('Tenon at the length max end')).getByRole('group', { name: DRAWBORE_TEXT.heading });
  const pinOf = () => {
    const t = rectTenonsOf(world('r'))[0]!, m = mortisesOf(world('R'))[0]!;
    return { t: [t.pinDiameter, t.pinAt], m: [m.pinDiameter, m.pinAt, m.pinFrom] };
  };

  it('shows only on a SEATED tenon', () => {
    open(rail());
    act(() => { expect(useStore.getState().addRectTenon('p', 'max', F)).toBeNull(); });
    expect(within(group('Tenon at the length max end')).queryByRole('group', { name: DRAWBORE_TEXT.heading })).toBeNull();
    cleanup();
    seatedDoor();
    expect(within(block()).getByLabelText(DRAWBORE_TEXT.pin)).toHaveValue('');
    // Unpinned: only the Pin select.
    expect(within(block()).queryByLabelText(DRAWBORE_TEXT.draw)).toBeNull();
  });

  it('in a metric project the pins and defaults are metric: 5 to 12 mm, 6 mm suggested, a 1.5 mm draw (spec D7)', async () => {
    const user = userEvent.setup();
    seatedDoor();
    act(() => useStore.getState().setUnitsDisplay('metric-mm'));
    const pin = within(block()).getByLabelText(DRAWBORE_TEXT.pin);
    expect(within(pin).getAllByRole('option').map((o) => o.textContent)).toEqual(['None', '5 mm', '6 mm (suggested)', '8 mm', '10 mm', '12 mm']);
    await user.selectOptions(pin, String(6 / 25.4));
    const { t, m } = pinOf();
    expect(t[0]).toBe(6 / 25.4);
    expect(m[1]! as number - (t[1]! as number)).toBeCloseTo(1.5 / 25.4, 12);
    expect(m[1]).toBe(Math.min(rectTenonsOf(world('r'))[0]!.length / 2, 12 / 25.4));
  });

  it('picking 1/4" (the suggestion on a 1/4" tenon) writes BOTH parts at the defaults in one entry: 1/2" in, a 1/16" draw, the min side', async () => {
    const user = userEvent.setup();
    seatedDoor();
    const n = useStore.getState().past.length;
    const pin = within(block()).getByLabelText(DRAWBORE_TEXT.pin);
    expect(within(pin).getByRole('option', { name: '1/4" (suggested)' })).toBeInTheDocument();
    await user.selectOptions(pin, String(1 / 4));
    expect(useStore.getState().past.length).toBe(n + 1);
    expect(pinOf()).toEqual({ t: [1 / 4, 7 / 16], m: [1 / 4, 1 / 2, 'min'] });
    expect(within(block()).getByLabelText(DRAWBORE_TEXT.at)).toHaveValue('1/2"');
    expect(within(block()).getByLabelText(DRAWBORE_TEXT.draw)).toHaveValue('1/16"');
    expect(within(block()).getByText('Drawbored 1/16"')).toBeInTheDocument();
    // The sides in the mortised part's face words.
    const from = within(block()).getByLabelText(DRAWBORE_TEXT.from);
    expect(within(from).getAllByRole('option').map((o) => o.textContent)).toEqual(['Thickness face — min side', 'Thickness face — max side']);
  });

  it('the Draw field writes the tenon\'s pinAt (at − draw); Bored from writes the side; None clears both parts', async () => {
    const user = userEvent.setup();
    seatedDoor();
    await user.selectOptions(within(block()).getByLabelText(DRAWBORE_TEXT.pin), String(1 / 4));
    await type(user, within(block()).getByLabelText(DRAWBORE_TEXT.draw), '1/8');
    expect(pinOf()).toEqual({ t: [1 / 4, 3 / 8], m: [1 / 4, 1 / 2, 'min'] });
    await type(user, within(block()).getByLabelText(DRAWBORE_TEXT.at), '5/8');
    expect(pinOf()).toEqual({ t: [1 / 4, 1 / 2], m: [1 / 4, 5 / 8, 'min'] });
    await user.selectOptions(within(block()).getByLabelText(DRAWBORE_TEXT.from), 'max');
    expect(pinOf().m).toEqual([1 / 4, 5 / 8, 'max']);
    await user.selectOptions(within(block()).getByLabelText(DRAWBORE_TEXT.pin), '');
    expect(pinOf()).toEqual({ t: [undefined, undefined], m: [undefined, undefined, undefined] });
    expect(within(block()).queryByLabelText(DRAWBORE_TEXT.draw)).toBeNull();
  });

  it('a refused choice shows under its own select, inside the Drawbore pin block (fu 1066), writes nothing, and retires on the next change', async () => {
    const user = userEvent.setup();
    seatedDoor();
    await user.selectOptions(within(block()).getByLabelText(DRAWBORE_TEXT.pin), String(1 / 4));
    await type(user, within(block()).getByLabelText(DRAWBORE_TEXT.at), '1/4');
    const doc = useStore.getState().doc;
    // 1/2" at 1/4" in: the mortise's bore would break into the stile's face (the first part named, in world order).
    await user.selectOptions(within(block()).getByLabelText(DRAWBORE_TEXT.pin), String(1 / 2));
    expect(useStore.getState().doc).toBe(doc);
    const words = drawboreRefused('Right stile', mortisePinFaultText('leaves-mortise'));
    // ONE alert, in the Pin select's own field (never the section's line under the whole Tenons block).
    expect(screen.getAllByRole('alert')).toHaveLength(1);
    const pinField = within(block()).getByLabelText(DRAWBORE_TEXT.pin).closest('.field')!;
    expect(within(pinField as HTMLElement).getByRole('alert')).toHaveTextContent(words);
    expect(pinOf()).toEqual({ t: [1 / 4, 3 / 16], m: [1 / 4, 1 / 4, 'min'] });
    // A successful choice retires it.
    await user.selectOptions(within(block()).getByLabelText(DRAWBORE_TEXT.pin), String(1 / 4));
    expect(screen.queryAllByRole('alert')).toHaveLength(0);
    // A successful typed change retires a select's refusal too.
    await user.selectOptions(within(block()).getByLabelText(DRAWBORE_TEXT.pin), String(1 / 2));
    expect(screen.getAllByRole('alert')).toHaveLength(1);
    await type(user, within(block()).getByLabelText(DRAWBORE_TEXT.at), '3/8');
    expect(screen.queryAllByRole('alert')).toHaveLength(0);
  });

  it('in a groove (fu 759) the default pin is set in from the groove\'s floor, so picking a diameter is never refused', async () => {
    const user = userEvent.setup();
    seatedDoor();
    const m = mortisesOf(world('R'))[0]!;
    const across = m.face === 'width' ? 'thickness' : 'width';
    act(() => {
      const s = useStore.getState();
      s.addCut('R');
      s.updateCut('R', world('R').cuts.at(-1)!.id, { face: m.face, from: m.from, across: 'length', stopMin: 0, stopMax: 0, depth: 0.375, width: m.short,
        offset: (m.acrossFrom === 'min' ? m.inset : world('R')[across] - m.inset) - m.short / 2 });
    });
    await user.selectOptions(within(block()).getByLabelText(DRAWBORE_TEXT.pin), String(1 / 4));
    expect(screen.queryAllByRole('alert')).toHaveLength(0);
    expect(mortisesOf(world('R'))[0]!.pinAt).toBeGreaterThan(0.5);
    expect(within(block()).getByText('Drawbored 1/16"')).toBeInTheDocument();
  });

  it('Along the mortise (D11): signed, writes the mortise\'s pinOffset and the tenon\'s computed match; 0 writes no key', async () => {
    const user = userEvent.setup();
    seatedDoor();
    await user.selectOptions(within(block()).getByLabelText(DRAWBORE_TEXT.pin), String(1 / 4));
    const along = within(block()).getByLabelText(DRAWBORE_TEXT.along);
    expect(along).toHaveValue('0"');
    const n = useStore.getState().past.length;
    await type(user, along, '-1/4');
    expect(useStore.getState().past.length).toBe(n + 1);
    const m = mortisesOf(world('R'))[0]!, t = rectTenonsOf(world('r'))[0]!;
    expect(m.pinOffset).toBe(-1 / 4);
    expect(Math.abs(t.pinOffset!)).toBeCloseTo(1 / 4, 12);
    // The whole spec went with it: the other numbers unchanged.
    expect(pinOf()).toEqual({ t: [1 / 4, 7 / 16], m: [1 / 4, 1 / 2, 'min'] });
    expect(within(block()).getByText('Drawbored 1/16"')).toBeInTheDocument();
    // Another field's change sends the offset too (every change sends the WHOLE spec).
    await type(user, within(block()).getByLabelText(DRAWBORE_TEXT.draw), '1/8');
    expect(mortisesOf(world('R'))[0]!.pinOffset).toBe(-1 / 4);
    expect(within(block()).getByText('Drawbored 1/8"')).toBeInTheDocument();
    await type(user, within(block()).getByLabelText(DRAWBORE_TEXT.along), '0');
    expect('pinOffset' in mortisesOf(world('R'))[0]! || 'pinOffset' in rectTenonsOf(world('r'))[0]!).toBe(false);
  });

  it('Pins (two pins spec T8, fu 1063): One by default; Two writes the default spacing on BOTH halves in one entry; every other change keeps it; One drops it', async () => {
    const user = userEvent.setup();
    seatedDoor();
    await user.selectOptions(within(block()).getByLabelText(DRAWBORE_TEXT.pin), String(1 / 4));
    const pins = within(block()).getByLabelText(DRAWBORE_TEXT.pins);
    expect(pins).toHaveValue('one');
    expect(within(pins).getAllByRole('option').map((o) => o.textContent)).toEqual([DRAWBORE_TEXT.one, DRAWBORE_TEXT.two]);
    expect(within(block()).queryByLabelText(DRAWBORE_TEXT.spacing)).toBeNull();
    const long = mortisesOf(world('R'))[0]!.long;
    const n = useStore.getState().past.length;
    await user.selectOptions(pins, 'two');
    expect(useStore.getState().past.length).toBe(n + 1);
    const want = Math.round(long / 2 * 16) / 16;
    expect([rectTenonsOf(world('r'))[0]!.pinSpacing, mortisesOf(world('R'))[0]!.pinSpacing]).toEqual([want, want]);
    expect(within(block()).getByLabelText(DRAWBORE_TEXT.pins)).toHaveValue('two');
    expect(within(block()).getByLabelText(DRAWBORE_TEXT.spacing)).toHaveValue(formatLength(want, useStore.getState().doc.units));
    expect(within(block()).getByText('Drawbored 1/16"')).toBeInTheDocument();
    // Another field's change sends the spacing too: the pair stays a pair.
    await type(user, within(block()).getByLabelText(DRAWBORE_TEXT.draw), '1/8');
    expect(mortisesOf(world('R'))[0]!.pinSpacing).toBe(want);
    expect(rectTenonsOf(world('r'))[0]!.pinSpacing).toBe(want);
    // A crowded spacing is refused with its words, nothing written.
    const doc = useStore.getState().doc;
    await type(user, within(block()).getByLabelText(DRAWBORE_TEXT.spacing), '1/4');
    expect(useStore.getState().doc).toBe(doc);
    expect(within(block()).getByText(/The two pins are too close together/)).toBeInTheDocument();
    await type(user, within(block()).getByLabelText(DRAWBORE_TEXT.spacing), '3/4');
    expect(mortisesOf(world('R'))[0]!.pinSpacing).toBe(3 / 4);
    await user.selectOptions(within(block()).getByLabelText(DRAWBORE_TEXT.pins), 'one');
    expect('pinSpacing' in mortisesOf(world('R'))[0]! || 'pinSpacing' in rectTenonsOf(world('r'))[0]!).toBe(false);
    expect(within(block()).queryByLabelText(DRAWBORE_TEXT.spacing)).toBeNull();
    expect(within(block()).getByText('Drawbored 1/8"')).toBeInTheDocument();
  });

  it('Stagger (pin stagger spec G8, fu 1064): after Spacing while Two; signed, the mortise\'s frame; one entry; kept by every other change; refused under itself; One drops it, Two again is in line', async () => {
    const user = userEvent.setup();
    seatedDoor();
    await user.selectOptions(within(block()).getByLabelText(DRAWBORE_TEXT.pin), String(1 / 4));
    expect(within(block()).queryByLabelText(DRAWBORE_TEXT.stagger)).toBeNull();
    await user.selectOptions(within(block()).getByLabelText(DRAWBORE_TEXT.pins), 'two');
    const labels = within(block()).getAllByRole('textbox').map((x) => x.getAttribute('aria-label') ?? document.querySelector(`label[for="${x.id}"]`)?.textContent);
    expect(labels.indexOf(DRAWBORE_TEXT.stagger)).toBe(labels.indexOf(DRAWBORE_TEXT.spacing) + 1);
    const stagger = () => within(block()).getByLabelText(DRAWBORE_TEXT.stagger);
    expect(stagger()).toHaveValue('0"');
    expect('pinStagger' in mortisesOf(world('R'))[0]!).toBe(false);
    const sigma = pinSense(world('r'), rectTenonsOf(world('r'))[0]!, world('R'), mortisesOf(world('R'))[0]!);
    const n = useStore.getState().past.length;
    await type(user, stagger(), '-1/8');
    expect(useStore.getState().past.length).toBe(n + 1);
    expect([mortisesOf(world('R'))[0]!.pinStagger, rectTenonsOf(world('r'))[0]!.pinStagger]).toEqual([-1 / 8, sigma * -1 / 8]);
    expect(stagger()).toHaveValue('-1/8"');
    expect(within(block()).getByText('Drawbored 1/16"')).toBeInTheDocument();
    // Another field's change sends the stagger too.
    await type(user, within(block()).getByLabelText(DRAWBORE_TEXT.draw), '1/8');
    expect(mortisesOf(world('R'))[0]!.pinStagger).toBe(-1 / 8);
    expect(within(block()).getByText('Drawbored 1/8"')).toBeInTheDocument();
    // A stagger that runs a bore out is refused with its words under the field, nothing written.
    const doc = useStore.getState().doc;
    await type(user, stagger(), '7/8');
    expect(useStore.getState().doc).toBe(doc);
    expect(within(block()).getByText(/bores? would run out/)).toBeInTheDocument();
    // 0 is in line: no key on either half.
    await type(user, stagger(), '0');
    expect('pinStagger' in mortisesOf(world('R'))[0]! || 'pinStagger' in rectTenonsOf(world('r'))[0]!).toBe(false);
    await type(user, stagger(), '1/16');
    expect(mortisesOf(world('R'))[0]!.pinStagger).toBe(1 / 16);
    // One drops it with the spacing; Two again is a new pair, in line.
    await user.selectOptions(within(block()).getByLabelText(DRAWBORE_TEXT.pins), 'one');
    expect('pinStagger' in mortisesOf(world('R'))[0]! || 'pinStagger' in rectTenonsOf(world('r'))[0]!).toBe(false);
    expect(within(block()).queryByLabelText(DRAWBORE_TEXT.stagger)).toBeNull();
    await user.selectOptions(within(block()).getByLabelText(DRAWBORE_TEXT.pins), 'two');
    expect('pinStagger' in mortisesOf(world('R'))[0]!).toBe(false);
    expect(stagger()).toHaveValue('0"');
  });

  it('Stagger on a tenon pinned alone shows its own times σ (the mortise\'s frame), so a send keeps the bores where they are', () => {
    seatedDoor();
    // Here Mortise to fit's frame gives σ = +1; the tenon re-framed (widthFrom flipped, the inset re-solved: the same wood) gives −1.
    expect(pinSense(world('r'), rectTenonsOf(world('r'))[0]!, world('R'), mortisesOf(world('R'))[0]!)).toBe(1);
    act(() => { useStore.getState().replaceDocument({ ...useStore.getState().doc, boards: (useStore.getState().doc.boards as Board[]).map((b) => (b.id !== 'r' ? b
      : { ...b, rectTenons: rectTenonsOf(b).map((x) => ({ ...x, widthFrom: 'max' as const, widthInset: b.width - x.widthInset - x.width,
        pinDiameter: 0.25, pinAt: 0.4375, pinSpacing: 1, pinStagger: 0.125 })) })) }); });
    act(() => { useStore.getState().selectBoard('r'); });
    expect(pinSense(world('r'), rectTenonsOf(world('r'))[0]!, world('R'), mortisesOf(world('R'))[0]!)).toBe(-1);
    expect(within(block()).getByText('Pinned on one side only')).toBeInTheDocument();
    expect(within(block()).getByLabelText(DRAWBORE_TEXT.stagger)).toHaveValue('-1/8"');
  });

  it('pinned from None on a corner leg whose other mortise is already pinned: the default staggers it (D7 as amended, D11)', async () => {
    const user = userEvent.setup();
    const add = (d: SloydDocument, a: string, b: string) => {
      const ids = pairNamed(d, a, b);
      const base = { joint: 'tenons' as const, top: defaultTop(d, ids), width: 3, thickness: 0.75, tenon: defaultTenon(0.75, d.units) };
      const offset = defaultTenonOffset(d, ids, base);
      const p = apronPlan(d, ids, { ...base, offset, tenonLength: defaultTenonLength(d, ids, { ...base, offset }) });
      if (typeof p === 'string') throw new Error(p);
      return applyApronPlan(d, p);
    };
    const d = add(add(linkedTableDocument(false), 'Front left', 'Front right'), 'Front left', 'Back left');
    reset();
    useStore.getState().replaceDocument(d);
    const named = (n: string) => worldParts(useStore.getState().doc).find((b) => b.name === n)!;
    // The front apron's joint at Front left pinned centred first.
    const frontT = rectTenonsOf(named('Apron')).find((t) => t.end === 'min')!;
    act(() => { expect(useStore.getState().setDrawbore(named('Apron').id, frontT.id, { diameter: 1 / 4, at: 5 / 16, draw: 1 / 16, from: 'min', offset: 0 })).toBeNull(); });
    act(() => useStore.getState().selectBoard(named('Apron (1)').id));
    render(<Properties />);
    const side = within(group('Tenon at the length min end')).getByRole('group', { name: DRAWBORE_TEXT.heading });
    await user.selectOptions(within(side).getByLabelText(DRAWBORE_TEXT.pin), String(1 / 4));
    const leg = named('Front left');
    const sideM = mortisesOf(leg).find((m) => m.face === 'thickness')!;
    expect(sideM.pinOffset).toBe(sideM.long / 4);
    expect(mortisesOf(leg).map((m) => mortisePinFaults(leg, m))).toEqual([[], []]);
    expect(within(side).getByLabelText(DRAWBORE_TEXT.along)).toHaveValue('9/16"');
    expect(within(side).getByText(/^Drawbored/)).toBeInTheDocument();
  });

  it('Two on a corner leg whose other joint is already a centred PAIR: the pair\'s default offset clears it (T7: k = +2, 9/32" on the grid: 5/16")', async () => {
    const user = userEvent.setup();
    const add = (d: SloydDocument, a: string, b: string) => {
      const ids = pairNamed(d, a, b);
      const base = { joint: 'tenons' as const, top: defaultTop(d, ids), width: 3, thickness: 0.75, tenon: defaultTenon(0.75, d.units) };
      const offset = defaultTenonOffset(d, ids, base);
      const p = apronPlan(d, ids, { ...base, offset, tenonLength: defaultTenonLength(d, ids, { ...base, offset }) });
      if (typeof p === 'string') throw new Error(p);
      return applyApronPlan(d, p);
    };
    const d = add(add(linkedTableDocument(false), 'Front left', 'Front right'), 'Front left', 'Back left');
    reset();
    useStore.getState().replaceDocument(d);
    const named = (n: string) => worldParts(useStore.getState().doc).find((b) => b.name === n)!;
    const frontT = rectTenonsOf(named('Apron')).find((t) => t.end === 'min')!;
    act(() => { expect(useStore.getState().setDrawbore(named('Apron').id, frontT.id, { diameter: 1 / 4, at: 5 / 16, draw: 1 / 16, from: 'min', offset: 0, spacing: 9 / 8 })).toBeNull(); });
    act(() => useStore.getState().selectBoard(named('Apron (1)').id));
    render(<Properties />);
    const side = within(group('Tenon at the length min end')).getByRole('group', { name: DRAWBORE_TEXT.heading });
    await user.selectOptions(within(side).getByLabelText(DRAWBORE_TEXT.pin), String(1 / 4));
    await user.selectOptions(within(side).getByLabelText(DRAWBORE_TEXT.pins), 'two');
    const leg = named('Front left');
    const sideM = mortisesOf(leg).find((m) => m.face === 'thickness')!;
    expect([sideM.pinSpacing, sideM.pinOffset]).toEqual([9 / 8, 5 / 16]);
    expect(mortisesOf(leg).map((m) => mortisePinFaults(leg, m))).toEqual([[], []]);
    expect(within(side).getByLabelText(DRAWBORE_TEXT.along)).toHaveValue('5/16"');
    expect(within(side).getByText(/^Drawbored/)).toBeInTheDocument();
  });

  it('a pin faulted on the tenon is noted under its row (role status)', () => {
    seatedDoor();
    act(() => { expect(useStore.getState().setDrawbore('r', rectTenonsOf(world('r'))[0]!.id, { diameter: 1 / 4, at: 1 / 2, draw: 1 / 16, from: 'min', offset: 0 })).toBeNull(); });
    // Written by hand past the decider: the tenon's pin into its shoulder.
    const doc = useStore.getState().doc;
    act(() => {
      useStore.setState({ doc: { ...doc, boards: (doc.boards as Board[]).map((b) => (b.id === 'r'
        ? { ...b, rectTenons: rectTenonsOf(b).map((t) => ({ ...t, pinAt: 1 / 8 })) } : b)) } });
    });
    const row = group('Tenon at the length max end');
    expect(within(row).getByText(pinKept([tenonPinFaultText('leaves-tenon')]))).toBeInTheDocument();
    expect(within(block()).getByText("Pins don't line up")).toHaveAttribute('role', 'status');
  });
  describe('the stopped pin (stopped pin spec S5, S6, S8; fu 1058)', () => {
    /** The plain table with the front apron and the side one (Front left – Back left): the corner leg Front left. */
    const corner = () => {
      const add = (d: SloydDocument, a: string, b: string) => {
        const ids = pairNamed(d, a, b);
        const base = { joint: 'tenons' as const, top: defaultTop(d, ids), width: 3, thickness: 0.75, tenon: defaultTenon(0.75, d.units) };
        const offset = defaultTenonOffset(d, ids, base);
        const p = apronPlan(d, ids, { ...base, offset, tenonLength: defaultTenonLength(d, ids, { ...base, offset }) });
        if (typeof p === 'string') throw new Error(p);
        return applyApronPlan(d, p);
      };
      reset();
      useStore.getState().replaceDocument(add(add(linkedTableDocument(false), 'Front left', 'Front right'), 'Front left', 'Back left'));
      act(() => useStore.getState().selectBoard(named('Apron').id));
      render(<Properties />);
    };
    const named = (n: string) => worldParts(useStore.getState().doc).find((b) => b.name === n)!;
    const front = () => within(group('Tenon at the length min end')).getByRole('group', { name: DRAWBORE_TEXT.heading });
    /** The front apron's mortise in Front left (its width-face one). */
    const frontM = () => mortisesOf(named('Front left')).find((m) => m.face === 'width')!;

    it('pinned from None at the corner: from the outer face (max), stopped 1-1/16" deep; Pin runs reads Stopped; no cover note', async () => {
      const user = userEvent.setup();
      corner();
      expect(within(front()).queryByLabelText(DRAWBORE_TEXT.runs)).toBeNull();
      await user.selectOptions(within(front()).getByLabelText(DRAWBORE_TEXT.pin), String(1 / 4));
      expect([frontM().pinFrom, frontM().pinDepth]).toEqual(['max', 1.0625]);
      expect(within(front()).getByLabelText(DRAWBORE_TEXT.runs)).toHaveValue('stopped');
      expect(within(front()).getByLabelText(DRAWBORE_TEXT.depth)).toHaveValue('1-1/16"');
      expect(within(front()).getByLabelText(DRAWBORE_TEXT.from)).toHaveValue('max');
      expect(within(front()).getByText(/^Drawbored/)).toBeInTheDocument();
      expect(within(front()).queryByText(/comes out under|entry is under/)).toBeNull();
    });

    it('Pin runs toggles: Right through drops the depth and the cover note shows (block and mortise row); Stopped takes S6\'s depth again', async () => {
      const user = userEvent.setup();
      corner();
      await user.selectOptions(within(front()).getByLabelText(DRAWBORE_TEXT.pin), String(1 / 4));
      const n = useStore.getState().past.length;
      await user.selectOptions(within(front()).getByLabelText(DRAWBORE_TEXT.runs), 'through');
      expect(useStore.getState().past.length).toBe(n + 1);
      expect('pinDepth' in frontM()).toBe(false);
      expect(frontM().pinFrom).toBe('max');
      expect(within(front()).queryByLabelText(DRAWBORE_TEXT.depth)).toBeNull();
      expect(within(front()).getByText(pinCoverNote(null, 'Apron (1)')!)).toHaveAttribute('role', 'status');
      await user.selectOptions(within(front()).getByLabelText(DRAWBORE_TEXT.runs), 'stopped');
      expect(frontM().pinDepth).toBe(1.0625);
      expect(within(front()).queryByText(pinCoverNote(null, 'Apron (1)')!)).toBeNull();
      // The mortise row on the leg says so too, through.
      await user.selectOptions(within(front()).getByLabelText(DRAWBORE_TEXT.runs), 'through');
      act(() => useStore.getState().selectBoard(named('Front left').id));
      const row = screen.getAllByRole('group').find((g) => /^Mortise \d/.test(g.getAttribute('aria-label') ?? '') && within(g).queryByText(pinCoverNote(null, 'Apron (1)')!) !== null);
      expect(row).toBeDefined();
    });

    it('Bore depth edits pinDepth; a depth that stops short is refused with its words; a side change on a stopped pin takes that side\'s depth', async () => {
      const user = userEvent.setup();
      corner();
      await user.selectOptions(within(front()).getByLabelText(DRAWBORE_TEXT.pin), String(1 / 4));
      await type(user, within(front()).getByLabelText(DRAWBORE_TEXT.depth), '1-1/4');
      expect(frontM().pinDepth).toBe(1.25);
      const doc = useStore.getState().doc;
      await type(user, within(front()).getByLabelText(DRAWBORE_TEXT.depth), '1/2');
      expect(useStore.getState().doc).toBe(doc);
      expect(screen.getByText(drawboreRefused('Front left', mortisePinFaultText('stops-short')))).toBeInTheDocument();
      // Another field keeps the stored depth (every change sends the WHOLE spec).
      await type(user, within(front()).getByLabelText(DRAWBORE_TEXT.draw), '1/8');
      expect(frontM().pinDepth).toBe(1.25);
      // A fatter pin on a stopped pin takes S6's depth for it: from max, 3/4 + 3/8 + 1/16 = 1-3/16 (the old 1-1/4 kept would pass
      // here, so first back to the default to see the change: 1-1/16 with 3/8 would stop short).
      // (The draw back to 1/16 first: at 1/8 a 3/8" pin would run out of the tenon, its own refusal.)
      await type(user, within(front()).getByLabelText(DRAWBORE_TEXT.draw), '1/16');
      await type(user, within(front()).getByLabelText(DRAWBORE_TEXT.depth), '1-1/16');
      await user.selectOptions(within(front()).getByLabelText(DRAWBORE_TEXT.pin), String(3 / 8));
      expect([frontM().pinDiameter, frontM().pinDepth]).toEqual([3 / 8, 1.1875]);
      await user.selectOptions(within(front()).getByLabelText(DRAWBORE_TEXT.pin), String(1 / 4));
      expect([frontM().pinDiameter, frontM().pinDepth]).toEqual([1 / 4, 1.0625]);
      // From min the far wall is 1 (the walls at 3/4 and 1): 1 + 1/4 + 1/16 = 1-5/16.
      await user.selectOptions(within(front()).getByLabelText(DRAWBORE_TEXT.from), 'min');
      expect([frontM().pinFrom, frontM().pinDepth]).toEqual(['min', 1.3125]);
      // From min, the ENTRY is under the side apron.
      expect(within(front()).getByText(pinCoverNote('Apron (1)', null)!)).toBeInTheDocument();
    });
  });

  it('a pin faulted on the mortise is noted on the mortise row (role status); the mortise row offers no pin field', () => {
    seatedDoor();
    act(() => { expect(useStore.getState().setDrawbore('r', rectTenonsOf(world('r'))[0]!.id, { diameter: 1 / 4, at: 1 / 2, draw: 1 / 16, from: 'min', offset: 0 })).toBeNull(); });
    const doc = useStore.getState().doc;
    act(() => {
      useStore.setState({ doc: { ...doc, boards: (doc.boards as Board[]).map((b) => (b.id === 'R'
        ? { ...b, mortises: mortisesOf(b).map((m) => ({ ...m, pinAt: 1 / 8 })) } : b)) } });
      useStore.getState().selectBoard('R');
    });
    const row = group('Mortise 1');
    expect(within(row).getByText(pinKept([mortisePinFaultText('leaves-mortise')]))).toHaveAttribute('role', 'status');
    expect(within(row).queryByLabelText(DRAWBORE_TEXT.pin)).toBeNull();
  });
});

describe('Flare each end (flared mortises spec M9, M15; fu 750, 753)', () => {
  const FLARE = 'Flare each end';
  /** A rail with a 2" tenon at its max end, against a 3" post. */
  const railAndPost = (wedged: boolean) => {
    const t: RectTenon = { ...tenon, end: 'max', length: 2, width: 2, widthInset: 0.5, ...(wedged ? { wedges: 2 as const, wedgeDepth: 1, wedgeKerf: 1 / 16 } : {}) };
    openAll([createBoard({ id: 'r', name: 'Rail', posture: 'on-edge', length: 16, width: 3, thickness: 0.75, position: [3, 10, 0], rectTenons: [t] }),
      createBoard({ id: 'P', name: 'Post', posture: 'upright', length: 30, width: 3, thickness: 3, position: [17, 0, 0] })], 'r');
  };
  const row = () => group('Tenon at the length max end');
  const cut = () => mortisesOf(world('P'))[0]!;
  it('offered by Mortise to fit for a wedged tenon only', () => {
    railAndPost(false);
    expect(within(row()).queryByLabelText(FLARE)).toBeNull();
    cleanup();
    railAndPost(true);
    expect(within(row()).getByLabelText(FLARE)).toHaveValue('');
    expect(within(row()).getByLabelText(FLARE)).toHaveAttribute('placeholder', 'None');
    expect(within(row()).getByRole('button', { name: 'Mortise to fit' })).toBeDisabled();
  });
  it('typed, it readies the fox-wedged mortise and the click cuts it; the field goes with the seat', async () => {
    const user = userEvent.setup();
    railAndPost(true);
    await type(user, within(row()).getByLabelText(FLARE), '1/8');
    await user.click(within(row()).getByRole('button', { name: 'Mortise to fit' }));
    expect(cut()).toMatchObject({ depth: 2 + 1 / 16, flare: 0.125 });
    expect(useStore.getState().past).toHaveLength(1);
    expect(within(row()).queryByLabelText(FLARE)).toBeNull();
  });
  it('a refused entry disables the button, says so, and is forgotten with the field', async () => {
    const user = userEvent.setup();
    railAndPost(true);
    await type(user, within(row()).getByLabelText(FLARE), '1/8');
    for (const bad of ['0', 'x']) {
      await type(user, within(row()).getByLabelText(FLARE), bad);
      expect(within(row()).getByText('Type a length more than zero, or leave it blank for none.')).toBeInTheDocument();
      expect(within(row()).getByRole('button', { name: 'Mortise to fit' })).toBeDisabled();
    }
    // Unwedged and wedged again: a fresh field, its old refusal and number gone.
    const wedge = (on: boolean) => act(() => { const d = useStore.getState().doc; useStore.setState({ doc: { ...d, boards: (d.boards as Board[]).map((b) => (b.id === 'r'
      ? { ...b, rectTenons: rectTenonsOf(b).map(({ wedges: _w, wedgeDepth: _d, wedgeKerf: _k, ...t }) => (on ? { ...t, wedges: 2 as const, wedgeDepth: 1, wedgeKerf: 1 / 16 } : t)) } : b)) } }); });
    wedge(false); wedge(true);
    expect(within(row()).getByLabelText(FLARE)).toHaveValue('');
    await type(user, within(row()).getByLabelText(FLARE), '1/16');
    expect(within(row()).getByRole('button', { name: 'Mortise to fit' })).toBeEnabled();
  });
  it('a stored mortise\'s own: set, kept through Through, cleared; none on a round-ended one', async () => {
    const user = userEvent.setup();
    open(part({ mortises: [mortise] }));
    const field = () => within(group('Mortise 1')).getByLabelText(FLARE);
    await type(user, field(), '1/8');
    expect(stored().mortises).toEqual([{ ...mortise, flare: 0.125 }]);
    await user.click(within(group('Mortise 1')).getByLabelText('Mortise through'));
    expect(stored().mortises![0]).toMatchObject({ through: true, flare: 0.125 });
    await user.clear(field());
    await user.type(field(), '{Enter}');
    expect('flare' in stored().mortises![0]!).toBe(false);
    cleanup();
    open(part({ mortises: [{ ...mortise, ends: 'round' }] }));
    expect(within(group('Mortise 1')).queryByLabelText(FLARE)).toBeNull();
  });
});
