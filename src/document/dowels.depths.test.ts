import { describe, expect, it } from 'vitest';
import { createDocument } from './document';
import type { Board, SloydDocument } from './types';
import { BOX, boxParts, FRAME, rail, stile } from './splineFixtures';
import { flatDocument, worldParts } from './tree';
import { dowelJoints } from './dowelJoints';
import { applyDowels, dowelCorners, dowelLayout, dowelPlan, type DowelFields, type DowelLayout } from './dowelledMiters';
import { dowelAgainPlan, dowelEndRows } from './dowelAgain';
import { entryWoodDepth, holeFaults } from './holeFaults';
import { dowelDone, dowelTooThin } from './dowelText';
import { chamferCut } from './angleCuts';
import { endFacing } from './geometry';
import { IMPERIAL, type Units } from '../units/length';

// Fu 819: each dowel as deep as its own place allows. The hand figure, a 45° frame corner of 3/4" stock with 1/4" dowels: a dowel
// `u` along the miter from the long point is u/√2 in from the outer edge; the bit runs at 45° toward that edge, its bottom disc
// reaches 0.125/√2 along the edge's normal, and 1/8" of wood stays: depth = (u/√2 − 0.125/√2 − 0.125)·√2, down to a 1/16".

const METRIC: Units = { display: 'metric-mm', precision: 16 };
const AUTO: DowelFields = { count: null, diameter: null, depth: null };
const EACH: DowelFields = { ...AUTO, each: true };
const ok = <T,>(p: T | string): T => { if (typeof p === 'string') throw new Error(p); return p; };
const docOf = (boards: Board[]): SloydDocument => ({ ...createDocument('Frame'), boards });
const corner = (w: number): Board[] => [stile('L', 'Left', 0, -1, { width: w }), rail('T', 'Top', true, { width: w })];
/** The whole frame, 12" × 12" outside, `w` wide. */
const wideFrame = (w = 3): Board[] => [stile('L', 'Left', 0, -1, { width: w }), stile('R', 'Right', 12 - w, 1, { width: w }), rail('T', 'Top', true, { width: w }), rail('B', 'Bottom', false, { width: w })];
const layoutOf = (boards: Board[], ids: string[], f: DowelFields): DowelLayout | string => {
  const flat = flatDocument(docOf(boards));
  return dowelLayout(flat, ok(dowelCorners(flat, ids))[0]!, f, IMPERIAL);
};
/** Every end's dowel depths in the wood, in row order. */
const depthsOf = (doc: SloydDocument) => worldParts(doc).flatMap((b) => (['min', 'max'] as const).map((e) =>
  dowelEndRows(b, e).map((r) => Math.round(entryWoodDepth(b, r)! * 1e6) / 1e6).sort((x, y) => x - y)));
const faults = (doc: SloydDocument) => worldParts(doc).flatMap((b) => b.holes.flatMap((r) => holeFaults(b, r)));
const values = (doc: SloydDocument) => worldParts(doc).map((b) => b.holes.map(({ id: _i, ...x }) => x));

