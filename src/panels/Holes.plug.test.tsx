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

// fu 1084, plug wood spec §4: the Plug wood select, while Plugged.
describe('the Plug wood select (plug wood spec §4)', () => {
  const pick = () => screen.queryByLabelText('Plug wood') as HTMLSelectElement | null;
  it('shown only while Plugged, Same as the part first, then solid woods only', () => {
    open(side([ROW]));
    expect(pick()).toBeNull();
    cleanup();
    open(side([{ ...ROW, plug: true }]));
    const opts = [...pick()!.options];
    expect(opts[0]!.textContent).toBe('Same as the part');
    expect(opts[0]!.value).toBe('');
    expect(pick()!.value).toBe('');
    const values = opts.slice(1).map((o) => o.value);
    expect(values).toContain('walnut');
    expect(values).not.toContain('plywood');
    expect(values).not.toContain('mdf');
  });
  it('a pick stores plugMaterial; Same as the part removes the key; the Plugs block names the wood', async () => {
    const user = userEvent.setup();
    open(side([{ ...ROW, plug: true }]));
    await user.selectOptions(pick()!, 'walnut');
    expect(rows()[0]!.plugMaterial).toBe('walnut');
    expect(pick()!.value).toBe('walnut');
    await user.selectOptions(pick()!, '');
    expect('plugMaterial' in rows()[0]!).toBe(false);
    expect(rows()[0]!.plug).toBe(true);
  });
  it('unticking Plugged clears the pick and hides the select', async () => {
    const user = userEvent.setup();
    open(side([{ ...ROW, plug: true, plugMaterial: 'walnut' }]));
    await user.click(box()!);
    expect('plug' in rows()[0]! || 'plugMaterial' in rows()[0]!).toBe(false);
    expect(pick()).toBeNull();
  });
  it('a stored pick no longer in the catalog reads Same as the part', () => {
    open(side([{ ...ROW, plug: true, plugMaterial: 'm-s-gone' }]));
    expect(pick()!.value).toBe('');
  });
});
