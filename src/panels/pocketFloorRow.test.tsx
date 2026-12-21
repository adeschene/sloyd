import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { useStore } from '../store/store';
import { createBoard, createDocument } from '../document/document';
import type { Board, CurveCut, ProfileCut } from '../document/document';
import { cutoutCurve, curveFaults, handholdCurve } from '../document/curves';
import { Properties } from './Properties';

// fu 1158 (a) (pocket floors spec F10): a recess's row has a Floor radius; 0 is flat (no key), past its bound refused.
const pocket = (recess: NonNullable<CurveCut['recess']>): CurveCut => ({
  ...cutoutCurve({ through: 'thickness', along: 'length', from: 'min', side: 'min', at: 8, inset: 3, length: 4, width: 2, radius: 0.5 }),
  id: 'h', recess,
});
const open = (c: CurveCut, profiles: ProfileCut[] = []) => {
  const b = createBoard({ id: 'e', name: 'Panel', length: 16, width: 6, thickness: 0.75, curves: [c], profiles });
  useStore.getState().replaceDocument({ ...createDocument('T'), boards: [b] });
  useStore.getState().selectBoard(b.id);
  render(<Properties />);
};
const recess = () => (useStore.getState().doc.boards[0] as Board).curves[0]!.recess;
const type = async (text: string, label = 'Floor radius') => {
  const user = userEvent.setup();
  const input = screen.getByLabelText(label);
  await user.clear(input);
  await user.type(input, `${text}{Enter}`);
};
afterEach(cleanup);

describe('the Floor radius field', () => {
  it('stores a radius, and 0 takes the key away', async () => {
    open(pocket({ face: 'max', depth: 0.5 }));
    await type('1/4');
    expect(recess()).toEqual({ face: 'max', depth: 0.5, floor: 0.25 });
    await type('0');
    expect(recess()).toEqual({ face: 'max', depth: 0.5 });
  });
  it('refuses a radius tighter than the corners, and stores nothing', async () => {
    open(pocket({ face: 'max', depth: 0.5 }));
    await type('3/4');
    expect(screen.getByText('The round floor would be deeper than the recess or tighter than its corners — reduce the Floor radius first.')).toBeTruthy();
    expect(recess()).toEqual({ face: 'max', depth: 0.5 });
  });
  it('refuses a radius that would put a mouth profile past the turn', async () => {
    open(pocket({ face: 'max', depth: 0.5 }), [{ id: 'p', face: 'max', kind: 'roundover', size: 0.25, fillet: 0, facing: 'face', run: { around: 'h' } }]);
    await type('1/4');
    expect(screen.getByText('The roundover would reach the floor — reduce the roundover first.')).toBeTruthy();
    expect(recess()).toEqual({ face: 'max', depth: 0.5 });
    await type('3/16');
    expect(recess()).toEqual({ face: 'max', depth: 0.5, floor: 0.1875 });
  });
});

describe('every writer refuses a floor the edit would make too big (spec F2), and stores nothing', () => {
  const REFUSED = /^The round floor would be deeper than the recess or tighter than its (ends|corners) — reduce the Floor radius first\.$/;
  const curve = () => (useStore.getState().doc.boards[0] as Board).curves[0]!;
  const finger = (): CurveCut => ({
    ...handholdCurve({ through: 'thickness', along: 'length', from: 'min', side: 'min', at: 8, inset: 3, length: 4, width: 1 })!,
    id: 'h', recess: { face: 'max', depth: 0.5, floor: 0.5 },
  });
  it('Depth shallower than the floor radius', async () => {
    open(pocket({ face: 'max', depth: 0.5, floor: 0.25 }));
    const was = curve();
    await type('1/8', 'Depth');
    expect(screen.getByText(REFUSED)).toBeTruthy();
    expect(curve()).toEqual(was);
  });
  it("a pocket's Corner radius tighter than the floor", async () => {
    open(pocket({ face: 'max', depth: 0.5, floor: 0.5 }));
    const was = curve();
    await type('1/4', 'Corner radius');
    expect(screen.getByText(REFUSED)).toBeTruthy();
    expect(curve()).toEqual(was);
  });
  it("a finger pull's Slot width narrower than twice the floor", async () => {
    open(finger());
    const was = curve();
    await type('3/4', 'Slot width');
    expect(screen.getByText(REFUSED)).toBeTruthy();
    expect(curve()).toEqual(was);
  });
  it("a finger pull's Ends turned to Rounded corners (the bound becomes the corner radius)", async () => {
    open(finger());
    const was = curve();
    await userEvent.setup().selectOptions(screen.getByLabelText('Ends'), 'Rounded corners');
    expect(screen.getByText(REFUSED)).toBeTruthy();
    expect(curve()).toEqual(was);
  });
});
