import { describe, expect, it } from 'vitest';
import { createBoard, createDocument } from './document';
import type { Board, Mortise, SloydDocument } from './types';
import { applyLooseTenons, looseTenonPlan, type LooseFields } from './looseTenonPlan';
import { mortiseFaults, mortisesOf } from './mortises';
import { flatDocument, worldParts } from './tree';
import { storageKey } from './treeEdit';
import { looseTenonJoints } from './looseTenons';
import { looseNoRoomToStagger } from './looseTenonText';
import { linkByRole } from './roleLinks';
import { plumbTable } from './looseTenonFixtures';

/*
 * Fu 949 (spec `2026-12-06-sloyd-single-row-corner-tiers-design.md`): a later SINGLE-ROW shop-made joint at a square corner (typed
 * Rows 1, Auto that planned one row, Auto retried single by C10) takes fu 947's corner tiers where today's step 7 would skip it (rule
 * A: only where it would skip). An Auto-DOUBLED joint never does (gate 1), and a skip C10 would retry is left to C10 (gate 1b).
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
