import { describe, expect, it } from 'vitest';
import { createBoard, createDocument } from './document';
import type { BiscuitSlot, Board, FlatDocument } from './types';
import { biscuitSpec, biscuitArcRadius } from './biscuitModel';
import { biscuitFrame } from './biscuitFixtures';
import { biscuitLens, lensVolume } from './miterSlots';
import { faceBiscuitLens } from './biscuitSlots';
import { splineFills } from './splines';
import { jointFills, weightByMaterial, weightOf } from './weight';
import { buildCutList } from './cutlist';

/*
 * Biscuit weight (fu 835, hardware weight spec §5): every FAULT-FREE biscuit slot, miter or face, paired or not, is a `material: null`
 * fill: its DRAWN lens's area × its kerf comes off its part (fu 794's path); the biscuit itself is hardware (`hardwareWeight`).
 */

const flatOf = (boards: Board[], material = 'oak'): FlatDocument => ({ ...createDocument('B'), boards: boards.map((b) => ({ ...b, material })) });
/** The exact circular segment a slot's chord cuts off its blade circle, × its kerf: what the drawn lens approaches from inside. */
const segmentVolume = (long: number, depth: number, kerf: number) => {
  const r = biscuitArcRadius(long, depth);
  const theta = 2 * Math.atan2(long / 2, r - depth);
  return (r * r / 2) * (theta - Math.sin(theta)) * kerf;
};

describe('lensVolume (fu 835)', () => {
  it('the near polygon\'s area (closed by its chord) × the width, in any plane', () => {
    const rect = { near: [[0, 0, 0], [0, 0, 1], [2, 0, 1], [2, 0, 0]] as [number, number, number][], far: [], mouth: [] as never };
    expect(lensVolume(rect as never, 0.25)).toBeCloseTo(0.5, 12);
    const tilted = { ...rect, near: [[0, 0, 0], [1, 1, 0], [2, 0, 0]] as [number, number, number][] };
    expect(lensVolume(tilted as never, 2)).toBeCloseTo(2, 12);
  });
  // The drawn lens is INSCRIBED (its arc points on the circle, chords between): under the segment by its N chords' slivers, about
  // 1.1% at BISCUIT_ARC_STEP (measured 0.989 to 0.992 over the five sizes); the judged lens is circumscribed, over it.
  it.each(['0', '10', '20', 'H9', 'FF'] as const)('#%s: the drawn lens is the circular segment from INSIDE, within 1.5%%', (z) => {
    const sp = biscuitSpec(z);
    const b = biscuitFrame(z === 'H9' || z === 'FF' ? '0' : z)[0]!;
    const s = { ...b.miterSlots![0]!, long: sp.long, short: sp.short, depth: sp.depth, biscuit: z };
    const v = lensVolume(biscuitLens(b, s, 'drawn')!, sp.short);
    const exact = segmentVolume(sp.long, sp.depth, sp.short);
    expect(v).toBeLessThanOrEqual(exact + 1e-12);
    expect(v / exact).toBeGreaterThan(0.985);
    // The judged lens is circumscribed: never smaller (it is not what is cut away, and is never read here).
    expect(lensVolume(biscuitLens(b, s, 'judged')!, sp.short)).toBeGreaterThanOrEqual(exact - 1e-12);
  });
});

const T = 0.75;
const SP = biscuitSpec('20');
const inset = (T - SP.short) / 2;
const endSlot = (id: string): BiscuitSlot => ({ id, face: 'length', from: 'max', along: 'width', alongFrom: 'min', station: 2, long: SP.long,
  acrossFrom: 'min', inset, short: SP.short, depth: SP.depth, biscuit: '20' });
const underSlot = (id: string, acrossFrom: 'min' | 'max'): BiscuitSlot => ({ id, face: 'thickness', from: 'min', along: 'width', alongFrom: 'max',
  station: 2, long: SP.long, acrossFrom, inset, short: SP.short, depth: SP.depth, biscuit: '20' });
const side = (id: string, x: number) =>
  createBoard({ id, name: id, length: 30, width: 11.25, thickness: T, posture: 'upright', rotation: 90, position: [x, 0, 0], biscuitSlots: [endSlot('e')] });
/** Two sides under a top: two #20 FACE pairs (hardware.faceBiscuits.test.ts' carcase). */
const carcase = (): Board[] => [side('L', 0), side('R', 36 - T),
  createBoard({ id: 'T', name: 'Top', length: 36, width: 11.25, thickness: T, position: [0, 30, 0], biscuitSlots: [underSlot('ul', 'min'), underSlot('ur', 'max')] })];
const POUNDS_PER_CUBIC_INCH_OAK = 44 / 1728;

describe('biscuit slots are `material: null` fills (fu 835)', () => {
  it('the #10 frame: every end slot, its DRAWN lens × its kerf, off its own part', () => {
    const flat = flatOf(biscuitFrame('10'));
    const fills = splineFills(flat);
    for (const b of flat.boards) {
      expect(fills.get(b.id)).toEqual(b.miterSlots!.map((s) => ({ volume: lensVolume(biscuitLens(b, s, 'drawn')!, s.short), material: null })));
    }
  });
  it('the face carcase: each face slot, its drawn lens × its kerf', () => {
    const flat = flatOf(carcase());
    const fills = jointFills(flat);
    for (const b of flat.boards) {
      expect(fills.get(b.id)).toEqual(b.biscuitSlots!.map((s) => ({ volume: lensVolume(faceBiscuitLens(b, s, 'drawn'), s.short), material: null })));
    }
  });
  it('paired or not: one unpaired part still loses its slots\' wood', () => {
    const one = flatOf(biscuitFrame('10').slice(0, 1));
    expect(jointFills(one).get(one.boards[0]!.id)).toHaveLength(2);
  });
  it('a FAULTED biscuit slot adds nothing (kept at the part\'s weight, as an empty spline slot)', () => {
    const [b] = biscuitFrame('10');
    const faulted = { ...b!, miterSlots: b!.miterSlots!.map((s, i) => (i === 0 ? { ...s, depth: 5 } : s)) };
    expect(jointFills(flatOf([faulted])).get(faulted.id)).toHaveLength(1);
    const face = carcase()[0]!;
    const deep = { ...face, biscuitSlots: face.biscuitSlots!.map((s) => ({ ...s, depth: 40 })) };
    expect(jointFills(flatOf([deep])).get(deep.id)).toBeUndefined();
  });
  it('weightOf drops by exactly the slots\' wood at the part\'s density; by material and the cut list\'s groups still sum to it', () => {
    for (const boards of [biscuitFrame('20'), carcase()]) {
      const flat = flatOf(boards);
      const removed = [...jointFills(flat).values()].flat().reduce((s, f) => s + f.volume, 0);
      // The frame's miters cut wood too: compare against the same document with its slots taken away.
      const bare = flatOf(boards.map((b) => { const { miterSlots: _m, biscuitSlots: _f, ...rest } = b; return rest as Board; }));
      expect(weightOf(bare).pounds - weightOf(flat).pounds).toBeCloseTo(removed * POUNDS_PER_CUBIC_INCH_OAK, 12);
      expect(removed).toBeGreaterThan(0);
      const byMaterial = [...weightByMaterial(flat).values()].reduce<number>((s, w) => s + (w ?? 0), 0);
      expect(byMaterial).toBeCloseTo(weightOf(flat).pounds, 12);
      const list = buildCutList(flat);
      expect(list.pounds).toBeCloseTo(weightOf(flat).pounds, 12);
    }
  });
});
