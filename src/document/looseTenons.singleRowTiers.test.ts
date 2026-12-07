import { describe, expect, it } from 'vitest';
import { createBoard, createDocument } from './document';
import type { Board, Mortise, SloydDocument } from './types';
import { applyLooseTenons, looseTenonPlan, type LooseFields } from './looseTenonPlan';
import { mortiseFaults, mortisesOf } from './mortises';
import { flatDocument, worldParts } from './tree';
import { mapWorld, storageKey } from './treeEdit';
import { looseTenonJoints } from './looseTenons';
import { looseMeetsDomino, looseNoRoomToStagger } from './looseTenonText';
import { IMPERIAL, type Units } from '../units/length';
import { mm } from './holes';
import { linkByRole } from './roleLinks';
import { plumbTable } from './looseTenonFixtures';
import { looseAgainPlan } from './looseAgain';
import { apronPlan, apronRefitPlan } from './aprons';
import { addLooseApron, LOOSE_TABLE } from './apronLooseFixture';
import { applyApronPlan, pairNamed } from './apronTenonsFixture';

/*
 * Fu 949 (spec `2026-12-06-sloyd-single-row-corner-tiers-design.md`): a later SINGLE-ROW shop-made joint at a square corner (typed
 * Rows 1, Auto that planned one row, Auto retried single by C10) takes fu 947's corner tiers where today's step 7 would skip it (rule
 * A: only where it would skip). An Auto-DOUBLED joint never does (gate 1), and a skip C10 would retry is left to C10 (gate 1b).
 * Fu 950 (gate 2): a HEAD-ON pair (axes exactly opposed) takes them as a square one does, planned (a pair the even split leaves
 * under 3/8") or against a stored mortise (clause (b)).
 */

const FIELDS: LooseFields = { thickness: null, width: null, depth: null, count: null, domino: null, material: null, rows: null, ends: null };
const ALL = (d: SloydDocument) => worldParts(d).map((b) => b.id);
type Plan = Exclude<ReturnType<typeof looseTenonPlan>, string>;
function planOf(d: SloydDocument, f: Partial<LooseFields> = {}): Plan {
  const p = looseTenonPlan(d, ALL(d), { ...FIELDS, ...f });
  if (typeof p === 'string') throw new Error(`refused: ${p}`);
  return p;
}

/** Every stored mortise no recognised loose pair uses, keyed by storage (a Shape's union ids are every user's: one used by any user
 *  of the Shape is paired; `docs/superpowers/plans/953-scan/probe.test.ts.txt`'s `strays`). */
function strays(d: SloydDocument): number {
  const flat = flatDocument(d);
  const used = new Map<string, Set<string>>();
  const key = (i: number) => { const b = flat.boards[i]!; return b.shape !== undefined ? `shape:${b.shape}` : `k:${storageKey(d, b.id) ?? b.id}`; };
  const mark = (i: number, id: string) => { const k = key(i); const s = used.get(k) ?? new Set<string>(); s.add(id); used.set(k, s); };
  for (const j of looseTenonJoints(flat)) for (const q of j.pairs) { mark(j.a, q.ma); mark(j.b, q.mb); }
  const seen = new Set<string>();
  let n = 0;
  flat.boards.forEach((b, i) => {
    const k = key(i);
    if (seen.has(k)) return;
    seen.add(k);
    n += mortisesOf(b).filter((m) => !used.get(k)?.has(m.id)).length;
  });
  return n;
}
/** Written: every mortise fault-free, the recognised loose joints exactly the plan's, and no stray mortise. */
function sound(d: SloydDocument, p: Plan): SloydDocument {
  const after = applyLooseTenons(d, p);
  const flat = flatDocument(after);
  for (const b of flat.boards) for (const m of mortisesOf(b)) expect(mortiseFaults(b, m, after.bandTypes)).toEqual([]);
  expect(looseTenonJoints(flat).length).toBe(p.joints);
  expect(strays(after)).toBe(0);
  return after;
}
/** What a plan writes: joints, doubled, skips, and every part's mortises after writing (ids are minted: stripped). */
function written(d: SloydDocument, p: Plan) {
  return {
    joints: p.joints, doubled: p.doubled, skipped: p.skipped,
    mortises: worldParts(applyLooseTenons(d, p)).map((b) => [b.name, mortisesOf(b).map(({ id: _id, ...m }) => m)]),
  };
}

