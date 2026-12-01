import { beforeEach, describe, expect, it } from 'vitest';
import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useStore } from '../store/store';
import { plainDoorFrame } from '../document/looseTenonFixtures';
import { dominoMortiseRow, looseMortiseRow } from '../document/looseTenonText';
import { Properties } from './Properties';
import type { Board, SloydDocument } from '../document/types';

/** Loose tenons Task 7: a paired mortise is read-only in Properties (Remove only). */
const s = () => useStore.getState();
const ALL = ['stile-l', 'stile-r', 'rail-b', 'rail-t'];
beforeEach(() => {
  useStore.setState({ selectedIds: [], hiddenIds: [], past: [], future: [], explode: 0, gesturing: false, gestureSnapshotTaken: false });
  s().replaceDocument(plainDoorFrame());
  s().looseTenonButts(ALL, { thickness: null, width: null, depth: null, count: null, domino: null, material: null });
  s().selectBoard('rail-b');
});

describe('a paired mortise in Properties', () => {
  it('reads for a loose tenon into its partner, with no inputs, and keeps Remove', () => {
    render(<Properties />);
    const row = screen.getAllByRole('group', { name: /^Mortise \d/ })[0]!;
    expect(within(row).getByText(/^for a loose tenon into /)).toBeTruthy();
    expect(within(row).queryAllByRole('textbox').length).toBe(0);
    expect(within(row).getByRole('button', { name: 'Remove' })).toBeTruthy();
    expect(looseMortiseRow('Left stile')).toBe('for a loose tenon into Left stile');
  });

  it('removing it leaves the partner row editable', async () => {
    render(<Properties />);
    const row = screen.getAllByRole('group', { name: /^Mortise \d/ })[0]!;
    await userEvent.setup().click(within(row).getByRole('button', { name: 'Remove' }));
    act(() => s().selectBoard('stile-l'));
    // the partner's mortise is no longer half of a recognised pair: its row has inputs
    const rows = screen.getAllByRole('group', { name: /^Mortise \d/ });
    expect(rows.some((r) => within(r).queryAllByRole('textbox').length > 0)).toBe(true);
  });
});

describe('a mortise paired only through shared storage (final fixes item 1)', () => {
  it('a linked rail with no partner of its own reads read-only while its Shape-mate\'s copy is paired', () => {
    const one = plainDoorFrame();
    const two = (one.boards as Board[]).map((b) => ({ ...b, id: `${b.id}-2`, name: `${b.name} 2`, position: [b.position[0], b.position[1], b.position[2] + 5] as [number, number, number] }));
    act(() => {
      s().replaceDocument({ ...one, boards: [...(one.boards as Board[]), ...two] } as SloydDocument);
      s().linkBoards(['rail-b', 'rail-b-2']);
      s().looseTenonButts([...ALL, ...ALL.map((id) => `${id}-2`)], { thickness: null, width: null, depth: null, count: null, domino: null, material: null });
      s().deleteBoards(['stile-l-2', 'stile-r-2']);
      s().selectBoard('rail-b-2');
    });
    render(<Properties />);
    const rows = screen.getAllByRole('group', { name: /^Mortise \d/ });
    expect(rows.length).toBe(2);
    // fu 906 E: the row says whose loose tenon it is (the linked copy's), never that this rail has one of its own.
    expect(rows.map((row) => within(row).getByText(/loose tenon into/).textContent).sort()).toEqual([
      "for Bottom rail's loose tenon into Left stile (a linked copy)", "for Bottom rail's loose tenon into Right stile (a linked copy)"]);
    for (const row of rows) {
      expect(within(row).queryAllByRole('textbox').length).toBe(0);
      expect(within(row).getByRole('button', { name: 'Remove' })).toBeTruthy();
    }
  });
});

describe('a paired mortise names a picked tenon material (fu 900, C10)', () => {
  const AUTO = { thickness: null, width: null, depth: null, count: null, domino: null };
  const rowText = () => within(screen.getAllByRole('group', { name: /^Mortise \d/ })[0]!);
  it('a maple pick reads on the row', () => {
    s().replaceDocument(plainDoorFrame());
    s().looseTenonButts(ALL, { ...AUTO, material: 'maple' });
    s().selectBoard('rail-b');
    render(<Properties />);
    expect(rowText().getByText(/^for a loose tenon into .*, in Maple$/)).toBeTruthy();
  });
  it("a pick equal to part A's material still reads", () => {
    s().replaceDocument(plainDoorFrame());
    s().looseTenonButts(ALL, { ...AUTO, material: 'pine' });
    s().selectBoard('rail-b');
    render(<Properties />);
    expect(rowText().getByText(/^for a loose tenon into .*, in Pine$/)).toBeTruthy();
  });
  it('a Domino with a pick names both', () => {
    s().replaceDocument(plainDoorFrame());
    s().looseTenonButts(ALL, { ...AUTO, domino: '5x30', material: 'maple' });
    s().selectBoard('rail-b');
    render(<Properties />);
    expect(rowText().getByText(/^for a Domino 5 × 30 into .*, in Maple$/)).toBeTruthy();
  });
  it('the row sentences, with and without a material', () => {
    expect(looseMortiseRow('Left stile', undefined, 'Maple')).toBe('for a loose tenon into Left stile, in Maple');
    // fu 921: no article before the label, so `Oak` and `MDF` never read `a Oak` or `a MDF`
    expect(looseMortiseRow('Left stile', undefined, 'Oak')).toBe('for a loose tenon into Left stile, in Oak');
    expect(looseMortiseRow('Left stile', 'Bottom rail', 'Maple')).toBe("for Bottom rail's loose tenon into Left stile, in Maple (a linked copy)");
    expect(looseMortiseRow('Left stile')).toBe('for a loose tenon into Left stile');
    expect(dominoMortiseRow('5x30', 'Left stile', undefined, 'Maple')).toBe('for a Domino 5 × 30 into Left stile, in Maple');
    expect(dominoMortiseRow('5x30', 'Left stile', 'Bottom rail', 'MDF')).toBe("for Bottom rail's Domino 5 × 30 into Left stile, in MDF (a linked copy)");
    expect(dominoMortiseRow('5x30', 'Left stile')).toBe('for a Domino 5 × 30 into Left stile');
  });
});
