import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useStore } from '../store/store';
import { createBoard, createDocument } from '../document/document';
import type { Board, SloydDocument } from '../document/document';
import type { BiscuitSlot } from '../document/types';
import { biscuitSpec } from '../document/biscuitModel';
import { Properties } from './Properties';

/** Butt biscuits Task 7 (spec §8.4): the read-only Biscuit slots list with Remove. */
const s = () => useStore.getState();
const slot = (id: string, o: Partial<BiscuitSlot> = {}): BiscuitSlot => {
  const sp = biscuitSpec('20');
  return { id, face: 'length', from: 'min', along: 'width', alongFrom: 'min', station: 3 - sp.long / 2, long: sp.long, acrossFrom: 'min',
    inset: (0.75 - sp.short) / 2, short: sp.short, depth: sp.depth, biscuit: '20', ...o };
};
const part = (slots?: BiscuitSlot[]): Board => createBoard({ id: 'L', name: 'Left', length: 30, width: 11.25, thickness: 0.75, ...(slots ? { biscuitSlots: slots } : {}) });
const open = (b: Board) => {
  const doc: SloydDocument = { ...createDocument('P'), boards: [b] };
  s().replaceDocument(doc);
  s().selectBoard('L');
  render(<Properties />);
};
const stored = () => (s().doc.boards as Board[])[0]!;
afterEach(() => { act(() => s().setExplode(0)); });

describe('the Biscuit slots list', () => {
  it('names the face and the centre, and prints the across place only off centre', () => {
    open(part([slot('a'), slot('b', { station: 8, inset: 0.1 })]));
    expect(screen.getByRole('heading', { name: /^Biscuit slots/ })).toBeTruthy();
    const rows = screen.getAllByRole('group', { name: /biscuit slot in the length min end/ });
    expect(rows.map((r) => r.getAttribute('aria-label'))).toEqual([
      '#20 biscuit slot in the length min end, its centre 3" from the width min side',
      '#20 biscuit slot in the length min end, its centre 9-5/16" from the width min side and 3/16" from the thickness min side',
    ]);
  });

  it('is absent on a part with no face slot', () => {
    open(part());
    expect(screen.queryByRole('heading', { name: /^Biscuit slots/ })).toBeNull();
  });

  it('Remove is one undo entry; removing the last drops the key; undo restores', async () => {
    const user = userEvent.setup();
    open(part([slot('a'), slot('b', { station: 8 })]));
    await user.click(within(screen.getAllByRole('group', { name: /biscuit slot in/ })[0]!).getByRole('button', { name: 'Remove' }));
    expect(s().past.length).toBe(1);
    expect(stored().biscuitSlots!.map((x) => x.id)).toEqual(['b']);
    await user.click(screen.getByRole('button', { name: 'Remove' }));
    expect(s().past.length).toBe(2);
    expect('biscuitSlots' in stored()).toBe(false);
    s().undo();
    expect(stored().biscuitSlots!.map((x) => x.id)).toEqual(['b']);
  });

  it('Remove is a no-op while exploded', () => {
    open(part([slot('a')]));
    act(() => s().setExplode(0.5));
    s().removeBiscuitSlot('L', 'a');
    expect(stored().biscuitSlots).toHaveLength(1);
    expect(s().past.length).toBe(0);
  });
});
