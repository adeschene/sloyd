import { vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useStore } from '../store/store';
import { createDocument, worldParts } from '../document/document';
import { buildCutList } from '../document/document';
import type { Board, MiterSlot, SloydDocument } from '../document/document';
import { BOX, FRAME, boxParts, frameParts } from '../document/splineFixtures';
import { miterSlotLine, SPLINE_COUNT, SPLINE_PARSE_LENGTH, SPLINE_NO_CORNER } from '../document/splineText';
import { miterSlotFaults } from '../document/miterSlotFaults';
import { flatDocument } from '../document/tree';
import { buildDiagrams } from '../document/diagram';
import { checkDesign } from '../document/designCheck';
import { problemKey } from '../generate/run';
import { formatLength, IMPERIAL } from '../units/length';
import { Properties } from './Properties';

/** Splined miters Task 8 (spec §7.2, §7.3): the Spline the miters section and the single-part slot list. */
const s = () => useStore.getState();
const frame = (): SloydDocument => ({ ...createDocument('Frame'), boards: frameParts() });
const open = (doc: SloydDocument, ids: string[]) => {
  s().replaceDocument(doc);
  s().selectBoard(ids[0]!);
  for (const i of ids.slice(1)) s().toggleSelected(i);
  render(<Properties />);
};
// Key the miters (below it) has its own Count, Kerf and Depth: Spline the miters' are the first of each.
const field = (l: string) => screen.getAllByLabelText(l)[0] as HTMLInputElement;
const button = () => screen.getByRole('button', { name: 'Spline the miters' }) as HTMLButtonElement;
const realSplineMiters = s().splineMiters;
afterEach(() => { act(() => s().setExplode(0)); });

