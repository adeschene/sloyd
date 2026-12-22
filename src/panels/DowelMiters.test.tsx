import { vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useStore } from '../store/store';
import { createDocument } from '../document/document';
import type { SloydDocument } from '../document/document';
import { FRAME, frameParts, rail, stile } from '../document/splineFixtures';
import { DOWEL_COUNT, DOWEL_SIZE_POSITIVE } from '../document/dowelText';
import { IMPERIAL, type Units } from '../units/length';
import { Properties } from './Properties';

/** Dowelled miters Task 7 (spec §7.3): the Dowel the miters section. */
const s = () => useStore.getState();
const frame = (): SloydDocument => ({ ...createDocument('Frame'), boards: frameParts() });
const open = (doc: SloydDocument, ids: string[]) => {
  s().replaceDocument(doc);
  s().selectBoard(ids[0]!);
  for (const i of ids.slice(1)) s().toggleSelected(i);
  render(<Properties />);
};
const button = () => screen.getByRole('button', { name: 'Dowel the miters' }) as HTMLButtonElement;
const realDowel = s().dowelMiters;
const realRemove = s().removeDowels;
afterEach(() => { act(() => { s().setExplode(0); useStore.setState({ dowelMiters: realDowel }); }); });

describe('the Dowel the miters section', () => {
  it('four frame parts: 4 mitered corners, three Auto fields, an enabled button', () => {
    open(frame(), FRAME);
    expect(screen.getAllByText('4 mitered corners').length).toBeGreaterThan(0);
    expect(screen.getByRole('heading', { name: 'Dowel the miters' })).toBeTruthy();
    for (const l of ['Count', 'Diameter', 'Depth']) {
      expect((screen.getAllByLabelText(l) as HTMLInputElement[]).some((i) => i.placeholder === 'Auto')).toBe(true);
    }
    expect(button().disabled).toBe(false);
  });

  it('hidden with fewer than two parts', () => {
    open(frame(), ['L']);
    expect(screen.queryByRole('button', { name: 'Dowel the miters' })).toBeNull();
  });

  it('hidden with no mitered corner among the selection', () => {
    open(frame(), ['L', 'R']);
    expect(screen.queryByRole('button', { name: 'Dowel the miters' })).toBeNull();
  });

  it('a count of 9 shows DOWEL_COUNT, disables the button and writes nothing', async () => {
    const user = userEvent.setup();
    open(frame(), FRAME);
    await user.type(screen.getAllByLabelText('Count').at(-2)!, '9');
    await user.tab();
    expect(screen.getByRole('alert').textContent).toBe(DOWEL_COUNT);
    expect(button().disabled).toBe(true);
    expect(s().past.length).toBe(0);
  });

  it('a zero diameter shows DOWEL_SIZE_POSITIVE', async () => {
    const user = userEvent.setup();
    open(frame(), FRAME);
    await user.type(screen.getAllByLabelText('Diameter').at(-1)!, '0');
    await user.tab();
    expect(screen.getByRole('alert').textContent).toBe(DOWEL_SIZE_POSITIVE);
  });

  it('the button applies once and shows the dowelDone note', async () => {
    const user = userEvent.setup();
    open(frame(), FRAME);
    await user.click(button());
    expect(screen.getByText(/^Dowelled 4 corners, \d+ dowels? each, .+ × .+\.$/)).toBeTruthy();
    expect(s().past.length).toBe(1);
  });

  it('a note without per-corner numbers when Auto differed; a field change clears it', async () => {
    const user = userEvent.setup();
    open(frame(), FRAME);
    act(() => useStore.setState({ dowelMiters: vi.fn(() => ({ corners: 4, perCorner: null, d: null, depth: null, span: null })) }));
    await user.click(button());
    expect(screen.getByText('Dowelled 4 corners.')).toBeTruthy();
    await user.type(screen.getAllByLabelText('Depth').at(-1)!, '1/4');
    await user.tab();
    expect(screen.queryByText(/^Dowelled/)).toBeNull();
  });

  it('a store refusal shows its sentence and changes nothing', async () => {
    const user = userEvent.setup();
    open(frame(), FRAME);
    await user.type(screen.getAllByLabelText('Depth').at(-1)!, '5');
    await user.tab();
    await user.click(button());
    expect(screen.getAllByRole('alert').length).toBeGreaterThan(0);
    expect(s().past.length).toBe(0);
  });
});

describe('Depths (fu 819)', () => {
  it('Each as deep as fits gives a corner different depths, and the note says from what to what; Auto on Dowel again keeps them', async () => {
    const user = userEvent.setup();
    const w = 3;
    open({ ...createDocument('Frame'), boards: [stile('L', 'Left', 0, -1, { width: w }), stile('R', 'Right', 12 - w, 1, { width: w }), rail('T', 'Top', true, { width: w }), rail('B', 'Bottom', false, { width: w })] }, FRAME);
    const pick = screen.getByLabelText('Depths') as HTMLSelectElement;
    expect(pick.value).toBe('auto');
    await user.selectOptions(pick, 'Each as deep as fits');
    await user.click(button());
    expect(screen.getByText(/^Dowelled 4 corners, \d+ dowels each, .+ × .+ to .+\.$/)).toBeTruthy();
    await user.selectOptions(pick, 'Auto');
    expect(screen.queryByText(/^Dowelled/)).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Dowel again' }));
    expect(screen.getByText(/^Dowelled 4 corners, .+ to .+\.$/)).toBeTruthy();
    await user.selectOptions(pick, 'All the same');
    await user.click(screen.getByRole('button', { name: 'Dowel again' }));
    expect(screen.getByText(/^Dowelled 4 corners, \d+ dowels each, .+\.$/).textContent).not.toContain(' to ');
  });
});

