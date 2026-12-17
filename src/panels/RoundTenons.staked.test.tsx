import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useStore } from '../store/store';
import type { SloydDocument } from '../document/document';
import { worldParts } from '../document/tree';
import { mapWorld } from '../document/treeEdit';
import { stoolDocument } from '../document/stoolFixture';
import { isSocketOf, socketPlan } from '../document/legSockets';
import { builtTenons } from '../document/roundTenons';
import { defaultRoundPin } from '../document/roundPinPlan';
import { ROUND_PIN_TEXT as PT, roundPinSideOption } from '../document/tenonText';
import { DRAWBORE_TEXT as DT } from '../document/rectTenonText';
import { formatLength, IMPERIAL } from '../units/length';
import { Properties } from './Properties';

// fu 1106 (staked pins spec K9, K10; plan Task 6): the Pin block on a staked leg.
const seatOf = (doc: SloydDocument) => worldParts(doc).find((b) => b.name === 'Seat')!;
const legOf = (doc: SloydDocument) => worldParts(doc).find((b) => b.name === 'Front right')!;
function bored(): SloydDocument {
  const doc = stoolDocument();
  const seat = seatOf(doc);
  const p = socketPlan(doc, seat.id, 1, true);
  if (typeof p === 'string') throw new Error(p);
  const legs = new Map((p.legs ?? []).map((l) => [l.id, l.patch]));
  return mapWorld(doc, (ws) => ws.map((b) => (b.id === seat.id ? { ...b, holes: p.holes } : legs.has(b.id) ? { ...b, ...legs.get(b.id)! } : b)));
}
function open() {
  const doc = bored();
  useStore.getState().replaceDocument(doc);
  useStore.getState().selectBoard(legOf(doc).id);
  render(<Properties />);
  return doc;
}
const block = () => within(screen.getByRole('group', { name: PT.heading }));
const now = () => useStore.getState().doc;
const row = () => { const d = now(); const s = seatOf(d); return s.holes.find((r) => isSocketOf(s, r, legOf(d)))!; };

describe('the Pin block on a staked leg', () => {
  it('a diameter pins it stopped: Pin runs Stopped, Bore depth the stored depth, no Draw; the options read deep', async () => {
    const user = userEvent.setup();
    const doc = open();
    const d = defaultRoundPin(doc, legOf(doc).id, builtTenons(legOf(doc))[0]!.id, IMPERIAL)!;
    await user.selectOptions(block().getByLabelText(PT.pin), '0.25');
    expect(row().pinDepth).toBe(d.depth);
    expect((block().getByLabelText(DT.runs) as HTMLSelectElement).value).toBe('stopped');
    expect((block().getByLabelText(DT.depth) as HTMLInputElement).value).toBe(formatLength(d.depth!, IMPERIAL));
    expect(block().queryByLabelText(PT.draw)).toBeNull();
    expect(block().getByRole('option', { name: roundPinSideOption(d.across, d.from, formatLength(d.depth!, IMPERIAL), true) })).toBeInTheDocument();
    expect(block().getByText('Pinned.')).toBeInTheDocument();
  });

  it('Right through clears the depth (refused here: it meets the other sockets); a typed depth commits', async () => {
    const user = userEvent.setup();
    open();
    await user.selectOptions(block().getByLabelText(PT.pin), '0.25');
    const before = row().pinDepth!;
    await user.selectOptions(block().getByLabelText(DT.runs), 'through');
    expect(row().pinDepth).toBe(before);
    expect(block().getByRole('alert')).toBeInTheDocument();
    const depth = block().getByLabelText(DT.depth);
    await user.clear(depth); await user.type(depth, `${formatLength(before + 0.25, IMPERIAL)}{Enter}`);
    expect(row().pinDepth).toBe(before + 0.25);
  });
});

describe('fu 1115 A3: the selected side shows the typed stop', () => {
  it('after a typed Bore depth, the selected Bored from option reads that depth; the others keep their defaults', async () => {
    const user = userEvent.setup();
    open();
    await user.selectOptions(block().getByLabelText(PT.pin), '0.25');
    const r0 = row();
    const typed = r0.pinDepth! + 0.25;
    const depth = block().getByLabelText(DT.depth);
    await user.clear(depth); await user.type(depth, `${formatLength(typed, IMPERIAL)}{Enter}`);
    const sel = block().getByLabelText(PT.from) as HTMLSelectElement;
    const chosen = sel.options[sel.selectedIndex]!;
    expect(chosen.textContent).toBe(roundPinSideOption(r0.pinAcross!, r0.pinFrom!, formatLength(typed, IMPERIAL), true));
  });
});
