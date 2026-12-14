import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useStore } from '../store/store';
import { createBoard, createDocument } from '../document/document';
import type { Board, HoleRow } from '../document/document';
import { Properties } from './Properties';
import { CAM, BOLT, camPart } from '../document/camBoltFixtures';

// fu 334, pointed bottoms spec §5 and §6 (the Bottom select, the unhonoured note); plan Task 4, RF3.
const pin: HoleRow = { id: 'h1', face: 'thickness', from: 'max', diameter: 0.25, depth: 0.375, along: 'length', alongFrom: 'min', station: 5, count: 1, pitch: 0, acrossFrom: 'min', inset: 2 };
const NOTE = 'The point is kept but not used on this hole (only a straight blind hole takes one)';
const side = (holes: HoleRow[], thickness = 0.75) => createBoard({ id: 'side', name: 'Side', length: 30, width: 11.25, thickness, holes });
const open = (b: Board) => {
  useStore.getState().replaceDocument({ ...createDocument('T'), boards: [b] });
  useStore.getState().selectBoard(b.id);
  render(<Properties />);
};
const rows = () => (useStore.getState().doc.boards[0] as Board).holes;
const bottom = () => screen.queryByLabelText('Bottom') as HTMLSelectElement | null;

afterEach(cleanup);

describe('the Bottom select (pointed bottoms spec §5)', () => {
  it('a blind straight row shows Flat; choosing Pointed stores point: true', async () => {
    const user = userEvent.setup();
    open(side([pin]));
    expect(bottom()!.value).toBe('flat');
    expect([...bottom()!.options].map((o) => o.text)).toEqual(['Flat', 'Pointed (twist bit)']);
    await user.selectOptions(bottom()!, 'pointed');
    expect(rows()[0]!.point).toBe(true);
    expect(bottom()!.value).toBe('pointed');
  });
  it('choosing Flat writes the row without the key (never point: undefined)', async () => {
    const user = userEvent.setup();
    open(side([{ ...pin, point: true }]));
    await user.selectOptions(bottom()!, 'flat');
    expect('point' in rows()[0]!).toBe(false);
  });
  it('choosing Pointed is refused when the tip would break through, and nothing is stored', async () => {
    const user = userEvent.setup();
    open(side([{ ...pin, depth: 0.4375 }], 0.5));
    const before = rows();
    await user.selectOptions(bottom()!, 'pointed');
    expect(rows()).toBe(before);
    expect(screen.getByRole('alert').textContent).toMatch(/point runs through/);
    expect(bottom()!.value).toBe('flat');
  });
  it('hidden on a through row and on a cam row; no note on a flat one', () => {
    open(side([{ ...pin, depth: 'through' }]));
    expect(bottom()).toBeNull();
    expect(screen.queryByText(NOTE)).toBeNull();
    cleanup();
    open(camPart({ id: 'side' }));
    expect(bottom()).toBeNull();
  });
  it('a cam row that stores a point shows the note', () => {
    open(camPart({ id: 'side', holes: [{ ...CAM, point: true }, { ...BOLT }] }));
    expect(screen.getByText(NOTE)).toBeInTheDocument();
  });
  it('RF3: a pointed row made through keeps point: true and shows the note; made blind again shows Pointed', async () => {
    const user = userEvent.setup();
    open(side([{ ...pin, point: true }]));
    await user.click(screen.getByLabelText('Through'));
    expect(rows()[0]!.depth).toBe('through');
    expect(rows()[0]!.point).toBe(true);
    expect(screen.getByText(NOTE)).toBeInTheDocument();
    expect(bottom()).toBeNull();
    await user.click(screen.getByLabelText('Through'));
    expect(rows()[0]!.depth).not.toBe('through');
    expect(bottom()!.value).toBe('pointed');
    expect(screen.queryByText(NOTE)).toBeNull();
  });
});
