import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useStore } from '../store/store';
import { createBoard, createDocument } from '../document/document';
import type { Board, HardwareType, HoleRow } from '../document/document';
import { Properties } from './Properties';

// fu 1093 (bolt length spec §4): the Takes block's note and button, in the approved words.
const ROW: HoleRow = {
  id: 'h1', face: 'thickness', from: 'max', diameter: 11 / 32, depth: 'through', along: 'length', alongFrom: 'min', station: 5,
  count: 1, pitch: 0, acrossFrom: 'min', inset: 2, head: 'counterbore', headDiameter: 7 / 8, headDepth: 3 / 8,
  exitHead: 'counterbore', exitHeadDiameter: 7 / 8, exitHeadDepth: 1 / 2,
};
const BOLT: HardwareType = { id: 'b', name: '5/16" × 1" hex bolts', packSize: 1, pricePerPack: null, bolt: { size: '5/16', length: 1 } };
const open = (thickness: number, type: HardwareType = BOLT, units = createDocument('T').units) => {
  const b = createBoard({ id: 'side', name: 'Side', length: 30, width: 11.25, thickness, holes: [ROW], hardware: [{ type: type.id, count: 1, row: 'h1' }] });
  useStore.getState().replaceDocument({ ...createDocument('T'), units, hardwareTypes: [type], boards: [b] });
  useStore.getState().selectBoard(b.id);
  render(<Properties />);
};
const SHORT = 'This 1" bolt is now too short to take the washer and nut.';
const LONG = 'This 1" bolt now stands out past the far counterbore.';
const notes = () => screen.queryAllByText(/bolt (is now too short|now stands out)/);

afterEach(cleanup);

describe('a bolt that no longer fits (fu 1093)', () => {
  it('1-1/2": the 1" bolt fits, no note', () => {
    open(1.5);
    expect(notes()).toHaveLength(0);
    expect(screen.queryByRole('button', { name: /^Use .* bolts on this row$/ })).toBeNull();
  });

  it('2": the short note and Use 1-1/2" bolts, which relinks; the note goes', async () => {
    const user = userEvent.setup();
    open(2);
    expect(screen.getByText(SHORT)).toBeTruthy();
    const button = screen.getByRole('button', { name: 'Use 1-1/2" bolts on this row' });
    expect(button.textContent).toBe('Use 1-1/2" bolts');
    await user.click(button);
    const doc = useStore.getState().doc;
    const made = doc.hardwareTypes.find((t) => t.name === '5/16" × 1-1/2" hex bolts')!;
    expect((doc.boards[0] as Board).hardware).toEqual([{ type: made.id, count: 1, row: 'h1' }]);
    expect(notes()).toHaveLength(0);
  });

  it('1-1/4": the long note and Use 3/4" bolts', () => {
    open(1.25);
    expect(screen.getByText(LONG)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Use 3/4" bolts on this row' })).toBeTruthy();
  });

  it('a type with no declaration (a project saved before 66): no note', () => {
    const { bolt: _b, ...undeclared } = BOLT;
    open(2, undeclared);
    expect(notes()).toHaveLength(0);
  });

  it('a units switch alone: no note on a fitting bolt; a short one reads in the BOLT\'s own system (fu 1095)', () => {
    const mmUnits = { display: 'metric-mm' as const, precision: 16 };
    open(1.5, BOLT, mmUnits);
    expect(notes()).toHaveLength(0);
    cleanup();
    open(2, BOLT, mmUnits);
    // A 5/16" bolt reads in inches in a mm project, as its type is named (`5/16" × 1-1/2" hex bolts`).
    expect(screen.getByText(SHORT)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Use 1-1/2" bolts on this row' })).toBeTruthy();
  });

  it('an M8 bolt in an inch project reads in mm, as the type the button makes is named (fu 1095)', async () => {
    const user = userEvent.setup();
    // M8 at 2": Lmin = 2 - 7/8 + 8.1 mm = 1.444" (36.7 mm), Lmax 1-5/8" (41.3 mm): 25 mm is short; the pick is 40 mm.
    open(2, { id: 'm', name: 'M8 × 25 mm hex bolts', packSize: 1, pricePerPack: null, bolt: { size: 'M8', length: 25 / 25.4 } });
    expect(screen.getByText('This 25 mm bolt is now too short to take the washer and nut.')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Use 40 mm bolts on this row' }));
    expect(useStore.getState().doc.hardwareTypes.map((t) => t.name)).toContain('M8 × 40 mm hex bolts');
  });
});
