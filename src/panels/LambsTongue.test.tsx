import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { useStore } from '../store/store';
import { createBoard, createDocument } from '../document/document';
import type { Board, ProfileCut } from '../document/document';
import { Properties } from './Properties';
import { apronArch } from '../document/sweepFixtures';

// fu 1134 (a) (lamb's tongue spec T1, T8): the Stops select's third option, Lamb's tongue.
const leg = (profiles: ProfileCut[]) => createBoard({ id: 'leg', name: 'Leg', length: 30, width: 10, thickness: 0.75, profiles });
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

describe("the Stops select's Lamb's tongue (fu 1134 (a))", () => {
  it("offers Routed, Ramp and Lamb's tongue; Lamb's tongue stores the key in one undo entry and the line says so", async () => {
    const user = userEvent.setup();
    open(leg([chamfer()]));
    const sel = screen.getByLabelText('Stops') as HTMLSelectElement;
    expect([...sel.options].map((o) => o.textContent)).toEqual(['Routed', 'Ramp', "Lamb's tongue"]);
    const before = useStore.getState().past.length;
    await user.selectOptions(sel, 'tongue');
    expect(stored().runout).toBe('tongue');
    expect(useStore.getState().past.length).toBe(before + 1);
    expect((screen.getByLabelText('Stops') as HTMLSelectElement).value).toBe('tongue');
    expect(screen.getAllByText(/\(stopped, lamb's tongue\)/).length).toBeGreaterThan(0);
    await user.selectOptions(screen.getByLabelText('Stops'), 'ramp');
    expect(stored().runout).toBe('ramp');
    await user.selectOptions(screen.getByLabelText('Stops'), 'routed');
    expect('runout' in stored()).toBe(false);
  });
  it('another edit of the row keeps the tongue; All round drops it', async () => {
    const user = userEvent.setup();
    open(leg([chamfer({ runout: 'tongue' })]));
    const reach = screen.getByLabelText('Reach');
    await user.clear(reach); await user.type(reach, '3/8{Enter}');
    expect(stored().size).toBe(0.375);
    expect(stored().runout).toBe('tongue');
    act(() => { fireEvent.change(screen.getByLabelText('Run'), { target: { value: 'loop' } }); });
    expect('runout' in stored()).toBe(false);
  });
  it("Lamb's tongue is greyed on a stopped chamfer that follows an arch, with the refusal's words", () => {
    const p = chamfer({ run: { start: { side: { across: 'width', from: 'min' }, from: 'min', at: 5 }, end: { side: { across: 'width', from: 'min' }, from: 'min', at: 25 } } });
    open({ ...apronArch, id: 'leg', name: 'Apron', profiles: [p] });
    act(() => { fireEvent.focus(screen.getByLabelText('Stops')); });
    const opt = [...(screen.getByLabelText('Stops') as HTMLSelectElement).options].find((o) => o.value === 'tongue')!;
    expect(opt.disabled).toBe(true);
    expect(opt.textContent).toBe("Lamb's tongue — a lamb's tongue needs a straight edge");
  });
  it('the store normalises: a tongue on a roundover is dropped, on a stopped chamfer kept', () => {
    useStore.getState().replaceDocument({ ...createDocument('T'), boards: [leg([])] });
    const { id: _a, ...round } = { ...chamfer({ runout: 'tongue' }), kind: 'roundover' as const, fillet: 0 };
    useStore.getState().addProfiles('leg', [round]);
    expect('runout' in stored()).toBe(false);
    const { id: _b, ...ok } = chamfer({ runout: 'tongue' });
    useStore.getState().addProfiles('leg', [ok]);
    expect((useStore.getState().doc.boards[0] as Board).profiles[1]!.runout).toBe('tongue');
  });
});
