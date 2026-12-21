import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { useStore } from '../store/store';
import { createBoard, createDocument } from '../document/document';
import { handholdCurve, handholdFields, type HandholdFields } from '../document/curves';
import type { Board, CurveCut, HoleRow } from '../document/document';
import { Properties } from './Properties';

/** fu 365 (recesses spec R9, R10): the Recess preset and the Handhold row's Cut, Face and Depth. */
const H: HandholdFields = { through: 'thickness', along: 'length', from: 'min', side: 'min', at: 8, inset: 3, length: 4, width: 1 };
const lid = (over: Partial<Board> = {}) => createBoard({ id: 'e', name: 'Lid', length: 16, width: 6, thickness: 0.75, ...over });
const withCurve = (c: Omit<CurveCut, 'id'>) => lid({ curves: [{ ...c, id: 'h' }] });
const open = (b: Board) => {
  useStore.getState().replaceDocument({ ...createDocument('T'), boards: [b] });
  useStore.getState().selectBoard(b.id);
  render(<Properties />);
};
const stored = () => (useStore.getState().doc.boards[0] as Board).curves[0]!;
const typeInto = async (user: ReturnType<typeof userEvent.setup>, label: string, text: string) => {
  const el = screen.getByLabelText(label);
  await user.clear(el); await user.type(el, `${text}{Enter}`);
};

describe('the Recess row', () => {
  it('+ Add curve offers Recess: 4" x 1", 1/4" deep in the thickness max face; the row is titled Recess', async () => {
    const user = userEvent.setup();
    open(lid());
    await user.click(screen.getByRole('button', { name: '+ Add curve' }));
    await user.click(screen.getByRole('button', { name: /^Recess/ }));
    expect(handholdFields(stored())).toEqual(H);
    expect(stored().recess).toEqual({ face: 'max', depth: 0.25 });
    expect(screen.getByText(/^Recess 4" × 1", 1\/4" deep in the thickness max face, centred 8"/)).toBeInTheDocument();
    expect((screen.getByLabelText('Cut') as HTMLSelectElement).value).toBe('recess');
    expect(screen.getByLabelText('Face')).toBeInTheDocument();
    expect(screen.getByLabelText('Depth')).toBeInTheDocument();
  });
  it('Cut turns a handhold into a recess and back, keeping every other number', async () => {
    const user = userEvent.setup();
    open(withCurve(handholdCurve(H)));
    expect(screen.queryByLabelText('Depth')).toBeNull();
    await user.selectOptions(screen.getByLabelText('Cut'), 'recess');
    expect(stored().recess).toEqual({ face: 'max', depth: 0.25 });
    expect(handholdFields(stored())).toEqual(H);
    await user.selectOptions(screen.getByLabelText('Cut'), 'through');
    expect(stored().recess).toBeUndefined();
    expect(handholdFields(stored())).toEqual(H);
  });
  it('a field edit keeps the recess; Face flips it; a Depth through the part is refused in its own words', async () => {
    const user = userEvent.setup();
    open(withCurve({ ...handholdCurve(H), recess: { face: 'max', depth: 0.25 } }));
    await typeInto(user, 'Slot length', '5');
    expect(stored().recess).toEqual({ face: 'max', depth: 0.25 });
    expect(handholdFields(stored())!.length).toBe(5);
    await user.selectOptions(screen.getByLabelText('Face'), 'min');
    expect(stored().recess).toEqual({ face: 'min', depth: 0.25 });
    await typeInto(user, 'Depth', '3/8');
    expect(stored().recess!.depth).toBe(0.375);
    await typeInto(user, 'Depth', '3/4');
    expect(stored().recess!.depth).toBe(0.375);
    expect(screen.getAllByRole('alert').map((a) => a.textContent)).toContain('Goes through the thickness — reduce the Depth first.');
  });
  it('the preset is withheld over a hole its recess would take; a hole under its floor leaves it offered', async () => {
    const user = userEvent.setup();
    const row = (from: 'min' | 'max'): HoleRow => ({ id: 'r', face: 'thickness', from, diameter: 0.25, depth: 0.375, along: 'length', alongFrom: 'min', station: 8, count: 1, pitch: 0, acrossFrom: 'min', inset: 3 } as HoleRow);
    open(lid({ holes: [row('max')] }));
    await user.click(screen.getByRole('button', { name: '+ Add curve' }));
    expect(screen.queryByRole('button', { name: /^Recess/ })).toBeNull();
  });
  it('a hole bored from the far face, short of the floor, leaves the preset offered (the Handhold is withheld there)', async () => {
    const user = userEvent.setup();
    const row = { id: 'r', face: 'thickness', from: 'min', diameter: 0.25, depth: 0.375, along: 'length', alongFrom: 'min', station: 8, count: 1, pitch: 0, acrossFrom: 'min', inset: 3 } as HoleRow;
    open(lid({ holes: [row] }));
    await user.click(screen.getByRole('button', { name: '+ Add curve' }));
    expect(screen.getByRole('button', { name: /^Recess/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Handhold/ })).toBeNull();
  });
});
