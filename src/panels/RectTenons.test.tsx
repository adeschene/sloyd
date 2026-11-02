import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useStore } from '../store/store';
import { createBoard, createDocument } from '../document/document';
import type { Board, Mortise, RectTenon } from '../document/document';
import { mortiseLine, rectTenonLine } from '../document/rectTenonText';
import { IMPERIAL } from '../units/length';
import { Properties } from './Properties';

/** Apron tenons Task 6: the Tenons and Mortises sections of Properties (spec §5.4). */
const tenon: RectTenon = { id: 't1', end: 'min', length: 0.5, width: 2, widthFrom: 'min', widthInset: 0.5, thickness: 0.25, thicknessFrom: 'min', thicknessInset: 0.25 };
const mortise: Mortise = { id: 'm1', face: 'width', from: 'min', along: 'length', alongFrom: 'max', station: 3, acrossFrom: 'min', inset: 0.5, long: 1, short: 0.25, depth: 0.625 };
const mortise2: Mortise = { ...mortise, id: 'm2', from: 'max', station: 6 };
const part = (over: Partial<Board> = {}) => createBoard({ id: 'p', name: 'Leg', length: 16, width: 1.5, thickness: 1.5, ...over });
const open = (b: Board) => {
  useStore.getState().replaceDocument({ ...createDocument('T'), boards: [b] });
  useStore.getState().selectBoard(b.id);
  render(<Properties />);
};
const stored = () => useStore.getState().doc.boards[0] as Board;

describe('the Tenons and Mortises sections (apron tenons spec §5.4)', () => {
  it('a part with neither lists nothing', () => {
    open(part());
    const headings = screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent);
    expect(headings).not.toContain('Tenons');
    expect(headings.some((h) => h?.startsWith('Mortises'))).toBe(false);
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
    await user.click(within(screen.getByRole('group', { name: 'Mortise 1' })).getByRole('button', { name: 'Remove' }));
    expect(stored().mortises).toEqual([mortise2]);
    expect(useStore.getState().past.length).toBe(1);
    act(() => useStore.getState().undo());
    expect(stored()).toEqual(before);
  });
  it('removing the last one of a kind drops the key (never [])', async () => {
    const user = userEvent.setup();
    open(part({ rectTenons: [tenon], mortises: [mortise] }));
    await user.click(within(screen.getByRole('group', { name: 'Tenon at the length min end' })).getByRole('button', { name: 'Remove' }));
    expect('rectTenons' in stored()).toBe(false);
    await user.click(within(screen.getByRole('group', { name: 'Mortise 1' })).getByRole('button', { name: 'Remove' }));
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