describe('the Spline the miters section', () => {
  it('four frame parts: 4 mitered corners, Auto fields, an enabled button', () => {
    open(frame(), FRAME);
    expect(screen.getAllByText('4 mitered corners')[0]!).toBeTruthy();
    for (const l of ['Count', 'Kerf', 'Depth', 'Stop at the long point', 'Stop at the other end'])
      expect(field(l).placeholder).toBe('Auto');
    expect(screen.getByText('On a case miter, the first stop is at the lower end.')).toBeTruthy();
    expect(button().disabled).toBe(false);
  });

  it('a typed parse error disables the button; clearing it enables again', async () => {
    const user = userEvent.setup();
    open(frame(), FRAME);
    await user.type(field('Kerf'), 'abc');
    await user.tab();
    expect(screen.getByRole('alert').textContent).toBe(SPLINE_PARSE_LENGTH);
    expect(button().disabled).toBe(true);
    await user.clear(field('Kerf'));
    await user.tab();
    expect(button().disabled).toBe(false);
  });

  it('a count over 8 is a parse error', async () => {
    const user = userEvent.setup();
    open(frame(), FRAME);
    await user.type(field('Count'), '9');
    await user.tab();
    expect(button().disabled).toBe(true);
  });

  it('success notes the corners and slots, takes typed lengths in the document units, one undo entry', async () => {
    const user = userEvent.setup();
    open(frame(), FRAME);
    await user.type(field('Count'), '2');
    await user.type(field('Kerf'), '1/8');
    await user.tab();
    await user.click(button());
    expect(screen.getByText('Splined 4 corners, 2 splines each')).toBeTruthy();
    expect(s().past.length).toBe(1);
    const slots = worldParts(s().doc).find((b) => b.id === 'L')!.miterSlots!;
    expect(slots.length).toBe(4);
    expect(slots[0]!.short).toBeCloseTo(0.125, 9);
  });

  it('a field change clears the note', async () => {
    const user = userEvent.setup();
    open(frame(), FRAME);
    await user.click(button());
    expect(screen.queryByText(/^Splined 4 corners/)).toBeTruthy();
    await user.type(field('Depth'), '1/4');
    await user.tab();
    expect(screen.queryByText(/^Splined/)).toBeNull();
  });

  it('a refusal shows the store sentence and changes nothing', async () => {
    const user = userEvent.setup();
    open(frame(), FRAME);
    await user.type(field('Depth'), '5'); // 5" deep through 3/4" stock
    await user.tab();
    await user.click(button());
    expect(screen.getAllByRole('alert').length).toBeGreaterThan(0);
    expect(s().past.length).toBe(0);
  });

  it('fu 772: a typed Across on the real store places the slots; a parse error disables the button', async () => {
    const user = userEvent.setup();
    open({ ...createDocument('Box'), boards: boxParts(0.75) }, BOX);
    await user.type(field('Across from inside'), 'abc');
    await user.tab();
    expect(button().disabled).toBe(true);
    await user.clear(field('Across from inside'));
    await user.type(field('Across from inside'), '1/4');
    await user.tab();
    expect(button().disabled).toBe(false);
    await user.click(button());
    expect(s().past.length).toBe(1);
    expect(worldParts(s().doc).every((b) => (b.miterSlots ?? []).length === 2)).toBe(true);
  });
  it('a case miter box shows the section too', () => {
    open({ ...createDocument('Box'), boards: boxParts(0.75) }, BOX);
    expect(screen.getAllByText('4 mitered corners')[0]!).toBeTruthy();
  });

  it('is absent with no mitered corner', () => {
    const doc = { ...frame(), boards: frameParts().map((b) => ({ ...b, angleCuts: [] })) };
    open(doc, FRAME);
    expect(screen.queryByRole('heading', { name: 'Spline the miters' })).toBeNull();
    expect(screen.queryByText(SPLINE_NO_CORNER)).toBeNull();
  });

  it('a parse error does not outlive the section: the corners gone (the same selection: an undo), then back, the button is enabled, no error (final review)', async () => {
    const user = userEvent.setup();
    const doc = frame();
    open(doc, FRAME);
    await user.type(field('Count'), '9');
    await user.tab();
    expect(button().disabled).toBe(true);
    // The document changes under the same selection (as an undo of the miters would), so the panel is not remounted.
    act(() => useStore.setState({ doc: { ...doc, boards: frameParts().map((b) => ({ ...b, angleCuts: [] })) } }));
    expect(screen.queryByRole('heading', { name: 'Spline the miters' })).toBeNull();
    act(() => useStore.setState({ doc }));
    expect(screen.queryByText(SPLINE_COUNT)).toBeNull();
    expect(button().disabled).toBe(false);
  });

  it('is disabled while exploded (inside EditLock)', () => {
    open(frame(), FRAME);
    act(() => s().setExplode(0.5));
    expect(button().closest('fieldset')!.disabled).toBe(true);
  });

  it('on one part, each slot is a read-only line with only Remove', async () => {
    const user = userEvent.setup();
    const d = frame();
    s().replaceDocument(d);
    expect(s().splineMiters(FRAME, { count: 1, kerf: null, depth: null, stops: [null, null], through: false, material: null })).toEqual({ corners: 4, perCorner: 1, rows: 1 });
    s().selectBoard('L');
    render(<Properties />);
    expect(screen.getByRole('heading', { name: /^Miter slots/ })).toBeTruthy();
    const rows = screen.getAllByRole('group', { name: /^Spline slot / });
    expect(rows.length).toBe(2);
    expect(screen.queryByRole('button', { name: 'Spline the miters' })).toBeNull();
    const before = s().past.length;
    await user.click(screen.getAllByRole('button', { name: 'Remove' })[0]!);
    expect(s().past.length).toBe(before + 1);
    expect(worldParts(s().doc).find((b) => b.id === 'L')!.miterSlots?.length).toBe(1);
  });
});

