import { describe, expect, it } from 'vitest';
import { createBoard, createDocument } from './document';
import type { Mortise, SloydDocument } from './types';
import { applyLooseTenons, looseTenonPlan, type LooseFields } from './looseTenonPlan';
import { looseTenonJoints } from './looseTenons';
import { mortiseFaults, mortisesOf } from './mortises';
import { flatDocument, worldParts } from './tree';
import { looseMeetsDomino, looseWouldMeet, dominoWouldMeet } from './looseTenonText';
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

  it('a Domino 8x40 on one side: never shortened, the later joint skipped as the square rule says', () => {
    // 1 3/4" post: the Domino's 20 mm + 1/16" (0.85") and the shop-made 1 1/16" overlap (1.91" > 1.75").
    const doc = post(1.75, 0.75);
    const p = plan(doc, {}, { dominoFor: (j) => ([j.a, j.b].includes('A') ? '8x40' : null) });
    expect(p.joints).toBe(1);
    expect(p.skipped).toHaveLength(1);
    const reason = p.skipped[0]!.reason;
    const words = [looseMeetsDomino('Left shelf – Post', 'Post'), looseMeetsDomino('Post – Left shelf', 'Post'), dominoWouldMeet('Right shelf – Post', 'Post'), dominoWouldMeet('Post – Right shelf', 'Post')];
    expect(words).toContain(reason);
  });

  it('doubled rows head-on (1 1/2" shelves into a 1 3/4" post): both planned, each joint\'s post mortises one depth, 13/16"', () => {
    const doc = post(1.75, 1.5);
    const p = plan(doc);
    expect(p.joints).toBe(2);
    expect(p.doubled).toBe(2);
    expect(new Set(onPost(p).map((m) => m.depth))).toEqual(new Set([13 / 16]));
    sound(doc, p);
  });

  it('a 3/4" middle side: the even split falls to 1/4" (< 3/8"), so the later joint is skipped, as before', () => {
    // h0 = 3/4 − 1/8 − 1/16 = 9/16; (0.75 − 1/8 − 1/32) / 2 = 0.297 → 1/4 < 3/8.
    const doc = post(0.75, 0.75);
    const p = plan(doc);
    expect(p.joints).toBe(1);
    expect(p.skipped.map((s) => s.reason)).toEqual([looseWouldMeet('Left shelf – Post')]);
  });
});