describe('each dowel its own depth (fu 819)', () => {
  it('a 2 1/2" frame: the outer dowel 9/16", the inner to the 1" cap, both where one depth puts them', () => {
    const one = ok(layoutOf(corner(2.5), ['L', 'T'], AUTO));
    const l = ok(layoutOf(corner(2.5), ['L', 'T'], EACH));
    expect(one.depths).toEqual([9 / 16, 9 / 16]);
    // u = 14/16: 0.573; u = 42/16: 2.323.
    expect(l.depths).toEqual([9 / 16, 1]);
    expect(l.depth).toBe(9 / 16);
    expect(l.at).toEqual(one.at);
  });

  it('a typed depth is the most any dowel may have, and lifts the cap', () => {
    expect(ok(layoutOf(corner(2.5), ['L', 'T'], { ...EACH, depth: 0.75 })).depths).toEqual([9 / 16, 0.75]);
    expect(ok(layoutOf(corner(2.5), ['L', 'T'], { ...EACH, depth: 3 })).depths).toEqual([9 / 16, 37 / 16]);
    // Shallower than the diameter, as typed (C11).
    expect(ok(layoutOf(corner(2.5), ['L', 'T'], { ...EACH, depth: 3 / 16 })).depths).toEqual([3 / 16, 3 / 16]);
  });

  it('the room is judged in BOTH parts: an eased outer edge on either one shortens the dowel beside it', () => {
    // 0.3" off the outer edge at both faces: at mid-thickness the outer dowel's bound is 2·((0.6187 − 0.375 + 0.45)/√2 − 0.10825 −
    // 0.125) = 0.5145, so 1/2" where the plain corner gives 9/16".
    const eased = (b: Board, outer: 1 | -1, axis: 0 | 1): Board => ({ ...b, angleCuts: [...b.angleCuts, ...(['min', 'max'] as const).map((from) => ({ id: `e${from}`,
      ...chamferCut({ face: 'thickness', from, along: 'width', alongFrom: endFacing({ ...b, angleCuts: [] }, axis, outer) as 'min' | 'max', legFace: 0.3, legAlong: 0.3 }, b) }))] });
    const [L, T] = corner(2.5);
    expect(ok(layoutOf([eased(L!, -1, 0), T!], ['L', 'T'], EACH)).depths).toEqual([0.5, 1]);
    expect(ok(layoutOf([L!, eased(T!, 1, 1)], ['L', 'T'], EACH)).depths).toEqual([0.5, 1]);
  });

  it('a dowel that reaches neither its diameter nor the typed depth refuses, as one depth does', () => {
    // 1/2" stock, a mitered box, 1/4" dowels: 0.073" of room (dowels.layout.test.ts' hand figure).
    const thin = boxParts(0.5).filter((b) => b.id === 'f' || b.id === 'l');
    expect(layoutOf(thin, ['f', 'l'], EACH)).toBe(dowelTooThin('Front', 'Side left', '1/4"'));
    // 1/2" dowels in 3/4" stock have 0.198", so 3/16": under the diameter, but enough where that is what was typed.
    const box = boxParts(0.75).filter((b) => b.id === 'f' || b.id === 'l');
    expect(layoutOf(box, ['f', 'l'], { ...EACH, diameter: 0.5, depth: 0.25 })).toBe(dowelTooThin('Front', 'Side left', '1/2"'));
    expect(ok(layoutOf(box, ['f', 'l'], { ...EACH, diameter: 0.5, depth: 3 / 16 })).depths).toEqual([3 / 16, 3 / 16]);
    // Four 1/2" dowels typed 1" deep on a 5" frame: L = 7.07, the first at 14/16: (0.6187 − 0.1768 − 0.125)·√2 = 0.448 < 1/2.
    const f = { count: 4, diameter: 0.5, depth: 1, each: true };
    expect(layoutOf(corner(5), ['L', 'T'], { ...f, depth: 0.4 })).not.toBeTypeOf('string');
    const l = layoutOf(corner(5), ['L', 'T'], f);
    // Too shallow evenly spaced, so the row is packed toward the inside corner, as one depth packs it.
    expect(ok(l).packed).toBe(true);
    expect(ok(l).depths.every((x) => x >= 0.5)).toBe(true);
  });

  it('on a whole frame every corner is the joint, nothing is faulted, and all corners agree', () => {
    const doc = docOf(wideFrame());
    const plan = ok(dowelPlan(doc, FRAME, { ...EACH, count: 3 }));
    const after = applyDowels(doc, plan);
    expect(dowelJoints(flatDocument(after)).map((j) => j.pairs.length)).toEqual([3, 3, 3, 3]);
    expect(faults(after)).toEqual([]);
    const ends = depthsOf(after);
    expect(new Set(ends.map((e) => e.join())).size).toBe(1);
    expect(ends[0]![0]).toBeLessThan(ends[0]![2]!);
    expect(plan.depth).toBeNull();
    expect(plan.span).toEqual([ends[0]![0], ends[0]![2]]);
  });

  it('METRIC: a typed depth a hair off the outer dowel\'s own whole mm gives every dowel that depth, no span', () => {
    const doc = { ...docOf(wideFrame()), units: METRIC };
    const least = Math.round(ok(dowelPlan(doc, FRAME, { ...EACH, count: 2 })).span![0] * 25.4) / 25.4;
    for (const hair of [0, 1e-12, -1e-12]) {
      const plan = ok(dowelPlan(doc, FRAME, { ...EACH, count: 2, depth: least + hair }));
      expect(plan.span).toBeNull();
      expect(plan.depth).toBe(least + hair);
    }
  });

  it('a box, whose dowels all have the same room, comes out as one depth does', () => {
    const doc = docOf(boxParts(0.75));
    const [one, each] = [AUTO, EACH].map((f) => ok(dowelPlan(doc, BOX, f)));
    expect(values(applyDowels(doc, each!))).toEqual(values(applyDowels(doc, one!)));
    expect(each!.span).toBeNull();
    expect(each!.depth).toBe(one!.depth);
  });
});

