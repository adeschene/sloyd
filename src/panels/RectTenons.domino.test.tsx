import { beforeEach, describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { useStore } from '../store/store';
import { plainDoorFrame } from '../document/looseTenonFixtures';
import { dominoMortiseRow, dominoUnpairedRow, looseMortiseRow } from '../document/looseTenonText';
import { flatDocument } from '../document/tree';
import { looseTenonJoints } from '../document/looseTenons';
import { Properties } from './Properties';
import type { Board } from '../document/types';

/** Dominos Task 4 (fu 899, Dominos spec §7, C5): a Domino mortise is read-only in Properties, paired or not (Remove only). */
const s = () => useStore.getState();
const ALL = ['stile-l', 'stile-r', 'rail-b', 'rail-t'];
const DOMINO = { thickness: null, width: null, depth: null, count: null, domino: '5x30' as const, material: null };
beforeEach(() => {
  useStore.setState({ selectedIds: [], hiddenIds: [], past: [], future: [], explode: 0, gesturing: false, gestureSnapshotTaken: false });
  s().replaceDocument(plainDoorFrame());
});
const rows = () => screen.getAllByRole('group', { name: /^Mortise \d/ });

describe('a Domino mortise in Properties', () => {
  it('paired: reads `for a Domino 5 × 30 into <partner>`, no inputs, Remove', () => {
    s().looseTenonButts(ALL, DOMINO);
    s().selectBoard('rail-b');
    render(<Properties />);
    expect(rows().length).toBeGreaterThan(0);
    for (const row of rows()) {
      expect(within(row).getByText(/^for a Domino 5 × 30 into (Left|Right) stile$/)).toBeTruthy();
      expect(within(row).queryAllByRole('textbox').length).toBe(0);
      expect(within(row).queryAllByRole('checkbox').length).toBe(0);
      expect(within(row).getByRole('button', { name: 'Remove' })).toBeTruthy();
    }
    expect(dominoMortiseRow('5x30', 'Left stile')).toBe('for a Domino 5 × 30 into Left stile');
    expect(dominoMortiseRow('5x30', 'Left stile', 'Bottom rail')).toBe("for Bottom rail's Domino 5 × 30 into Left stile (a linked copy)");
  });

  it('unpaired (its partner removed): reads `for a Domino 5 × 30 (its other half is gone)`, no inputs, Remove', () => {
    s().looseTenonButts(ALL, DOMINO);
    const flat = flatDocument(s().doc);
    // Remove every stile mortise: every rail mortise is then unpaired.
    for (const id of ['stile-l', 'stile-r']) for (const m of (s().doc.boards as Board[]).find((b) => b.id === id)!.mortises ?? []) s().removeMortise(id, m.id);
    expect(looseTenonJoints(flatDocument(s().doc))).toEqual([]);
    expect(looseTenonJoints(flat).length).toBeGreaterThan(0);
    s().selectBoard('rail-b');
    render(<Properties />);
    for (const row of rows()) {
      expect(within(row).getByText(dominoUnpairedRow('5x30'))).toBeTruthy();
      expect(within(row).queryAllByRole('textbox').length).toBe(0);
      expect(within(row).queryAllByRole('checkbox').length).toBe(0);
      expect(within(row).getByRole('button', { name: 'Remove' })).toBeTruthy();
    }
    expect(dominoUnpairedRow('5x30')).toBe('for a Domino 5 × 30 (its other half is gone)');
  });

  it('a shop-made pair still reads as a loose tenon (control)', () => {
    s().looseTenonButts(ALL, { ...DOMINO, domino: null, material: null });
    s().selectBoard('rail-b');
    render(<Properties />);
    for (const row of rows()) expect(within(row).getByText(/^for a loose tenon into /)).toBeTruthy();
    expect(looseMortiseRow('Left stile')).toBe('for a loose tenon into Left stile');
  });
});
