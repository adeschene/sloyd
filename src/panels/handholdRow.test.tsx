import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { useStore } from '../store/store';
import { createBoard, createDocument } from '../document/document';
import { archCurve, handholdCurve, handholdFields, type HandholdFields } from '../document/curves';
import type { Board, HoleRow } from '../document/document';
import { Properties } from './Properties';

/** fu 1146 (b) (handholds spec H4, H5): the Handhold row and preset. */
const H: HandholdFields = { through: 'thickness', along: 'length', from: 'min', side: 'min', at: 8, inset: 3, length: 4, width: 1 };
const end = (over: Partial<Board> = {}) => createBoard({ id: 'e', name: 'End', length: 16, width: 6, thickness: 0.75, ...over });
const withHold = (f: HandholdFields = H) => end({ curves: [{ ...handholdCurve(f), id: 'h' }] });
const open = (b: Board) => {
  useStore.getState().replaceDocument({ ...createDocument('T'), boards: [b] });
  useStore.getState().selectBoard(b.id);
  render(<Properties />);
};
const fields = () => handholdFields((useStore.getState().doc.boards[0] as Board).curves[0]!);
const typeInto = async (user: ReturnType<typeof userEvent.setup>, label: string, text: string) => {
  const el = screen.getByLabelText(label);
  await user.clear(el); await user.type(el, `${text}{Enter}`);
};

describe('the Handhold row', () => {
  it('+ Add curve offers Handhold: 4" x 1" centred through the thickness; the row shows its line, note and fields, no Kind', async () => {
    const user = userEvent.setup();
    open(end());
    await user.click(screen.getByRole('button', { name: '+ Add curve' }));
    await user.click(screen.getByRole('button', { name: /^Handhold/ }));
    expect(fields()).toEqual(H);
    expect(screen.getByText(/^Handhold 4" × 1", centred 8" from the length min end and 3" in from the width min side: bore each end/)).toBeInTheDocument();
    expect(screen.getByText('Round ends, 1/2" radius. The centre is measured from the length min end and the width min side.')).toBeInTheDocument();
    for (const l of ['Through', 'Along', 'From', 'Side', 'Centre', 'Inset', 'Slot length', 'Slot width']) expect(screen.getByLabelText(l)).toBeInTheDocument();
    expect(screen.queryByLabelText('Kind')).toBeNull();
  });
  it('a Slot length edit is stored; one not over the Slot width, or no Slot width, is refused in its own words', async () => {
    const user = userEvent.setup();
    open(withHold());
    await typeInto(user, 'Slot length', '5');
    expect(fields()!.length).toBe(5);
    await typeInto(user, 'Slot length', '1');
    expect(fields()!.length).toBe(5);
    expect(screen.getByRole('alert')).toHaveTextContent('A handhold is longer than it is wide — make the Slot length more than the Slot width first.');
    await typeInto(user, 'Slot width', '0');
    expect(fields()!.width).toBe(1);
    expect(screen.getAllByRole('alert').map((a) => a.textContent)).toContain('Must be greater than zero');
  });
  it('a Centre that would run it off the part is refused: move it in', async () => {
    const user = userEvent.setup();
    open(withHold());
    await typeInto(user, 'Centre', '15');
    expect(fields()).toEqual(H);
    expect(screen.getByRole('alert')).toHaveTextContent('Runs past the length max end — move it in first.');
  });
  it('Along turns it to run along the width, its numbers kept', async () => {
    const user = userEvent.setup();
    open(withHold({ ...H, at: 3, inset: 8, length: 3 }));
    await user.selectOptions(screen.getByLabelText('Along'), 'width');
    expect(fields()).toEqual({ ...H, along: 'width', at: 3, inset: 8, length: 3 });
  });
  it('an Along change that would run it off the part is refused: move it in', async () => {
    const user = userEvent.setup();
    open(withHold());
    await user.selectOptions(screen.getByLabelText('Along'), 'width');
    expect(fields()).toEqual(H);
    expect(screen.getByRole('alert')).toHaveTextContent(/^Runs past the width max side — move it in first\.$/);
  });
  it('the preset is withheld over a hole its opening would take', async () => {
    const user = userEvent.setup();
    const row = { id: 'r', face: 'thickness', from: 'max', diameter: 0.25, depth: 0.375, along: 'length', alongFrom: 'min', station: 8, count: 1, pitch: 0, acrossFrom: 'min', inset: 3 } as HoleRow;
    open(end({ holes: [row] }));
    await user.click(screen.getByRole('button', { name: '+ Add curve' }));
    expect(screen.queryByRole('button', { name: /^Handhold/ })).toBeNull();
    expect(screen.getByRole('button', { name: /^Free curve/ })).toBeInTheDocument();
  });
  it("another curve's Kind select never offers Handhold (spec H3)", () => {
    open(end({ curves: [{ ...archCurve({ through: 'thickness', along: 'length', side: 'min', from: 'min', start: 3, span: 10, rise: 1 }), id: 'a' }] }));
    const opts = Array.from((screen.getByLabelText('Kind') as HTMLSelectElement).options).map((o) => o.textContent);
    expect(opts.length).toBeGreaterThan(2);
    expect(opts.join('|')).not.toMatch(/handhold/i);
  });
});