/** `plumbTable(true, { leg: 1 })` (3/4" aprons centred on 1" legs) with every apron `A` wide, its top still flush with the legs'. */
function plumb(A: number): SloydDocument {
  const boards = plumbTable(true, { leg: 1 }).map((b): Board => (b.id.startsWith('A') ? { ...b, width: A, position: [b.position[0], 28 - A, b.position[2]] } : b));
  return { ...createDocument('Plumb'), boards };
}
/** `docs/superpowers/plans/949-scan/table-diff.probe.ts.txt`'s `tbl`: a 30" × 20" × 28" table, legs `legW` square, Front/Back aprons
 *  `tx` thick and Left/Right `tz`, all `A` wide and flush with the legs' tops; centred on the legs, or flush with their outsides. */
function mixedTable(legW: number, tx: number, tz: number, A: number, centred: boolean): SloydDocument {
  const [X, Z, H] = [30, 20, 28];
  const ix = centred ? (legW - tx) / 2 : 0;
  const iz = centred ? (legW - tz) / 2 : 0;
  const leg = (id: string, name: string, x: number, z: number) => createBoard({ id, name, length: H, width: legW, thickness: legW, posture: 'upright', position: [x, 0, z] });
  const alongX = (id: string, name: string, z: number) => createBoard({ id, name, length: X - 2 * legW, width: A, thickness: tx, posture: 'on-edge', position: [legW, H - A, z] });
  const alongZ = (id: string, name: string, x: number) => createBoard({ id, name, length: Z - 2 * legW, width: A, thickness: tz, posture: 'on-edge', rotation: 90, position: [x, H - A, legW] });
  return {
    ...createDocument('T'), boards: [
      leg('FL', 'FL', 0, 0), leg('FR', 'FR', X - legW, 0), leg('BL', 'BL', 0, Z - legW), leg('BR', 'BR', X - legW, Z - legW),
      alongX('AF', 'Front', ix), alongX('AB', 'Back', Z - ix - tx), alongZ('AL', 'Left', iz), alongZ('AR', 'Right', X - iz - tz),
    ],
  };
}
const LEGS = ['Front left leg', 'Front right leg', 'Back left leg', 'Back right leg'] as const;
const EARLIER: Record<(typeof LEGS)[number], string> = {
  'Front left leg': 'Front apron – Front left leg', 'Front right leg': 'Front apron – Front right leg',
  'Back left leg': 'Back apron – Back left leg', 'Back right leg': 'Back apron – Back right leg',
};
/** Part `name`'s mortises as the plan writes them. */
const partMortises = (d: SloydDocument, p: Plan, name: string): readonly Mortise[] => {
  const b = worldParts(d).find((x) => x.name === name)!;
  return mortisesOf(p.parts.get(b.id) ?? b);
};

