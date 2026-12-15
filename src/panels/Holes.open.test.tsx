import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useStore } from '../store/store';
import { createBoard, createDocument, defaultCamLock } from '../document/document';
import type { Board, HoleRow } from '../document/document';
import { Properties } from './Properties';

// fu 331, open holes spec §7: the `Open at the edge` checkbox.
const WORDS = 'Only a straight hole into a flat face, with no head or point, can be open at the edge.';
// A 1-1/2" finger pull 3/8" deep into the top of a 30 x 11-1/4 x 3/4 part, 2" in from the width max side (inside the stock).
const ROW: HoleRow = { id: 'h1', face: 'thickness', from: 'max', diameter: 1.5, depth: 0.375, along: 'length', alongFrom: 'min', station: 15, count: 1, pitch: 0, acrossFrom: 'max', inset: 2 };
const side = (holes: HoleRow[]) => createBoard({ id: 'side', name: 'Side', length: 30, width: 11.25, thickness: 0.75, holes });
const open = (b: Board) => {
  useStore.getState().replaceDocument({ ...createDocument('T'), boards: [b] });
  useStore.getState().selectBoard(b.id);
  render(<Properties />);
};
const rows = () => (useStore.getState().doc.boards[0] as Board).holes;
const box = () => screen.queryByLabelText('Open at the edge') as HTMLInputElement | null;
const typeInset = async (user: ReturnType<typeof userEvent.setup>, v: string) => {
  const f = screen.getByLabelText('In from');
  await user.clear(f); await user.type(f, `${v}{Enter}`);
};

afterEach(cleanup);

describe('Open at the edge (spec §7)', () => {
  it('ticks to open: true and unticks to no key', async () => {
    const user = userEvent.setup();
    open(side([ROW]));
    expect(box()!.checked).toBe(false);
    await user.click(box()!);
    expect(rows()[0]!.open).toBe(true);
    await user.click(box()!);
    expect('open' in rows()[0]!).toBe(false);
  });
  it('an open row may be moved across ONE edge; a closed row is refused in the existing words', async () => {
    const user = userEvent.setup();
    open(side([{ ...ROW, open: true }]));
    await typeInset(user, '1/4');
    expect(rows()[0]!.inset).toBe(0.25);
    expect(screen.queryByRole('alert')).toBeNull();
    cleanup();
    open(side([ROW]));
    await typeInset(user, '1/4');
    expect(rows()[0]!.inset).toBe(2);
    expect(screen.getByRole('alert')).toHaveTextContent('Puts hole 1 past the width max side — move it in, or reduce the count or the spacing first.');
  });
  it('unticking a row whose hole crosses its edge is allowed: the hole stays, its breakout a note', async () => {
    const user = userEvent.setup();
    open(side([{ ...ROW, open: true, inset: 0.25 }]));
    await user.click(box()!);
    expect('open' in rows()[0]!).toBe(false);
    expect(rows()[0]!.inset).toBe(0.25);
    expect(screen.queryByRole('alert')).toBeNull();
  });
  it('an open notch moved along its edge stays open and unrefused', async () => {
    const user = userEvent.setup();
    open(side([{ ...ROW, open: true, inset: 0.25 }]));
    await typeInset(user, '0.2');
    expect(rows()[0]!.inset).toBe(0.2);
    expect(rows()[0]!.open).toBe(true);
  });
  it('absent on a headed, tilted or pointed row', () => {
    open(side([{ ...ROW, depth: 'through', head: 'counterbore', headDiameter: 2, headDepth: 0.25 }]));
    expect(box()).toBeNull();
    cleanup();
    open(side([{ ...ROW, point: true }]));
    expect(box()).toBeNull();
  });
  it('a head added to an open notch is refused with the open words', async () => {
    const user = userEvent.setup();
    open(side([{ ...ROW, open: true, inset: 0.25, depth: 'through' }]));
    await user.selectOptions(screen.getByLabelText('Head'), 'counterbore');
    expect(screen.getByRole('alert')).toHaveTextContent(WORDS);
    expect(rows()[0]!.head).toBeUndefined();
  });
  it('ticking it on a cam pair\'s row is refused', async () => {
    const user = userEvent.setup();
    const b = side([]);
    const pair = defaultCamLock(b, 'min')!.map((r, i) => ({ ...r, id: `c${i}` }));
    open({ ...b, holes: pair });
    await user.click(screen.getAllByLabelText('Open at the edge')[0]!);
    expect(screen.getByRole('alert')).toHaveTextContent(WORDS);
    expect(rows().some((r) => r.open)).toBe(false);
  });
});
