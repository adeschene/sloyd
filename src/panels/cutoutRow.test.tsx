import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { useStore } from '../store/store';
import { createBoard, createDocument } from '../document/document';
import { cutoutCurve, cutoutFields, handholdCurve, handholdFields, type CutoutFields, type HandholdFields } from '../document/curves';
import type { Board, CurveCut, HoleRow } from '../document/document';
import { Properties } from './Properties';

/** fu 1150 (c) (cut-outs spec C4–C6): the Cut-out and Pocket presets and the opening row's Ends, Corner radius and labels. */
const F: CutoutFields = { through: 'thickness', along: 'length', from: 'min', side: 'min', at: 8, inset: 3, length: 4, width: 2, radius: 0.5 };
const H: HandholdFields = { through: 'thickness', along: 'length', from: 'min', side: 'min', at: 8, inset: 3, length: 4, width: 1 };
const panel = (over: Partial<Board> = {}) => createBoard({ id: 'e', name: 'Panel', length: 16, width: 6, thickness: 0.75, ...over });
const withCurve = (c: Omit<CurveCut, 'id'>) => panel({ curves: [{ ...c, id: 'h' }] });
const open = (b: Board) => {
  useStore.getState().replaceDocument({ ...createDocument('T'), boards: [b] });
  useStore.getState().selectBoard(b.id);
  render(<Properties />);
};
const stored = () => (useStore.getState().doc.boards[0] as Board).curves[0]!;
const alerts = () => screen.getAllByRole('alert').map((a) => a.textContent);
const typeInto = async (user: ReturnType<typeof userEvent.setup>, label: string, text: string) => {
  const el = screen.getByLabelText(label);
  await user.clear(el); await user.type(el, `${text}{Enter}`);
};

