import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { useStore } from '../store/store';
import { createBoard, createDocument } from '../document/document';
import { archCurve, bowCurve, freeCurve, tracedCurve, type FreeFields } from '../document/curves';
import type { Board, CurveCut } from '../document/document';
import { Properties } from './Properties';

/** fu 366 (compound curves spec C1, C4, C5): Trace on the next face. */
const F: FreeFields = { through: 'thickness', along: 'length', side: 'min', from: 'min', start: 0.5, span: 22,
  offsets: [{ at: 3, depth: 0.9 }, { at: 8, depth: 1.3 }, { at: 14, depth: 1 }, { at: 19, depth: 0.4 }] };
const leg = (curves: Omit<CurveCut, 'id'>[], over: Partial<Board> = {}) =>
  createBoard({ id: 'leg', name: 'Leg', length: 28, width: 2.75, thickness: 2.75, ...over, curves: curves.map((c, i) => ({ ...c, id: `c${i}` })) });
const open = (b: Board) => {
  useStore.getState().replaceDocument({ ...createDocument('T'), boards: [b] });
  useStore.getState().selectBoard(b.id);
  render(<Properties />);
};
const stored = () => (useStore.getState().doc.boards[0] as Board).curves;

describe('Trace on the next face', () => {
  it('a Free curve traces onto the thickness min side: the twin is added, and the row then says so', async () => {
    const user = userEvent.setup();
    open(leg([freeCurve(F)]));
    await user.click(screen.getByRole('button', { name: 'Trace on the thickness min side' }));
    const cs = stored();
    expect(cs).toHaveLength(2);
    const { id: _id, ...twin } = cs[1]!;
    expect(twin).toEqual(tracedCurve(freeCurve(F)));
    expect(screen.queryByRole('button', { name: 'Trace on the thickness min side' })).toBeNull();
    expect(screen.getByText('Traced on the thickness min side too.')).toBeInTheDocument();
    // The twin's own row traces back to the first face, which it already holds.
    expect(screen.getByText('Traced on the width min side too.')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).toBeNull();
  });
  it('an Arch traces too; a Bow has no button', () => {
    open(leg([archCurve({ through: 'thickness', along: 'length', side: 'max', from: 'min', start: 2, span: 20, rise: 0.5 }),
      bowCurve({ through: 'thickness', along: 'length', side: 'min', span: 28, rise: 0.25 })]));
    expect(screen.getAllByRole('button', { name: /^Trace on/ }).map((b) => b.textContent)).toEqual(['Trace on the thickness max side']);
  });
  it('a twin that would run past the thinner dimension is refused in the curve\'s words, nothing stored', async () => {
    const user = userEvent.setup();
    open(leg([freeCurve(F)], { thickness: 1 }));
    await user.click(screen.getByRole('button', { name: 'Trace on the thickness min side' }));
    expect(stored()).toHaveLength(1);
    expect(screen.getByRole('alert')).toHaveTextContent(/^Runs past the thickness max side — change the offsets first\.$/);
  });
});