describe('Dowel again keeps each corner\'s way (fu 819)', () => {
  const doc0 = docOf(wideFrame());
  const with3 = (f: DowelFields) => applyDowels(doc0, ok(dowelPlan(doc0, FRAME, { ...f, count: 3 })));
  const again = (doc: SloydDocument, f: DowelFields = AUTO) => applyDowels(doc, ok(dowelAgainPlan(doc, FRAME, f)));

  it('Auto: depths that differ stay as they are, a typed most included', () => {
    for (const depth of [null, 0.75]) {
      const doc = with3({ ...EACH, depth });
      expect(new Set(depthsOf(doc)[0]).size).toBeGreaterThan(1);
      expect(values(again(doc))).toEqual(values(doc));
    }
  });

  it('Each asked for again is fitted afresh: a corner held to 3/4" reaches the 1" cap', () => {
    const doc = with3({ ...EACH, depth: 0.75 });
    expect(Math.max(...depthsOf(doc)[0]!)).toBe(0.75);
    expect(depthsOf(again(doc, EACH))).toEqual(depthsOf(with3(EACH)));
    expect(Math.max(...depthsOf(again(doc, EACH))[0]!)).toBe(1);
  });

  it('METRIC: whole-mm depths, the cap and a typed most come back bitwise', () => {
    const mm = { ...doc0, units: METRIC };
    for (const depth of [null, 22 / 25.4]) {
      const doc = applyDowels(mm, ok(dowelPlan(mm, FRAME, { ...EACH, depth, count: 3 })));
      const ds = depthsOf(doc)[0]!.map((x) => x * 25.4);
      expect(ds[2]).toBeCloseTo(depth === null ? 25 : 22, 4);
      expect(ds[0]!).toBeLessThan(ds[2]! - 1);
      for (const x of ds) expect(x).toBeCloseTo(Math.round(x), 4);
      expect(values(again(doc))).toEqual(values(doc));
    }
  });

  it('All the same takes the least, which fits every dowel; Each on one depth is fitted afresh', () => {
    const each = with3(EACH);
    const one = again(each, { ...AUTO, each: false });
    expect(depthsOf(one)[0]).toEqual(Array(3).fill(depthsOf(each)[0]![0]));
    expect(faults(one)).toEqual([]);
    // Whichever dowel is listed first.
    const turned = { ...each, boards: (each.boards as Board[]).map((b) => ({ ...b, holes: [...b.holes].reverse() })) };
    expect(depthsOf(again(turned, { ...AUTO, each: false }))).toEqual(depthsOf(one));
    expect(depthsOf(again(one, EACH))).toEqual(depthsOf(each));
  });
});

describe('dowelDone with a span', () => {
  it('prints the shortest and longest dowel', () => {
    expect(dowelDone(4, 3, 0.25, null, IMPERIAL, [0.75, 2])).toBe('Dowelled 4 corners, 3 dowels each, 1/4" × 3/4" to 2".');
    expect(dowelDone(4, 3, null, null, IMPERIAL, [0.75, 2])).toBe('Dowelled 4 corners, 3 dowels each, 3/4" to 2" long.');
  });
});
