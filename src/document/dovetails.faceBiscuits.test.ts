import { beforeEach, describe, expect, it } from 'vitest';
import { useStore } from '../store/store';
import { createBoard, createDocument } from './document';
import type { BiscuitSlot, Board, SloydDocument } from './types';
import { biscuitSpec } from './biscuitModel';
import { faceSlotsAtEnd } from './biscuitSlots';
import { faceSlotCutByJoint, faceSlotsFromJointEnd, faceSlotsOnJointEnd } from './biscuitText';
import { endFacing } from './geometry';
import { sharedOf } from './links';
import type { Shape, ShapedBoard } from './types';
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
      expectRefused(run, faceSlotsOnJointEnd('Back', joint, 'length', 'min'));
    });

    it('a slot running along the length measured from the jointed end refuses', () => {
      setup(docOf([slot({ along: 'length', alongFrom: 'min', station: 3, acrossFrom: 'min', inset: 2 })]));
      expectRefused(run, faceSlotsFromJointEnd('Back', joint, 'length', 'min'));
    });

    it('a slot whose inset is measured from the jointed end refuses (it would travel with the end)', () => {
      setup(docOf([slot({ acrossFrom: 'min' })]));
      expectRefused(run, faceSlotsFromJointEnd('Back', joint, 'length', 'min'));
    });
  });
}

describe('the words (fix round 1: on the end apart from set out from it)', () => {
  it('name the part, the joint and the end', () => {
    expect(faceSlotsOnJointEnd('Back', 'dovetails', 'length', 'min')).toBe('Back has biscuit slots in its length min end, where the dovetails go — remove them first.');
    expect(faceSlotsFromJointEnd('Back', 'box joints', 'length', 'min')).toBe('Back has biscuit slots set out from its length min end, which the box joints move — remove them first.');
    expect(faceSlotsOnJointEnd('Front', 'dovetails', 'width', 'max')).toBe('Front has biscuit slots in its width max edge, where the dovetails go — remove them first.');
    expect(faceSlotCutByJoint('Side left', 'dovetails', { face: 'thickness', from: 'min' }))
      .toBe("The dovetails would cut into Side left's biscuit slot in the thickness min face — move or remove the slot first.");
  });
});

/*
 * Fix round 1, ruling 1: the planners confirm every face slot on the TRIAL parts (`addedBiscuitSlotFaults`, band types passed)
 * before edit(). The SIDE's end does not move (it already reaches the back's outside face), so a slot on its broad face set out
 * from its FAR end passes C10; one lying inside the joint zone (its last 3/4") is cut by pins or fingers and refuses.
 */
const TEN = biscuitSpec('10');
const sideSlot = (fromFar: number): BiscuitSlot => {
  const sd = side();
  const far = endFacing(sd, 2, -1);
  return { id: 'ss', face: 'thickness', from: 'min', along: 'width', alongFrom: 'min', station: 2, long: TEN.long,
    acrossFrom: far, inset: fromFar, short: TEN.short, depth: TEN.depth, biscuit: '10' };
};
const sideDoc = (sl: BiscuitSlot): SloydDocument => ({ ...createDocument('Drawer'), boards: [back([]), { ...side(), biscuitSlots: [sl] }] });

for (const [joint, run, count] of JOINTS) {
  describe(`${joint}: a face slot set out from the far end but inside the joint zone (fix round 1, ruling 1)`, () => {
    it('the side\'s jointed end is its world +Z end (the fixture)', () => {
      expect(endFacing(side(), 2, 1)).not.toBe(endFacing(side(), 2, -1));
    });
    it('inside the zone (its centre 0.4" from the jointed end): refused in biscuit words, nothing written', () => {
      const sl = sideSlot(17.5 - 0.4 - TEN.short / 2);
      setup(sideDoc(sl));
      expectRefused(run, faceSlotCutByJoint('Side left', joint, sl));
    });
    it('clear of the zone (2" from the jointed end): the joint is made and the slot kept', () => {
      const sl = sideSlot(17.5 - 2);
      setup(sideDoc(sl));
      expect(run()).toBeNull();
      expect(count(part('b'))).toBeGreaterThan(0);
      expect(part('l').biscuitSlots).toEqual([sl]);
    });
  });
}

/*
 * Fix round 1, finding 2: a LIPPED corner moves the front's top (J) face too (step 4b, `moveJ`), which rebases no face slot; the
 * end rule reads that J face. The front (on edge along X, 12" × 6" × 3/4", from X = 1/2) jointed at its min end only, its slots
 * set out along the length from its FREE max end.
 */
