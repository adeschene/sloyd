import { render, screen, cleanup, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import type { SloydDocument } from '../document/types';
import { useStore } from '../store/store';
import { worldParts } from '../document/tree';
import { mapWorld } from '../document/treeEdit';
import { stoolDocument } from '../document/stoolFixture';
import { isSocketOf, socketPlan, SOCKET_DEAD } from '../document/legSockets';
import { Properties } from './Properties';

// fu 1121 (dead sockets spec): the Holes row note on a socket no leg stands in.
const seatOf = (doc: SloydDocument) => worldParts(doc).find((b) => b.name === 'Seat')!;
function bored(): SloydDocument {
  const doc = stoolDocument();
  const p = socketPlan(doc, seatOf(doc).id, 1, false);
  if (p === null || typeof p === 'string') throw new Error(String(p));
  return mapWorld(doc, (ws) => ws.map((b) => (b.name === 'Seat' ? { ...b, holes: p.holes } : b)));
}
const openSeat = (doc: SloydDocument) => {
  useStore.getState().replaceDocument(doc);
  useStore.getState().selectBoard(seatOf(useStore.getState().doc).id);
  render(<Properties />);
};
afterEach(cleanup);

describe('Holes: a socket no leg stands in (fu 1121)', () => {
  it('a bored stool shows no such note', () => {
    openSeat(bored());
    expect(screen.queryByText(SOCKET_DEAD)).toBeNull();
  });
  it('a leg deleted: the note on its socket\'s row only; that row\'s ✕ removes the row and the note', async () => {
    const user = userEvent.setup();
    const d = bored();
    const fr = worldParts(d).find((b) => b.name === 'Front right')!;
    const row = seatOf(d).holes.find((r) => isSocketOf(seatOf(d), r, fr))!;
    openSeat({ ...d, boards: d.boards.filter((b) => b.name !== 'Front right') });
    const notes = screen.getAllByText(SOCKET_DEAD);
    expect(notes).toHaveLength(1);
    const block = notes[0]!.closest('.cut') as HTMLElement;
    const blocks = [...document.querySelectorAll('.cut')].filter((b) => b.querySelector('.hole-label'));
    expect(blocks.indexOf(block)).toBe(seatOf(d).holes.indexOf(row));
    await user.click(within(block).getByRole('button', { name: /^Remove hole row/ }));
    expect(seatOf(useStore.getState().doc).holes.some((r) => r.id === row.id)).toBe(false);
    expect(screen.queryByText(SOCKET_DEAD)).toBeNull();
  });
});
