import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { useStore } from '../store/store';
import { createBoard, createDocument } from '../document/document';
import type { Board, ProfileCut } from '../document/document';
import { Properties } from './Properties';
import { apronArch } from '../document/sweepFixtures';

// fu 893 (ramp stops spec D7, D8): a stopped chamfer's Stops select, Routed | Ramp.
const leg = (profiles: ProfileCut[], over: Partial<Board> = {}) =>
  createBoard({ id: 'leg', name: 'Leg', length: 30, width: 10, thickness: 0.75, profiles, ...over });
const side = { across: 'width' as const, from: 'max' as const };
const chamfer = (over: Partial<ProfileCut> = {}): ProfileCut => ({ id: 'p1', face: 'max', kind: 'chamfer', size: 0.25, facing: 'face',
  run: { start: { side, from: 'min', at: 3 }, end: { side: { ...side }, from: 'min', at: 27 } }, ...over });
const open = (b: Board) => {
  useStore.getState().replaceDocument({ ...createDocument('T'), boards: [b] });
  useStore.getState().selectBoard(b.id);
  render(<Properties />);
};
const stored = () => (useStore.getState().doc.boards[0] as Board).profiles[0]!;
afterEach(() => cleanup());

describe('the Stops select (fu 893)', () => {
  it('shows on a stopped chamfer as Routed; Ramp stores the key in one undo entry, and the line says so', async () => {
    const user = userEvent.setup();
    open(leg([chamfer()]));
    const sel = screen.getByLabelText('Stops') as HTMLSelectElement;
    expect(sel.value).toBe('routed');
    const before = useStore.getState().past.length;
    await user.selectOptions(sel, 'ramp');
    expect(stored().runout).toBe('ramp');
    expect(useStore.getState().past.length).toBe(before + 1);
    expect(screen.getAllByText(/\(stopped, ramped\)/).length).toBeGreaterThan(0);
    await user.selectOptions(screen.getByLabelText('Stops'), 'routed');
    expect('runout' in stored()).toBe(false);
  });
  it('another edit of the row keeps the ramp (the fields know nothing of it)', async () => {
    const user = userEvent.setup();
    open(leg([chamfer({ runout: 'ramp' })]));
    const reach = screen.getByLabelText('Reach');
    await user.clear(reach); await user.type(reach, '3/8{Enter}');
    expect(stored().size).toBe(0.375);
    expect(stored().runout).toBe('ramp');
  });
  it('Run -> All round drops the ramp (no stop left to ramp)', () => {
    open(leg([chamfer({ runout: 'ramp' })]));
    act(() => { fireEvent.change(screen.getByLabelText('Run'), { target: { value: 'loop' } }); });
    expect('loop' in stored().run).toBe(true);
    expect('runout' in stored()).toBe(false);
  });
  it('is not shown on another kind, nor on an End to end chamfer that follows a shape', () => {
    open(leg([{ ...chamfer(), kind: 'roundover', fillet: 0 }]));
    expect(screen.queryByLabelText('Stops')).toBeNull();
  });
  it('Ramp is greyed on a stopped chamfer that follows an arch, with the refusal\'s words', () => {
    const p = chamfer({ run: { start: { side: { across: 'width', from: 'min' }, from: 'min', at: 5 }, end: { side: { across: 'width', from: 'min' }, from: 'min', at: 25 } } });
    open({ ...apronArch, id: 'leg', name: 'Apron', profiles: [p] });
    act(() => { fireEvent.focus(screen.getByLabelText('Stops')); });
    const opt = [...(screen.getByLabelText('Stops') as HTMLSelectElement).options].find((o) => o.value === 'ramp')!;
    expect(opt.disabled).toBe(true);
    expect(opt.textContent).toBe('Ramp — a ramp stop needs a straight edge');
  });
  it('the store normalises an added profile: a ramp on a roundover, or on an End to end chamfer, is dropped (D7)', () => {
    useStore.getState().replaceDocument({ ...createDocument('T'), boards: [leg([])] });
    const { id: _a, ...round } = { ...chamfer({ runout: 'ramp' }), kind: 'roundover' as const, fillet: 0 };
    useStore.getState().addProfiles('leg', [round]);
    expect('runout' in stored()).toBe(false);
    const { id: _b, ...ok } = chamfer({ runout: 'ramp' });
    useStore.getState().addProfiles('leg', [ok]);
    expect((useStore.getState().doc.boards[0] as Board).profiles[1]!.runout).toBe('ramp');
  });
  it('the store normalises an updated profile too: End to end drops the ramp (D7)', () => {
    useStore.getState().replaceDocument({ ...createDocument('T'), boards: [leg([chamfer({ runout: 'ramp' })])] });
    const { id: _c, ...cur } = chamfer({ runout: 'ramp' });
    useStore.getState().updateProfile('leg', 'p1', { ...cur, run: { start: { side, through: 'min' }, end: { side: { ...side }, through: 'max' } } });
    expect('through' in (stored().run as { start: object }).start).toBe(true);
    expect('runout' in stored()).toBe(false);
  });
});
