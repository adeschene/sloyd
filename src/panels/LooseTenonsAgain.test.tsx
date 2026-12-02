import { vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useStore } from '../store/store';
import { plainDoorFrame } from '../document/looseTenonFixtures';
import { LOOSE_AGAIN_BUTTON, LOOSE_BUTTON, LOOSE_REMOVE_BUTTON } from '../document/looseTenonText';
import { Properties } from './Properties';

/** Loose tenon again Task 5 (fu 901, spec §6): Again and Remove in the Loose tenons section. */
const s = () => useStore.getState();
const ALL = ['stile-l', 'stile-r', 'rail-b', 'rail-t'];
const open = () => {
  s().replaceDocument(plainDoorFrame());
  s().selectBoard(ALL[0]!);
  for (const i of ALL.slice(1)) s().toggleSelected(i);
  render(<Properties />);
};
const btn = (name: string) => screen.queryByRole('button', { name }) as HTMLButtonElement | null;
const real = { a: s().looseTenonAgain };
afterEach(() => { act(() => { s().setExplode(0); useStore.setState({ looseTenonAgain: real.a }); }); });

describe('Loose tenons: Again and Remove', () => {
  it('absent on a plain frame; shown once its joints are loose-tenoned', async () => {
    const user = userEvent.setup();
    open();
    expect(btn(LOOSE_AGAIN_BUTTON)).toBeNull();
    expect(btn(LOOSE_REMOVE_BUTTON)).toBeNull();
    await user.click(btn(LOOSE_BUTTON)!);
    expect(btn(LOOSE_AGAIN_BUTTON)).not.toBeNull();
    expect(btn(LOOSE_REMOVE_BUTTON)).not.toBeNull();
    expect(btn('Loose tenon again')).not.toBeNull(); // copy review fu 913 A
  });

  it('Again calls the action with the panel\'s fields and shows its note', async () => {
    const user = userEvent.setup();
    open();
    await user.click(btn(LOOSE_BUTTON)!);
    const fn = vi.fn(() => ({ joints: 4, skipped: 0, note: 'Again done.' }));
    act(() => useStore.setState({ looseTenonAgain: fn }));
    const count = screen.getAllByLabelText('Count').at(-1)!; // the Loose tenons section is below Biscuit the joints
    await user.clear(count);
    await user.type(count, '2{Enter}');
    await user.click(btn(LOOSE_AGAIN_BUTTON)!);
    expect(fn).toHaveBeenCalledWith(ALL, { thickness: null, width: null, depth: null, count: 2, domino: null, material: null, rows: null, ends: null });
    expect(screen.getByText('Again done.')).toBeTruthy();
  });

  it('Remove removes, notes the count, hides the buttons; one undo brings them back', async () => {
    const user = userEvent.setup();
    open();
    await user.click(btn(LOOSE_BUTTON)!);
    const past = s().past.length;
    await user.click(btn(LOOSE_REMOVE_BUTTON)!);
    expect(screen.getByText('Removed 8 loose-tenon mortises from 4 joints.')).toBeTruthy();
    expect(s().past.length).toBe(past + 1);
    expect(btn(LOOSE_REMOVE_BUTTON)).toBeNull();
    act(() => { s().undo(); });
    expect(btn(LOOSE_REMOVE_BUTTON)).not.toBeNull();
  });
});
