import { beforeEach, describe, expect, it } from 'vitest';
import { createDocument } from './document';
import type { BiscuitSlot, Board, SloydDocument } from './types';
import { rail, stile } from './splineFixtures';
import { dowelPlan, type DowelFields } from './dowelledMiters';
import { biscuitSlotFaults } from './biscuitSlotFaults';
import { biscuitSpec } from './biscuitModel';
import { faceSlotCutByJoint } from './biscuitText';
import { worldParts } from './tree';
import { useStore } from '../store/store';
import { splinePlan } from './splines';
import { keyPlan } from './keyedMiters';
import { biscuitPlan } from './biscuits';

/*
 * Fu 858: Dowel the miters judged its planned bores by `holeFaults` only, which sees no face biscuit slot, and the store's action
 * has no slot backstop, so a bore could be planned straight through an existing face slot. The planner now confirms every face
 * slot on its TRIAL parts (`faceSlotJointRefusal`, the corner planners' check, BB-R24) before edit(), in the planner's words.
 *
 * The frame: 2 1/2"-wide 3/4" members mitered at 45° (splineFixtures'), Auto dowels (two 1/4" bores per miter, square to it). The
 * slot: a #0 on Top's thickness-min face, its chord along the length, set out 1 1/2" from the length min end and 1 1/8" across:
 * clean on the plain frame (found by a sweep), and in the far bore's path at the length min miter.
 */
const W = 2.5;
const frame = (): Board[] => [
  stile('L', 'Left', 0, -1, { width: W }), stile('R', 'Right', 12 - W, 1, { width: W }), rail('T', 'Top', true, { width: W }), rail('B', 'Bottom', false, { width: W }),
];
const SP = biscuitSpec('0');
const slot = (over: Partial<BiscuitSlot> = {}): BiscuitSlot => ({
  id: 'fs', face: 'thickness', from: 'min', along: 'length', alongFrom: 'min', station: 1.5, long: SP.long,
  acrossFrom: 'min', inset: 1.125, short: SP.short, depth: SP.depth, biscuit: '0', ...over,
});
const docWith = (sl: BiscuitSlot | null): SloydDocument =>
  ({ ...createDocument('Frame'), boards: frame().map((b) => (b.id === 'T' && sl ? { ...b, biscuitSlots: [sl] } : b)) });
const AUTO: DowelFields = { count: null, diameter: null, depth: null };
const IDS = ['L', 'R', 'T', 'B'];

describe('Dowel the miters judges existing face slots (fu 858)', () => {
  it('the fixture: the slot is clean on the plain frame, and the plain frame dowels', () => {
    const top = docWith(slot()).boards.find((b) => b.id === 'T') as Board;
    expect(biscuitSlotFaults(top, slot())).toEqual([]);
    expect(typeof dowelPlan(docWith(null), IDS, AUTO)).toBe('object');
  });

  it('a planned bore that meets the slot refuses, in the planner\'s words', () => {
    expect(dowelPlan(docWith(slot()), IDS, AUTO)).toBe(faceSlotCutByJoint('Top', 'dowel bores', slot()));
  });

  it('the words (the user, 2026-11-10: "dowel bores")', () => {
    expect(faceSlotCutByJoint('Top', 'dowel bores', slot()))
      .toBe("The dowel bores would cut into Top's biscuit slot in the thickness min face — move or remove the slot first.");
  });

  it('a slot clear of every bore (3" further along) is planned round, and kept', () => {
    const sl = slot({ station: 4.5 });
    const p = dowelPlan(docWith(sl), IDS, AUTO);
    if (typeof p === 'string') throw new Error(p);
    expect(p.parts.get('T')!.biscuitSlots).toEqual([sl]);
  });
});

describe('through the store: nothing written, no undo entry (fu 858)', () => {
  const s = () => useStore.getState();
  beforeEach(() => {
    useStore.setState({ doc: docWith(slot()), selectedIds: [], openPath: null, hiddenIds: [], past: [], future: [], tool: 'select', grabbed: null, tapeAnchor: null, tapeHover: null, tapeAxis: null, explode: 0, gesturing: false, gestureSnapshotTaken: false });
  });
  it('refused with the sentence; the document the SAME object', () => {
    const before = s().doc;
    expect(s().dowelMiters(IDS, AUTO)).toBe(faceSlotCutByJoint('Top', 'dowel bores', slot()));
    expect(s().doc).toBe(before);
    expect(s().past.length).toBe(0);
    expect(worldParts(s().doc).find((b) => b.id === 'T')!.holes).toEqual([]);
  });
});

/*
 * Fu 858's second half: Spline, Key and Biscuit the miters already see face slots, through their deciders' shared `slotMeets` (inv
 * 70: miter slots, kerfs and face slots see each other both ways). Pinned here so a refactor cannot lose it: a face slot by the
 * length min miter that the planned slot or kerf would run into refuses in the planner's own `meets` words, never a throw from
 * the recogniser assertion and never a silent write. The slots were found by a sweep (clean on the plain frame).
 */
describe('the other miter planners already refuse a face slot in the way (fu 858)', () => {
  const S10 = biscuitSpec('10');
  const at = (face: 'width' | 'thickness', from: 'min' | 'max', station: number, inset: number): BiscuitSlot => ({
    id: 'fs', face, from, along: 'length', alongFrom: 'min', station, long: S10.long, acrossFrom: 'max', inset, short: S10.short, depth: S10.depth, biscuit: '10',
  });
  const MEETS = /^The (spline slot|through slot|key kerf|biscuit slot) in the miter at Top's length min end would run into another cut, hole or joint/;
  const cases: [string, BiscuitSlot, (d: SloydDocument) => unknown][] = [
    ['Spline the miters', at('width', 'max', 0.4375, 0.4375), (d) => splinePlan(d, IDS, { count: 1, kerf: null, depth: null, stops: [null, null], through: false, material: null })],
    ['Spline the miters, through', at('width', 'max', 0.5, 0.4375), (d) => splinePlan(d, IDS, { count: 1, kerf: null, depth: null, stops: [null, null], through: true, material: null })],
    ['Key the miters', at('width', 'max', 1, 0.4375), (d) => keyPlan(d, IDS, { count: null, kerf: null, depth: null, material: null })],
    ['Biscuit the miters', at('thickness', 'max', 1.3125, 1.125), (d) => biscuitPlan(d, IDS, { size: null, count: null })],
  ];
  for (const [name, sl, plan] of cases) {
    it(`${name}: clean before, refused in its own words, and the plain frame plans`, () => {
      const top = docWith(sl).boards.find((b) => b.id === 'T') as Board;
      expect(biscuitSlotFaults(top, sl)).toEqual([]);
      expect(typeof plan(docWith(null))).toBe('object');
      const r = plan(docWith(sl));
      expect(typeof r).toBe('string');
      expect(r as string).toMatch(MEETS);
    });
  }
});