describe('gate 1: a single-row later joint takes the corner tiers (fu 949)', () => {
  it('(a) 1" legs, 3/4" × 4" centred aprons, Rows 1 and Auto: 8 joints (master 4), both narrowed to 1-1/8", the side 1-3/16" up, full depth', () => {
    // Master skipped each leg's side-apron joint ("would meet the Front apron – … joint's mortise"; 4 joints): shortened to clear,
    // the later mortise fell under hMin. Now, by hand: T = 1/4", h0 = min(1, 1 − 1/8 − 1/16) = 13/16" in the leg (stored 7/8"), 1"
    // in the apron's end (stored 1-1/16"). The run is the 4" apron less two 1/4" stops (3-1/2"). Tier 1 at 2": a shift of
    // ceilGrid(2 + 1/32) = 2-1/16" is past (3-1/2 − 2)/2 = 3/4": no room. Tier 2 (the side alone at w): ceilGrid((2 + w)/2 + 1/32) ≤
    // (3-1/2 − w)/2 never holds. Tier 3 (both at w = 2 − 2k/16): ceilGrid(w + 1/32) ≤ (3-1/2 − w)/2 first holds at w = 1-1/8"
    // (19/16 ≤ 19/16; at 1-1/4": 21/16 > 9/8), so both joints are 1-1/8" and the side joint moves 1-3/16" up, both at full depth.
    for (const rows of [1, null] as const) {
      const d = plumb(4);
      const p = planOf(d, { rows });
      expect([rows, p.joints, p.skipped]).toEqual([rows, 8, []]);
      sound(d, p);
      for (const leg of LEGS) {
        const ms = partMortises(d, p, leg);
        expect([rows, leg, ms.map((m) => [m.face, m.station, m.long, m.depth])]).toEqual([rows, leg, [['width', 26, 9 / 8, 7 / 8], ['thickness', 26 + 19 / 16, 9 / 8, 7 / 8]]]);
      }
      for (const [apron, station] of [['Front apron', 2], ['Back apron', 2], ['Left apron', 2 + 19 / 16], ['Right apron', 2 + 19 / 16]] as const) {
        const ms = partMortises(d, p, apron);
        expect([rows, apron, ms.map((m) => [m.station, m.long, m.depth])]).toEqual([rows, apron, [[station, 9 / 8, 17 / 16], [station, 9 / 8, 17 / 16]]]);
      }
    }
  });

  it('(b) 1" legs, 3/4" × 2" centred aprons: 4 joints, every skip in the single-row no-room words', () => {
    for (const rows of [1, null] as const) {
      const d = plumb(2);
      const p = planOf(d, { rows });
      expect([rows, p.joints]).toEqual([rows, 4]);
      expect(p.skipped.map((s) => s.reason)).toEqual(LEGS.map((leg) => looseNoRoomToStagger(EARLIER[leg], leg, 'single')));
      sound(d, p);
    }
  });

  it('(c) as (a) with Width 2" typed: tier 1 only (no narrowing), skipped in the typed-Width words', () => {
    for (const rows of [1, null] as const) {
      const d = plumb(4);
      const p = planOf(d, { rows, width: 2 });
      expect([rows, p.joints]).toEqual([rows, 4]);
      expect(p.skipped.map((s) => s.reason)).toEqual(LEGS.map((leg) => looseNoRoomToStagger(EARLIER[leg], leg, 'single-width')));
      sound(d, p);
    }
  });

  // Copy review fu 960: each skip's remedy is a claim; these keep it true. (b)'s `type a thinner Thickness` (Auto's floor is the
  // table's 1/4"): a typed 3/16" joins all 8. (c)'s `set Width to Auto, or type a narrower one`: Auto joins all 8 (as (a)); a typed
  // 1-1/8" does, 1-1/4" does not.
  it('fu 960: the named remedies join', () => {
    for (const rows of [1, null] as const) {
      expect([rows, planOf(plumb(2), { rows, thickness: 3 / 16 }).joints]).toEqual([rows, 8]);
      expect([rows, planOf(plumb(4), { rows, width: null }).joints]).toEqual([rows, 8]);
      expect([rows, planOf(plumb(4), { rows, width: 9 / 8 }).joints]).toEqual([rows, 8]);
      expect([rows, planOf(plumb(4), { rows, width: 5 / 4 }).joints]).toEqual([rows, 4]);
    }
  });
});

/** A mortise as master stored it: `along` the part's length for a leg (a side face), its width for an apron (its end). */
const m = (face: Mortise['face'], from: Mortise['from'], station: number, inset: number, long: number, short: number, depth: number) =>
  ({ face, from, along: face === 'length' ? 'width' : 'length', alongFrom: 'min', station, acrossFrom: 'min', inset, long, short, depth });