describe('a KEPT slot fault is NOTED (spec §4, fu 787) on Properties\' slot list, the cut-list slot line and the part diagram', () => {
  /** The splined frame, Count 3, then the top rail resized to 1" wide through the store (a resize KEEPS the faults it causes):
   *  slots 2 and 3 at each end break out, slot 1 stays clean (read off the decider below). */
  const resized = () => {
    s().replaceDocument(frame());
    expect(s().splineMiters(FRAME, { count: 3, kerf: null, depth: null, stops: [null, null], through: false, material: null })).toEqual({ corners: 4, perCorner: 3, rows: 1 });
    expect(s().updateBoard('T', { width: 1 })).toBeUndefined();
    const T = (s().doc.boards as Board[]).find((b) => b.id === 'T')!;
    const faults = T.miterSlots!.map((x) => miterSlotFaults(T, x, s().doc.bandTypes));
    expect(faults.map((f) => f.length > 0)).toEqual([false, true, true, false, true, true]);
    return { T, faults };
  };

  it('a faulted slot\'s line carries `— check: <phrase>` in all three; a fault-free slot\'s line is unchanged', () => {
    const { T, faults } = resized();
    const lines = T.miterSlots!.map((x) => miterSlotLine(T, x, IMPERIAL, s().doc.bandTypes));
    const plain = (x: MiterSlot) => `Spline slot ${formatLength(x.long!, IMPERIAL)} × 1/8", 3/8" deep, in the miter at the length ${x.end} end`;
    T.miterSlots!.forEach((x, k) => {
      if (faults[k]!.length === 0) expect(lines[k]).toBe(plain(x));
      else expect(lines[k]).toMatch(new RegExp(`^${plain(x).replace(/[.*+?^${}()|[\]\\"]/g, '\\$&')} — check: `));
    });
    expect(lines[1]).toBe(`${plain(T.miterSlots![1]!)} — check: breaks out of the part`);
    expect(lines[2]).toBe(`${plain(T.miterSlots![2]!)} — check: runs off its miter face (and 1 more)`);
    // Properties' slot list (the single-part panel).
    s().selectBoard('T');
    render(<Properties />);
    for (const l of lines) expect(screen.getAllByText(l).length).toBeGreaterThan(0);
    // The cut list's setup line.
    const row = buildCutList(flatDocument(s().doc)).groups.flatMap((g) => g.rows).find((r) => r.names.includes('Top'))!;
    for (const l of lines) expect(row.setup).toContain(l);
    // The part diagram's slot note.
    const notes = buildDiagrams(T, IMPERIAL, s().doc.bandTypes).flatMap((v) => v.slotNotes ?? []).map((n) => n.text);
    expect(notes).toEqual(lines);
  });

  it('fu 779: two slots at one end faulted ALIKE are two reports (the slot\'s place on its end), never merged by problemKey', () => {
    resized();
    const out = checkDesign(flatDocument(s().doc), { width: null, depth: null, height: null, maxParts: 20 }).filter((v) => v.kind === 'slot-fault');
    const breaks = out.filter((v) => v.message.includes('length min end breaks out'));
    expect(breaks.map((v) => v.message)).toEqual([
      'Top\'s spline slot 2 of 3 in the miter at the length min end breaks out of the part.',
      'Top\'s spline slot 3 of 3 in the miter at the length min end breaks out of the part.',
    ]);
    expect(new Set(out.map(problemKey)).size).toBe(out.length);
  });
});

