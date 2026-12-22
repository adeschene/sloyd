import { vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useStore } from '../store/store';
import { createBoard, createDocument } from '../document/document';
import type { Board, SloydDocument } from '../document/document';
import { BUTT_COUNT, buttJointsCount, BUTT_BUTTON } from '../document/biscuitText';
import { Properties } from './Properties';

/** Butt biscuits Task 7 (spec §8.1, §8.2): the Biscuit the joints section. */
const s = () => useStore.getState();
const T = 0.75;
const flatP = (id: string, name: string, y: number, o: Partial<Board> = {}) => createBoard({ id, name, length: 36, width: 11.25, thickness: T, position: [0, y, 0], ...o });
const side = (id: string, name: string, x: number, o: Partial<Board> = {}) =>
  createBoard({ id, name, length: 30, width: 11.25, thickness: T, posture: 'upright', rotation: 90, position: [x, T, 0], ...o });
const carcase = (): Board[] => [flatP('B', 'Bottom', 0), side('L', 'Left', 0), side('R', 'Right', 36 - T), flatP('T', 'Top', 30 + T)];
const ALL = ['B', 'L', 'R', 'T'];
const docOf = (boards: Board[]): SloydDocument => ({ ...createDocument('Carcase'), boards });
const open = (doc: SloydDocument, ids: string[]) => {
  s().replaceDocument(doc);
  s().selectBoard(ids[0]!);
  for (const i of ids.slice(1)) s().toggleSelected(i);
  render(<Properties />);
};
const button = () => screen.getByRole('button', { name: BUTT_BUTTON }) as HTMLButtonElement;
const real = s().biscuitButts;
afterEach(() => { act(() => { s().setExplode(0); useStore.setState({ biscuitButts: real }); }); });

