import { describe, expect, it } from 'vitest';
import { createBoard, createDocument } from './document';
import type { Mortise, SloydDocument } from './types';
import { applyLooseTenons, looseTenonPlan, type LooseFields } from './looseTenonPlan';
import { looseTenonJoints } from './looseTenons';
import { mortiseFaults, mortisesOf } from './mortises';
import { flatDocument, worldParts } from './tree';
import { looseMeetsDomino, dominoWouldMeet } from './looseTenonText';
import { looseAgainPlan } from './looseAgain';
import { IMPERIAL, type Units } from '../units/length';
import { mm } from './holes';

/*
 * Head-on loose-tenon mortises (fu 907, spec `2026-12-01-sloyd-head-on-mortises-design.md`): two joints into OPPOSITE faces of one
 * post at one place are shortened evenly, each half-depth floorGrid((D − 2c − TOUCH) / 2), TOUCH 1/32" (0.79375 mm). Every number is
 * derived by hand beside it.
 */

const AUTO: LooseFields = { thickness: null, width: null, depth: null, count: null, domino: null, material: null };
const METRIC: Units = { display: 'metric-mm', precision: 16 };
type Plan = Exclude<ReturnType<typeof looseTenonPlan>, string>;

/** An upright post `d` thick (its thickness along X, from x = 18), and two flat shelves `t` thick butted to its two faces at y 15. */
function post(d: number, t: number, units: Units = IMPERIAL): SloydDocument {
  const p = createBoard({ id: 'M', name: 'Post', length: 30, width: 11.25, thickness: d, posture: 'upright', rotation: 90, position: [18, 0, 0] });
  const shelf = (id: string, name: string, x: number) => createBoard({ id, name, length: 12, width: 11.25, thickness: t, position: [x, 15, 0] });
  return { ...createDocument('Head-on'), units, boards: [p, shelf('A', 'Left shelf', 6), shelf('B', 'Right shelf', 18 + d)] };
}
const ALL = (doc: SloydDocument) => worldParts(doc).map((b) => b.id);
function plan(doc: SloydDocument, f: Partial<LooseFields> = {}, opts?: Parameters<typeof looseTenonPlan>[3]): Plan {
  const p = looseTenonPlan(doc, ALL(doc), { ...AUTO, ...f }, opts);
  if (typeof p === 'string') throw new Error(`refused: ${p}`);
  return p;
}
const onPost = (p: Plan): readonly Mortise[] => mortisesOf(p.parts.get('M') ?? {});
function sound(doc: SloydDocument, p: Plan) {
  const after = applyLooseTenons(doc, p);
  const flat = flatDocument(after);
  for (const b of flat.boards) for (const m of mortisesOf(b)) expect(mortiseFaults(b, m, after.bandTypes)).toEqual([]);
  expect(looseTenonJoints(flat)).toHaveLength(p.joints);
}

