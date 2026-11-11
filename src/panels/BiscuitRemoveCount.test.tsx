import { vi } from 'vitest';
import { act, render } from '@testing-library/react';
import { useStore } from '../store/store';
import { createBoard, createDocument, worldParts } from '../document/document';
import type { Board, SloydDocument } from '../document/document';
import { biscuitFrame } from '../document/biscuitFixtures';
import { applyButtBiscuits, buttBiscuitPlan, removableBiscuitCount, removeBiscuitsPlan } from '../document/biscuits';
import { Properties } from './Properties';

vi.mock('../document/biscuits', async (orig) => {
  const m = await orig<typeof import('../document/biscuits')>();
  return { ...m, removeBiscuitsPlan: vi.fn(m.removeBiscuitsPlan), removableBiscuitCount: vi.fn(m.removableBiscuitCount) };
});

/*
 * Doubled biscuits final review, item 1: the panels mount for ONE selected part (Properties), and a gizmo drag commits
 * `updateBoard` every frame, so the number beside Again / Remove must not build the Remove plan (`withoutSlots`, `writePlanned`)
 * per frame. It reads the count-only `removableBiscuitCount`, and not even that while the part holds no slot of the kind.
 */
const s = () => useStore.getState();
const open = (doc: SloydDocument, id: string) => {
  act(() => { s().replaceDocument(doc); s().selectBoard(id); });
  render(<Properties />);
};
/** Three drag frames: three `updateBoard` commits moving the part 1/16" each. */
const drag = (id: string) => {
  for (let k = 1; k <= 3; k += 1) act(() => {
    const b = worldParts(s().doc).find((x) => x.id === id)!;
    s().updateBoard(id, { position: [b.position[0] + 1 / 16, b.position[1], b.position[2]] });
  });
};
const calls = () => ({ plan: vi.mocked(removeBiscuitsPlan).mock.calls.length, count: vi.mocked(removableBiscuitCount).mock.calls.length });
beforeEach(() => { vi.mocked(removeBiscuitsPlan).mockClear(); vi.mocked(removableBiscuitCount).mockClear(); });

describe('the Again / Remove count off the drag path', () => {
  it('a part holding no biscuit slot: neither the plan nor the count runs, before or during a drag', () => {
    const doc: SloydDocument = { ...createDocument('Plain'), boards: [createBoard({ id: 'p', name: 'Plain', length: 20, width: 4, thickness: 0.75 })] };
    open(doc, 'p');
    drag('p');
    expect(calls()).toEqual({ plan: 0, count: 0 });
  });

  it('one mitered part holding biscuit slots: the count runs per frame, the Remove plan never does', () => {
    const doc: SloydDocument = { ...createDocument('Frame'), boards: biscuitFrame('10') };
    open(doc, 'L');
    drag('L');
    const c = calls();
    expect(c.plan).toBe(0);
    expect(c.count).toBeGreaterThan(0);
  });

  it('one part of a biscuited butt joint: the count runs per frame, the Remove plan never does', () => {
    const board = (id: string, z: number): Board => createBoard({ id, name: `Board ${id}`, length: 36, width: 6, thickness: 0.75, position: [0, 0, z] });
    const doc0: SloydDocument = { ...createDocument('Glue-up'), boards: [board('1', 0), board('2', 6)] };
    const p = buttBiscuitPlan(doc0, ['1', '2'], { size: null, count: null });
    if (typeof p === 'string') throw new Error(p);
    open(applyButtBiscuits(doc0, p), '1');
    drag('1');
    const c = calls();
    expect(c.plan).toBe(0);
    expect(c.count).toBeGreaterThan(0);
  });
});
