import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useStore } from '../store/store';
import { archCurve, createBoard, createDocument, defaultProfile, profileOf } from '../document/document';
import type { Board, Mortise } from '../document/document';
import { Properties } from './Properties';
import { mortiseRefusal } from './curveRefusal';

// fu 735: a curve or profile edit refuses an ADDED mortise fault (the hole twin, inv 53 / 67).
const mortise = (over: Partial<Mortise> = {}): Mortise => ({ id: 'm1', face: 'thickness', from: 'min', along: 'length', alongFrom: 'min', station: 15, acrossFrom: 'min', inset: 0.5, long: 2, short: 0.25, depth: 0.25, ...over });
const leg = (over: Partial<Board> = {}) => createBoard({ id: 'a', name: 'Apron', length: 30, width: 5, thickness: 0.75, mortises: [mortise()], ...over } as Partial<Board>);
const arch = { id: 'c1', ...archCurve({ through: 'thickness', along: 'length', side: 'min', from: 'min', start: 3, span: 24, rise: 1.25 }) };

describe('mortiseRefusal (fu 735)', () => {
  it('an arch whose waste reaches the mortise mouth refuses, naming the arch and the mortise', () => {
    const b = leg();
    expect(mortiseRefusal(b, { ...b, curves: [arch] })).toBe('Puts mortise 1 into the arch — move it first.');
  });
  it('a mortise the stored curve already faults is KEPT: a further curve is not refused', () => {
    const b = leg({ curves: [arch] });
    const more = { ...arch, id: 'c2' };
    expect(mortiseRefusal(b, { ...b, curves: [arch, more] })).toBeNull();
  });
  it('a roundover on the mortised face edge reaching the mouth refuses by its own word', () => {
    const b = leg({ mortises: [mortise({ from: 'max', acrossFrom: 'max', inset: 0.125 })] });
    const after = { ...b, profiles: [{ id: 'p1', ...profileOf(defaultProfile(b, 'roundover'))! }] } as Board;
    expect(mortiseRefusal(b, after)).toBe('Puts mortise 1 into the roundover — move it first.');
  });
  it('an unrelated edit is not refused', () => {
    const b = leg({ mortises: [mortise({ station: 29.5 })] });
    expect(mortiseRefusal(b, b)).toBeNull();
  });
});

describe('the Curves preset list withholds a preset adding a mortise fault', () => {
  it('Arch is withheld over a mortise its waste would reach', async () => {
    const user = userEvent.setup();
    const b = leg();
    useStore.getState().replaceDocument({ ...createDocument('T'), boards: [b] });
    useStore.getState().selectBoard(b.id);
    render(<Properties />);
    await user.click(screen.getByRole('button', { name: '+ Add curve' }));
    expect(screen.queryByRole('button', { name: 'Arch' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Rounded corner' })).toBeInTheDocument();
  });
});
