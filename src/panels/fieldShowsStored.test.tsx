import { describe, expect, it, beforeEach } from 'vitest';
import { useState } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useStore } from '../store/store';
import { createBoard, createDocument } from '../document/document';
import type { Board, HoleRow } from '../document/types';
import { Properties } from './Properties';
import { CutList } from './CutList';
import { DimensionField } from './DimensionField';
import { IMPERIAL } from '../units/length';

/**
 * Code review R13 (P3, and reader A's size-limit case): a store action that declines a write SILENTLY (void, like success)
 * left the field showing the typed number while the document held the old one, because the field showed `fmt(parsed)` after
 * any void commit and nothing resynced it (the stored `value` never changed, so the adopt effect never ran). Inv 5: a field
 * shows the STORED value once an edit is settled. The kerf field is also locked while exploded now (inv 47's `EditLock`).
 */
const s = () => useStore.getState();
const doc0 = (boards: Board[]) => s().replaceDocument({ ...createDocument('T'), boards });
beforeEach(() => doc0([]));
const typeInto = async (el: HTMLElement, text: string) => { await userEvent.clear(el); await userEvent.type(el, text); await userEvent.tab(); };

describe('a settled field shows the stored value (R13)', () => {
  it('DimensionField: a void onCommit that stores nothing → the field shows the stored value', async () => {
    render(<DimensionField label="L" value={2} units={IMPERIAL} onCommit={() => {}} />);
    const f = screen.getByLabelText('L') as HTMLInputElement;
    await typeInto(f, '3');
    expect(f.value).toBe('2"');
  });
  it('DimensionField: Enter, the same', async () => {
    render(<DimensionField label="L" value={2} units={IMPERIAL} onCommit={() => {}} />);
    const f = screen.getByLabelText('L') as HTMLInputElement;
    await userEvent.clear(f); await userEvent.type(f, '3{Enter}');
    expect(f.value).toBe('2"');
  });
  it('control: a caller that stores the value shows it', async () => {
    function Host() { const [v, setV] = useState(2); return <DimensionField label="L" value={v} units={IMPERIAL} onCommit={setV} />; }
    render(<Host />);
    const f = screen.getByLabelText('L') as HTMLInputElement;
    await typeInto(f, '3-1/2');
    expect(f.value).toBe('3-1/2"');
  });
  it('Length past the size limit: the banner says so and the field shows the stored 24"', async () => {
    doc0([createBoard({ id: 'a', name: 'A', length: 24 })]);
    s().selectBoard('a');
    render(<Properties />);
    const len = screen.getByLabelText('Length') as HTMLInputElement;
    await typeInto(len, '20000');
    expect((s().doc.boards[0] as Board).length).toBe(24);
    expect(s().capRefused).not.toBeNull();
    expect(len.value).toBe('24"');
  });
  it('two parts selected: the group Length the same', async () => {
    doc0([createBoard({ id: 'a', name: 'A', length: 24 }), createBoard({ id: 'b', name: 'B', length: 24 })]);
    s().selectBoard('a'); s().toggleSelected('b');
    render(<Properties />);
    const len = screen.getByLabelText('Length') as HTMLInputElement;
    await typeInto(len, '20000');
    expect(len.value).toBe('24"');
  });
  it('a hole Count past the holes-per-part limit shows the stored count', async () => {
    const row = (id: string, inset: number, count: number): HoleRow => ({ id, face: 'thickness', from: 'max', diameter: 0.25, depth: 0.375,
      along: 'length', alongFrom: 'min', station: 6, count, pitch: 10, acrossFrom: 'min', inset } as HoleRow);
    doc0([createBoard({ id: 'side', name: 'Side', length: 9000, width: 11.25, thickness: 0.75, holes: [row('h1', 2, 500), row('h2', 4, 400), row('h3', 6, 1)] })]);
    s().selectBoard('side');
    render(<Properties />);
    const third = (screen.getAllByLabelText('Count') as HTMLInputElement[])[2]!;
    await typeInto(third, '200');
    expect((s().doc.boards[0] as Board).holes.map((r) => r.count)).toEqual([500, 400, 1]);
    expect(screen.queryAllByRole('alert').map((a) => a.textContent)).toEqual([]);
    expect(third.value).toBe('1');
  }, 120_000);
  it('P3: exploded, the saw kerf field is locked (inv 47) and the stored kerf stands', () => {
    doc0([createBoard({ id: 'a', name: 'A' })]);
    s().setExplode(0.5);
    render(<CutList onClose={() => {}} />);
    const kerf = screen.getByLabelText('Saw kerf') as HTMLInputElement;
    expect(kerf.closest('fieldset')?.disabled ?? kerf.disabled).toBe(true);
  });
});
