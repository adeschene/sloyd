import { describe, expect, it, beforeEach } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { useStore } from '../store/store';
import { createBoard, createDocument, taperCut, worldParts } from '../document/document';
import type { AngleCut, Board, SloydDocument } from '../document/document';
import { carcass } from '../document/camJointFixtures';
import { Properties } from './Properties';
import { AutoField } from './SplineMiters';
import { formatLength, parseLength } from '../units/length';

/**
 * Code review R13 (P10, P6; reader B). P10 (a): `AutoField` and Dovetails' `LengthField` had no adopt effect, so a units
 * switch left `1/8"` in a metric project until touched; the sibling is DimensionField's adopt effect (skipped while the
 * field is focused). P10 (f): Cam-and-bolt's `FittingsField` had no Escape, so the next blur committed the abandoned draft.
 * P6: a taper's "Removes at that end" (and, reader B, "Starts") had a plain max, so a taper a resize left overrunning could
 * not be REDUCED toward fitting; the sibling is the chamfer legs' `max(dimension, stored)` (fu 296).
 */
const s = () => useStore.getState();
beforeEach(() => s().replaceDocument(createDocument('T')));

function AutoHost() {
  const units = useStore((st) => st.doc.units);
  const [v, setV] = useState<number | null>(null);
  return <AutoField label="Kerf" value={v} show={(x) => formatLength(x, units)} parse={(t) => parseLength(t, units)} error="bad" onCommit={setV} onErrorChange={() => {}} />;
}
const id = (name: string) => worldParts(s().doc).find((b) => b.name === name)!.id;
function drawer(): SloydDocument {
  const h = 6, tS = 0.5, tFB = 0.75, iw = 12, d = 16;
  const fb = (i: string, name: string, z: number) => createBoard({ id: i, name, posture: 'on-edge', rotation: 0, length: iw, width: h, thickness: tFB, position: [tS, 0, z] });
  const side = (i: string, name: string, x: number) => createBoard({ id: i, name, posture: 'on-edge', rotation: 90, length: d + 2 * tFB, width: h, thickness: tS, position: [x, 0, 0] });
  return { ...createDocument('Drawer'), boards: [fb('f', 'Front', 0), fb('b', 'Back', d + tFB), side('l', 'Side left', 0), side('r', 'Side right', iw + tS)] };
}

describe('P10 (a): a units switch reaches every length draft field', () => {
  it('AutoField: reads 3 mm after the switch; while focused it keeps the draft, then adopts on blur', async () => {
    const user = userEvent.setup();
    render(<AutoHost />);
    const f = screen.getByLabelText('Kerf') as HTMLInputElement;
    await user.type(f, '1/8{Enter}');
    act(() => s().setUnitsDisplay('metric-mm'));
    expect(f.value).toBe('3 mm');
    act(() => s().setUnitsDisplay('imperial-fractional'));
    expect(f.value).toBe('1/8"');
    await user.click(f);
    act(() => s().setUnitsDisplay('metric-mm'));
    expect(f.value).toBe('1/8"');
    await user.tab();
    expect(f.value).toBe('3 mm');
  });
  it('Dovetails Lap: the same', async () => {
    const user = userEvent.setup();
    s().replaceDocument(drawer());
    s().selectBoard(id('Front'));
    for (const n of ['Back', 'Side left', 'Side right']) s().toggleSelected(id(n));
    render(<Properties />);
    await user.selectOptions(screen.getByLabelText('Joint'), 'half-blind');
    const lap = screen.getByLabelText('Lap') as HTMLInputElement;
    await user.type(lap, '1/8{Enter}');
    act(() => s().setUnitsDisplay('metric-mm'));
    expect(lap.value).toBe('3 mm');
  });
});

describe('P10 (f): Fittings', () => {
  const open = () => { const c = carcass(); act(() => { s().replaceDocument(c.doc); s().selectBoard(c.shelf); s().toggleSelected(c.left); }); render(<Properties />); };
  it('Escape abandons the draft; the next blur commits nothing', async () => {
    const user = userEvent.setup();
    open();
    const f = screen.getByLabelText('Fittings') as HTMLInputElement;
    expect(f.value).toBe('2');
    await user.clear(f); await user.type(f, '3');
    await user.keyboard('{Escape}');
    expect(f.value).toBe('2');
    await user.tab();
    expect(f.value).toBe('2');
  });
  it('Enter commits once and leaves the field (fu 212)', async () => {
    const user = userEvent.setup();
    open();
    const f = screen.getByLabelText('Fittings') as HTMLInputElement;
    await user.clear(f); await user.type(f, '3{Enter}');
    expect(f.value).toBe('3');
    expect(document.activeElement).not.toBe(f);
  });
});

describe('P6: a taper a resize left overrunning can be reduced toward fitting', () => {
  const leg = () => createBoard({ id: 'leg', name: 'Leg', length: 28, width: 2, thickness: 2 });
  const open = (b: Board) => { s().replaceDocument({ ...createDocument('T'), boards: [b] }); s().selectBoard('leg'); render(<Properties />); };
  const taper = () => (s().doc.boards[0] as Board).angleCuts[0] as AngleCut;
  it('Removes at that end: 1-1/2" on a width shrunk to 1" takes 1.2', async () => {
    const user = userEvent.setup();
    open(leg());
    act(() => { s().addAngleCuts('leg', [taperCut({ face: 'width', from: 'min', end: 'min', start: 21, amount: 1.5 })]); });
    act(() => { s().updateBoard('leg', { width: 1 }); });
    const f = screen.getByLabelText('Removes at that end') as HTMLInputElement;
    await user.clear(f); await user.type(f, '1.2{Enter}');
    expect(screen.queryByText(/Must be at most/)).toBeNull();
    expect(taper().points[0]![1]).toBeCloseTo(1.2, 12);
  });
  it('Removes at that end: deepening it further is still refused', async () => {
    const user = userEvent.setup();
    open(leg());
    act(() => { s().addAngleCuts('leg', [taperCut({ face: 'width', from: 'min', end: 'min', start: 21, amount: 1.5 })]); });
    act(() => { s().updateBoard('leg', { width: 1 }); });
    const f = screen.getByLabelText('Removes at that end') as HTMLInputElement;
    await user.clear(f); await user.type(f, '1.6{Enter}');
    expect(screen.getByText(/Must be at most 1-1\/2"/)).toBeTruthy();
  });
  it('Starts: 21" on a length shrunk to 18" takes 19', async () => {
    const user = userEvent.setup();
    open(leg());
    act(() => { s().addAngleCuts('leg', [taperCut({ face: 'width', from: 'min', end: 'min', start: 21, amount: 0.5 })]); });
    act(() => { s().updateBoard('leg', { length: 18 }); });
    const f = screen.getByLabelText('Starts') as HTMLInputElement;
    await user.clear(f); await user.type(f, '19{Enter}');
    expect(screen.queryByText(/Must be at most/)).toBeNull();
  });
});
