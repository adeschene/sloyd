import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useStore } from '../store/store';
import { createBoard, createDocument } from '../document/document';
import { sharedOf } from '../document/links';
import { worldParts } from '../document/tree';
import { BAND_SIDES } from '../document/banding';
import type { Board, BandType } from '../document/types';
import { Properties } from './Properties';

// fu 556 (stored glue-up spec §6): the Glue-up section of ONE part. Hand values: a 40 × 22 × 3/4 pine Top, default allowances 1/8"
// and 1": N strips are 22/N + 1/8 wide, 41 long.
const top = (over: Partial<Board> = {}) => createBoard({ id: 'a', name: 'Top', material: 'pine', length: 40, width: 22, thickness: 0.75, ...over });
const open = (boards: Board[], id = boards[0]!.id, extra: object = {}) => {
  useStore.getState().replaceDocument({ ...createDocument('T'), boards, ...extra });
  useStore.getState().selectBoard(id);
  render(<Properties />);
};
const stored = (id = 'a') => worldParts(useStore.getState().doc).find((b) => b.id === id)!;
const REFUSAL = 'Enter a whole number of strips from 2 to 24';

afterEach(() => { cleanup(); act(() => useStore.getState().setExplode(0)); });

describe('the Glue-up section (fu 556)', () => {
  it('with none: one button, which stores 2 strips as ONE undo step', async () => {
    open([top()]);
    expect(screen.getByRole('heading', { name: 'Glue-up' })).toBeInTheDocument();
    expect(screen.queryByLabelText('Strips')).toBeNull();
    await userEvent.setup().click(screen.getByRole('button', { name: 'Glue up from strips' }));
    expect(stored().glueUp).toEqual({ strips: 2 });
    act(() => useStore.getState().undo());
    expect('glueUp' in stored()).toBe(false);
  });

  it('with 4: the count and the strip size; typing 6 stores 6', async () => {
    open([top({ glueUp: { strips: 4 } })]);
    expect((screen.getByLabelText('Strips') as HTMLInputElement).value).toBe('4');
    expect(screen.getByText('4 strips, each 3/4" × 5-5/8" × 41"')).toBeInTheDocument();
    const user = userEvent.setup();
    await user.clear(screen.getByLabelText('Strips'));
    await user.type(screen.getByLabelText('Strips'), '6{Enter}');
    expect(stored().glueUp).toEqual({ strips: 6 });
  });

  // fu 1074: 0 and past CountField's 500 get the same sentence, not CountField's own bounds.
  for (const typed of ['0', '1', '25', '501']) {
    it(`typing ${typed} is refused; the stored 4 stays`, async () => {
      open([top({ glueUp: { strips: 4 } })]);
      const user = userEvent.setup();
      await user.clear(screen.getByLabelText('Strips'));
      await user.type(screen.getByLabelText('Strips'), `${typed}{Enter}`);
      expect(screen.getByText(REFUSAL)).toBeInTheDocument();
      expect(stored().glueUp).toEqual({ strips: 4 });
    });
  }

  it('Remove glue-up removes the KEY, one undo step', async () => {
    open([top({ glueUp: { strips: 4 } })]);
    await userEvent.setup().click(screen.getByRole('button', { name: 'Remove glue-up' }));
    expect('glueUp' in stored()).toBe(false);
    expect('glueUp' in useStore.getState().doc.boards[0]!).toBe(false);
    act(() => useStore.getState().undo());
    expect(stored().glueUp).toEqual({ strips: 4 });
  });

  it('a linked part: set on one shows on its partner; remove on the partner leaves no key anywhere', async () => {
    const shape = { id: 's1', ...sharedOf(top()) };
    const boards = [
      { id: 'l', name: 'Left', position: [0, 0, 0], rotation: 0, shape: 's1' },
      { id: 'r', name: 'Right', position: [0, 0, 30], rotation: 0, shape: 's1' },
    ] as unknown as Board[];
    open(boards, 'l', { shapes: [shape] });
    await userEvent.setup().click(screen.getByRole('button', { name: 'Glue up from strips' }));
    expect(stored('r').glueUp).toEqual({ strips: 2 });
    cleanup();
    act(() => useStore.getState().selectBoard('r'));
    render(<Properties />);
    await userEvent.setup().click(screen.getByRole('button', { name: 'Remove glue-up' }));
    expect('glueUp' in stored('l')).toBe(false);
    expect(useStore.getState().doc.shapes.every((s) => !('glueUp' in s))).toBe(true);
  });

  it('end grain with one stored: the sentence and Remove, no field', () => {
    open([top({ grain: 'thickness', glueUp: { strips: 3 } })]);
    expect(screen.getByText('End grain is not glued up from strips: this setting is ignored.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Remove glue-up' })).toBeInTheDocument();
    expect(screen.queryByLabelText('Strips')).toBeNull();
  });
  it('a sheet good with one stored: its sentence', () => {
    open([top({ material: 'plywood', glueUp: { strips: 3 } })]);
    expect(screen.getByText('A sheet good is not glued up from strips: this setting is ignored.')).toBeInTheDocument();
    expect(screen.queryByLabelText('Strips')).toBeNull();
  });
  it('end grain or a sheet good with none: no section', () => {
    open([top({ grain: 'thickness' })]);
    expect(screen.queryByRole('heading', { name: 'Glue-up' })).toBeNull();
    cleanup();
    open([top({ material: 'plywood' })]);
    expect(screen.queryByRole('heading', { name: 'Glue-up' })).toBeNull();
  });

  it('a banded part\'s strips come from the core', () => {
    // Maple 1/4" on both long edges: core 21-1/2, 4 strips → 21.5/4 + 1/8 = 5-1/2.
    const maple: BandType = { id: 'm', name: 'Maple edging 1/4"', kind: 'solid', thickness: 0.25, lengthAllowance: 0.5, material: 'maple', widthAllowance: 0.0625 };
    open([top({ glueUp: { strips: 4 }, bands: [{ side: BAND_SIDES[0]!, type: 'm' }, { side: BAND_SIDES[1]!, type: 'm' }] })], 'a',
      { bandTypes: [...createDocument('T').bandTypes, maple] });
    expect(screen.getByText('4 strips, each 3/4" × 5-1/2" × 41"')).toBeInTheDocument();
  });

  it('exploded: the controls are locked', () => {
    open([top({ glueUp: { strips: 4 } })]);
    act(() => useStore.getState().setExplode(0.5));
    expect(screen.getByRole('button', { name: 'Remove glue-up' })).toBeDisabled();
    expect(screen.getByLabelText('Strips')).toBeDisabled();
  });
});