describe('a lipped front (dovetails, Ends and top): a face slot set out from the moving TOP edge refuses (step 4b)', () => {
  const front = (slots: BiscuitSlot[]): Board => createBoard({
    id: 'f', name: 'Front', posture: 'on-edge', rotation: 0, length: 12, width: 6, thickness: 0.75, position: [0.5, 0, 0], biscuitSlots: slots,
  });
  const fSlot = (acrossFrom: 'min' | 'max'): BiscuitSlot => ({ id: 'fs', face: 'thickness', from: 'min', along: 'length', alongFrom: 'max', station: 3,
    long: TEN.long, acrossFrom, inset: 1, short: TEN.short, depth: TEN.depth, biscuit: '10' });
  const lipped = () => s().dovetailCorners(['f', 'l'], 8, null, false, 'lipped', null, null, 'ends-top');
  const docF = (sl: BiscuitSlot[]): SloydDocument => ({ ...createDocument('Drawer'), boards: [front(sl), side()] });
  it('the fixture: the plain front lips at its top (a J move), its max end free', () => {
    setup(docF([]));
    const was = part('f').width;
    expect(lipped()).toBeNull();
    expect(part('f').width).toBeGreaterThan(was);
  });
  it('set out from the bottom edge (which stays): jointed, the slot kept', () => {
    setup(docF([fSlot('min')]));
    expect(lipped()).toBeNull();
    expect(part('f').biscuitSlots).toEqual([fSlot('min')]);
  });
  it('set out from the top edge (which moves): refused, naming the edge', () => {
    setup(docF([fSlot('max')]));
    expectRefused(lipped, faceSlotsFromJointEnd('Front', 'dovetails', 'width', 'max'));
  });
});

/*
 * Fix round 1, item 6: a MIRRORED Shape user dovetailed (the carcass of `dovetailPlan.test.ts`: two upright sides linked to one
 * Shape, Side right mirrored along its width, under a flat top; each side jointed at its top end). The world parts carry the
 * Shape's flags lowered through the mirror; a slot set out from the top refuses, one set out from the bottom does not.
 */
describe('a mirrored Shape user with a face slot (fix round 1, item 6)', () => {
  const H = 11;
  const sd = (id: string, name: string, x: number, rotation: 90 | 270) => createBoard({ id, name, posture: 'upright', rotation, length: 30, width: H, thickness: 0.75, position: [x, 0, 0] });
  const carcass = (acrossFrom: 'min' | 'max'): SloydDocument => {
    const l = { ...sd('l', 'Side left', 0, 90), biscuitSlots: [{ id: 'cs', face: 'thickness' as const, from: 'min' as const, along: 'width' as const, alongFrom: 'min' as const,
      station: 2, long: TEN.long, acrossFrom, inset: 10, short: TEN.short, depth: TEN.depth, biscuit: '10' as const }] };
    const r = sd('r', 'Side right', 24.75, 270); // Mirror's own pair: the mirrored user at the inverse turn
    const shape: Shape = { id: 's1', ...sharedOf(l) };
    const user = (b: Board, mirrored: boolean): ShapedBoard =>
      ({ id: b.id, name: b.name, position: b.position, rotation: b.rotation, shape: 's1', ...(mirrored ? { mirrored: true as const } : {}) });
    const top = createBoard({ id: 't', name: 'Top', posture: 'flat', rotation: 0, length: 24, width: H, thickness: 0.75, position: [0.75, 29.25, 0] });
    return { ...createDocument('Carcass'), boards: [user(r, true), user(l, false), top] as Board[], shapes: [shape] };
  };
  const dt = () => s().dovetailCorners(['r', 'l', 't'], 8, null, false, 'through', null, null, 'ends');
  it('the fixture: each side is jointed at its top, its length max end; the mirror leaves the length flags alone', () => {
    setup(carcass('min'));
    const r = part('r');
    expect(r.biscuitSlots![0]!.acrossFrom).toBe('min');
    expect(r.biscuitSlots![0]!.alongFrom).toBe('max'); // lowered through the mirror along the width
    expect(endFacing(r, 1, 1)).toBe('max');
  });
  it('set out from the bottom: both sides dovetailed, the mirrored user\'s world slot kept', () => {
    setup(carcass('min'));
    const was = part('r').biscuitSlots;
    expect(dt()).toBeNull();
    expect(dovetailsOf(part('r')).length).toBeGreaterThan(0);
    expect(part('r').biscuitSlots).toEqual(was);
  });
  it('set out from the top: refused, naming the mirrored user (first in order)', () => {
    setup(carcass('max'));
    expectRefused(dt, faceSlotsFromJointEnd('Side right', 'dovetails', 'length', 'max'));
  });
});
