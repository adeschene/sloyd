import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { useStore } from '../store/store';
import { createBoard, createDocument } from '../document/document';
import { cutoutCurve, cutoutFields, handholdCurve, handholdFields, type CutoutFields } from '../document/curves';
import type { Board, CurveCut, ProfileCut } from '../document/document';
import { Properties } from './Properties';

/** fu 1154 (a), (d) (square corners spec S3, S4, S6, S7): the Ends select's Square corners and the row's remembered radius. */
const F: CutoutFields = { through: 'thickness', along: 'length', from: 'min', side: 'min', at: 8, inset: 3, length: 4, width: 2, radius: 0.5 };
const panel = (over: Partial<Board> = {}) => createBoard({ id: 'e', name: 'Panel', length: 16, width: 6, thickness: 0.75, ...over });
const withCurve = (c: Omit<CurveCut, 'id'>, over: Partial<Board> = {}) => panel({ ...over, curves: [{ ...c, id: 'h' }] });
const open = (b: Board) => {
  useStore.getState().replaceDocument({ ...createDocument('T'), boards: [b] });
  useStore.getState().selectBoard(b.id);
  render(<Properties />);
};
const stored = () => (useStore.getState().doc.boards[0] as Board).curves[0]!;
const alerts = () => screen.getAllByRole('alert').map((a) => a.textContent);
const ends = () => screen.getByLabelText('Ends') as HTMLSelectElement;
const typeInto = async (user: ReturnType<typeof userEvent.setup>, label: string, text: string) => {
  const el = screen.getByLabelText(label);
  await user.clear(el); await user.type(el, `${text}{Enter}`);
};

describe('Square corners (spec S3, S5)', () => {
  it('Rounded → Square keeps every number, stores four lines, hides Corner radius, and the row says so', async () => {
    const user = userEvent.setup();
    open(withCurve(cutoutCurve(F)));
    expect([...ends().options].map((o) => o.textContent)).toEqual(['Round', 'Rounded corners', 'Square corners']);
    await user.selectOptions(ends(), 'square');
    expect(cutoutFields(stored())).toEqual({ ...F, radius: 0 });
    expect(stored().segments.every((s) => s.type === 'line')).toBe(true);
    expect(ends().value).toBe('square');
    expect(screen.queryByLabelText('Corner radius')).toBeNull();
    expect(screen.getByText(/^Square corners\. The centre is measured/)).toBeInTheDocument();
    expect(screen.getByText(/^Cut-out 4" × 2", square corners, centred 8"/)).toBeInTheDocument();
    expect(screen.getByText('Cut-out', { selector: '.curve-label' })).toBeInTheDocument();
  });
  it('typing 0 in Corner radius is the field\'s own refusal, not square corners (spec S3: the shape is the Ends choice)', async () => {
    const user = userEvent.setup();
    open(withCurve(cutoutCurve(F)));
    await typeInto(user, 'Corner radius', '0');
    expect(cutoutFields(stored())).toEqual(F);
    expect(document.body.textContent).toMatch(/greater than zero/i);
  });
  it('an Opening length edit keeps the corners square', async () => {
    const user = userEvent.setup();
    open(withCurve(cutoutCurve({ ...F, radius: 0 })));
    await typeInto(user, 'Opening length', '5');
    expect(cutoutFields(stored())).toEqual({ ...F, radius: 0, length: 5 });
  });
  it('Round → Square from a handhold keeps the slot\'s numbers', async () => {
    const user = userEvent.setup();
    open(withCurve(handholdCurve({ through: 'thickness', along: 'length', from: 'min', side: 'min', at: 8, inset: 3, length: 4, width: 1 })));
    await user.selectOptions(ends(), 'square');
    expect(cutoutFields(stored())).toEqual({ ...F, width: 1, radius: 0 });
  });
});

describe('the switch remembers the radius (fu 1154 (d), spec S4)', () => {
  it('Rounded (1/2") → Square → Rounded takes 1/2" again, not the quarter rule', async () => {
    const user = userEvent.setup();
    open(withCurve(cutoutCurve(F)));
    await user.selectOptions(ends(), 'square');
    await user.selectOptions(ends(), 'corners');
    expect(cutoutFields(stored())).toEqual(F);
  });
  it('Rounded (1/2") → Round → Rounded takes 1/2" again', async () => {
    const user = userEvent.setup();
    open(withCurve(cutoutCurve({ ...F, width: 1, radius: 0.375 })));
    await user.selectOptions(ends(), 'round');
    expect(handholdFields(stored())).not.toBeNull();
    await user.selectOptions(ends(), 'corners');
    expect(cutoutFields(stored())).toEqual({ ...F, width: 1, radius: 0.375 });
  });
  it('a remembered radius that no longer fits takes the quarter rule', async () => {
    const user = userEvent.setup();
    open(withCurve(cutoutCurve(F)));
    await user.selectOptions(ends(), 'square');
    await typeInto(user, 'Opening width', '3/4');
    await user.selectOptions(ends(), 'corners');
    expect(cutoutFields(stored())).toEqual({ ...F, width: 0.75, radius: 0.1875 });
  });
  it('with nothing remembered (a square one opened fresh), the quarter rule, at most 1/4"', async () => {
    const user = userEvent.setup();
    open(withCurve(cutoutCurve({ ...F, radius: 0 })));
    await user.selectOptions(ends(), 'corners');
    expect(cutoutFields(stored())).toEqual({ ...F, radius: 0.25 });
  });
});

describe('what refuses square corners (spec S6, S7)', () => {
  it('a pocket with a round floor: refused, the floor named; a square pocket shows no Floor radius', async () => {
    const user = userEvent.setup();
    open(withCurve({ ...cutoutCurve(F), recess: { face: 'max', depth: 0.5, floor: 0.25 } }));
    await user.selectOptions(ends(), 'square');
    expect(alerts()).toEqual(['A round floor needs rounded corners — set the Floor radius to 0 first.']);
    expect(cutoutFields(stored())).toEqual(F);
  });
  it('a flat square pocket has no Floor radius field', () => {
    open(withCurve({ ...cutoutCurve({ ...F, radius: 0 }), recess: { face: 'max', depth: 0.25 } }));
    expect(screen.getByLabelText('Depth')).toBeInTheDocument();
    expect(screen.queryByLabelText('Floor radius')).toBeNull();
  });
  it('a roundover round the opening: refused in the profile\'s words', async () => {
    const user = userEvent.setup();
    const p: ProfileCut = { id: 'p', face: 'max', kind: 'roundover', size: 0.25, fillet: 0, facing: 'face', run: { around: 'h' } };
    open(withCurve(cutoutCurve(F), { profiles: [p] }));
    await user.selectOptions(ends(), 'square');
    expect(alerts()).toEqual(['The roundover runs round this opening, and a bearing cannot follow square corners — remove the roundover first.']);
    expect(cutoutFields(stored())).toEqual(F);
  });
  it('Square → Round on an opening wider than long keeps the handhold\'s refusal', async () => {
    const user = userEvent.setup();
    open(withCurve(cutoutCurve({ ...F, length: 2, width: 3, radius: 0 })));
    await user.selectOptions(ends(), 'round');
    expect(alerts()).toEqual(['Round ends need the Opening length to be more than the Opening width — change it first.']);
  });
});
