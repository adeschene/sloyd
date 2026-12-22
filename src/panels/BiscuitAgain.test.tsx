import { vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useStore } from '../store/store';
import { createBoard, createDocument, worldParts } from '../document/document';
import type { Board, SloydDocument } from '../document/document';
import { FRAME } from '../document/splineFixtures';
import { biscuitFrame } from '../document/biscuitFixtures';
import { biscuitSlotsCount, biscuitsRemovedNote } from '../document/biscuitText';
import { Properties } from './Properties';

/** Biscuit again Task 4 (spec §6): Biscuit again and Remove biscuits in the two panels. */
const s = () => useStore.getState();
const T = 0.75;
const flatP = (id: string, name: string, y: number) => createBoard({ id, name, length: 36, width: 11.25, thickness: T, position: [0, y, 0] });
const side = (id: string, name: string, x: number) =>
  createBoard({ id, name, length: 30, width: 11.25, thickness: T, posture: 'upright', rotation: 90, position: [x, T, 0] });
const carcase = (): Board[] => [flatP('B', 'Bottom', 0), side('L', 'Left', 0), side('R', 'Right', 36 - T), flatP('T', 'Top', 30 + T)];
const ALL = ['B', 'L', 'R', 'T'];
const carcaseDoc = (): SloydDocument => ({ ...createDocument('Carcase'), boards: carcase() });
const frameDoc = (): SloydDocument => ({ ...createDocument('Frame'), boards: biscuitFrame().map(({ miterSlots: _m, ...b }) => b) });
const open = (doc: SloydDocument, ids: string[]) => {
  s().replaceDocument(doc);
  s().selectBoard(ids[0]!);
  for (const i of ids.slice(1)) s().toggleSelected(i);
  render(<Properties />);
};
const btn = (name: string) => screen.queryByRole('button', { name }) as HTMLButtonElement | null;
const real = { a: s().biscuitMitersAgain, b: s().biscuitButtsAgain, r: s().removeBiscuits };
afterEach(() => { act(() => { s().setExplode(0); useStore.setState({ biscuitMitersAgain: real.a, biscuitButtsAgain: real.b, removeBiscuits: real.r }); }); });

