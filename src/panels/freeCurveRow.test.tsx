import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { useStore } from '../store/store';
import { createBoard, createDocument } from '../document/document';
import { freeCurve, freeFields, type FreeFields } from '../document/curves';
import type { Board } from '../document/document';
import { Properties } from './Properties';

/** fu 364 (free curves spec F3): the Free curve's row. */
const apron = (over: Partial<Board> = {}) => createBoard({ id: 'apron', name: 'Apron', length: 30, width: 5, thickness: 0.75, ...over });
const open = (b: Board) => {
  useStore.getState().replaceDocument({ ...createDocument('T'), boards: [b] });
  useStore.getState().selectBoard(b.id);
  render(<Properties />);
};
const fields = () => freeFields((useStore.getState().doc.boards[0] as Board).curves[0]!);
const typeInto = async (user: ReturnType<typeof userEvent.setup>, label: string, text: string) => {
  const el = screen.getByLabelText(label);
  await user.clear(el); await user.type(el, `${text}{Enter}`);
  return el;
};
const F: FreeFields = { through: 'thickness', along: 'length', side: 'min', from: 'min', start: 3, span: 24,
  offsets: [{ at: 9, depth: 1 }, { at: 15, depth: 1.5 }, { at: 21, depth: 0.75 }] };
const withFree = (fr: FreeFields = F) => apron({ curves: [{ ...freeCurve(fr), id: 'c1' }] });

describe('the Free curve row', () => {
  it('+ Add curve offers Free curve: the Arch preset\'s span through its quarter points', async () => {
    const user = userEvent.setup();
    open(apron());
    await user.click(screen.getByRole('button', { name: '+ Add curve' }));
    await user.click(screen.getByRole('button', { name: /^Free curve/ }));
    expect(fields()).toEqual({ ...F, offsets: [{ at: 9, depth: 0.9375 }, { at: 15, depth: 1.25 }, { at: 21, depth: 0.9375 }] });
    expect(screen.getByText(/^Free curve on the width min side, from 3" to 27"/)).toBeInTheDocument();
  });
  it('an offset edit is stored; an out-of-order station is refused in its own words, nothing stored', async () => {
    const user = userEvent.setup();
    open(withFree());
    await typeInto(user, 'Depth 2', '2');
    expect(fields()!.offsets[1]).toEqual({ at: 15, depth: 2 });
    const at = await typeInto(user, 'At 2', '8');
    expect(fields()!.offsets[1]).toEqual({ at: 15, depth: 2 });
    expect(screen.getByRole('alert')).toHaveTextContent('Offsets go in order along the curve — move it past the one before.');
    expect(at).toHaveFocus();
  });
  it('a station at the end, or a depth of zero, is refused', async () => {
    const user = userEvent.setup();
    open(withFree());
    await typeInto(user, 'At 3', '27');
    expect(screen.getByRole('alert')).toHaveTextContent("An offset must be short of the curve's end — move it back first.");
    await typeInto(user, 'Depth 1', '0');
    expect(fields()).toEqual(F);
  });
  it('a depth that would run the batten off the part is refused by the curve\'s own fault', async () => {
    const user = userEvent.setup();
    open(withFree());
    await typeInto(user, 'Depth 2', '6');
    expect(fields()).toEqual(F);
    // Measured: swung to 6" (past the 5" width), the batten also dips below its own edge beside the offsets, across its own
    // closing line: the loader would drop it, so the decider names that alone.
    expect(screen.getByRole('alert')).toHaveTextContent('The curve would cross itself — change the offsets first.');
  });
  it('a batten swung past the far edge, crossing nothing, is refused as running past it', async () => {
    const user = userEvent.setup();
    const start = { ...F, offsets: [{ at: 9, depth: 2 }, { at: 10, depth: 1 }, { at: 11, depth: 2 }] };
    open(withFree(start));
    await typeInto(user, 'Depth 2', '0.05');                      // measured: the batten reaches 5.4" between them
    expect(fields()).toEqual(start);
    expect(screen.getByRole('alert')).toHaveTextContent('Runs past the width max side — change the offsets first.');
  });
  it('a crossing batten is refused (crosses-itself): the loader would drop it', async () => {
    const user = userEvent.setup();
    open(withFree({ ...F, offsets: [{ at: 4, depth: 1 }, { at: 5, depth: 3 }] }));
    await typeInto(user, 'Depth 1', '0.05');
    expect(fields()!.offsets[0]).toEqual({ at: 4, depth: 1 });
    expect(screen.getByRole('alert')).toHaveTextContent('The curve would cross itself — change the offsets first.');
  });
  it('Start moves the curve whole; Span stretches the stations from the Start', async () => {
    const user = userEvent.setup();
    open(withFree());
    await typeInto(user, 'Start', '4');
    expect(fields()).toEqual({ ...F, start: 4, offsets: F.offsets.map((o) => ({ ...o, at: o.at + 1 })) });
    await typeInto(user, 'Span', '12');
    expect(fields()).toEqual({ ...F, start: 4, span: 12, offsets: [{ at: 7, depth: 1 }, { at: 10, depth: 1.5 }, { at: 13, depth: 0.75 }] });
  });
  it('+ Add offset splits the widest gap; Remove offset takes one; one undo each', async () => {
    const user = userEvent.setup();
    open(withFree({ ...F, offsets: [{ at: 9, depth: 1 }] }));
    const before = useStore.getState().past.length;
    await user.click(screen.getByRole('button', { name: '+ Add offset' }));
    // Gaps: 3–9 (6), 9–27 (18): the new one at 18, half the 1" offset's depth (the end counts as 0).
    expect(fields()!.offsets).toEqual([{ at: 9, depth: 1 }, { at: 18, depth: 0.5 }]);
    expect(useStore.getState().past.length).toBe(before + 1);
    await user.click(screen.getByRole('button', { name: 'Remove offset 1' }));
    expect(fields()!.offsets).toEqual([{ at: 18, depth: 0.5 }]);
    expect(screen.queryByRole('button', { name: /^Remove offset/ })).toBeNull();
    act(() => useStore.getState().undo());
    expect(fields()!.offsets).toHaveLength(2);
  });
  it('the Kind select turns an Arch into a Free curve and back, keeping its span', async () => {
    const user = userEvent.setup();
    open(withFree());
    await user.selectOptions(screen.getByLabelText('Kind'), 'arch');
    const c = (useStore.getState().doc.boards[0] as Board).curves[0]!;
    expect(freeFields(c)).toBeNull();
    expect(screen.getByText(/^Arch on the width min side/)).toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText('Kind'), 'free');
    expect(fields()!.offsets.map((o) => o.at)).toEqual([9, 15, 21]);
  });
});
