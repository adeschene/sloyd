import { describe, expect, it } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useStore } from '../store/store';
import { createDocument, worldParts, offsetPoint } from '../document/document';
import { boardSnapPoints } from '../document/snapPoints';
import { TapeReadout } from './TapeReadout';

/**
 * Code review R14 (reader C): a typed distance that parses finite (a 309-digit number reads as 1e308) but overflows in
 * `offsetPoint` (distance / |toward − anchor|) got past its finite-distance guard. Enter: `addGuide` declined the non-finite
 * point silently and the anchor was cleared anyway (no guide, the text gone, nothing said); Shift+Enter: the anchor became
 * `[NaN, Infinity, NaN]`. `offsetPoint` now refuses a point it cannot place, so the readout says so (`degenerate`) and keeps
 * the anchor. MUTATE: drop the result's finiteness test — red.
 */
const HUGE = '1' + '0'.repeat(308);
const setup = () => {
  useStore.getState().replaceDocument(createDocument('T'));
  useStore.getState().addBoard();
  const board = worldParts(useStore.getState().doc)[0]!;
  const pts = boardSnapPoints(board);
  const origin = pts.find((p) => p.at[0] === 0 && p.at[1] === 0 && p.at[2] === 0)!;
  const near = pts.filter((p) => p !== origin).map((p) => ({ p, d: Math.hypot(...p.at) })).sort((a, b) => a.d - b.d)[0]!.p;
  act(() => {
    useStore.getState().setTool('tape');
    useStore.getState().setTapeAnchor(origin);
    useStore.getState().setTapeHover(near);
  });
  render(<TapeReadout />);
  return { origin, near };
};

describe('a typed tape distance that overflows (R14)', () => {
  it('offsetPoint refuses a non-finite result', () => {
    expect(offsetPoint([0, 0, 0], [0, 0.375, 0], 1e308)).toBeNull();
    expect(offsetPoint([0, 0, 0], [0, 0.375, 0], 3)).toEqual([0, 3, 0]);
  });
  it.each([['Enter', '{Enter}'], ['Shift+Enter', '{Shift>}{Enter}{/Shift}']])('%s: the anchor is kept and the readout says why', async (_n, keys) => {
    setup();
    act(() => useStore.getState().setTapeTyped(HUGE));
    await userEvent.type(screen.getByLabelText('Guide distance from anchor'), keys);
    const s = useStore.getState();
    expect(s.doc.guides).toHaveLength(0);
    expect(s.tapeAnchor).not.toBeNull();
    expect(s.tapeAnchor!.at.every(Number.isFinite)).toBe(true);
    expect(screen.queryByTestId('tape-readout-error')).not.toBeNull();
  });
});
