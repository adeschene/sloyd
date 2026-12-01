import { beforeEach, describe, expect, it } from 'vitest';
import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useStore } from '../store/store';
import { plainDoorFrame } from '../document/looseTenonFixtures';
import { looseMortiseRow } from '../document/looseTenonText';
import { Properties } from './Properties';

/** Loose tenons Task 7: a paired mortise is read-only in Properties (Remove only). */
const s = () => useStore.getState();
const ALL = ['stile-l', 'stile-r', 'rail-b', 'rail-t'];
beforeEach(() => {
  useStore.setState({ selectedIds: [], hiddenIds: [], past: [], future: [], explode: 0, gesturing: false, gestureSnapshotTaken: false });
  s().replaceDocument(plainDoorFrame());
  s().looseTenonButts(ALL, { thickness: null, width: null, depth: null, count: null });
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