describe('head-on mortises shorten evenly (fu 907)', () => {
  it('a 1 3/4" post: both 3/4", stored 13/16"', () => {
    // h0 = 1 each (2 × 17/16 > 1 3/4: they meet); (1.75 − 1/8 − 1/32) / 2 = 0.797 → 3/4; + 1/16.
    const doc = post(1.75, 0.75);
    const p = plan(doc);
    expect(p.skipped).toEqual([]);
    expect(p.joints).toBe(2);
    expect(new Set(onPost(p).map((m) => m.depth))).toEqual(new Set([13 / 16]));
    sound(doc, p);
  });

  it('metric 45 mm post: whole mm, 20 mm half-depth, stored 22 mm', () => {
    // c = 2 mm: h0 = min(25, 45 − 3 − 2) = 25, 27 + 27 > 45 meet; (45 − 4 − 0.79375) / 2 = 20.10 → 20; + 2.
    const doc = post(mm(45), mm(19), METRIC);
    const p = plan(doc);
    expect(p.joints).toBe(2);
    for (const m of onPost(p)) expect(m.depth).toBeCloseTo(mm(22), 9);
    sound(doc, p);
  });

  it('a Domino 8x40 on one side (fu 923): the Domino keeps its depth, the shop-made side takes the rest, 13/16"', () => {
    // 1 3/4" post: the Domino's 20 mm (0.787") + 1/16" = 0.85" stored; the shop side floorGrid(1.75 − 1/8 − 1/32 − 0.787 = 0.806) = 3/4,
    // stored 13/16". (Before fu 923 the later joint was skipped.)
    const doc = post(1.75, 0.75);
    const p = plan(doc, {}, { dominoFor: (j) => ([j.a, j.b].includes('A') ? '8x40' : null) });
    expect(p.skipped).toEqual([]);
    expect(p.joints).toBe(2);
    const ms = onPost(p);
    expect(ms.filter((m) => m.domino === '8x40').map((m) => m.depth)).toEqual(ms.filter((m) => m.domino === '8x40').map(() => 20 / 25.4 + 1 / 16));
    for (const m of ms.filter((x) => x.domino === undefined)) expect(m.depth).toBe(13 / 16);
    sound(doc, p);
  });

  it('a 1" post, Domino left, shop right (fu 923): the shop side would fall to 0 (< 3/8"), the later joint skipped in Domino words', () => {
    // floorGrid(1 − 1/8 − 1/32 − 0.787 = 0.057) = 0.
    const doc = post(1, 0.75);
    const p = plan(doc, {}, { dominoFor: (j) => ([j.a, j.b].includes('A') ? '8x40' : null) });
    expect(p.joints).toBe(1);
    const words = [looseMeetsDomino('Left shelf – Post', 'Post'), looseMeetsDomino('Post – Left shelf', 'Post'), dominoWouldMeet('Right shelf – Post', 'Post'), dominoWouldMeet('Post – Right shelf', 'Post')];
    expect(words).toContain(p.skipped[0]!.reason);
  });

  it('two Dominos head-on: neither shortened; the later joint STAGGERED along its run (fu 932 M3, was a skip)', () => {
    // Two 8x50s: 25 mm + 1/16" = 1.047" each, 2.09" > 1 3/4": they meet; neither is shortened, the later one moves along the shelf's
    // run by ceilGrid(22 mm + TOUCH) = 15/16".
    const doc = post(1.75, 0.75);
    const p = plan(doc, { domino: '8x50' });
    expect(p.joints).toBe(2);
    expect(p.skipped).toEqual([]);
    const ms = mortisesOf(p.parts.get('M')!);
    // Two per joint (Auto on the 11-1/4" run), one joint per face: the later face's pair is the earlier's moved as ONE block.
    expect(ms).toHaveLength(4);
    for (const m of ms) expect(m.depth).toBe(25 / 25.4 + 1 / 16);
    const [lo, hi] = (['min', 'max'] as const).map((from) => ms.filter((m) => m.from === from).map((m) => m.station).sort((a, b) => a - b));
    expect(lo).toHaveLength(2);
    const d = [Math.abs(lo![0]! - hi![0]!), Math.abs(lo![1]! - hi![1]!)];
    expect(d[0]).toBeCloseTo(d[1]!, 9);
    expect(d[0]).toBeCloseTo(15 / 16, 9);
    expect(dominoWouldMeet('Left shelf – Post', 'Post')).toBe('its Dominos would meet the Left shelf – Post joint\'s Dominos inside Post (try a shorter size)');
  });

  it('doubled rows head-on (1 1/2" shelves into a 1 3/4" post): both planned, each joint\'s post mortises one depth, 13/16"', () => {
    const doc = post(1.75, 1.5);
    const p = plan(doc);
    expect(p.joints).toBe(2);
    expect(p.doubled).toBe(2);
    expect(new Set(onPost(p).map((m) => m.depth))).toEqual(new Set([13 / 16]));
    sound(doc, p);
  });

  it('a 3/4" middle side: the even split falls to 1/4" (< 3/8"), so the later joint is staggered (fu 950), both at full depth', () => {
    // h0 = 3/4 − 1/8 − 1/16 = 9/16; (0.75 − 1/8 − 1/32) / 2 = 0.297 → 1/4 < 3/8. By ruling (fu 950, head-on pairs take fu 947's
    // corner tiers). Old value (master): 1 joint, skipped `looseWouldMeet('Left shelf – Post')`. Now tier 3: both joints 1-3/4", the
    // later 1-13/16" along the run, each 9/16" + 1/16" deep in the post (`looseTenons.singleRowTiers.test.ts` gate 2 (a)).
    const doc = post(0.75, 0.75);
    const p = plan(doc);
    expect(p.joints).toBe(2);
    expect(p.skipped).toEqual([]);
    expect(onPost(p).map((m) => [m.from, m.station, m.long, m.depth])).toEqual([
      ['min', 133 / 16, 7 / 4, 5 / 8], ['min', 47 / 16, 7 / 4, 5 / 8], ['max', 162 / 16, 7 / 4, 5 / 8], ['max', 76 / 16, 7 / 4, 5 / 8],
    ]);
    sound(doc, p);
  });
});

/** The written document: every mortise fault-free, and both joints (the first and the later one) recognised. */
function twoJointsSound(doc: SloydDocument) {
  const flat = flatDocument(doc);
  for (const b of flat.boards) for (const m of mortisesOf(b)) expect(mortiseFaults(b, m, doc.bandTypes)).toEqual([]);
  expect(looseTenonJoints(flat)).toHaveLength(2);
}

