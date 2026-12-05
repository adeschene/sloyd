import { describe, expect, it } from 'vitest';
import { createBoard, createDocument } from './document';
import type { Board, SloydDocument } from './types';
import { applyLooseTenons, looseTenonPlan, type LooseFields } from './looseTenonPlan';
import { mortiseClearance, mortiseFaults, mortiseFrame, mortisesOf } from './mortises';
import { flatDocument, worldParts } from './tree';
import { toWorld } from './snapPoints';
import { looseTenonJoints } from './looseTenons';
import { looseNoRoomToStagger } from './looseTenonText';
import { insertItems } from './treeOps';
import { apronPlan } from './aprons';
import { linkedTableDocument, pairNamed } from './apronTenonsFixture';
import { LOOSE_TABLE } from './apronLooseFixture';
import type { Mortise } from './types';

/*
 * Shop-made loose tenons at a corner (fu 947, spec `2026-12-04-sloyd-shop-made-corner-stagger-design.md`): where a SQUARE corner of
 * two shop-made joints, the later one TYPED Rows 2, would skip the later one, the later joint is staggered along its run (tier 1).
 * Everything else (Rows Auto, Rows 1, Dominos, linked legs, head-on pairs) is byte for byte as master (the snapshots, taken on
 * master before the change).
 */

type Pair = readonly [string, string];
const PAIRS: readonly Pair[] = [['Front left', 'Front right'], ['Back left', 'Back right'], ['Front left', 'Back left'], ['Front right', 'Back right']];
const FIELDS: LooseFields = { thickness: null, width: null, depth: null, count: null, domino: null, material: null, rows: null, ends: null };
const ALL = (d: SloydDocument) => worldParts(d).map((b) => b.id);

/** The table (`linkedTableDocument(linked)`, unlinked by default) with four plain rails `Rail 0..3`, `width` × `thickness`, where Add
 *  apron would put each pair's apron (planned on the UNLINKED table, its mortises dropped; `looseTenons.linked.test.ts`' `railsAt`). */
function railTable(width: number, thickness: number, linked = false): SloydDocument {
  const base = linkedTableDocument(false);
  const rails: Board[] = PAIRS.map(([a, b], i) => {
    const p = apronPlan(base, pairNamed(base, a, b), { ...LOOSE_TABLE, width, thickness });
    if (typeof p === 'string') throw new Error(p);
    const x: Board = { ...p.apron, name: `Rail ${i}` };
    delete (x as Partial<Board>).mortises;
    return x;
  });
  return insertItems(linkedTableDocument(linked), null, { boards: rails });
}

/** `looseTenons.headOn.test.ts`' fixture: an upright post `d` thick and two flat shelves `t` thick butted to its two faces at y 15. */
function post(d: number, t: number): SloydDocument {
  const p = createBoard({ id: 'M', name: 'Post', length: 30, width: 11.25, thickness: d, posture: 'upright', rotation: 90, position: [18, 0, 0] });
  const shelf = (id: string, name: string, x: number) => createBoard({ id, name, length: 12, width: 11.25, thickness: t, position: [x, 15, 0] });
  return { ...createDocument('Head-on'), boards: [p, shelf('A', 'Left shelf', 6), shelf('B', 'Right shelf', 18 + d)] };
}

/** What a plan writes, for a snapshot: the joints, the skips, and every part's mortises after writing (ids are minted: stripped). */
function written(d: SloydDocument, f: LooseFields) {
  const lp = looseTenonPlan(d, ALL(d), f);
  if (typeof lp === 'string') return lp;
  return {
    joints: lp.joints, skipped: lp.skipped,
    mortises: worldParts(applyLooseTenons(d, lp)).map((b) => [b.name, mortisesOf(b).map(({ id: _id, ...m }) => m)]),
  };
}