const APRONS = [
  ['Front', [m('length', 'min', 2, 3 / 4, 2, 1 / 2, 17 / 16), m('length', 'max', 2, 3 / 4, 2, 1 / 2, 17 / 16)]],
  ['Back', [m('length', 'min', 2, 3 / 4, 2, 1 / 2, 17 / 16), m('length', 'max', 2, 3 / 4, 2, 1 / 2, 17 / 16)]],
  ['Left', [m('length', 'max', 2, 3 / 8, 2, 1 / 4, 17 / 16), m('length', 'min', 2, 3 / 8, 2, 1 / 4, 17 / 16)]],
  ['Right', [m('length', 'max', 2, 3 / 8, 2, 1 / 4, 17 / 16), m('length', 'min', 2, 3 / 8, 2, 1 / 4, 17 / 16)]],
] as const;

describe('gate 1b: a skip C10 would retry is left to C10 (fu 949, builder check Q1)', () => {
  // Literals: master's plan (af1e4e25's planner, this branch before the change), taken with a scratch probe running `written` on
  // these fixtures at Rows Auto (`OUT=… npx vitest run src/document/zz949probe`, the probe deleted after).
  it('(d) 1-1/2" legs, 1-1/2" × 4" centred Front/Back, 3/4" sides, Rows Auto: master\'s plan (Front/Back retried single, 2" wide, 9/16" and 7/16" deep)', () => {
    const d = mixedTable(1.5, 1.5, 0.75, 4, true);
    const p = planOf(d);
    expect(written(d, p)).toEqual({
      joints: 8, doubled: 0, skipped: [],
      mortises: [
        ['FL', [m('width', 'max', 26, 3 / 4, 2, 1 / 2, 9 / 16), m('thickness', 'max', 26, 3 / 4, 2, 1 / 4, 7 / 16)]],
        ['FR', [m('width', 'min', 26, 3 / 4, 2, 1 / 2, 9 / 16), m('thickness', 'max', 26, 3 / 4, 2, 1 / 4, 7 / 16)]],
        ['BL', [m('width', 'max', 26, 3 / 4, 2, 1 / 2, 9 / 16), m('thickness', 'min', 26, 3 / 4, 2, 1 / 4, 7 / 16)]],
        ['BR', [m('width', 'min', 26, 3 / 4, 2, 1 / 2, 9 / 16), m('thickness', 'min', 26, 3 / 4, 2, 1 / 4, 7 / 16)]],
        ...APRONS,
      ],
    });
    sound(d, p);
  });

  it('(e) the same table, its four legs linked (one Shape): master\'s plan, every leg carrying the union', () => {
    // Gate 1b's Shape-target half (fu 938 I1's set: an Auto-doubled live joint on a Shape target the later joint touches). This
    // layout does not separate it: measured, dropping the Shape half, or the whole of gate 1b, leaves this test passing (the corner is
    // in a shared leg, so `unstaggered` keeps today's path anyway). A layout that would (the corner in an UNSHARED part, the later
    // joint's other side on a Shape carrying a third, doubled joint) was not found; kept as a guard of master's plan on linked legs.
    const d = linkByRole(mixedTable(1.5, 1.5, 0.75, 4, true), new Map(['FL', 'FR', 'BL', 'BR'].map((id) => [id, 'leg'])));
    const p = planOf(d);
    const union = [
      m('width', 'max', 26, 3 / 4, 2, 1 / 2, 9 / 16), m('thickness', 'max', 26, 3 / 4, 2, 1 / 4, 7 / 16),
      m('width', 'min', 26, 3 / 4, 2, 1 / 2, 9 / 16), m('thickness', 'min', 26, 3 / 4, 2, 1 / 4, 7 / 16),
    ];
    expect(written(d, p)).toEqual({ joints: 8, doubled: 0, skipped: [], mortises: [['FL', union], ['FR', union], ['BL', union], ['BR', union], ...APRONS] });
    sound(d, p);
  });
});

describe('readmit carry (fu 953, builder check Q3)', () => {
  // A single-row no-room skip carries `readmit` exactly where master's `today` did: only when the corner still MEETS after the
  // shortening rule (`!too`). By the rule's arithmetic it cannot: each of a square pair is lowered to clear the OTHER's ORIGINAL
  // prism by `c + TOUCH` (a head-on pair: the even split clears by the same), and C9 and later pairs only lower further, so the
  // shortened prisms never meet; a pair meeting anything else alone is not a corner. The spec's builder check found no layout in
  // 4,008, and none was found here: the carry is pinned by reading, not by a fixture.
  it.todo('fu 953 readmit on a single-row no-room skip: no fixture found');
});