describe('Slots and Spline selects (through splines Task 9)', () => {
  const spy = () => { const fn = vi.fn(() => ({ corners: 4, perCorner: 1, rows: 1 as const })); act(() => useStore.setState({ splineMiters: fn })); return fn; };
  it('Through hides Count, both Stop fields and the stops note; Kerf and Depth stay', async () => {
    const user = userEvent.setup();
    open(frame(), FRAME);
    await user.selectOptions(screen.getByLabelText('Slots'), 'Through');
    expect(screen.getAllByLabelText('Count').length).toBe(3); // only Key, Dowel and Biscuit the miters' remain
    for (const l of ['Stop at the long point', 'Stop at the other end']) expect(screen.queryByLabelText(l)).toBeNull();
    expect(screen.queryByText('On a case miter, the first stop is at the lower end.')).toBeNull();
    expect(field('Kerf')).toBeTruthy();
    expect(field('Depth')).toBeTruthy();
    await user.selectOptions(screen.getByLabelText('Slots'), 'Stopped');
    expect(field('Count')).toBeTruthy();
  });
  it('Through and Walnut submit through: true, material: walnut', async () => {
    const user = userEvent.setup();
    open(frame(), FRAME);
    const fn = spy();
    await user.selectOptions(screen.getByLabelText('Slots'), 'Through');
    await user.selectOptions(screen.getByLabelText('Spline material'), 'Walnut');
    await user.click(button());
    expect(fn).toHaveBeenCalledWith(FRAME, expect.objectContaining({ through: true, material: 'walnut' }));
    expect(screen.getByText('Splined 4 corners with through splines')).toBeTruthy();
  });
  it('fu 772: Across from inside is Auto by default (submits null) and a typed length submits in the document units', async () => {
    const user = userEvent.setup();
    open({ ...createDocument('Box'), boards: boxParts(0.75) }, BOX);
    expect(field('Across from inside').placeholder).toBe('Auto');
    const fn = spy();
    await user.click(button());
    expect(fn).toHaveBeenLastCalledWith(BOX, expect.objectContaining({ across: null }));
    await user.type(field('Across from inside'), '1/4');
    await user.tab();
    await user.click(button());
    expect(fn).toHaveBeenLastCalledWith(BOX, expect.objectContaining({ across: 0.25 }));
  });
  it('the default submits through: false, material: null; the select lists Same as the part first', async () => {
    const user = userEvent.setup();
    open(frame(), FRAME);
    const fn = spy();
    const opts = Array.from((screen.getByLabelText('Spline material') as HTMLSelectElement).options).map((o) => o.text);
    expect(opts[0]).toBe('Same as the part');
    expect(opts).toContain('Walnut');
    await user.click(button());
    expect(fn).toHaveBeenCalledWith(FRAME, expect.objectContaining({ through: false, material: null }));
  });
  it('a picked custom material that leaves the catalog (its last user changed) resets to Same as the part (final review fix 6)', async () => {
    const user = userEvent.setup();
    const ash = { id: 'm-s-ash1', label: 'Ash', color: '#d8c8a8', kind: 'solid' as const };
    const doc: SloydDocument = { ...frame(), materials: [ash] };
    doc.boards = [...doc.boards, { ...frameParts()[0]!, id: 'X', name: 'Spare', position: [40, 0, 0], material: ash.id }];
    open(doc, FRAME);
    const fn = spy();
    const select = () => screen.getByLabelText('Spline material') as HTMLSelectElement;
    await user.selectOptions(select(), 'Ash');
    expect(select().value).toBe(ash.id);
    // The spare is Ash's only user: re-materialled, the material is pruned from the document (inv 49) and leaves the select.
    act(() => { s().updateBoard('X', { material: 'pine' }); });
    expect(s().doc.materials).toEqual([]);
    expect(select().value).toBe('');
    await user.click(button());
    expect(fn).toHaveBeenCalledWith(FRAME, expect.objectContaining({ material: null }));
  });
  it('a through slot with a picked material reads in the Properties list', () => {
    const doc = frame();
    doc.boards = doc.boards.map((b) => (b.id !== 'L' ? b : { ...b, miterSlots: [{ id: 'q', end: 'min', through: true, insetFrom: 'min', inset: 0.3125, short: 0.125, depth: 0.375, material: 'walnut' }] }));
    s().replaceDocument(doc);
    s().selectBoard('L');
    render(<Properties />);
    expect(screen.getByText(/^Through spline slot 1\/8", 3\/8" deep, in the miter at the length (min|max) end, Walnut spline$/)).toBeTruthy();
  });
});