describe('byte for byte: every plan master joins or skips outside the gates is unchanged (fu 947)', () => {
  it('Rows Auto and Rows 1 at every matrix size: exactly master\'s plan (snapshot taken before the change)', () => {
    for (const w of [1.5, 3, 4, 5, 6, 8]) for (const t of [1, 1.5]) for (const rows of [null, 1] as const) {
      expect(written(railTable(w, t), { ...FIELDS, rows })).toMatchSnapshot(`${w}x${t} rows ${rows}`);
    }
  });

  it('a Rows-2 Domino (5x30) table at 8": master\'s plan', () => {
    expect(written(railTable(8, 1.5), { ...FIELDS, domino: '5x30', rows: 2 })).toMatchSnapshot('domino 5x30 8x1.5 rows 2');
  });

  it('a LINKED turn-0 Rows-2 table at 8": master\'s plan (no stagger on a shared part)', () => {
    for (const thickness of [0.25, null]) {
      expect(written(railTable(8, 1.5, true), { ...FIELDS, thickness, rows: 2 })).toMatchSnapshot(`linked 8x1.5 rows 2 T ${thickness}`);
    }
  });

  it('head-on (a 3/4" middle side, fu 907) with Rows 2 typed: master\'s plan', () => {
    expect(written(post(0.75, 0.75), { ...FIELDS, rows: 2 })).toMatchSnapshot('head-on 0.75 rows 2');
    expect(written(post(0.75, 1.5), { ...FIELDS, rows: 2 })).toMatchSnapshot('head-on 0.75 shelves 1.5 rows 2');
  });
});

type Plan = Exclude<ReturnType<typeof looseTenonPlan>, string>;
const rows2 = (thickness: number | null): LooseFields => ({ ...FIELDS, thickness, rows: 2 });
function planOf(d: SloydDocument, f: LooseFields): Plan {
  const lp = looseTenonPlan(d, ALL(d), f);
  if (typeof lp === 'string') throw new Error(`refused: ${lp}`);
  return lp;
}
const faultFree = (d: SloydDocument) => worldParts(d).every((b) => mortisesOf(b).every((m) => mortiseFaults(b, m, d.bandTypes).length === 0));
/** The mortises in part `part` of the recognised loose joint between `rail` and `part`. */
function jointMortises(d: SloydDocument, rail: string, part: string): { b: Board; ms: Mortise[] } {
  const flat = flatDocument(d);
  const [ir, ip] = [flat.boards.findIndex((b) => b.name === rail), flat.boards.findIndex((b) => b.name === part)];
  const lj = looseTenonJoints(flat).find((x) => (x.a === ir && x.b === ip) || (x.a === ip && x.b === ir));
  if (!lj) throw new Error(`no loose joint ${rail} – ${part}`);
  const b = flat.boards[ip]!;
  const ids = lj.pairs.map((q) => (lj.a === ip ? q.ma : q.mb));
  return { b, ms: mortisesOf(b).filter((m) => ids.includes(m.id)) };
}
/** World Y of a mortise's mouth centre. */
const worldY = (b: Board, m: Mortise) => {
  const c = mortiseFrame(b, m).centre;
  return toWorld(b, { length: c[0], width: c[1], thickness: c[2] })[1]!;
};