/** `docs/superpowers/plans/949-scan/matrix.probe.ts.txt`'s `post`: an upright post `d` thick (its thickness along X, from x = 18) and
 *  two flat shelves `t` thick and `w` wide butted to its two faces at y 15 (`looseTenons.headOn.test.ts`' fixture, any width). */
function post(d: number, t: number, w: number, units: Units = IMPERIAL): SloydDocument {
  const p = createBoard({ id: 'M', name: 'Post', length: 30, width: w, thickness: d, posture: 'upright', rotation: 90, position: [18, 0, 0] });
  const shelf = (id: string, name: string, x: number) => createBoard({ id, name, length: 12, width: w, thickness: t, position: [x, 15, 0] });
  return { ...createDocument('h'), units, boards: [p, shelf('A', 'Left shelf', 6), shelf('B', 'Right shelf', 18 + d)] };
}
/** Part `name`'s mortises after writing, as `[from, station, long, depth]`, in stored order. */
const rowsOf = (d: SloydDocument, p: Plan, name: string) => partMortises(d, p, name).map((x) => [x.from, x.station, x.long, x.depth]);

describe('gate 2: a head-on pair takes the corner tiers (fu 950)', () => {
  it('(a) a 3/4" post, 3/4" × 11-1/4" shelves, Rows 1 and Auto: 2 joints (master 1), both narrowed to 1-3/4", the later 1-13/16" along, full depth', () => {
    // Master: the even split floorGrid((3/4 − 1/8 − 1/32) / 2) = 1/4" < 3/8", the later joint skipped (`looseWouldMeet`). By hand:
    // T 1/4"; h0 = 3/4 − 1/8 − 1/16 = 9/16" in the post (stored 5/8"), 1" in each shelf's end (stored 1-1/16"). The run is 11-1/4"
    // less two 1/4" stops (10-3/4"); N = round(11.25 / 6) = 2, W = 2", centres 2-15/16" and 8-5/16" (starts 1-15/16, 7-5/16), so a
    // joint may move ±1-11/16" (`runBounds`). Tier 1 needs ceilGrid(2 + 1/32) = 2-1/16": no. Tier 2 (the later alone at w, the
    // bounds widened by (2 − w)/2): (2 + w)/2 + 1/32 ≤ 1-11/16 + (2 − w)/2 first holds at w = 1-5/8". Tier 3 (both at w):
    // ceilGrid(w + 1/32) ≤ 1-11/16 + (2 − w)/2 first holds at w = 1-3/4" (1-13/16 ≤ 1-13/16; at 1-7/8: 1-15/16 > 1-3/4). Tier 3's
    // smaller width 1-3/4" beats tier 2's 1-5/8": both joints 1-3/4", the later shifted 1-13/16" (the tie toward the run's start).
    for (const rows of [1, null] as const) {
      const d = post(0.75, 0.75, 11.25);
      const p = planOf(d, { rows });
      expect([rows, p.joints, p.doubled, p.skipped]).toEqual([rows, 2, 0, []]);
      sound(d, p);
      const L = 7 / 4;
      expect([rows, rowsOf(d, p, 'Post')]).toEqual([rows, [
        ['min', 133 / 16, L, 5 / 8], ['min', 47 / 16, L, 5 / 8], ['max', 133 / 16 + 29 / 16, L, 5 / 8], ['max', 47 / 16 + 29 / 16, L, 5 / 8],
      ]]);
      expect([rows, rowsOf(d, p, 'Left shelf').map((x) => [x[1], x[2], x[3]])]).toEqual([rows, [[47 / 16, L, 17 / 16], [133 / 16, L, 17 / 16]]]);
      // The post's width runs against world z (its stations are 11-1/4" − z): the later joint's post stations are its shelf's
      // mirrored, each 1-13/16" toward the shelves' run start (z = 0).
      expect([rows, rowsOf(d, p, 'Right shelf').map((x) => [x[1], x[2], x[3]])]).toEqual([rows, [[18 / 16, L, 17 / 16], [104 / 16, L, 17 / 16]]]);
    }
  });

  it('(b) a 3/4" post, 3/4" × 2" shelves: 1 joint, the skip in the single-row no-room words', () => {
    // Run 2" − 2 × 1/4" = 1-1/2", one 1-1/2" tenon, no room either way; tier 3 at the floor 2T = 1/2" needs ceilGrid(1/2 + 1/32) =
    // 9/16" against (1-1/2 − 1/2)/2 = 1/2": no. Master: `looseWouldMeet('Left shelf – Post')`.
    for (const rows of [1, null] as const) {
      const d = post(0.75, 0.75, 2);
      const p = planOf(d, { rows });
      expect([rows, p.joints, p.skipped]).toEqual([rows, 1, [{ a: 'Right shelf', b: 'Post', reason: looseNoRoomToStagger('Left shelf – Post', 'Post', 'single') }]]);
      sound(d, p);
      // Copy review fu 960: the skip's remedy, a typed thinner Thickness, joins both.
      const thin = planOf(d, { rows, thickness: 3 / 16 });
      expect([rows, thin.joints, thin.skipped]).toEqual([rows, 2, []]);
      sound(d, thin);
    }
  });

  it('(c) typed Rows 2, a 3/4" post, 1-1/2" × 11-1/4" shelves: 2 joints (master 1) at 1-3/4"', () => {
    // As (a) along the run (the same run, stops and 2" width; the two rows of 3/8" share every station): tier 3 at 1-3/4", the later
    // joint 1-13/16" along. Master (`looseTenons.cornerStagger.test.ts`' 'head-on 0.75 shelves 1.5 rows 2'): 1 joint.
    const d = post(0.75, 1.5, 11.25);
    const p = planOf(d, { rows: 2 });
    expect([p.joints, p.doubled, p.skipped]).toEqual([2, 2, []]);
    sound(d, p);
    const posts = rowsOf(d, p, 'Post');
    // Stored order, as cornerStagger's re-pin: the later joint (1-13/16" further along) first, two rows of 3/8" at each station.
    expect(posts).toEqual([
      ...[133 / 16, 47 / 16].flatMap((st) => [['min', st, 7 / 4, 5 / 8], ['min', st, 7 / 4, 5 / 8]]),
      ...[162 / 16, 76 / 16].flatMap((st) => [['max', st, 7 / 4, 5 / 8], ['max', st, 7 / 4, 5 / 8]]),
    ]);
  });

  it('(d) a 1" post, Domino left, shop right (fu 923\'s fixture): the later joint skipped in Domino words, as on master', () => {
    const d = post(1, 0.75, 11.25);
    const p = looseTenonPlan(d, ALL(d), FIELDS, { dominoFor: (j) => ([j.a, j.b].includes('A') ? '8x40' : null) });
    if (typeof p === 'string') throw new Error(p);
    expect([p.joints, p.skipped]).toEqual([1, [{ a: 'Right shelf', b: 'Post', reason: looseMeetsDomino('Left shelf – Post', 'Post') }]]);
  });

  it('(e) metric: a 19 mm post, 19 mm × 286 mm shelves: 2 joints, both 44 mm, every mouth start on the whole-mm grid', () => {
    // Run 286 − 2 × 6 = 274 mm, N = 2, W = 50 mm, starts 43.5 → the grid (a joint may move about ±43 mm). Tier 1: 51 mm, no. Tier 3
    // (both at w = 50 − 2k): ceil(w + 0.79375) ≤ 43 + (50 − w)/2 first holds at 44 mm (45 ≤ 46; at 46: 47 > 45), beating tier 2's 42.
    const d = post(mm(19), mm(19), mm(286), { display: 'metric-mm', precision: 16 });
    const p = planOf(d);
    expect([p.joints, p.skipped]).toEqual([2, []]);
    sound(d, p);
    for (const name of ['Post', 'Left shelf', 'Right shelf']) {
      const ms = partMortises(d, p, name);
      expect(ms).toHaveLength(4 / (name === 'Post' ? 1 : 2));
      for (const x of ms) {
        expect(x.long * 25.4).toBeCloseTo(44, 9);
        const start = (x.station - x.long / 2) * 25.4;
        expect(Math.abs(start - Math.round(start))).toBeLessThan(1e-6);
      }
    }
  });

  it('(f) clause (b): Left shelf alone on a 1-1/2" post, then the Right shelf alone: staggered past the stored head-on mortises (master: step 8\'s skip)', () => {
    // The stored left mortises are 17/16" deep; the right's room is floorGrid(1-1/2 − 17/16 − 1/16 − 1/32) = 5/16" < 3/8" (master
    // left it to step 8: `its mortise in Post's thickness max face would meet …`). Tier 1 needs 2-1/16" past ±1-11/16": no. Tier 2
    // only (a stored mortise never narrows): (2 + w)/2 + 1/32 ≤ 1-11/16 + (2 − w)/2 first holds at w = 1-5/8", shift 1-7/8".
    const d0 = post(1.5, 0.75, 11.25);
    const a = looseTenonPlan(d0, ['M', 'A'], FIELDS);
    if (typeof a === 'string') throw new Error(a);
    expect([a.joints, a.skipped]).toEqual([1, []]);
    const d = applyLooseTenons(d0, a);
    const stored = mortisesOf(worldParts(d).find((b) => b.id === 'M')!);
    const p = looseTenonPlan(d, ['M', 'B'], FIELDS);
    if (typeof p === 'string') throw new Error(p);
    expect([p.joints, p.skipped]).toEqual([1, []]);
    // `sound`'s count is the plan's (1); here the written document holds both joints.
    const after = applyLooseTenons(d, p);
    for (const b of flatDocument(after).boards) for (const x of mortisesOf(b)) expect(mortiseFaults(b, x, after.bandTypes)).toEqual([]);
    expect(looseTenonJoints(flatDocument(after))).toHaveLength(2);
    expect(strays(after)).toBe(0);
    const ms = mortisesOf(worldParts(after).find((b) => b.id === 'M')!);
    for (const s of stored) expect(ms.find((x) => x.id === s.id)).toEqual(s);
    // The post's stations run against world z (as (a)): 8-5/16 + 1-7/8 and 2-15/16 + 1-7/8, world z 1-1/16" and 6-7/16".
    expect(ms.filter((x) => x.from === 'max').map((x) => [x.station, x.long, x.depth])).toEqual([[163 / 16, 13 / 8, 17 / 16], [77 / 16, 13 / 8, 17 / 16]]);
  });
});

