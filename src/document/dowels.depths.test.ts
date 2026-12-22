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
import { IMPERIAL } from '../units/length';

// Fu 819: each dowel as deep as its own place allows. The hand figure, a 45° frame corner of 3/4" stock with 1/4" dowels: a dowel
// `u` along the miter from the long point is u/√2 in from the outer edge; the bit runs at 45° toward that edge, its bottom disc
// reaches 0.125/√2 along the edge's normal, and 1/8" of wood stays: depth = (u/√2 − 0.125/√2 − 0.125)·√2, down to a 1/16".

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

  it('a dowel that reaches neither its diameter nor the typed depth refuses, as one depth does', () => {
    const thin = [stile('L', 'Left', 0, -1, { width: 2.5, thickness: 0.4 }), rail('T', 'Top', true, { width: 2.5, thickness: 0.4 })];
    expect(layoutOf(thin, ['L', 'T'], EACH)).toBe(layoutOf(thin, ['L', 'T'], AUTO));
    // Four 1/2" dowels typed 1" deep on a 5" frame: L = 7.07, the first at 14/16: (0.6187 − 0.1768 − 0.125)·√2 = 0.448 < 1/2.
    const f = { count: 4, diameter: 0.5, depth: 1, each: true };
    expect(layoutOf(corner(5), ['L', 'T'], { ...f, depth: 0.4 })).not.toBeTypeOf('string');
    const l = layoutOf(corner(5), ['L', 'T'], f);
    // Too shallow evenly spaced, so the row is packed toward the inside corner, as one depth packs it.
    expect(ok(l).packed).toBe(true);
    expect(ok(l).depths.every((x) => x >= 0.5)).toBe(true);
    expect(dowelTooThin('a', 'b', 'c')).toContain('too thin');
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

  it('All the same takes the least, which fits every dowel; Each on one depth is fitted afresh', () => {
    const each = with3(EACH);
    const one = again(each, { ...AUTO, each: false });
    expect(depthsOf(one)[0]).toEqual(Array(3).fill(depthsOf(each)[0]![0]));
    expect(faults(one)).toEqual([]);
    expect(depthsOf(again(one, EACH))).toEqual(depthsOf(each));
  });
});

describe('dowelDone with a span', () => {
  it('prints the shortest and longest dowel', () => {
    expect(dowelDone(4, 3, 0.25, null, IMPERIAL, [0.75, 2])).toBe('Dowelled 4 corners, 3 dowels each, 1/4" × 3/4" to 2".');
    expect(dowelDone(4, 3, null, null, IMPERIAL, [0.75, 2])).toBe('Dowelled 4 corners, 3 dowels each, 3/4" to 2" long.');
  });
});