describe('Biscuit the joints: Again and Remove', () => {
  it('absent until a selected part holds a face slot; then shown with the count', async () => {
    const user = userEvent.setup();
    open(carcaseDoc(), ALL);
    expect(btn('Biscuit again')).toBeNull();
    expect(btn('Remove biscuits')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Biscuit the joints' }));
    expect(btn('Biscuit again')).not.toBeNull();
    expect(btn('Remove biscuits')).not.toBeNull();
    expect(screen.getByText('16 biscuit slots')).toBeTruthy();
    expect(btn('Biscuit the joints')).not.toBeNull();
  });

  it('Biscuit again calls the action with the picked size and count', async () => {
    const user = userEvent.setup();
    open(carcaseDoc(), ALL);
    act(() => { s().biscuitButts(ALL, { size: null, count: null }); });
    const fn = vi.fn(() => ({ joints: 4, skipped: 0, note: 'Biscuited again.' }));
    act(() => useStore.setState({ biscuitButtsAgain: fn }));
    await user.selectOptions(screen.getByLabelText('Size'), '#10');
    await user.click(btn('Biscuit again')!);
    expect(fn).toHaveBeenCalledWith(ALL, { size: '10', count: null, rows: null, small: [] });
    expect(screen.getByText('Biscuited again.')).toBeTruthy();
  });

  it('Remove biscuits removes, notes the count, and hides the buttons; one undo restores', async () => {
    const user = userEvent.setup();
    open(carcaseDoc(), ALL);
    act(() => { s().biscuitButts(ALL, { size: null, count: null }); });
    const past = s().past.length;
    await user.click(btn('Remove biscuits')!);
    expect(screen.getByText('Removed 16 biscuit slots.')).toBeTruthy();
    expect(s().past.length).toBe(past + 1);
    expect(btn('Remove biscuits')).toBeNull();
    const slots = () => worldParts(s().doc).reduce((n, b) => n + (b.biscuitSlots?.length ?? 0), 0);
    expect(slots()).toBe(0);
    act(() => { s().undo(); });
    expect(slots()).toBe(16);
    expect(btn('Remove biscuits')).not.toBeNull();
  });

  it('ONE selected biscuited part shows Remove, and clicking it calls removeBiscuits with that id', async () => {
    const user = userEvent.setup();
    open(carcaseDoc(), ALL);
    act(() => { s().biscuitButts(ALL, { size: null, count: null }); });
    act(() => { s().selectBoard('B'); });
    expect(btn('Biscuit the joints')).toBeNull();
    expect(btn('Biscuit again')).not.toBeNull();
    const fn = vi.fn(() => ({ slots: 4 }));
    act(() => useStore.setState({ removeBiscuits: fn }));
    await user.click(btn('Remove biscuits')!);
    expect(fn).toHaveBeenCalledWith(['B'], 'face');
  });

  it('one part of a biscuited carcase: the count is what Remove takes, and Remove says the same N', async () => {
    const user = userEvent.setup();
    open(carcaseDoc(), ALL);
    act(() => { s().biscuitButts(ALL, { size: null, count: null }); });
    act(() => { s().selectBoard('B'); });
    const own = (b: { biscuitSlots?: unknown[] }) => b.biscuitSlots?.length ?? 0;
    const bottom = own(worldParts(s().doc).find((b) => b.id === 'B')!);
    expect(bottom).toBeLessThan(16);
    expect(screen.getByText(biscuitSlotsCount(bottom * 2))).toBeTruthy();
    await user.click(btn('Remove biscuits')!);
    expect(screen.getByText(biscuitsRemovedNote(bottom * 2))).toBeTruthy();
  });

  it('two parts whose joint the finder no longer finds still show the Again / Remove row, not the main button', () => {
    open(carcaseDoc(), ALL);
    act(() => { s().biscuitButts(ALL, { size: null, count: null }); });
    act(() => { s().selectBoard('B'); s().toggleSelected('T'); });
    expect(btn('Biscuit the joints')).toBeNull();
    expect(btn('Biscuit again')).not.toBeNull();
    expect(btn('Remove biscuits')).not.toBeNull();
  });

  it('one selected part with no biscuit slots shows nothing of these panels', () => {
    open(carcaseDoc(), ['B']);
    expect(btn('Biscuit again')).toBeNull();
    expect(btn('Remove biscuits')).toBeNull();
    expect(btn('Biscuit the joints')).toBeNull();
  });
});

describe('Biscuit the miters: Again and Remove', () => {
  it('absent until a selected part holds a miter biscuit slot', async () => {
    const user = userEvent.setup();
    open(frameDoc(), FRAME);
    expect(btn('Biscuit again')).toBeNull();
    await user.click(btn('Biscuit the miters')!);
    expect(btn('Biscuit again')).not.toBeNull();
    expect(screen.getByText('8 biscuit slots')).toBeTruthy();
  });

  it('Again re-sizes the slots; Remove clears them', async () => {
    const user = userEvent.setup();
    open(frameDoc(), FRAME);
    act(() => { s().biscuitMiters(FRAME, { size: '0', count: null }); });
    await user.selectOptions(screen.getByLabelText('Size'), '#10');
    await user.click(btn('Biscuit again')!);
    expect(worldParts(s().doc).find((b) => b.id === 'L')!.miterSlots!.every((m) => m.biscuit === '10')).toBe(true);
    await user.click(btn('Remove biscuits')!);
    expect(screen.getByText('Removed 8 biscuit slots.')).toBeTruthy();
    expect(worldParts(s().doc).some((b) => b.miterSlots?.length)).toBe(false);
  });
});

describe('the words', () => {
  it('count and removal note: singular for one', () => {
    expect(biscuitSlotsCount(1)).toBe('1 biscuit slot');
    expect(biscuitSlotsCount(2)).toBe('2 biscuit slots');
    expect(biscuitsRemovedNote(1)).toBe('Removed 1 biscuit slot.');
    expect(biscuitsRemovedNote(3)).toBe('Removed 3 biscuit slots.');
  });
});