describe('readers', () => {
  it('Again, single row: (a)\'s table at Rows 1, applied; Again on one leg and its two aprons re-makes both joints, no skip', () => {
    const d0 = plumb(4);
    const p0 = planOf(d0, { rows: 1 });
    expect(p0.joints).toBe(8);
    const d = sound(d0, p0);
    const ids = ['FL', 'AF', 'AL'];
    const p = looseAgainPlan(d, ids, { ...FIELDS, rows: 1 });
    if (typeof p === 'string') throw new Error(`refused: ${p}`);
    expect([p.joints, p.skipped]).toEqual([2, []]);
    // `sound`'s joint count is the plan's; here the written document holds all eight (as (f) below).
    const after = applyLooseTenons(d, p);
    for (const b of flatDocument(after).boards) for (const m of mortisesOf(b)) expect(mortiseFaults(b, m, after.bandTypes)).toEqual([]);
    expect(looseTenonJoints(flatDocument(after))).toHaveLength(8);
    expect(strays(after)).toBe(0);
  });

  it('Again, head-on: (a)\'s post applied; Again on the Right shelf alone keeps its joint in words, on all three parts it re-makes 2', () => {
    // The staggered pair keeps both mortises at full depth h0 = 3/4 − 1/8 − 1/16 = 9/16" (stored 5/8"), so the Left mortise's floor sits
    // inside the right face's 1/8" `faceBlocked` probe, which is never widened (`looseTenons.headOn.test.ts`' "ends inside the right
    // face's 1/8" probe" documents the same probe): re-planning one side alone keeps it. Follow-up recorded (Task 6).
    const d0 = post(0.75, 0.75, 11.25);
    const d = sound(d0, planOf(d0, { rows: 1 }));
    const one = looseAgainPlan(d, ['M', 'B'], { ...FIELDS, rows: 1 });
    if (typeof one === 'string') throw new Error(`refused: ${one}`);
    expect([one.joints, one.skipped]).toEqual([0, [{ a: 'Right shelf', b: 'Post', reason: "Post's thickness max face is already joined — its old loose tenons are kept" }]]);
    const same = applyLooseTenons(d, one);
    expect(worldParts(same).map((b) => [b.name, mortisesOf(b)])).toEqual(worldParts(d).map((b) => [b.name, mortisesOf(b)]));
    for (const b of flatDocument(same).boards) for (const m of mortisesOf(b)) expect(mortiseFaults(b, m, same.bandTypes)).toEqual([]);
    expect(looseTenonJoints(flatDocument(same))).toHaveLength(2);
    // Both shelves and the Post: both joints re-made, none skipped.
    const both = looseAgainPlan(d, ['M', 'A', 'B'], { ...FIELDS, rows: 1 });
    if (typeof both === 'string') throw new Error(`refused: ${both}`);
    expect([both.joints, both.skipped]).toEqual([2, []]);
    sound(d, both);
  });

  /** `plumb(4)`'s four 1" legs alone (no aprons), unlinked. */
  const legsOnly = (): SloydDocument => ({ ...createDocument('Legs'), boards: plumb(4).boards.filter((b) => !b.id.startsWith('A')) });
  const OPTS = { ...LOOSE_TABLE, width: 4 };

  it('Add apron: a second apron at a 1" unlinked leg is planned (master refuses), then Fit after widening it 1/2" refuses in words', () => {
    // Front apron first, then the Left apron (square at the Front left leg). Master (the typed2 gate restored): "Can't loose-tenon Apron (1) – Front left leg: its mortise in Front left leg's thickness max face would meet another mortise, slot, hole or tenon in Front left leg."
    const front = addLooseApron(legsOnly(), 'Front left leg', 'Front right leg', OPTS);
    const ids = pairNamed(front, 'Front left leg', 'Back left leg');
    const p = apronPlan(front, ids, OPTS);
    if (typeof p === 'string') throw new Error(`refused: ${p}`);
    const both = applyApronPlan(front, p);
    const flat = flatDocument(both);
    for (const b of flat.boards) for (const m of mortisesOf(b)) expect(mortiseFaults(b, m, both.bandTypes)).toEqual([]);
    expect(looseTenonJoints(flat)).toHaveLength(4);
    expect(strays(both)).toBe(0);

    // Fit: the second apron 1/2" wider (its top kept, the bottom 1/2" lower), then Fit it.
    const side = worldParts(both).find((b) => b.id === p.apron.id)!;
    const wide = mapWorld(both, (w) => w.map((b) => (b.id === side.id ? { ...b, width: b.width + 0.5, position: [b.position[0], b.position[1] - 0.5, b.position[2]] as typeof b.position } : b)));
    const fit = apronRefitPlan(wide, side.id);
    // The widened apron's leg mortise cannot be re-placed clear of the first apron's: Fit refuses in words and writes nothing, so
    // no mortise meets another.
    expect(typeof fit).toBe('string');
    // The Front apron's mortise (2" at station 26") and the second apron's, which tier 2 narrowed to 5/8" at 27-3/8" beside it.
    expect(mortisesOf(worldParts(both).find((b) => b.name === 'Front left leg')!).map((m) => [m.from, m.station, m.long, m.depth])).toEqual([['max', 26, 2, 7 / 8], ['max', 27.375, 5 / 8, 7 / 8]]);
    expect(fit).toBe("Front left leg's mortise would meet another mortise — choose a different height, or a smaller tenon.");
  });
});
