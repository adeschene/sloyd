import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useStore } from '../store/store';
import { createBoard, createDocument } from '../document/document';
import type { Board } from '../document/document';
const TAPER_BOUND = 'A taper must be between 0° and 20°.';
import { Properties } from './Properties';

// fu 449 (tapered sockets spec §8): a round tenon's Taper field.
const leg = (over: Partial<Board> = {}) => createBoard({ id: 'L', name: 'Leg', length: 20, width: 2, thickness: 2, ...over });
const open = (b: Board) => {
  useStore.getState().replaceDocument({ ...createDocument('T'), boards: [b] });
  useStore.getState().selectBoard(b.id);
  render(<Properties />);
};
const part = () => useStore.getState().doc.boards[0] as Board;
const row = () => within(screen.getByRole('group', { name: 'Length max end tenon' }));
const typeIn = async (user: ReturnType<typeof userEvent.setup>, label: string, text: string) => {
  const f = row().getByLabelText(label);
  await user.clear(f);
  await user.type(f, `${text}{Enter}`);
};
afterEach(() => act(() => useStore.getState().setExplode(0)));

describe('the Round tenons row: Taper (fu 449)', () => {
  const T = { id: 't', end: 'max' as const, diameter: 1, length: 3 };
  it('6 tapers the tenon and relabels the diameter as the shoulder\'s; 0 straightens it (no key)', async () => {
    const user = userEvent.setup();
    open(leg({ tenons: [T] }));
    expect(row().getByLabelText('Diameter')).toBeInTheDocument();
    await typeIn(user, 'Taper', '6');
    expect(part().tenons).toEqual([{ ...T, taper: 6 }]);
    expect(row().getByLabelText('Diameter at the shoulder')).toBeInTheDocument();
    await typeIn(user, 'Taper', '0');
    expect(part().tenons).toEqual([T]);
  });
  it('a diameter or length edit keeps the taper', async () => {
    const user = userEvent.setup();
    open(leg({ tenons: [{ ...T, taper: 6 }] }));
    await typeIn(user, 'Length', '2');
    expect(part().tenons).toEqual([{ ...T, length: 2, taper: 6 }]);
    await typeIn(user, 'Diameter at the shoulder', '7/8');
    expect(part().tenons).toEqual([{ ...T, length: 2, diameter: 0.875, taper: 6 }]);
  });
  it('25 is refused with the bound\'s words; nothing written', async () => {
    const user = userEvent.setup();
    open(leg({ tenons: [T] }));
    await typeIn(user, 'Taper', '25');
    expect(part().tenons).toEqual([T]);
    expect(screen.getByText(TAPER_BOUND)).toBeInTheDocument();
  });
  it('a taper that closes the tenon before its tip is refused in its words', async () => {
    const user = userEvent.setup();
    open(leg({ tenons: [T] }));
    await typeIn(user, 'Taper', '20');
    expect(part().tenons).toEqual([T]);
    expect(screen.getByText('The taper closes before the tip — shorten the tenon or reduce the taper.')).toBeInTheDocument();
  });
});
