import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useStore } from '../store/store';
import { createBoard, createDocument } from '../document/document';
import type { Board, HoleRow } from '../document/document';
import { Properties } from './Properties';
import { plugSheetNote } from '../document/plugText';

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

// fu 1097 (fu 1072's analogue): an unpicked plug on a sheet-good part takes the sheet (`plugsOf`); a note says so.
describe('the sheet-good plug note (fu 1097)', () => {
  const note = () => screen.queryByText(plugSheetNote('Plywood'));
  const ply = (holes: HoleRow[]) => ({ ...side(holes), material: 'plywood' });
  // The exit-plug fixtures' (fu 1087), on plywood.
  const FAR: HoleRow = { ...ROW, diameter: 11 / 32, headDiameter: 7 / 8, exitHead: 'counterbore', exitHeadDiameter: 3 / 4, exitHeadDepth: 1 / 4 };
  const thickPly = (holes: HoleRow[]) => createBoard({ id: 'side', name: 'Side', length: 30, width: 11.25, thickness: 1.5, material: 'plywood', holes });
  it('the words', () => {
    expect(plugSheetNote('Plywood')).toBe('Plywood is a sheet, not solid wood: pick a solid wood for the plugs.');
  });
  it('shown on a plywood part while Plugged and unpicked, a status, gone once a solid wood is picked', async () => {
    const user = userEvent.setup();
    open(ply([{ ...ROW, plug: true }]));
    expect(note()).not.toBeNull();
    expect(note()!.getAttribute('role')).toBe('status');
    await user.selectOptions(screen.getByLabelText('Plug wood'), 'walnut');
    expect(note()).toBeNull();
    await user.selectOptions(screen.getByLabelText('Plug wood'), '');
    expect(note()).not.toBeNull();
  });
  it('names the part\'s own sheet (MDF)', () => {
    open({ ...side([{ ...ROW, plug: true }]), material: 'mdf' });
    expect(screen.queryByText(plugSheetNote('MDF'))).not.toBeNull();
  });
  it('absent on a solid-wood part, and on a plywood part not plugged', () => {
    open(side([{ ...ROW, plug: true }]));
    expect(screen.queryByText(/is a sheet, not solid wood/)).toBeNull();
    cleanup();
    open(ply([ROW]));
    expect(note()).toBeNull();
  });
  it('shown for a far-side-only plug, once', () => {
    open(thickPly([{ ...FAR, head: 'countersink', headDepth: undefined, headAngle: 82, headDiameter: 3 / 4, exitPlug: true }]));
    expect(screen.getAllByText(plugSheetNote('Plywood'))).toHaveLength(1);
  });
  it('both ends plugged: once', () => {
    open(thickPly([{ ...FAR, plug: true, exitPlug: true }]));
    expect(screen.getAllByText(plugSheetNote('Plywood'))).toHaveLength(1);
  });
  it('a stored pick no longer in the catalog reads Same as the part, and notes', () => {
    open(ply([{ ...ROW, plug: true, plugMaterial: 'm-s-gone' }]));
    expect(note()).not.toBeNull();
  });
});

// fu 1087, exit plug spec §6: the Far side plugged checkbox, and the wood select under it when only the far end is plugged.
describe('the Far side plugged checkbox (exit plug spec §6)', () => {
  const FAR_ROW: HoleRow = { ...ROW, diameter: 11 / 32, headDiameter: 7 / 8, exitHead: 'counterbore', exitHeadDiameter: 3 / 4, exitHeadDepth: 1 / 4 };
  const thick = (holes: HoleRow[]) => createBoard({ id: 'side', name: 'Side', length: 30, width: 11.25, thickness: 1.5, holes });
  const far = () => screen.queryByLabelText('Far side plugged') as HTMLInputElement | null;
  const pick = () => screen.queryByLabelText('Plug wood') as HTMLSelectElement | null;
  it('absent without a far counterbore', () => {
    open(thick([ROW]));
    expect(far()).toBeNull();
  });
  it('ticking stores exitPlug and the bench line says the far side is plugged; unticking removes it', async () => {
    const user = userEvent.setup();
    open(thick([FAR_ROW]));
    expect(far()!.checked).toBe(false);
    await user.click(far()!);
    expect(rows()[0]!.exitPlug).toBe(true);
    expect(screen.getByText(/far side 3\/4" counterbore × 1\/4" deep, plugged/)).toBeInTheDocument();
    await user.click(far()!);
    expect('exitPlug' in rows()[0]!).toBe(false);
  });
  it('a countersunk mouth with a plugged far side shows one Plug wood select, and a pick stores', async () => {
    const user = userEvent.setup();
    open(thick([{ ...FAR_ROW, head: 'countersink', headDepth: undefined, headAngle: 82, headDiameter: 3 / 4, exitPlug: true }]));
    expect(screen.getAllByLabelText('Plug wood')).toHaveLength(1);
    await user.selectOptions(pick()!, 'cherry');
    expect(rows()[0]!.plugMaterial).toBe('cherry');
  });
  it('both ends plugged: still one Plug wood select', () => {
    open(thick([{ ...FAR_ROW, plug: true, exitPlug: true }]));
    expect(screen.getAllByLabelText('Plug wood')).toHaveLength(1);
  });
  it('unticking Counterbore the far side clears the far plug', async () => {
    const user = userEvent.setup();
    open(thick([{ ...FAR_ROW, exitPlug: true }]));
    await user.click(screen.getByLabelText('Counterbore the far side'));
    expect('exitHead' in rows()[0]! || 'exitPlug' in rows()[0]!).toBe(false);
  });
});
