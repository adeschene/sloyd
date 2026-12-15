import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useStore } from '../store/store';
import { createBoard, createDocument } from '../document/document';
import type { Board, HoleRow } from '../document/document';
import { Properties } from './Properties';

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
