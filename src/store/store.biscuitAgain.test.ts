import { beforeEach, describe, expect, it } from 'vitest';
import { useStore } from './store';
import { createBoard, createDocument } from '../document/document';
import type { Board, SloydDocument } from '../document/document';
import type { BiscuitFields } from '../document/biscuits';
import { BISCUIT_AGAIN_NOTHING, BISCUIT_REMOVE_NOTHING } from '../document/biscuitText';
import { FRAME } from '../document/splineFixtures';
import { biscuitFrame } from '../document/biscuitFixtures';

/*
 * Biscuit again Task 4 (spec §4–§6): the store actions `biscuitMitersAgain`, `biscuitButtsAgain`, `removeBiscuits`. Each decides in
 * its planner before `edit()`; ONE undo entry; a refusal leaves the document the SAME object and pushes nothing; exploded and
 * gesturing are silent no-ops (inv 47).
 */
const s = () => useStore.getState();
const setup = (doc: SloydDocument) => {
  useStore.setState({ doc, selectedIds: [], openPath: null, hiddenIds: [], past: [], future: [], tool: 'select', grabbed: null, tapeAnchor: null, tapeHover: null, tapeAxis: null, explode: 0, gesturing: false, gestureSnapshotTaken: false });
};
const T = 0.75;
const docOf = (boards: Board[]): SloydDocument => ({ ...createDocument('Carcase'), boards });
const side = (id: string, name: string, x: number) =>
  createBoard({ id, name, length: 30, width: 11.25, thickness: T, posture: 'upright', rotation: 90, position: [x, T, 0] });
const flatP = (id: string, name: string, y: number) => createBoard({ id, name, length: 36, width: 11.25, thickness: T, position: [0, y, 0] });
const carcase = () => [flatP('B', 'Bottom', 0), side('L', 'Left', 0), side('R', 'Right', 36 - T), flatP('T', 'Top', 30 + T)];
const ALL = ['B', 'L', 'R', 'T'];
const AUTO: BiscuitFields = { size: null, count: null };
const stored = () => s().doc.boards as Board[];
const frameDoc = (): SloydDocument => ({ ...createDocument('Frame'), boards: biscuitFrame().map(({ miterSlots: _m, ...b }) => b) });

function refuses(call: () => unknown, sentence: string | null) {
  const before = s().doc;
  const past = s().past.length;
  expect(call()).toBe(sentence);
  expect(s().doc).toBe(before);
  expect(s().past.length).toBe(past);
}

describe('biscuitButtsAgain / removeBiscuits (face slots)', () => {
  beforeEach(() => setup(docOf(carcase())));

  it('Again at a typed size: one undo entry, undo restores exactly', () => {
    s().biscuitButts(ALL, AUTO);
    const before = s().doc;
    const past = s().past.length;
    const r = s().biscuitButtsAgain(ALL, { size: '10', count: null });
    expect(r).toMatchObject({ joints: 4, skipped: 0 });
    expect(s().past.length).toBe(past + 1);
    expect(stored().every((b) => b.biscuitSlots!.every((x) => x.biscuit === '10'))).toBe(true);
    s().undo();
    expect(s().doc).toEqual(before);
  });

  it('Again with nothing biscuited refuses with the sentence, same document', () => {
    refuses(() => s().biscuitButtsAgain(ALL, AUTO), BISCUIT_AGAIN_NOTHING);
  });

  it('Remove: takes every slot of the kind, keeps the type, one undo entry, undo restores', () => {
    s().biscuitButts(ALL, AUTO);
    const before = s().doc;
    const past = s().past.length;
    expect(s().removeBiscuits(ALL, 'face')).toEqual({ slots: 16 });
    expect(s().past.length).toBe(past + 1);
    expect(stored().some((b) => 'biscuitSlots' in b)).toBe(false);
    expect(s().doc.hardwareTypes).toHaveLength(1);
    s().undo();
    expect(s().doc).toEqual(before);
  });

  it('Remove with nothing to remove refuses, same document', () => {
    refuses(() => s().removeBiscuits(ALL, 'face'), BISCUIT_REMOVE_NOTHING);
  });

  it('exploded, gesturing and a stale id: null, same document', () => {
    s().biscuitButts(ALL, AUTO);
    useStore.setState({ explode: 0.5 });
    refuses(() => s().biscuitButtsAgain(ALL, AUTO), null);
    refuses(() => s().removeBiscuits(ALL, 'face'), null);
    useStore.setState({ explode: 0, gesturing: true });
    refuses(() => s().biscuitButtsAgain(ALL, AUTO), null);
    refuses(() => s().removeBiscuits(ALL, 'face'), null);
    useStore.setState({ gesturing: false });
    refuses(() => s().removeBiscuits([...ALL, 'nope'], 'face'), null);
    refuses(() => s().biscuitButtsAgain([...ALL, 'nope'], AUTO), null);
  });
});

describe('biscuitMitersAgain / removeBiscuits (miter slots)', () => {
  beforeEach(() => setup(frameDoc()));

  it('Again: one undo entry, undo restores exactly', () => {
    expect(s().biscuitMiters(FRAME, { size: '0', count: null })).not.toBeNull();
    const before = s().doc;
    const past = s().past.length;
    const r = s().biscuitMitersAgain(FRAME, { size: '10', count: null });
    expect(r).toMatchObject({ corners: 4 });
    expect(s().past.length).toBe(past + 1);
    expect(stored().every((b) => b.miterSlots!.every((x) => x.biscuit === '10'))).toBe(true);
    s().undo();
    expect(s().doc).toEqual(before);
  });

  it('Again with nothing biscuited refuses', () => {
    refuses(() => s().biscuitMitersAgain(FRAME, AUTO), BISCUIT_AGAIN_NOTHING);
  });

  it('Remove: all slots gone, type kept, undo restores', () => {
    s().biscuitMiters(FRAME, { size: '0', count: null });
    const before = s().doc;
    const r = s().removeBiscuits(FRAME, 'miter');
    expect(r).toEqual({ slots: 8 });
    expect(stored().some((b) => 'miterSlots' in b)).toBe(false);
    expect(s().doc.hardwareTypes).toHaveLength(1);
    s().undo();
    expect(s().doc).toEqual(before);
  });

  it('Remove with a miter kind leaves the face kind to refuse', () => {
    refuses(() => s().removeBiscuits(FRAME, 'face'), BISCUIT_REMOVE_NOTHING);
  });

  it('exploded and gesturing: null, same document', () => {
    s().biscuitMiters(FRAME, { size: '0', count: null });
    useStore.setState({ explode: 0.5 });
    refuses(() => s().biscuitMitersAgain(FRAME, AUTO), null);
    refuses(() => s().removeBiscuits(FRAME, 'miter'), null);
    useStore.setState({ explode: 0, gesturing: true });
    refuses(() => s().biscuitMitersAgain(FRAME, AUTO), null);
  });
});
