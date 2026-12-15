import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useStore } from '../store/store';
import { createBoard, createDocument, defaultCamLock } from '../document/document';
import type { Board, HoleRow } from '../document/document';
import { Properties } from './Properties';

// fu 449, tapered sockets spec §8: the Holes row's `Taper` field.
const NOT_PLAIN = 'Only a plain hole can be tapered: no head, point or open edge, and not half of a cam pair.';
const BOUND = 'A taper must be between 0° and 20°.';
const ROW: HoleRow = { id: 'h1', face: 'thickness', from: 'max', diameter: 1, depth: 'through', along: 'length', alongFrom: 'min', station: 9, count: 1, pitch: 0, acrossFrom: 'max', inset: 6 };
const seat = (holes: HoleRow[]) => createBoard({ id: 'seat', name: 'Seat', length: 18, width: 12, thickness: 1.5, holes });
const open = (b: Board) => {
  useStore.getState().replaceDocument({ ...createDocument('T'), boards: [b] });
  useStore.getState().selectBoard(b.id);
  render(<Properties />);
};
const rows = () => (useStore.getState().doc.boards[0] as Board).holes;
const taper = () => screen.queryByLabelText('Taper') as HTMLInputElement | null;
const type = async (user: ReturnType<typeof userEvent.setup>, v: string) => { await user.clear(taper()!); await user.type(taper()!, `${v}{Enter}`); };

afterEach(cleanup);

describe('the Taper field (spec §8)', () => {
  it('types 6 to taper: 6; 0 clears the key', async () => {
    const user = userEvent.setup();
    open(seat([ROW]));
    expect(taper()!.value).toBe('0.0°');
    await type(user, '6');
    expect(rows()[0]!.taper).toBe(6);
    await type(user, '12.8');
    expect(rows()[0]!.taper).toBe(12.8);
    await type(user, '0');
    expect('taper' in rows()[0]!).toBe(false);
  });
  it('25 is refused in the bound\'s words, nothing stored', async () => {
    const user = userEvent.setup();
    open(seat([ROW]));
    await type(user, '25');
    expect('taper' in rows()[0]!).toBe(false);
    expect(screen.getByText(BOUND)).toBeTruthy();
  });
  it('hidden on a counterbored row; shown on a tapered one', () => {
    open(seat([{ ...ROW, head: 'counterbore', headDiameter: 1.5, headDepth: 0.25 }]));
    expect(taper()).toBeNull();
    cleanup();
    open(seat([{ ...ROW, taper: 6 }]));
    expect(taper()!.value).toBe('6.0°');
  });
  it('a head picked on a tapered row is refused in the plain-row words', async () => {
    const user = userEvent.setup();
    open(seat([{ ...ROW, taper: 6 }]));
    await user.selectOptions(screen.getByLabelText('Head'), 'counterbore');
    expect(rows()[0]!.head).toBeUndefined();
    expect(screen.getByRole('alert')).toHaveTextContent(NOT_PLAIN);
  });
  it('a cam pair\'s row is refused in the plain-row words', async () => {
    const user = userEvent.setup();
    const b = createBoard({ id: 'side', name: 'Side', length: 30, width: 11.25, thickness: 0.75, holes: [] });
    const pair = defaultCamLock(b, 'min')!.map((r, i) => ({ ...r, id: `c${i}` }));
    open({ ...b, holes: pair });
    const f = screen.getAllByLabelText('Taper')[0]!;
    await user.clear(f); await user.type(f, '6{Enter}');
    expect(rows().some((r) => r.taper !== undefined)).toBe(false);
    expect(screen.getByText(NOT_PLAIN)).toBeTruthy();
  });
  it('the bound is read before the fault it would cause (a small bore at 25° would close)', async () => {
    const user = userEvent.setup();
    open(seat([{ ...ROW, diameter: 0.25 }]));
    await type(user, '25');
    expect(screen.getByText(BOUND)).toBeTruthy();
  });
  it('a point picked on a tapered row reads the plain-row words, not the point\'s fault', async () => {
    const user = userEvent.setup();
    open(seat([{ ...ROW, depth: 1.45, taper: 6 }]));
    await user.selectOptions(screen.getByLabelText('Bottom'), 'pointed');
    expect(rows()[0]!.point).toBeUndefined();
    expect(screen.getByRole('alert')).toHaveTextContent(NOT_PLAIN);
  });
});
