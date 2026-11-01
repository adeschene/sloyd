import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useStore } from '../store/store';
import { createBoard, createDocument, profileToFields } from '../document/document';
import type { Board, Dovetail } from '../document/document';
import { Properties } from './Properties';
import { withDovetails } from '../document/dovetailModel';
import { dovetailMoveClear } from '../document/dovetailText';
import { fingerLayout, fingerSets, notchCuts } from '../document/boxJoints';

/**
 * Joints on featured parts, JF-SD14 (final review item 2, the controller's ruling (a)): on a corner-jointed part an Add preset
 * whose default placement is not clear of the joint is placed at its mirror along the jointed dim (the free end, the other
 * corner) when the store would take that (`clearPlacement`, the store's own decider); when neither is clear, Add refuses as
 * before; a plain part's presets are exactly as before.
 */
const SIDE = { length: 30, width: 5, thickness: 0.75 };
const tails = (id: string, end: 'min' | 'max'): Dovetail => ({ id, dim: 'length', end, role: 'tails', count: 3, slope: 8, pin: 0.25, depth: 0.75 });
const plain = () => createBoard({ id: 'p', name: 'Side', ...SIDE });
const dovetailed = (...ends: ('min' | 'max')[]) => withDovetails(plain(), ends.map((e, i) => tails(`d${i}`, e)));
/** Five hand-cut fingers at one length end (case 6's set, inv 61: ordinary cuts, read by shape). */
const boxed = (end: 'min' | 'max') => ({ ...plain(), cuts: notchCuts(fingerLayout(5, 1)!, false, 'max', 'length', end, 'width', 0.75, ['f1', 'f2', 'f3']) });

const open = (b: Board) => {
  useStore.getState().replaceDocument({ ...createDocument('T'), boards: [b] });
  useStore.getState().selectBoard(b.id);
  render(<Properties />);
};
const pick = async (menu: string, item: string) => {
  const user = userEvent.setup();
  await user.click(screen.getByRole('button', { name: menu }));
  await user.click(screen.getByRole('button', { name: item }));
};
const stored = () => useStore.getState().doc.boards[0] as Board;

describe('Angles: Add Miter', () => {
  it('a plain part: the default, at the length max end', async () => {
    open(plain());
    await pick('+ Add', 'Miter');
    expect(stored().angleCuts.map((c) => [c.face, c.from])).toEqual([['length', 'max']]);
  });

  it('a carcase side dovetailed at length max: the miter lands at the free min end', async () => {
    open(dovetailed('max'));
    await pick('+ Add', 'Miter');
    expect(stored().angleCuts.map((c) => [c.face, c.from])).toEqual([['length', 'min']]);
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('dovetailed at both ends: neither is clear, so Add refuses as before (nothing stored, the zone sentence)', async () => {
    open(dovetailed('min', 'max'));
    const n = useStore.getState().past.length;
    await pick('+ Add', 'Miter');
    expect(stored().angleCuts).toEqual([]);
    expect(useStore.getState().past.length).toBe(n);
    expect(screen.getByRole('alert')).toHaveTextContent(dovetailMoveClear('Side'));
  });
});

describe('Curves: Add Rounded corner (the default is the length min / width min corner)', () => {
  it('a plain part: the default corner', async () => {
    open(plain());
    await pick('+ Add curve', 'Rounded corner');
    expect(stored().curves.map((c) => [c.uFrom, c.vFrom])).toEqual([['min', 'min']]);
  });

  it('box-jointed at length max: the default corner is already at the free end', async () => {
    open(boxed('max'));
    expect(fingerSets(stored())).toHaveLength(1);
    await pick('+ Add curve', 'Rounded corner');
    expect(stored().curves.map((c) => [c.uFrom, c.vFrom])).toEqual([['min', 'min']]);
  });

  it('box-jointed at length min: the corner lands at the free max end', async () => {
    open(boxed('min'));
    expect(fingerSets(stored())).toHaveLength(1);
    await pick('+ Add curve', 'Rounded corner');
    expect(stored().curves.map((c) => [c.uFrom, c.vFrom])).toEqual([['max', 'min']]);
    expect(fingerSets(stored())).toHaveLength(1);
  });
});

describe('Profiles: Add Roundover (the default is the top long edge)', () => {
  it('a plain part: the top long edge', async () => {
    open(plain());
    await pick('+ Add profile', 'Roundover');
    expect(profileToFields(stored().profiles[0]!)).toMatchObject({ through: 'length', uFrom: 'max', vFrom: 'max' });
  });

  it('dovetailed at length max (every long edge runs into the tails): the first clear preset edge, the free end\'s', async () => {
    open(dovetailed('max'));
    await pick('+ Add profile', 'Roundover');
    expect(profileToFields(stored().profiles[0]!)).toMatchObject({ through: 'width', uFrom: 'min', vFrom: 'max' });
  });
});