describe('the Cut-out and Pocket presets', () => {
  it('+ Add curve ▸ Cut-out: 4" x 2", 1/4" corners, through the thickness; the row is titled Cut-out', async () => {
    const user = userEvent.setup();
    open(panel());
    await user.click(screen.getByRole('button', { name: '+ Add curve' }));
    expect(screen.getByRole('button', { name: /^Cut-out/ }).textContent).toContain('A 4" × 2" opening through the thickness, 1/4" corners, centred');
    await user.click(screen.getByRole('button', { name: /^Cut-out/ }));
    expect(cutoutFields(stored())).toEqual({ ...F, radius: 0.25 });
    expect(stored().recess).toBeUndefined();
    expect(screen.getByText(/^Cut-out 4" × 2", 1\/4" corners, centred 8"/)).toBeInTheDocument();
    expect(screen.getByLabelText('Opening length')).toBeInTheDocument();
    expect(screen.getByLabelText('Corner radius')).toBeInTheDocument();
    expect((screen.getByLabelText('Ends') as HTMLSelectElement).value).toBe('corners');
  });
  it('+ Add curve ▸ Pocket: the same, 1/4" deep in the thickness max face', async () => {
    const user = userEvent.setup();
    open(panel());
    await user.click(screen.getByRole('button', { name: '+ Add curve' }));
    await user.click(screen.getByRole('button', { name: /^Pocket/ }));
    expect(cutoutFields(stored())).toEqual({ ...F, radius: 0.25 });
    expect(stored().recess).toEqual({ face: 'max', depth: 0.25 });
    expect(screen.getByText(/^Pocket 4" × 2", 1\/4" deep in the thickness max face/)).toBeInTheDocument();
  });
});

describe('the presets are withheld over a hole their waste would take (spec C6)', () => {
  const hole = (from: 'min' | 'max'): HoleRow => ({ id: 'r', face: 'thickness', from, diameter: 0.25, depth: 0.375, along: 'length', alongFrom: 'min', station: 8, count: 1, pitch: 0, acrossFrom: 'min', inset: 3 } as HoleRow);
  it('a hole from the max face: neither Cut-out nor Pocket is offered', async () => {
    const user = userEvent.setup();
    open(panel({ holes: [hole('max')] }));
    await user.click(screen.getByRole('button', { name: '+ Add curve' }));
    expect(screen.queryByRole('button', { name: /^Cut-out/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /^Pocket/ })).toBeNull();
  });
  it('a hole from the min face, short of the pocket\'s floor: Pocket is offered, Cut-out withheld', async () => {
    const user = userEvent.setup();
    open(panel({ holes: [hole('min')] }));
    await user.click(screen.getByRole('button', { name: '+ Add curve' }));
    expect(screen.getByRole('button', { name: /^Pocket/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Cut-out/ })).toBeNull();
  });
});

describe('the opening row', () => {
  it('Ends turns a handhold into a cut-out (a quarter of the shorter side, at most 1/4") and back', async () => {
    const user = userEvent.setup();
    open(withCurve(handholdCurve(H)));
    expect(screen.queryByLabelText('Corner radius')).toBeNull();
    expect(screen.getByLabelText('Slot length')).toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText('Ends'), 'corners');
    expect(cutoutFields(stored())).toEqual({ ...H, radius: 0.25 });
    await user.selectOptions(screen.getByLabelText('Ends'), 'round');
    expect(handholdFields(stored())).toEqual(H);
  });
  it('Ends on a narrow handhold takes a quarter of its width', async () => {
    const user = userEvent.setup();
    open(withCurve(handholdCurve({ ...H, width: 0.75 })));
    await user.selectOptions(screen.getByLabelText('Ends'), 'corners');
    expect(cutoutFields(stored())).toEqual({ ...H, width: 0.75, radius: 0.1875 });
  });
  it('Ends keeps a pocket a recess both ways', async () => {
    const user = userEvent.setup();
    open(withCurve({ ...handholdCurve(H), recess: { face: 'min', depth: 0.25 } }));
    await user.selectOptions(screen.getByLabelText('Ends'), 'corners');
    expect(stored().recess).toEqual({ face: 'min', depth: 0.25 });
    expect(screen.getByText(/^Pocket /)).toBeInTheDocument();
  });
  it('round ends on an opening no longer than wide are refused in the row\'s words', async () => {
    const user = userEvent.setup();
    open(withCurve(cutoutCurve({ ...F, length: 2, width: 3 })));
    await user.selectOptions(screen.getByLabelText('Ends'), 'round');
    expect(cutoutFields(stored())).toEqual({ ...F, length: 2, width: 3 });
    expect(alerts()).toContain('Round ends need the Opening length to be more than the Opening width — change it first.');
  });
  it('a Corner radius edit is stored; one whose corners meet is refused; a size edit that makes them meet names the radius', async () => {
    const user = userEvent.setup();
    open(withCurve(cutoutCurve(F)));
    await typeInto(user, 'Corner radius', '3/4');
    expect(cutoutFields(stored())!.radius).toBe(0.75);
    await typeInto(user, 'Corner radius', '1');
    expect(cutoutFields(stored())!.radius).toBe(0.75);
    expect(alerts()).toContain('The corners meet — make the Corner radius less than half the Opening width first.');
    await typeInto(user, 'Opening width', '1 1/2');
    expect(cutoutFields(stored())!.width).toBe(2);
    expect(alerts()).toContain('The corners meet — reduce the Corner radius first.');
  });
  it('an opening wider than long is allowed; a Depth through the part is refused', async () => {
    const user = userEvent.setup();
    open(withCurve({ ...cutoutCurve(F), recess: { face: 'max', depth: 0.25 } }));
    await typeInto(user, 'Opening width', '5');
    expect(cutoutFields(stored())).toMatchObject({ length: 4, width: 5 });
    expect(stored().recess).toEqual({ face: 'max', depth: 0.25 });
    await typeInto(user, 'Depth', '3/4');
    expect(stored().recess!.depth).toBe(0.25);
    expect(alerts()).toContain('Goes through the thickness — reduce the Depth first.');
  });
});