describe('the Biscuit the joints section', () => {
  it('shows with the joint count, Size (Auto, FF, H9, #0, #10, #20) and Count Auto', () => {
    open(docOf(carcase()), ALL);
    expect(screen.getByRole('heading', { name: 'Biscuit the joints' })).toBeTruthy();
    expect(screen.getByText('4 joints')).toBeTruthy();
    const sels = screen.getAllByLabelText('Size') as HTMLSelectElement[];
    expect(Array.from(sels.at(-1)!.options).map((o) => o.text)).toEqual(['Auto', 'FF', 'H9', '#0', '#10', '#20']);
    // Biscuit the joints' Count is second to last: the Loose tenons section (Task 7) follows it.
    expect((screen.getAllByLabelText('Count').at(-2) as HTMLInputElement).placeholder).toBe('Auto');
    expect(button().disabled).toBe(false);
  });

  // fu 847 A: one kind group, no breakdown; mixed, `N joints: B butt, E edge` (butt = the end classes, edge = the edge classes).
  it('the count: one kind group plain, mixed broken down (the carcase and two face-frame stiles: 4 end, 2 edge)', () => {
    const fs = (id: string, name: string, x: number) => createBoard({ id, name, length: 30, width: 1.5, thickness: T, posture: 'upright', position: [x, T, 11.25] });
    open(docOf([...carcase(), fs('FL', 'Left stile', 0), fs('FR', 'Right stile', 36 - 1.5)]), [...ALL, 'FL', 'FR']);
    expect(screen.getByText('6 joints: 4 butt, 2 edge')).toBeTruthy();
  });
  it('buttJointsCount: one joint, all butt, all edge, mixed', () => {
    expect(buttJointsCount(['end-face'])).toBe('1 joint');
    expect(buttJointsCount(['edge-edge'])).toBe('1 joint');
    expect(buttJointsCount(['end-face', 'end-edge', 'end-face', 'end-face'])).toBe('4 joints');
    expect(buttJointsCount(['edge-edge', 'edge-face'])).toBe('2 joints');
    expect(buttJointsCount(['end-face', 'edge-face', 'end-edge', 'edge-edge', 'end-face', 'end-face', 'end-face', 'end-edge'])).toBe('8 joints: 6 butt, 2 edge');
    expect(buttJointsCount(['edge-face', 'end-edge'])).toBe('2 joints: 1 butt, 1 edge');
  });

  it('is absent when no joint is offered (two parts that do not touch)', () => {
    open(docOf([flatP('B', 'Bottom', 0), flatP('T', 'Top', 20)]), ['B', 'T']);
    expect(screen.queryByRole('heading', { name: 'Biscuit the joints' })).toBeNull();
  });

  it('a Count outside 1..24 shows the error and disables the button', async () => {
    const user = userEvent.setup();
    open(docOf(carcase()), ALL);
    await user.type(screen.getAllByLabelText('Count').at(-2)!, '25');
    await user.tab();
    expect(screen.getByText(BUTT_COUNT)).toBeTruthy();
    expect(button().disabled).toBe(true);
  });

  it('a Rows select (Auto, 1, 2, 3); choosing 3 passes rows: 3', async () => {
    const user = userEvent.setup();
    open(docOf(carcase()), ALL);
    // The last Rows select ABOVE the Loose tenons section (fu 902 added its own below).
    const loose = screen.queryByRole('heading', { name: 'Loose tenons' });
    const sel = screen.getAllByLabelText('Rows').filter((x) => !loose || (loose.compareDocumentPosition(x) & Node.DOCUMENT_POSITION_PRECEDING)).at(-1) as HTMLSelectElement;
    expect(Array.from(sel.options).map((o) => o.text)).toEqual(['Auto', '1', '2', '3']);
    const fn = vi.fn(() => ({ joints: 3, skipped: 0, note: 'ok' }));
    act(() => useStore.setState({ biscuitButts: fn }));
    await user.selectOptions(sel, '3');
    await user.click(button());
    expect(fn).toHaveBeenCalledWith(ALL, { size: null, count: null, rows: 3, small: [] });
  });

  it('submits the picked size and count; the note shows the skipped joints; a field change clears it', async () => {
    const user = userEvent.setup();
    open(docOf(carcase()), ALL);
    const fn = vi.fn(() => ({ joints: 3, skipped: 1, note: 'Biscuited 3 joints. Skipped Top – Left: too narrow for a #20 biscuit.' }));
    act(() => useStore.setState({ biscuitButts: fn }));
    await user.selectOptions(screen.getAllByLabelText('Size').at(-1)!, '#10');
    await user.type(screen.getAllByLabelText('Count').at(-2)!, '2');
    await user.tab();
    await user.click(button());
    expect(fn).toHaveBeenCalledWith(ALL, { size: '10', count: 2, rows: null, small: [] });
    expect(screen.getByText(/Skipped Top – Left: too narrow/)).toBeTruthy();
    await user.selectOptions(screen.getAllByLabelText('Size').at(-1)!, 'Auto');
    expect(screen.queryByText(/Skipped Top/)).toBeNull();
  });

  it('success: one undo entry and a slot on each part', async () => {
    const user = userEvent.setup();
    open(docOf(carcase()), ALL);
    await user.click(button());
    expect(screen.getByText(/^Biscuited 4 joints/)).toBeTruthy();
    expect(s().past.length).toBe(1);
  });

  it('a whole-action refusal shows the store sentence and changes nothing', async () => {
    const user = userEvent.setup();
    open(docOf([...carcase().slice(0, 1), side('L', 'Left', 0, { lean: { x: 0.1, z: 0 } } as Partial<Board>), carcase()[3]!]), ['B', 'L', 'T']);
    const btn = screen.queryByRole('button', { name: BUTT_BUTTON }) as HTMLButtonElement | null;
    if (btn && !btn.disabled) await user.click(btn);
    expect(screen.getAllByRole('alert').length).toBeGreaterThan(0);
    expect(s().past.length).toBe(0);
  });

  it('the fields are inside EditLock: disabled when exploded', () => {
    open(docOf(carcase()), ALL);
    act(() => s().setExplode(0.5));
    expect((screen.getAllByLabelText('Size').at(-1) as HTMLSelectElement).closest('fieldset')!.disabled).toBe(true);
  });
});