describe('dowelDone with Auto-mixed values', () => {
  it('leaves out what differs and prints diameters at 0.1 mm in metric', async () => {
    const { dowelDone } = await import('../document/dowelText');
    expect(dowelDone(4, 2, 0.375, 1.5, IMPERIAL)).toMatch(/^Dowelled 4 corners, 2 dowels each, .+ × .+\.$/);
    expect(dowelDone(1, 1, null, null, IMPERIAL)).toBe('Dowelled 1 corner, 1 dowel each.');
    expect(dowelDone(2, null, 0.375, null, IMPERIAL)).toMatch(/^Dowelled 2 corners, .+ diameter\.$/);
    expect(dowelDone(2, null, 6.35 / 25.4, 1.5, { display: 'metric-mm', precision: 16 } as Units)).toContain('6.4');
  });
});

describe('Dowel again and Remove dowels (fu 818)', () => {
  const dowelled = () => { s().replaceDocument(frame()); s().dowelMiters(FRAME, { count: null, diameter: null, depth: null }); };
  it('offered only while a selected part holds dowel rows', () => {
    open(frame(), FRAME);
    expect(screen.queryByRole('button', { name: 'Dowel again' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Remove dowels' })).toBeNull();
  });
  it('shows the buttons and the count of holes Remove would take', () => {
    dowelled();
    open(s().doc, FRAME);
    expect(screen.getByRole('button', { name: 'Dowel again' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Remove dowels' })).toBeTruthy();
    const n = s().doc.boards.reduce((k, b) => k + (b as { holes: unknown[] }).holes.length, 0);
    expect(screen.getByText(`${n} dowel holes`)).toBeTruthy();
  });
  it('still shows the row when the selection holds dowel rows but no mitered corner', () => {
    dowelled();
    open(s().doc, ['L', 'R']);
    expect(screen.queryByRole('button', { name: 'Dowel the miters' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Dowel again' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Remove dowels' })).toBeTruthy();
  });
  it('one selected rail of a dowelled frame shows Remove dowels; a press removes its rows and its partners\' (one undo entry)', async () => {
    const user = userEvent.setup();
    dowelled();
    open(s().doc, ['L']);
    const holes = (id: string) => (s().doc.boards.find((b) => b.id === id) as unknown as { holes: unknown[] }).holes.length;
    expect(holes('L')).toBeGreaterThan(0);
    expect(screen.queryByRole('button', { name: 'Dowel the miters' })).toBeNull();
    const before = Object.fromEntries(FRAME.map((id) => [id, holes(id)]));
    const past = s().past.length;
    await user.click(screen.getByRole('button', { name: 'Remove dowels' }));
    expect(s().past.length).toBe(past + 1);
    // Only the rows that PAIR with L's go from its partners (T, B each keep the row at their other corner); R is untouched.
    expect(holes('L')).toBe(0);
    for (const id of ['T', 'B']) expect(holes(id)).toBeLessThan(before[id]!);
    expect(holes('R')).toBe(before['R']);
  });
  it('Dowel again writes one undo entry and shows the success note', async () => {
    const user = userEvent.setup();
    dowelled();
    open(s().doc, FRAME);
    const past = s().past.length;
    await user.click(screen.getByRole('button', { name: 'Dowel again' }));
    expect(s().past.length).toBe(past + 1);
    expect(screen.getByText(/^Dowelled 4 corners/)).toBeTruthy();
  });
  it('Remove dowels writes one undo entry, shows the note, and the row goes', async () => {
    const user = userEvent.setup();
    dowelled();
    open(s().doc, FRAME);
    const n = s().doc.boards.reduce((k, b) => k + (b as { holes: unknown[] }).holes.length, 0);
    const past = s().past.length;
    await user.click(screen.getByRole('button', { name: 'Remove dowels' }));
    expect(s().past.length).toBe(past + 1);
    expect(screen.getByText(`Removed ${n} dowel holes.`)).toBeTruthy();
    expect(s().doc.boards.every((b) => (b as { holes: unknown[] }).holes.length === 0)).toBe(true);
  });
  it('a refusal shows verbatim', async () => {
    const user = userEvent.setup();
    dowelled();
    open(s().doc, FRAME);
    useStore.setState({ removeDowels: () => 'Refused sentence.' });
    await user.click(screen.getByRole('button', { name: 'Remove dowels' }));
    expect(screen.getByRole('alert').textContent).toBe('Refused sentence.');
    act(() => { useStore.setState({ removeDowels: realRemove }); });
  });
});
