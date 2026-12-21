import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { useStore } from '../store/store';
import { createBoard, createDocument } from '../document/document';
import { cutoutCurve, cutoutFields, handholdFields, type CutoutFields } from '../document/curves';
import type { Board, ProfileCut } from '../document/document';
import { Properties } from './Properties';

// fu 1156 (d) (opening runs meet spec R6): with a profile round a centred opening, a new opening's centred preset would run
// into its band; the preset slides to a quarter of the length from either end, and says where.
const F: CutoutFields = { through: 'thickness', along: 'length', from: 'min', side: 'min', at: 12, inset: 2.75, length: 4, width: 1.8125, radius: 0.25 };
const round: ProfileCut = { id: 'p', face: 'max', kind: 'roundover', size: 0.25, fillet: 0, facing: 'face', run: { around: 'h' } } as ProfileCut;
const panel = (length: number, profiles: ProfileCut[] = [round]) =>
  createBoard({ id: 'e', name: 'Panel', length, width: 5.5, thickness: 0.75, curves: [{ ...cutoutCurve({ ...F, at: length / 2 }), id: 'h' }], profiles });
const open = (b: Board) => {
  useStore.getState().replaceDocument({ ...createDocument('T'), boards: [b] });
  useStore.getState().selectBoard(b.id);
  render(<Properties />);
};
const added = (i = 1) => (useStore.getState().doc.boards[0] as Board).curves[i]!;

describe('opening presets beside a profiled opening', () => {
  it('the Cut-out lands a quarter from the min end, and says so', async () => {
    const user = userEvent.setup();
    open(panel(24));
    await user.click(screen.getByRole('button', { name: '+ Add curve' }));
    const item = screen.getByRole('button', { name: /^Cut-out/ });
    expect(item.textContent).toContain('1/4" corners, 6" from the length min end');
    await user.click(item);
    expect(cutoutFields(added())!.at).toBe(6);
    expect(added().recess).toBeUndefined();
  });
  it('the Pocket keeps its depth, the Handhold and Recess slide alike', async () => {
    const user = userEvent.setup();
    open(panel(24));
    await user.click(screen.getByRole('button', { name: '+ Add curve' }));
    expect(screen.getByRole('button', { name: /^Handhold/ }).textContent).toContain('6" from the length min end');
    expect(screen.getByRole('button', { name: /^Recess/ }).textContent).toContain('6" from the length min end');
    await user.click(screen.getByRole('button', { name: /^Pocket/ }));
    expect(cutoutFields(added())!.at).toBe(6);
    expect(added().recess).toEqual({ face: 'max', depth: 0.25 });
  });
  it('the handhold keeps its own form when it slides', async () => {
    const user = userEvent.setup();
    open(panel(24));
    await user.click(screen.getByRole('button', { name: '+ Add curve' }));
    await user.click(screen.getByRole('button', { name: /^Handhold/ }));
    expect(handholdFields(added())!.at).toBe(6);
  });
  it('the min quarter taken too, it slides to the max quarter (the first that fits, rechecked)', async () => {
    const user = userEvent.setup();
    const b = panel(24);
    const second: ProfileCut = { ...round, id: 'q', run: { around: 'k' } } as ProfileCut;
    open({ ...b, curves: [...b.curves, { ...cutoutCurve({ ...F, at: 6 }), id: 'k' }], profiles: [round, second] });
    await user.click(screen.getByRole('button', { name: '+ Add curve' }));
    const item = screen.getByRole('button', { name: /^Cut-out/ });
    expect(item.textContent).toContain('18" from the length min end');
    await user.click(item);
    expect(cutoutFields(added(2))!.at).toBe(18);
  });
  it('with no profile the presets stay centred (unchanged)', async () => {
    const user = userEvent.setup();
    open(panel(24, []));
    await user.click(screen.getByRole('button', { name: '+ Add curve' }));
    expect(screen.getByRole('button', { name: /^Cut-out/ }).textContent).toMatch(/corners, centred$/);
  });
  it('where no quarter fits either, the preset is withheld', async () => {
    const user = userEvent.setup();
    open(panel(16));
    await user.click(screen.getByRole('button', { name: '+ Add curve' }));
    expect(screen.queryByRole('button', { name: /^Cut-out/ })).toBeNull();
  });
});
