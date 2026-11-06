import { beforeEach, describe, expect, it } from 'vitest';
import { useStore } from '../store/store';
import { createBoard, createDocument } from './document';
import type { BiscuitSlot, Board, SloydDocument } from './types';
import { biscuitSpec } from './biscuitModel';
import { faceSlotsAtEnd } from './biscuitSlots';
import { faceSlotsAtJointEnd } from './biscuitText';
import { dovetailsOf } from './dovetailModel';
import { fingerSets } from './boxJoints';
import { worldParts } from './tree';

/*
 * Butt biscuits Task 8 (spec §9, §12 C10; invs 61, 62): dovetails and box joints refuse a FACE slot only when the jointed end's
 * move would leave it behind — it lies on that end's face, or one of its numbers is measured from that end (`faceSlotsAtEnd`).
 * The end move (`resizeEnd`) rebases no face slot, so a slot set out from the moving end would travel with it; one set out from
 * the other end keeps its place in the world. A carcase side biscuited on its broad face, measured from the far end, can still be
 * dovetailed or box jointed at this end. Through the store: a refusal leaves the document the SAME object, no undo entry.
 *
 * The pair: a drawer back (on edge along X, 12" × 6" × 3/4", from X = 1/2) and the left side (1/2", along Z); the back's world-min
 * end (part `length` min) moves 1/2" out to the side's outside face.
 */
const s = () => useStore.getState();
const setup = (doc: SloydDocument) => {
  useStore.setState({ doc, selectedIds: [], openPath: null, hiddenIds: [], past: [], future: [], tool: 'select', grabbed: null, tapeAnchor: null, tapeHover: null, tapeAxis: null, explode: 0, gesturing: false, gestureSnapshotTaken: false });
};
const part = (id: string) => worldParts(s().doc).find((b) => b.id === id)!;

const SP = biscuitSpec('20');
const slot = (over: Partial<BiscuitSlot>): BiscuitSlot => ({
  id: 'bs', face: 'thickness', from: 'min', along: 'width', alongFrom: 'min', station: 2, long: SP.long,
  acrossFrom: 'max', inset: 3, short: SP.short, depth: SP.depth, biscuit: '20', ...over,
});
const back = (slots: BiscuitSlot[]): Board => createBoard({
  id: 'b', name: 'Back', posture: 'on-edge', rotation: 0, length: 12, width: 6, thickness: 0.75, position: [0.5, 0, 16.75], biscuitSlots: slots,
});
const side = (): Board => createBoard({ id: 'l', name: 'Side left', posture: 'on-edge', rotation: 90, length: 17.5, width: 6, thickness: 0.5, position: [0, 0, 0] });
const docOf = (slots: BiscuitSlot[]): SloydDocument => ({ ...createDocument('Drawer'), boards: [back(slots), side()] });

const dovetail = () => s().dovetailCorners(['b', 'l'], 8, null, false, 'through', null, null, 'ends');
const boxJoint = () => s().boxJointCorners(['b', 'l'], 0.5, false);
const JOINTS = [['dovetails', dovetail, (b: Board) => dovetailsOf(b).length] as const, ['box joints', boxJoint, (b: Board) => fingerSets(b).length] as const];

function expectRefused(run: () => string | null, sentence: string) {
  const before = s().doc;
  const json = JSON.stringify(before);
  expect(run()).toBe(sentence);
  expect(s().doc).toBe(before);
  expect(JSON.stringify(s().doc)).toBe(json);
  expect(s().past.length).toBe(0);
}

/** The slot's near side along the back's length, in world X: measured from the length `max` end (acrossFrom 'max'). */
const worldNearX = (b: Board, sl: BiscuitSlot) => b.position[0] + b.length - sl.inset - sl.short;

beforeEach(() => setup(docOf([])));