describe('Spline again (fu 771)', () => {
  beforeEach(() => { act(() => useStore.setState({ splineMiters: realSplineMiters })); });
  const again = () => screen.queryByRole('button', { name: 'Spline again' });
  it('fu 798: Rows is 1 by default; 2 hides Across and clears its draft, submits rows: 2, and the note says so', async () => {
    const user = userEvent.setup();
    open({ ...createDocument('Box'), boards: boxParts(1.5) }, BOX);
    const rows = () => screen.getAllByLabelText('Rows')[0] as HTMLSelectElement;
    expect(rows().value).toBe('1');
    expect(Array.from(rows().options).map((o) => o.text)).toEqual(['1', '2']);
    await user.type(field('Across from inside'), 'x');
    await user.tab();
    expect(button()).toHaveProperty('disabled', true);
    await user.selectOptions(rows(), '2');
    expect(screen.queryByLabelText('Across from inside')).toBeNull();
    await user.click(button());
    expect(screen.getByText('Splined 4 corners, 2 rows of 1 spline each')).toBeTruthy();
    // Splined: As now leads and is chosen, so Spline again keeps the two rows.
    expect(rows().value).not.toBe('1');
    expect(rows().selectedOptions[0]!.text).toBe('As now');
    await user.click(screen.getByRole('button', { name: 'Spline again' }));
    expect(screen.getByText('Splined 4 corners, 2 rows of 1 spline each')).toBeTruthy();
    await user.selectOptions(rows(), '1');
    await user.click(screen.getByRole('button', { name: 'Spline again' }));
    expect(screen.getByText('Splined 4 corners, 1 spline each')).toBeTruthy();
  });
  it('is absent while no selected part holds a spline slot', () => {
    open({ ...createDocument('Box'), boards: boxParts(0.75) }, BOX);
    expect(again()).toBeNull();
  });
  it('shows while a selected part holds one; blank Count keeps each corner\'s count, one undo entry, the note', async () => {
    const user = userEvent.setup();
    act(() => { s().replaceDocument({ ...createDocument('Box'), boards: boxParts(0.75) }); s().splineMiters(BOX, { count: 2, kerf: null, depth: null, stops: [null, null], through: false, material: null }); });
    open(s().doc, BOX);
    const past = s().past.length;
    await user.click(again()!);
    expect(s().past.length).toBe(past + 1);
    expect(screen.getByText('Splined 4 corners, 2 splines each')).toBeTruthy();
  });
});

describe('Remove splines (R3)', () => {
  beforeEach(() => { act(() => useStore.setState({ splineMiters: realSplineMiters })); });
  it('one selected splined part shows Spline again, Remove splines and the count (partners included); a press removes in one undo entry', async () => {
    const user = userEvent.setup();
    act(() => { s().replaceDocument({ ...createDocument('Box'), boards: boxParts(0.75) }); s().splineMiters(BOX, { count: 1, kerf: null, depth: null, stops: [null, null], through: false, material: null }); });
    open(s().doc, ['f']);
    expect(screen.getByRole('button', { name: 'Spline again' })).toBeTruthy();
    expect(screen.getByText('4 spline slots')).toBeTruthy();
    const past = s().past.length;
    await user.click(screen.getByRole('button', { name: 'Remove splines' }));
    expect(s().past.length).toBe(past + 1);
    expect(screen.getByText('Removed 4 spline slots.')).toBeTruthy();
    expect(worldParts(s().doc).find((b) => b.id === 'f')!.miterSlots).toBeUndefined();
  });
});

