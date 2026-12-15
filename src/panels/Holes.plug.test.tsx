import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useStore } from '../store/store';
import { createBoard, createDocument } from '../document/document';
import type { Board, HoleRow } from '../document/document';
import { Properties } from './Properties';

// fu 573, plugs spec §2: the Plugged checkbox, on a counterbore only.
const ROW: HoleRow = { id: 'h1', face: 'thickness', from: 'max', diameter: 3 / 16, depth: 'through', along: 'length', alongFrom: 'min', station: 5, count: 1, pitch: 0, acrossFrom: 'min', inset: 2, head: 'counterbore', headDiameter: 3 / 8, headDepth: 3 / 8 };
const side = (holes: HoleRow[]) => createBoard({ id: 'side', name: 'Side', length: 30, width: 11.25, thickness: 0.75, holes });
const open = (b: Board) => {
  useStore.getState().replaceDocument({ ...createDocument('T'), boards: [b] });
  useStore.getState().selectBoard(b.id);
  render(<Properties />);
};
const rows = () => (useStore.getState().doc.boards[0] as Board).holes;
const box = () => screen.queryByLabelText('Plugged') as HTMLInputElement | null;

afterEach(cleanup);

describe('the Plugged checkbox (plugs spec §2)', () => {
  it('on a counterbore: unchecked, then checked stores plug: true and the bench line says plugged', async () => {
    const user = userEvent.setup();
    open(side([ROW]));
    expect(box()!.checked).toBe(false);
    await user.click(box()!);
    expect(rows()[0]!.plug).toBe(true);
    expect(box()!.checked).toBe(true);
    expect(screen.getByText(/counterbore × 3\/8" deep, plugged/)).toBeInTheDocument();
    await user.click(box()!);
    expect('plug' in rows()[0]!).toBe(false);
  });
  it('absent on a countersink and on a headless row', () => {
    open(side([{ ...ROW, head: 'countersink', headDepth: undefined, headAngle: 82 }]));
    expect(box()).toBeNull();
    cleanup();
    open(side([{ ...ROW, head: undefined, headDiameter: undefined, headDepth: undefined }]));
    expect(box()).toBeNull();
  });
  it('switching a plugged counterbore\'s Head to Countersink clears the plug', async () => {
    const user = userEvent.setup();
    open(side([{ ...ROW, plug: true }]));
    await user.selectOptions(screen.getByLabelText('Head'), 'countersink');
    expect(rows()[0]!.head).toBe('countersink');
    expect('plug' in rows()[0]!).toBe(false);
  });
});