describe('tier 1: a typed-2 shop-made square corner staggers its later joint at its width (fu 947)', () => {
  it('8" rails, Rows 2 typed: 8 of 8, fault-free, every mortise at full depth, the later joint moved 2-1/16" up', () => {
    // A 1-1/2" leg: h0 = min(1, 1-1/2 − 1/8 − 1/16) = 1, stored 1 + c. The run is the rail's 8" less two 1/4" stops (7-1/2"),
    // one 2" station centred (N = round(8 / 8) = 1); the side rail's moved past the front rail's by the least grid step that
    // clears it by TOUCH.
    const c = mortiseClearance(railTable(8, 1).units);
    for (const t of [1, 1.25, 1.5]) for (const T of [0.25, null]) {
      const d = railTable(8, t);
      const lp = planOf(d, rows2(T));
      expect([t, T, lp.skipped]).toEqual([t, T, []]);
      expect(lp.joints).toBe(8);
      const after = applyLooseTenons(d, lp);
      expect(faultFree(after)).toBe(true);
      for (const leg of ['Front left', 'Front right', 'Back left', 'Back right']) {
        const b = worldParts(after).find((x) => x.name === leg)!;
        for (const m of mortisesOf(b)) expect(m.depth).toBe(1 + c);
      }
      const front = jointMortises(after, 'Rail 0', 'Front left');
      const side = jointMortises(after, 'Rail 2', 'Front left');
      expect(front.ms).toHaveLength(2);
      expect(side.ms).toHaveLength(2);
      for (const m of side.ms) expect(worldY(side.b, m) - worldY(front.b, front.ms[0]!)).toBeCloseTo(2.0625, 9);
    }
  });

  it('1-1/2" rails, Rows 2 typed: no room, the later joint skipped in the new words', () => {
    const lp = planOf(railTable(1.5, 1.5), rows2(0.25));
    expect(lp.skipped.find((s) => s.a === 'Rail 2' && s.b === 'Front left')?.reason).toBe(looseNoRoomToStagger('Rail 0 – Front left', 'Front left'));
  });

  /** The 8" table made a T-leg at Front left: `ys` 3"-wide rails, each a copy of the front rail on the far side of the leg (its -X
   *  face, the front rail's line), its bottom at `y`, named `Rail 4`, `Rail 5`. Each meets the side rail (Rail 2) square inside the
   *  leg and none meets the front rail (their mortises are at y + 1/2..y + 2-1/2, clear of the front rail's 23..25 by more than TOUCH). */
  const tLeg = (ys: readonly number[]) => {
    const d = railTable(8, 1.5);
    const r0 = worldParts(d).find((b) => b.name === 'Rail 0')!;
    return insertItems(d, null, { boards: ys.map((y, i) => ({ ...r0, id: `T${i}`, name: `Rail ${4 + i}`, width: 3, position: [-15 - r0.length, y, r0.position[2]] as Board['position'] })) });
  };

  it('a third rail into the same leg at the moved joint\'s height: the stagger goes the other way, never over it', () => {
    // Rail 4's mortises sit at y 25-1/2..27-1/2, where the up shift (+2-1/16: 25-1/16..27-1/16) would put the side rail's: the least
    // allowed shift is DOWN, −2-1/16 (21-1/16..23-1/16; lo = −2-3/4), so all nine joints are made, every mortise at full depth.
    const d = tLeg([25]);
    const lp = planOf(d, rows2(0.25));
    expect(lp.skipped).toEqual([]);
    expect(lp.joints).toBe(9);
    const after = applyLooseTenons(d, lp);
    expect(faultFree(after)).toBe(true);
    const front = jointMortises(after, 'Rail 0', 'Front left');
    const side = jointMortises(after, 'Rail 2', 'Front left');
    for (const m of side.ms) expect(worldY(side.b, m) - worldY(front.b, front.ms[0]!)).toBeCloseTo(-2.0625, 9);
  });

  it('third and fourth rails above and below the moved joint\'s two places: no room, skipped in the new words, never written over', () => {
    // Rail 5 at y 20 (mortises 20-1/2..22-1/2) blocks the down shift too; within ∓2-3/4 nothing clears both: Rail 2 is skipped.
    const d = tLeg([25, 20]);
    const lp = planOf(d, rows2(0.25));
    expect(lp.skipped).toEqual([{ a: 'Rail 2', b: 'Front left', reason: looseNoRoomToStagger('Rail 0 – Front left', 'Front left') }]);
    expect(lp.joints).toBe(9);
    expect(faultFree(applyLooseTenons(d, lp))).toBe(true);
  });
});