describe('As now on Spline again (fu 792, 793)', () => {
  beforeEach(() => { act(() => useStore.setState({ splineMiters: realSplineMiters })); });
  const slotsOf = () => worldParts(s().doc).flatMap((b) => b.miterSlots ?? []);
  const splined = (extra: { material?: string | null } = {}) => {
    act(() => { s().replaceDocument({ ...createDocument('Box'), boards: boxParts(0.75) }); s().splineMiters(BOX, { count: 1, kerf: null, depth: null, stops: [null, null], through: false, material: null, ...extra }); });
    open(s().doc, BOX);
  };
  const slots = () => screen.getByLabelText('Slots') as HTMLSelectElement;
  const mat = () => screen.getByLabelText('Spline material') as HTMLSelectElement;
  it('on a splined selection Slots and Material default to As now, listed first', () => {
    splined();
    expect(slots().value).toBe('__keep');
    expect(Array.from(slots().options).map((o) => o.text)).toEqual(['As now', 'Stopped', 'Through']);
    expect(mat().value).toBe('__keep');
    expect(mat().options[0]!.text).toBe('As now');
    expect(Array.from(mat().options).map((o) => o.value)).not.toContain('glass');
    expect(mat().options[1]!.text).toBe('Same as the part');
  });
  it('As now keeps the kind; Through converts the slots on Again', async () => {
    const user = userEvent.setup();
    splined();
    expect(slotsOf().every((x) => !x.through)).toBe(true);
    await user.selectOptions(slots(), 'Through');
    await user.click(screen.getByRole('button', { name: 'Spline again' }));
    expect(slotsOf().length).toBeGreaterThan(0);
    expect(slotsOf().every((x) => x.through === true)).toBe(true);
    // The success note names the kind Again converted to (the browser check, 2026-12-10).
    expect(screen.getByText(/with through splines$/)).toBeTruthy();
  });
  it('Same as the part on walnut splines removes the material on Again', async () => {
    const user = userEvent.setup();
    splined({ material: 'walnut' });
    expect(slotsOf().every((x) => x.material === 'walnut')).toBe(true);
    await user.click(screen.getByRole('button', { name: 'Spline again' }));
    expect(slotsOf().every((x) => x.material === 'walnut')).toBe(true); // As now keeps
    await user.selectOptions(mat(), 'Same as the part');
    await user.click(screen.getByRole('button', { name: 'Spline again' }));
    expect(slotsOf().length).toBeGreaterThan(0);
    expect(slotsOf().every((x) => x.material === undefined)).toBe(true);
  });
  it('on an unsplined selection there is no As now, and Spline the miters works as before', async () => {
    const user = userEvent.setup();
    open({ ...createDocument('Box'), boards: boxParts(0.75) }, BOX);
    expect(Array.from(slots().options).map((o) => o.text)).toEqual(['Stopped', 'Through']);
    expect(Array.from(mat().options).map((o) => o.text)).not.toContain('As now');
    expect(slots().value).toBe('stopped');
    await user.click(button());
    expect(slotsOf().length).toBeGreaterThan(0);
  });
  it('a stale draft resets when Again stops being offered', () => {
    splined();
    expect(slots().value).toBe('__keep');
    act(() => { s().removeSplines(BOX); });
    expect(slotsOf().length).toBe(0);
    expect(slots().value).toBe('stopped');
    expect(mat().value).toBe('');
  });
  it('the As now draft resets to Stopped / Same as the part when Again goes, and comes back as As now when Again is offered again (undo)', () => {
    splined();
    act(() => { s().removeSplines(BOX); });
    expect(slots().value).toBe('stopped');
    act(() => { s().undo(); });
    expect(slotsOf().length).toBeGreaterThan(0);
    expect(slots().value).toBe('__keep');
    expect(mat().value).toBe('__keep');
  });
  it('through walnut splines, Remove then Undo then Spline again with untouched fields keeps through and walnut', async () => {
    const user = userEvent.setup();
    act(() => { s().replaceDocument({ ...createDocument('Box'), boards: boxParts(0.75) }); s().splineMiters(BOX, { count: 1, kerf: null, depth: null, stops: [null, null], through: true, material: 'walnut' }); });
    open(s().doc, BOX);
    expect(slotsOf().every((x) => x.through === true && x.material === 'walnut')).toBe(true);
    act(() => { s().removeSplines(BOX); });
    act(() => { s().undo(); });
    await user.click(screen.getByRole('button', { name: 'Spline again' }));
    expect(slotsOf().length).toBeGreaterThan(0);
    expect(slotsOf().every((x) => x.through === true && x.material === 'walnut')).toBe(true);
  });
  it('Review Focus 2: a picked custom material deleted while Again is offered shows As now', async () => {
    const user = userEvent.setup();
    const ash = { id: 'm-s-ash1', label: 'Ash', color: '#d8c8a8', kind: 'solid' as const };
    const doc: SloydDocument = { ...frame(), materials: [ash] };
    doc.boards = [...doc.boards, { ...frameParts()[0]!, id: 'X', name: 'Spare', position: [40, 0, 0], material: ash.id }];
    act(() => { s().replaceDocument(doc); s().splineMiters(FRAME, { count: 1, kerf: null, depth: null, stops: [null, null], through: false, material: null }); });
    open(s().doc, FRAME);
    await user.selectOptions(mat(), 'Ash');
    expect(mat().value).toBe(ash.id);
    act(() => { s().updateBoard('X', { material: 'pine' }); });
    expect(s().doc.materials).toEqual([]);
    expect(mat().value).toBe('__keep');
  });
  it('As now renders Count and the stops as for Stopped', () => {
    splined();
    expect(field('Count')).toBeTruthy();
    expect(field('Stop at the long point')).toBeTruthy();
  });
});
