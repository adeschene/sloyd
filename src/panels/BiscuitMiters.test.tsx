import { vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useStore } from '../store/store';
import { createDocument, worldParts } from '../document/document';
import type { SloydDocument } from '../document/document';
import { FRAME, frameParts } from '../document/splineFixtures';
import { biscuitFrame } from '../document/biscuitFixtures';
import { BISCUIT_COUNT } from '../document/biscuitText';
import { Properties } from './Properties';

/** Biscuits Task 8 (spec §8.1, §8.3): the Biscuit the miters section and the single-part slot rows. */
const s = () => useStore.getState();
const frame = (): SloydDocument => ({ ...createDocument('Frame'), boards: biscuitFrame().map(({ miterSlots: _m, ...b }) => b) });
const open = (doc: SloydDocument, ids: string[]) => {
  s().replaceDocument(doc);
  s().selectBoard(ids[0]!);
  for (const i of ids.slice(1)) s().toggleSelected(i);
  render(<Properties />);
};
const button = () => screen.getByRole('button', { name: 'Biscuit the miters' }) as HTMLButtonElement;
const realBiscuit = s().biscuitMiters;
afterEach(() => { act(() => { s().setExplode(0); useStore.setState({ biscuitMiters: realBiscuit }); }); });

describe('the Biscuit the miters section', () => {
  it('four frame parts: 4 mitered corners, Size select (Auto, FF, H9, #0, #10, #20), Count Auto, an enabled button', () => {
    open(frame(), FRAME);
    expect(screen.getByRole('heading', { name: 'Biscuit the miters' })).toBeTruthy();
    const sel = screen.getByLabelText('Size') as HTMLSelectElement;
    expect(Array.from(sel.options).map((o) => o.text)).toEqual(['Auto', 'FF', 'H9', '#0', '#10', '#20']);
    expect((screen.getAllByLabelText('Count').at(-1) as HTMLInputElement).placeholder).toBe('Auto');
    expect(button().disabled).toBe(false);
  });

  it('a Count outside 1..8 shows the error and disables the button', async () => {
    const user = userEvent.setup();
    open(frame(), FRAME);
    await user.type(screen.getAllByLabelText('Count').at(-1)!, '9');
    await user.tab();
    expect(screen.getByText(BISCUIT_COUNT)).toBeTruthy();
    expect(button().disabled).toBe(true);
  });

  it('success: the note, one undo entry, a slot on each end', async () => {
    const user = userEvent.setup();
    open(frame(), FRAME);
    await user.selectOptions(screen.getByLabelText('Size'), '#0');
    await user.click(button());
    expect(screen.getByText('Biscuited 4 corners, 1 #0 biscuit each')).toBeTruthy();
    expect(s().past.length).toBe(1);
    expect(worldParts(s().doc).find((b) => b.id === 'L')!.miterSlots!.every((m) => m.biscuit === '0')).toBe(true);
  });

  it('submits the picked size and count; a field change clears the note', async () => {
    const user = userEvent.setup();
    open(frame(), FRAME);
    const fn = vi.fn(() => ({ corners: 4, perCorner: null, size: '10' as const, rows: 1 as const }));
    act(() => useStore.setState({ biscuitMiters: fn }));
    await user.selectOptions(screen.getByLabelText('Size'), '#10');
    await user.type(screen.getAllByLabelText('Count').at(-1)!, '2');
    await user.tab();
    await user.click(button());
    expect(fn).toHaveBeenCalledWith(FRAME, { size: '10', count: 2, rows: null, small: [] });
    expect(screen.getByText('Biscuited 4 corners with #10 biscuits')).toBeTruthy();
    await user.selectOptions(screen.getByLabelText('Size'), 'Auto');
    expect(screen.queryByText(/^Biscuited/)).toBeNull();
  });

  it('a Rows select (Auto, 1, 2, 3); choosing 3 passes rows: 3', async () => {
    const user = userEvent.setup();
    open(frame(), FRAME);
    // The last: Spline the miters has a Rows select too (fu 798).
    const sel = screen.getAllByLabelText('Rows').at(-1) as HTMLSelectElement;
    expect(Array.from(sel.options).map((o) => o.text)).toEqual(['Auto', '1', '2', '3']);
    const fn = vi.fn(() => ({ corners: 4, perCorner: null, size: '10' as const, rows: 3 as const }));
    act(() => useStore.setState({ biscuitMiters: fn }));
    await user.selectOptions(sel, '3');
    await user.click(button());
    expect(fn).toHaveBeenCalledWith(FRAME, { size: null, count: null, rows: 3, small: [] });
  });

  it('a refusal shows the store sentence and changes nothing', async () => {
    const user = userEvent.setup();
    open(frame(), FRAME); // 3/4" stock: a #20's slot does not fit
    await user.selectOptions(screen.getByLabelText('Size'), '#20');
    await user.click(button());
    expect(screen.getAllByRole('alert').length).toBeGreaterThan(0);
    expect(s().past.length).toBe(0);
  });

  it('is absent with no mitered corner', () => {
    open({ ...frame(), boards: frameParts().map((b) => ({ ...b, angleCuts: [] })) }, FRAME);
    expect(screen.queryByRole('heading', { name: 'Biscuit the miters' })).toBeNull();
  });

  it('is disabled while exploded (inside EditLock)', () => {
    open(frame(), FRAME);
    act(() => s().setExplode(0.5));
    expect(button().closest('fieldset')!.disabled).toBe(true);
  });

  it('on one part, a biscuit slot is a read-only row with Remove (one undo entry)', async () => {
    const user = userEvent.setup();
    s().replaceDocument({ ...createDocument('F'), boards: biscuitFrame('10') });
    s().selectBoard('L');
    render(<Properties />);
    const rows = screen.getAllByRole('group', { name: /^#10 biscuit slot, its centre .* from the long point, in the miter at the length (min|max) end$/ });
    expect(rows.length).toBe(2);
    expect(rows[0]!.querySelectorAll('input').length).toBe(0);
    await user.click(rows[0]!.querySelector('button')!);
    expect(s().past.length).toBe(1);
    expect(worldParts(s().doc).find((b) => b.id === 'L')!.miterSlots!.length).toBe(1);
  });
});
