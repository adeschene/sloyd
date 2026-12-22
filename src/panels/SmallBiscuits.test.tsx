import { vi } from 'vitest';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useStore } from '../store/store';
import { createBoard, createDocument, worldParts } from '../document/document';
import { biscuitSlotsOf } from '../document/biscuitSlots';
import { FRAME, frameParts } from '../document/splineFixtures';
import { storage } from '../storage';
import { BiscuitJoints } from './BiscuitJoints';
import { BiscuitMiters } from './BiscuitMiters';
import { useSmallBiscuits } from './SmallBiscuits';

const s = () => useStore.getState();
/** A 1 1/2" rail's end on a stile's edge: only an FF fits (face-frame biscuits spec §5.2). */
const pair = () => ({ ...createDocument('Frame'), boards: [
  createBoard({ id: 'S', name: 'Left stile', length: 30, width: 1.5, thickness: 0.75, posture: 'upright', position: [0, 0, 0] }),
  createBoard({ id: 'R', name: 'Top rail', length: 20, width: 1.5, thickness: 0.75, posture: 'on-edge', position: [1.5, 28.5, 0] }),
] });
const ticks = () => screen.queryAllByRole('checkbox') as HTMLInputElement[];
beforeEach(() => { localStorage.clear(); useSmallBiscuits.setState({ small: [] }); });
afterEach(() => { vi.restoreAllMocks(); });

describe('Auto may also use (fu 860)', () => {
  it('beside Size on Auto only', async () => {
    s().replaceDocument(pair());
    render(<BiscuitJoints ids={['S', 'R']} />);
    expect(screen.getByRole('group', { name: 'Auto may also use' })).toBeTruthy();
    expect(ticks().map((t) => [t.labels![0]!.textContent!.trim(), t.checked])).toEqual([['H9', false], ['FF', false]]);
    await userEvent.selectOptions(screen.getByLabelText('Size'), '#10');
    expect(ticks()).toEqual([]);
  });

  it('a tick is kept by the browser, not the project, and Auto then uses it', async () => {
    s().replaceDocument(pair());
    render(<BiscuitJoints ids={['S', 'R']} />);
    await userEvent.click(screen.getByRole('button', { name: 'Biscuit the joints' }));
    expect(screen.getByText(/an FF biscuit fits/)).toBeTruthy();
    const doc = s().doc;
    await userEvent.click(screen.getByLabelText('FF'));
    expect(s().doc).toBe(doc);
    expect(s().past).toHaveLength(0);
    expect(screen.queryByText(/an FF biscuit fits/)).toBeNull(); // the old note goes
    expect(await storage.getSmallBiscuits()).toEqual(['FF']);
    await userEvent.click(screen.getByRole('button', { name: 'Biscuit the joints' }));
    expect(biscuitSlotsOf(worldParts(s().doc).find((b) => b.id === 'R')!).map((x) => x.biscuit)).toEqual(['FF']);
    await userEvent.click(screen.getByLabelText('FF'));
    expect(await storage.getSmallBiscuits()).toEqual([]);
  });

  it('the miter section plans with it too', async () => {
    s().replaceDocument({ ...createDocument('Frame'), boards: frameParts().map((b) => ({ ...b, miterSlots: undefined })) });
    const real = { biscuitMiters: s().biscuitMiters, biscuitMitersAgain: s().biscuitMitersAgain };
    const fn = vi.fn(() => ({ corners: 4, perCorner: 1, size: 'FF' as const, rows: 1 as const }));
    act(() => useStore.setState({ biscuitMiters: fn }));
    render(<BiscuitMiters ids={FRAME} />);
    await userEvent.click(screen.getByLabelText('FF'));
    await userEvent.click(screen.getByRole('button', { name: 'Biscuit the miters' }));
    expect(fn).toHaveBeenCalledWith(FRAME, { size: null, count: null, rows: null, small: ['FF'] });
    act(() => useStore.setState(real));
  });

  it('what was ticked before is read back, by either section, and the two agree', async () => {
    await storage.setSmallBiscuits(['H9']);
    s().replaceDocument({ ...createDocument('Frame'), boards: [...frameParts().map((b) => ({ ...b, miterSlots: undefined })), ...pair().boards.map((b) => ({ ...b, position: [b.position[0] + 60, b.position[1], b.position[2]] as [number, number, number] }))] });
    render(<><BiscuitMiters ids={FRAME} /><BiscuitJoints ids={['S', 'R']} /></>);
    await waitFor(() => expect(ticks().map((t) => t.checked)).toEqual([true, false, true, false]));
    await userEvent.click(ticks()[1]!);
    expect(ticks().map((t) => t.checked)).toEqual([true, true, true, true]);
    expect(await storage.getSmallBiscuits()).toEqual(['H9', 'FF']);
  });

  it('a tick made while the stored ones are read stands; one that cannot be stored holds for the visit', async () => {
    let give = (_: ('H9' | 'FF')[]) => {};
    vi.spyOn(storage, 'getSmallBiscuits').mockImplementation(() => new Promise((r) => { give = r; }));
    vi.spyOn(storage, 'setSmallBiscuits').mockResolvedValue(false);
    s().replaceDocument(pair());
    const { unmount } = render(<BiscuitJoints ids={['S', 'R']} />);
    await userEvent.click(screen.getByLabelText('FF'));
    await act(async () => { give(['H9']); });
    expect(ticks().map((t) => t.checked)).toEqual([false, true]);
    unmount();
    render(<BiscuitJoints ids={['S', 'R']} />);
    await act(async () => { give([]); });
    expect(ticks().map((t) => t.checked)).toEqual([false, true]);
  });
});
