import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { useStore } from '../store/store';
import { createBoard, createDocument } from '../document/document';
import type { Board, CurveCut, CutFrom } from '../document/document';
import { cutoutCurve } from '../document/curves';
import { Properties } from './Properties';

// fu 1156 (a) (pocket-mouth spec M5): + Add profile offers a run round a pocket on the face it is open on, at the first size
// (1/4", then 1/8") that stops short of its floor; none when neither does.
const cut = (recess?: { face: CutFrom; depth: number }): CurveCut => ({
  ...cutoutCurve({ through: 'thickness', along: 'length', from: 'min', side: 'min', at: 8, inset: 3, length: 4, width: 2, radius: 0.5 }),
  id: 'h', ...(recess ? { recess } : {}),
});
const open = (c: CurveCut) => {
  const b = createBoard({ id: 'e', name: 'Panel', length: 16, width: 6, thickness: 0.75, curves: [c] });
  useStore.getState().replaceDocument({ ...createDocument('T'), boards: [b] });
  useStore.getState().selectBoard(b.id);
  render(<Properties />);
};
const stored = () => (useStore.getState().doc.boards[0] as Board).profiles;
const item = (name: RegExp) => screen.queryByRole('button', { name });
afterEach(cleanup);

describe('+ Add profile round a pocket', () => {
  it('a 3/8" pocket in the bottom face: Round the pocket, a 1/4" roundover on the Bottom', async () => {
    const user = userEvent.setup();
    open(cut({ face: 'min', depth: 0.375 }));
    await user.click(screen.getByRole('button', { name: '+ Add profile' }));
    await user.click(item(/^Round the pocket/)!);
    expect(stored()).toMatchObject([{ face: 'min', kind: 'roundover', size: 0.25, run: { around: 'h' } }]);
  });
  it('a 1/4" pocket: the 1/4" roundover would reach the floor, so the item is the 1/8"', async () => {
    const user = userEvent.setup();
    open(cut({ face: 'max', depth: 0.25 }));
    await user.click(screen.getByRole('button', { name: '+ Add profile' }));
    await user.click(item(/^Round the pocket/)!);
    expect(stored()).toMatchObject([{ face: 'max', size: 0.125 }]);
  });
  it('a 1/8" pocket: no size fits, no item', async () => {
    const user = userEvent.setup();
    open(cut({ face: 'max', depth: 0.125 }));
    await user.click(screen.getByRole('button', { name: '+ Add profile' }));
    expect(item(/^Round the pocket/)).toBeNull();
  });
  it('a cut right through still offers Round the cut-out on the Top', async () => {
    const user = userEvent.setup();
    open(cut());
    await user.click(screen.getByRole('button', { name: '+ Add profile' }));
    await user.click(item(/^Round the cut-out/)!);
    expect(stored()).toMatchObject([{ face: 'max', size: 0.25 }]);
  });
});