describe('an EXISTING head-on mortise is fixed; the new one takes the room (fu 922)', () => {
  const apply = (doc: SloydDocument, ids: string[], f: Partial<LooseFields> = {}) => {
    const p = looseTenonPlan(doc, ids, { ...AUTO, ...f });
    if (typeof p === 'string') throw new Error(p);
    return { p, after: applyLooseTenons(doc, p) };
  };
  const depthsFrom = (doc: SloydDocument, from: 'min' | 'max') =>
    mortisesOf(worldParts(doc).find((b) => b.id === 'M')!).filter((m) => m.from === from).map((m) => m.depth);

  it('Again on Post + Left shelf of a planned 2" pair: Left stored 1", Right keeps 15/16"', () => {
    // Both planned: 15/16" each (fu 907). Again on the left only: min(1, floorGrid(2 − 15/16 − 1/16 − 1/32 = 0.969)) = 15/16, + 1/16.
    const { after } = apply(post(2, 0.75), ['M', 'A', 'B']);
    const p = looseAgainPlan(after, ['M', 'A'], AUTO);
    if (typeof p === 'string') throw new Error(p);
    expect(p.skipped).toEqual([]);
    expect(p.joints).toBe(1);
    const again = applyLooseTenons(after, p);
    // The left shelf's post mortise enters the post's min-X face (thickness, min); the right's the max face.
    expect(new Set(depthsFrom(again, 'min'))).toEqual(new Set([1]));
    expect(new Set(depthsFrom(again, 'max'))).toEqual(new Set([15 / 16]));
    const flat = flatDocument(again);
    for (const b of flat.boards) for (const m of mortisesOf(b)) expect(mortiseFaults(b, m, again.bandTypes)).toEqual([]);
    expect(looseTenonJoints(flat)).toHaveLength(2);
  });

  it('the second joint planned later on a 2" post: 13/16", stored 7/8"', () => {
    // Left alone: 1 1/16" stored. Right: floorGrid(2 − 17/16 − 1/16 − 1/32 = 0.844) = 13/16, + 1/16.
    const { after } = apply(post(2, 0.75), ['M', 'A']);
    const { p, after: both } = apply(after, ['M', 'B']);
    expect(p.joints).toBe(1);
    expect(new Set(depthsFrom(both, 'max'))).toEqual(new Set([14 / 16]));
    expect(new Set(depthsFrom(both, 'min'))).toEqual(new Set([17 / 16]));
    twoJointsSound(both);
  });

  it('the second joint later on a 3/4" side: skipped as before (the left mortise ends inside the right face\'s 1/8" probe)', () => {
    // 3/4 − 5/8 = 1/8: faceBlocked sees it first (`already joined`); the head-on pass would give floorGrid(0.031) = 0 anyway.
    const { after } = apply(post(0.75, 0.75), ['M', 'A']);
    const p = looseTenonPlan(after, ['M', 'B'], AUTO);
    if (typeof p === 'string') throw new Error(p);
    expect(p.joints).toBe(0);
    expect(p.skipped[0]!.reason).toMatch(/already joined/);
  });

  it('the second joint later on a 1 1/2" post: floorGrid(1.5 − 17/16 − 1/16 − 1/32 = 0.344) = 5/16 < 3/8, so it is not shortened; clause (b) staggers it (fu 950)', () => {
    // 1.5 − 17/16 = 7/16 > 1/8: faceBlocked does not see the left mortise; the existing pass alone guards the 3/8" floor here.
    // By ruling (fu 950, a HEAD-ON stored mortise passes clause (b)'s filter). Old value (master): 0 joints, step 8's skip `its
    // mortise in Post's thickness max face would meet …`. Now tier 2 (a stored mortise never narrows): the right joint at 1-5/8",
    // 1-7/8" along, full depth 17/16" (`looseTenons.singleRowTiers.test.ts` gate 2 (f) derives it); the stored ones unchanged.
    const { after } = apply(post(1.5, 0.75), ['M', 'A']);
    const stored = depthsFrom(after, 'min');
    const { p, after: both } = apply(after, ['M', 'B']);
    expect([p.joints, p.skipped]).toEqual([1, []]);
    expect(depthsFrom(both, 'min')).toEqual(stored);
    const right = mortisesOf(worldParts(both).find((b) => b.id === 'M')!).filter((m) => m.from === 'max');
    expect(right.map((m) => [m.station, m.long, m.depth])).toEqual([[163 / 16, 13 / 8, 17 / 16], [77 / 16, 13 / 8, 17 / 16]]);
    twoJointsSound(both);
  });

  it('metric 45 mm post, second joint later: floorGrid(45 − 27 − 2 − 0.79375 = 15.2) = 15 mm, stored 17 mm', () => {
    const { after } = apply(post(mm(45), mm(19), METRIC), ['M', 'A']);
    const { p, after: both } = apply(after, ['M', 'B']);
    expect(p.joints).toBe(1);
    for (const d of depthsFrom(both, 'max')) expect(d).toBeCloseTo(mm(17), 9);
  });

  it('a doubled 1 1/2" shelf added later against an existing doubled side on a 1 3/4" post: one depth, 5/8"', () => {
    // Left alone: h0 = 1, stored 1 1/16". Right: floorGrid(1.75 − 17/16 − 1/16 − 1/32 = 0.594) = 9/16, + 1/16 = 5/8.
    const { after } = apply(post(1.75, 1.5), ['M', 'A']);
    const { p, after: both } = apply(after, ['M', 'B']);
    expect(p.joints).toBe(1);
    expect(p.doubled).toBe(1);
    expect(new Set(depthsFrom(both, 'max'))).toEqual(new Set([5 / 8]));
    twoJointsSound(both);
  });
});
