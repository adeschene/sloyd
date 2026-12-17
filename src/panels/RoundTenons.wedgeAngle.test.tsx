import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useStore } from '../store/store';
import { createBoard, createDocument, flatDocument } from '../document/document';
import type { Board, RoundTenon, SloydDocument } from '../document/document';
import { stoolDocument } from '../document/stoolFixture';
import { worldParts } from '../document/tree';
import { mapWorld } from '../document/treeEdit';
import { socketPlan } from '../document/legSockets';
import { kerfOffSquare } from '../document/mortiseJoints';
import { tenonAt } from '../document/roundTenons';
import { Properties } from './Properties';

// fu 1099 (h), wedge angle spec §9: the Wedge turned field, Square to the grain, the select clearing the turn.
const named = (doc: SloydDocument, n: string) => worldParts(doc).find((b) => b.name === n)!;
function fit(doc: SloydDocument): SloydDocument {
  const seat = named(doc, 'Seat');
  const p = socketPlan(doc, seat.id, 1, true);
  if (typeof p === 'string') throw new Error(p);
  const legs = new Map((p.legs ?? []).map((l) => [l.id, l.patch]));
  return mapWorld(doc, (w) => w.map((b) => (b.id === seat.id ? { ...b, holes: p.holes } : legs.has(b.id) ? { ...b, ...legs.get(b.id)! } : b)));
}
const LEG = 'Front right';
const openStool = () => {
  const doc = fit(stoolDocument());
  useStore.getState().replaceDocument(doc);
  useStore.getState().selectBoard(named(doc, LEG).id);
  render(<Properties />);
};
const leg = () => named(useStore.getState().doc, LEG);
const t = () => tenonAt(leg(), 'max')!;
const row = () => within(screen.getByRole('group', { name: 'Top tenon' }));
const off = () => { const b = flatDocument(useStore.getState().doc).boards; return kerfOffSquare(b, b.find((x) => x.id === leg().id)!, t())!.off; };
afterEach(() => act(() => useStore.getState().setExplode(0)));

describe('the Wedge turned field and Square to the grain (fu 1099 (h))', () => {
  it('adding a wedge on the splayed leg stores the square form and shows the note, no button', async () => {
    const user = userEvent.setup();
    openStool();
    await user.selectOptions(row().getByLabelText('Tenon wedges'), '1');
    expect(t().wedgeAngle).toBeDefined();
    expect(off()).toBeLessThan(0.05);
    expect(screen.getByText("Square to Seat's grain.")).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: "Square to Seat's grain" })).toBeNull();
  });
  it('typing 0 shows the button and hides the note; the button re-squares in ONE undo step', async () => {
    const user = userEvent.setup();
    openStool();
    await user.selectOptions(row().getByLabelText('Tenon wedges'), '1');
    const squared = { spread: t().wedgeSpread, angle: t().wedgeAngle };
    const f = row().getByLabelText('Wedge turned');
    await user.clear(f);
    await user.type(f, '0{Enter}');
    expect(t().wedgeAngle).toBeUndefined();
    expect(screen.queryByText("Square to Seat's grain.")).toBeNull();
    const btn = screen.getByRole('button', { name: "Square to Seat's grain" });
    const depth = useStore.getState().past?.length;
    await user.click(btn);
    expect({ spread: t().wedgeSpread, angle: t().wedgeAngle }).toEqual(squared);
    expect(useStore.getState().past?.length).toBe(depth! + 1);
    act(() => useStore.getState().undo());
    expect(t().wedgeAngle).toBeUndefined();
  });
  it('the spread select clears the turn', async () => {
    const user = userEvent.setup();
    openStool();
    await user.selectOptions(row().getByLabelText('Tenon wedges'), '1');
    expect(t().wedgeAngle).toBeDefined();
    const other = t().wedgeSpread === 'width' ? 'thickness' : 'width';
    await user.selectOptions(row().getByLabelText('Wedge spreads along'), other);
    expect(t().wedgeAngle).toBeUndefined();
    expect(t().wedgeSpread).toBe(other);
  });
  it('a typed negative turn is stored; 95 is refused with the approved words', async () => {
    const user = userEvent.setup();
    openStool();
    await user.selectOptions(row().getByLabelText('Tenon wedges'), '1');
    const f = row().getByLabelText('Wedge turned');
    await user.clear(f);
    await user.type(f, '-20{Enter}');
    expect(t().wedgeAngle).toBe(-20);
    await user.clear(f);
    await user.type(f, '95{Enter}');
    expect(screen.getByText('Type a turn between −90° and 90°.')).toBeInTheDocument();
    expect(t().wedgeAngle).toBe(-20);
  });
  it('a blank turn means 0: no wedgeAngle stored, no error (spec §9)', async () => {
    const user = userEvent.setup();
    openStool();
    await user.selectOptions(row().getByLabelText('Tenon wedges'), '1');
    expect(t().wedgeAngle).toBeDefined();
    const f = row().getByLabelText('Wedge turned');
    await user.clear(f);
    await user.tab();
    expect(t().wedgeAngle).toBeUndefined();
    expect(f).toHaveAttribute('aria-invalid', 'false');
    expect(screen.queryByText('Type a turn between −90° and 90°.')).toBeNull();
  });
  it('an unseated tenon shows neither the note nor the button', async () => {
    const user = userEvent.setup();
    const T: RoundTenon = { id: 't', end: 'max', diameter: 1, length: 2, depth: 0.75 } as RoundTenon;
    const b: Board = createBoard({ id: 'L', name: 'Leg', length: 20, width: 2, thickness: 2, tenons: [T] });
    useStore.getState().replaceDocument({ ...createDocument('T'), boards: [b] });
    useStore.getState().selectBoard('L');
    render(<Properties />);
    const r = within(screen.getByRole('group', { name: 'Length max end tenon' }));
    await user.selectOptions(r.getByLabelText('Tenon wedges'), '1');
    expect(screen.queryByText(/^Square to .*grain\.?$/)).toBeNull();
    expect(screen.queryByRole('button', { name: /^Square to/ })).toBeNull();
  });
});
