import { beforeEach, describe, expect, it } from 'vitest';
import { useStore } from './store';
import { createDocument } from '../document/document';
import type { Board, SloydDocument } from '../document/document';
import { rail, stile } from '../document/splineFixtures';
import type { BiscuitFields } from '../document/biscuits';
import { BISCUIT_COUNT, biscuitAlready, biscuitTooSmall } from '../document/biscuitText';

/**
 * Biscuits Task 7: the store action (spec §8.3, ruling R4: `keyMiters`' signature and return). `biscuitPlan` decides every refusal
 * before `edit()` (the document object unchanged, nothing pushed); the slots and a created hardware type are ONE `edit` (one undo
 * entry); exploded is a silent no-op (SM-R8).
 */
const s = () => useStore.getState();
const setup = (doc: SloydDocument) => {
  useStore.setState({ doc, selectedIds: [], openPath: null, hiddenIds: [], past: [], future: [], tool: 'select', grabbed: null, tapeAnchor: null, tapeHover: null, tapeAxis: null, explode: 0, gesturing: false, gestureSnapshotTaken: false });
};
const docOf = (boards: Board[], over: Partial<SloydDocument> = {}): SloydDocument => ({ ...createDocument('Frame'), boards, ...over });
const frame = (w: number) => [stile('L', 'Left', 0, -1, { width: w }), stile('R', 'Right', 12 - w, 1, { width: w }), rail('T', 'Top', true, { width: w }), rail('B', 'Bottom', false, { width: w })];
const FR = ['L', 'R', 'T', 'B'];
const AUTO: BiscuitFields = { size: null, count: null };
const stored = () => s().doc.boards as Board[];

function refuses(ids: string[], f: BiscuitFields, sentence: string | null) {
  const before = s().doc;
  const past = s().past.length;
  expect(s().biscuitMiters(ids, f)).toBe(sentence);
  expect(s().doc).toBe(before);
  expect(s().past.length).toBe(past);
}

beforeEach(() => setup(docOf(frame(2))));

describe('biscuitMiters (spec §8.3)', () => {
  it('ONE undo entry removes the slots and the created type together; redo restores both', () => {
    const before = s().doc;
    expect(s().biscuitMiters(FR, AUTO)).toEqual({ corners: 4, perCorner: 1 });
    expect(s().past.length).toBe(1);
    expect(stored().every((b) => b.miterSlots!.length === 2 && b.miterSlots!.every((x) => x.biscuit === '10'))).toBe(true);
    expect(s().doc.hardwareTypes.map((t) => [t.name, t.biscuit])).toEqual([['#10 biscuits', '10']]);
    s().undo();
    expect(s().doc).toEqual(before);
    expect(stored().some((b) => 'miterSlots' in b)).toBe(false);
    expect(s().doc.hardwareTypes).toEqual([]);
    s().redo();
    expect(stored().every((b) => b.miterSlots!.length === 2)).toBe(true);
    expect(s().doc.hardwareTypes).toHaveLength(1);
  });

  it('a second run on other corners reuses the type: still one type', () => {
    expect(s().biscuitMiters(['L', 'T'], AUTO)).toEqual({ corners: 1, perCorner: 1 });
    expect(s().biscuitMiters(['R', 'B'], AUTO)).toEqual({ corners: 1, perCorner: 1 });
    expect(s().doc.hardwareTypes).toHaveLength(1);
    expect(s().past.length).toBe(2);
  });

  it('exploded: a silent no-op (null, nothing written)', () => {
    useStore.setState({ explode: 0.5 });
    refuses(FR, AUTO, null);
  });

  it('a stale id: null, nothing written', () => refuses([...FR, 'nope'], AUTO, null));

  it('every refusal leaves the document object identical and pushes nothing', () => {
    refuses(FR, { size: null, count: 0 }, BISCUIT_COUNT);
    refuses(FR, { size: '20', count: null }, biscuitTooSmall('Left', 'Top', '20'));
    expect(s().biscuitMiters(['L', 'T'], AUTO)).toEqual({ corners: 1, perCorner: 1 });
    refuses(FR, AUTO, biscuitAlready('Left', 'max'));
  });
});