describe('faceSlotsAtEnd (spec §12 C10)', () => {
  const b = (ss: BiscuitSlot[]) => ({ biscuitSlots: ss });
  it('none, or a slot on the broad face set out wholly from the other end, is not at the end', () => {
    expect(faceSlotsAtEnd({}, 'min')).toBe(false);
    expect(faceSlotsAtEnd(b([slot({})]), 'min')).toBe(false);
    expect(faceSlotsAtEnd(b([slot({ along: 'length', alongFrom: 'max', acrossFrom: 'min' })]), 'min')).toBe(false);
    expect(faceSlotsAtEnd(b([slot({ face: 'length', from: 'max' })]), 'min')).toBe(false);
  });
  it('a slot on the end\'s face, or with `station` or `inset` measured from that end, is at it', () => {
    expect(faceSlotsAtEnd(b([slot({ face: 'length', from: 'min' })]), 'min')).toBe(true);
    expect(faceSlotsAtEnd(b([slot({ along: 'length', alongFrom: 'min', acrossFrom: 'min' })]), 'min')).toBe(true);
    expect(faceSlotsAtEnd(b([slot({ acrossFrom: 'min' })]), 'min')).toBe(true);
    // Only on the jointed dimension: an `inset` measured from the width min side is not at the length min end.
    expect(faceSlotsAtEnd(b([slot({ along: 'length', alongFrom: 'max', acrossFrom: 'min' })]), 'min')).toBe(false);
  });
  it('a corner on a WIDTH end (a dovetail `dim` may be `width`): read on that dimension', () => {
    expect(faceSlotsAtEnd(b([slot({ alongFrom: 'min' })]), 'min', 'width')).toBe(true);
    expect(faceSlotsAtEnd(b([slot({ alongFrom: 'max' })]), 'min', 'width')).toBe(false);
    expect(faceSlotsAtEnd(b([slot({ face: 'width', from: 'max', along: 'length' })]), 'max', 'width')).toBe(true);
  });
});

for (const [joint, run, count] of JOINTS) {
  describe(`${joint} on a face-slotted part (spec §12 C10)`, () => {
    it('the plain pair joints (the fixture)', () => {
      setup(docOf([]));
      expect(run()).toBeNull();
      expect(count(part('b'))).toBeGreaterThan(0);
    });

    it('a slot on the broad face set out from the FAR end: jointed at this end, the slot kept and in its world place', () => {
      const sl = slot({});
      setup(docOf([sl]));
      const was = worldNearX(part('b'), sl);
      expect(run()).toBeNull();
      const b = part('b');
      expect(count(b)).toBeGreaterThan(0);
      expect(b.length).toBe(12.5);
      expect(b.biscuitSlots).toEqual([sl]);
      expect(worldNearX(b, b.biscuitSlots![0]!)).toBeCloseTo(was, 12);
    });

    it('a slot running along the length from the far end, and one on the far end\'s face: jointed', () => {
      setup(docOf([slot({ id: 'x', along: 'length', alongFrom: 'max', station: 3, acrossFrom: 'min', inset: 2 }), slot({ id: 'y', face: 'length', from: 'max', along: 'width', acrossFrom: 'min', inset: 0.2 })]));
      expect(run()).toBeNull();
    });

    it('a slot on the jointed end\'s face refuses in biscuit words', () => {
      setup(docOf([slot({ face: 'length', from: 'min', along: 'width', acrossFrom: 'min', inset: 0.2 })]));
      expectRefused(run, faceSlotsAtJointEnd('Back', joint));
    });

    it('a slot running along the length measured from the jointed end refuses', () => {
      setup(docOf([slot({ along: 'length', alongFrom: 'min', station: 3, acrossFrom: 'min', inset: 2 })]));
      expectRefused(run, faceSlotsAtJointEnd('Back', joint));
    });

    it('a slot whose inset is measured from the jointed end refuses (it would travel with the end)', () => {
      setup(docOf([slot({ acrossFrom: 'min' })]));
      expectRefused(run, faceSlotsAtJointEnd('Back', joint));
    });
  });
}

describe('the words', () => {
  it('name the part and the joint', () => {
    expect(faceSlotsAtJointEnd('Back', 'dovetails')).toBe('Back has biscuit slots set out from the end where the dovetails go — remove them first.');
    expect(faceSlotsAtJointEnd('Back', 'box joints')).toBe('Back has biscuit slots set out from the end where the box joints go — remove them first.');
  });
});
