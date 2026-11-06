import { beforeEach, describe, expect, it } from 'vitest';
import { useStore } from './store';
import { createBoard, createDocument, worldParts } from '../document/document';
import { biscuitSpec } from '../document/biscuitModel';
import { biscuitSlotFaults } from '../document/biscuitSlotFaults';
import { biscuitSlotFaultSentence } from '../document/biscuitText';
import { withBiscuitSlots } from '../document/biscuitSlots';
import type { AngleCut, BiscuitSlot, Board, HoleRow, SloydDocument } from '../document/document';

/*
 * Butt biscuits Task 3 (spec §3.2, builder check Q3): the store's slot guard (`slotRefusal`) re-runs every FACE slot's decider,
 * gated on face slots being present, and refuses an edit that ADDS a face-slot fault with the face slot's words, before edit().
 */
const s = () => useStore.getState();
const setup = (doc: SloydDocument) => {
  useStore.setState({ doc, selectedIds: [], past: [], future: [], tool: 'select', grabbed: null, tapeAnchor: null, tapeHover: null, explode: 0, gesturing: false, gestureSnapshotTaken: false });
};
const SP = biscuitSpec('20');
/** A #20 face slot in a top's underside, 3" from the length min end, 5" from the width min side. */
const SLOT: BiscuitSlot = {
  id: 'f1', face: 'thickness', from: 'min', along: 'length', alongFrom: 'min', station: 3, long: SP.long,
  acrossFrom: 'min', inset: 5, short: SP.short, depth: SP.depth, biscuit: '20',
};
const top = (over: Partial<Board> = {}, slot: BiscuitSlot = SLOT): Board =>
  withBiscuitSlots(createBoard({ id: 'a', name: 'Top', length: 36, width: 11.25, thickness: 0.75, ...over }), [slot]);
/** A through bore centred on the slot (meets it). */
const BORE: Omit<HoleRow, 'id'> = {
  face: 'thickness', from: 'max', diameter: 0.25, depth: 'through', along: 'length', alongFrom: 'min', station: 3 + SP.long / 2,
  count: 1, pitch: 0, acrossFrom: 'min', inset: 5 + SP.short / 2,
};
/** A chamfer along the underside's width-min edge, `w` deep and `w` wide: it removes width + thickness < w. */
const chamferAt = (w: number): Omit<AngleCut, 'id'> => ({ kind: 'chamfer', face: 'thickness', from: 'min', along: 'width', alongFrom: 'min', points: [[0, w], [w, 0]] });

const refused = (run: () => string | null | undefined, sentence: string) => {
  const before = s().doc;
  const past = s().past.length;
  expect(run()).toBe(sentence);
  expect(s().doc).toBe(before);
  expect(s().past.length).toBe(past);
};

describe('slotRefusal judges face slots (butt biscuits spec §3.2)', () => {
  beforeEach(() => setup({ ...createDocument('T'), boards: [top()] }));

  it('the fixture slot is fault-free', () => {
    expect(biscuitSlotFaults(top(), SLOT)).toEqual([]);
  });

  it('addHoleRows: a bore into the face slot is refused with the face slot\'s words; one clear of it is not', () => {
    refused(() => s().addHoleRows('a', [BORE]), "This would run into Top's biscuit slot in the thickness min face — keep it clear or remove the slot first.");
    expect(s().addHoleRows('a', [{ ...BORE, inset: 8 }])).toBeNull();
    expect(s().past.length).toBe(1);
  });

  it('addAngleCuts: a chamfer whose removed wood takes the slot\'s mouth ADDS breaks-out and is refused', () => {
    // The chamfer's line from (width 0, depth 5.1) to (width 5.1, depth 0): at the mouth's near side (width 5) it removes 0.1".
    refused(() => s().addAngleCuts('a', [chamferAt(5.1)]), biscuitSlotFaultSentence('Top', 'breaks-out', SLOT));
    expect(s().addAngleCuts('a', [chamferAt(5.1)])).toContain('biscuit slot in the thickness min face break out');
  });

  it('addAngleCuts: a chamfer over a slot ALREADY breaking out adds nothing, so it is not refused; the fault is kept', () => {
    const edgeSlot: BiscuitSlot = { ...SLOT, station: 0 };
    setup({ ...createDocument('T'), boards: [top({}, edgeSlot)] });
    expect(biscuitSlotFaults(top({}, edgeSlot), edgeSlot)).toEqual(['breaks-out']);
    expect(s().addAngleCuts('a', [chamferAt(5.1)])).toBeNull();
    expect(s().past.length).toBe(1);
    const after = worldParts(s().doc).find((b) => b.id === 'a')!;
    expect(after.angleCuts).toHaveLength(1);
    expect(biscuitSlotFaults(after, edgeSlot)).toEqual(['breaks-out']);
  });

  it('a face-slot-free part takes the same chamfer and bore (G5: the guard is gated on face slots)', () => {
    setup({ ...createDocument('T'), boards: [createBoard({ id: 'a', name: 'Top', length: 36, width: 11.25, thickness: 0.75 })] });
    expect(s().addAngleCuts('a', [chamferAt(5.1)])).toBeNull();
    expect(s().addHoleRows('a', [BORE])).toBeNull();
  });
});

describe('Review Focus 4: a Link edit across a shape-mate\'s face slot', () => {
  it('a bore added on one linked part, across the slot both share, is refused with the biscuit slot\'s words; nothing is written', () => {
    setup({ ...createDocument('T'), boards: [top(), top({ id: 'b', name: 'Top 2', position: [0, 0, 20] })] });
    s().linkBoards(['a', 'b']);
    const doc = s().doc;
    expect(doc.shapes).toHaveLength(1);
    expect(doc.shapes[0]!.biscuitSlots).toEqual([SLOT]);
    expect(worldParts(doc).map((u) => u.biscuitSlots)).toEqual([[SLOT], [SLOT]]);
    refused(() => s().addHoleRows('b', [BORE]), "This would run into Top 2's biscuit slot in the thickness min face — keep it clear or remove the slot first.");
    expect(s().doc).toBe(doc);
  });
});
