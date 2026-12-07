import { describe, expect, it } from 'vitest';
import { createBoard, createDocument } from './document';
import type { Board, SloydDocument } from './types';
import { applyLooseTenons, looseTenonPlan, type LooseFields } from './looseTenonPlan';
import { mortiseClearance, mortiseFaults, mortiseFrame, mortisesOf } from './mortises';
import { flatDocument, worldParts } from './tree';
import { toWorld } from './snapPoints';
import { looseTenonJoints } from './looseTenons';
import { looseNoRoomPastStored, looseNoRoomToStagger } from './looseTenonText';
import { looseAgainPlan } from './looseAgain';
import { insertItems } from './treeOps';
import { apronPlan } from './aprons';
import { linkedTableDocument, pairNamed } from './apronTenonsFixture';
import { LOOSE_TABLE } from './apronLooseFixture';
import type { Mortise } from './types';
import { linkByRole } from './roleLinks';

/*
 * Shop-made loose tenons at a corner (fu 947, spec `2026-12-04-sloyd-shop-made-corner-stagger-design.md`): where a SQUARE corner of
 * two shop-made joints, the later one TYPED Rows 2, would skip the later one, the later joint is staggered along its run (tier 1).
 * Everything else (Rows Auto, Rows 1, Dominos, linked legs, head-on pairs) is byte for byte as master (the snapshots, taken on
 * master before the change). Fu 949 widened the tiers to single-row later joints (Rows 1, Auto single or retried single): the pins
 * that changed say "by ruling (fu 949)" with the old value.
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
    // By ruling (fu 949, single rows take the tiers; the title is the snapshot key, kept): every plan is still master's but the
    // 1-1/2"-wide rails' (`1.5x1.5 rows null`, `1.5x1.5 rows 1`): the same 4 skips, now in the single-row no-room words (`…, and the
    // joint isn't long enough to offset them clear (type a thinner Thickness)`, re-worded by fu 960's copy review, the snapshot
    // re-taken for those 8 strings alone); old value `would meet the Rail 0 – Front left joint's mortise` (and kin). Checked by
    // diffing every entry against the old literal: only those 8 reasons changed.
    for (const w of [1.5, 3, 4, 5, 6, 8]) for (const t of [1, 1.5]) for (const rows of [null, 1] as const) {
      expect(written(railTable(w, t), { ...FIELDS, rows })).toMatchSnapshot(`${w}x${t} rows ${rows}`);
    }
  });

  it('a Rows-2 Domino (5x30) table at 8": master\'s plan', () => {
    expect(written(railTable(8, 1.5), { ...FIELDS, domino: '5x30', rows: 2 })).toMatchSnapshot('domino 5x30 8x1.5 rows 2');
  });

  // Fu 951 A (linked corner stagger spec, always offset): re-baselined 2026-12-05. A shared part is still never staggered, but the
  // face rule now offsets the side rails' thickness-face leg mortises by 33/16" (down since fu 951 fix round 5, re-taken), so all 8
  // join (master's plan skipped the four side-rail joints). The title (and so the snapshot key) is kept.
  it('a LINKED turn-0 Rows-2 table at 8": master\'s plan (no stagger on a shared part)', () => {
    for (const thickness of [0.25, null]) {
      expect(written(railTable(8, 1.5, true), { ...FIELDS, thickness, rows: 2 })).toMatchSnapshot(`linked 8x1.5 rows 2 T ${thickness}`);
    }
  });

  it('head-on (a 3/4" middle side, fu 907) with Rows 2 typed: 3/4" shelves master\'s plan, 1-1/2" shelves staggered (fu 950)', () => {
    // 3/4" shelves are too thin for 2 rows: master's plan (snapshot, its key renamed with the title, content unchanged).
    expect(written(post(0.75, 0.75), { ...FIELDS, rows: 2 })).toMatchSnapshot('head-on 0.75 rows 2');
    // By ruling (fu 950, head-on pairs take the corner tiers at any Rows). Old value (master, snapshot 'head-on 0.75 shelves 1.5 rows
    // 2'): 1 joint, the Right shelf's skipped `would meet the Left shelf – Post joint's mortise`, the post's two 2" rows per station
    // at 2-15/16" and 8-5/16", 5/8" deep. Now tier 3 as on a single row (`looseTenons.singleRowTiers.test.ts` gate 2 (a), (c)): both
    // joints 1-3/4", the later 1-13/16" along, every post mortise at full depth 5/8".
    const d = post(0.75, 1.5);
    const lp = planOf(d, { ...FIELDS, rows: 2 });
    expect([lp.joints, lp.doubled, lp.skipped]).toEqual([2, 2, []]);
    const after = applyLooseTenons(d, lp);
    expect(faultFree(after)).toBe(true);
    expect(unpairedMortises(after)).toEqual([]);
    expect(looseTenonJoints(flatDocument(after))).toHaveLength(2);
    const ms = mortisesOf(worldParts(after).find((b) => b.id === 'M')!);
    expect(ms.map((m) => [m.from, m.station, m.long, m.depth])).toEqual([
      ...[133 / 16, 47 / 16].flatMap((st) => [['min', st, 7 / 4, 5 / 8], ['min', st, 7 / 4, 5 / 8]]),
      ...[162 / 16, 76 / 16].flatMap((st) => [['max', st, 7 / 4, 5 / 8], ['max', st, 7 / 4, 5 / 8]]),
    ]);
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
/** Every mortise no recognised loose pair uses, as `part n/total` (empty: none). Fu 947 final review C1: a narrowed mouth on a
 *  linked rail stopped matching its Shape-mate's and left both rails' copies unpaired. No cut tenons in these fixtures. */
function unpairedMortises(d: SloydDocument): string[] {
  const flat = flatDocument(d);
  const used = new Map<number, Set<string>>();
  const mark = (i: number, id: string) => { const s = used.get(i) ?? new Set<string>(); s.add(id); used.set(i, s); };
  for (const j of looseTenonJoints(flat)) for (const q of j.pairs) { mark(j.a, q.ma); mark(j.b, q.mb); }
  const out: string[] = [];
  flat.boards.forEach((b, i) => {
    const ms = mortisesOf(b);
    const n = ms.filter((m) => !used.get(i)?.has(m.id)).length;
    if (n > 0) out.push(`${b.name} ${n}/${ms.length}`);
  });
  return out;
}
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
/** Whether a mortise's start along a vertical run (its world-Y centre less half its `long`) is on the 1/16" grid. */
const onGrid = (b: Board, m: Mortise) => { const y = worldY(b, m) - m.long / 2; return Math.abs(y * 16 - Math.round(y * 16)) < 1e-9; };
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
      expect(unpairedMortises(after)).toEqual([]);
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
    // Usable 1", W 1": tier 1 needs 1-1/16" of slack (has 0); tiers 2 and 3 cannot clear even at 2T = 1/2" (tier 3 needs s = 9/16",
    // has 1/4"). Each side rail's two corner joints are skipped; the four front and back joints are made, fault-free.
    const d = railTable(1.5, 1.5);
    const lp = planOf(d, rows2(0.25));
    expect(lp.skipped.find((s) => s.a === 'Rail 2' && s.b === 'Front left')?.reason).toBe(looseNoRoomToStagger('Rail 0 – Front left', 'Front left'));
    expect(lp.joints).toBe(4);
    expect(lp.skipped).toHaveLength(4);
    for (const sk of lp.skipped) expect(sk.reason).toBe(looseNoRoomToStagger(`${sk.b.startsWith('Front') ? 'Rail 0' : 'Rail 1'} – ${sk.b}`, sk.b));
    const done = applyLooseTenons(d, lp);
    expect(faultFree(done)).toBe(true);
    expect(unpairedMortises(done)).toEqual([]);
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
    expect(unpairedMortises(after)).toEqual([]);
    const front = jointMortises(after, 'Rail 0', 'Front left');
    const side = jointMortises(after, 'Rail 2', 'Front left');
    for (const m of side.ms) expect(worldY(side.b, m) - worldY(front.b, front.ms[0]!)).toBeCloseTo(-2.0625, 9);
  });

  it('third and fourth rails above and below the moved joint\'s two places, Width typed 2": no room, skipped in the new words, never written over', () => {
    // Rail 5 at y 20 (mortises 20-1/2..22-1/2) blocks the down shift too; within ∓2-3/4 nothing clears both, and a typed Width is
    // never narrowed (tiers 2 and 3 are Auto only): Rail 2 is skipped.
    const d = tLeg([25, 20]);
    const lp = planOf(d, { ...rows2(0.25), width: 2 });
    expect(lp.skipped).toEqual([{ a: 'Rail 2', b: 'Front left', reason: looseNoRoomToStagger('Rail 0 – Front left', 'Front left', 'width') }]);
    expect(lp.joints).toBe(9);
    const done = applyLooseTenons(d, lp);
    expect(faultFree(done)).toBe(true);
    expect(unpairedMortises(done)).toEqual([]);
  });

  it('the same T-leg at Auto width: tier 3 narrows the corner to fit between the third and fourth rails (10 of 10)', () => {
    // Tier 2 (Rail 2 alone beside Rail 0's 2" at 23..25) cannot clear Rail 4's 25-1/2 by TOUCH even at 1/2". Tier 3: both at W',
    // Rail 0 centred at 24, Rail 2 up s = ceil16(W' + 1/32), its top 24 + s + W'/2 ≤ 25-1/2 − 1/32: W' = 7/8" (s 15/16", top
    // 25-3/8); 1" gives s 1-1/16" and a top of 25-9/16".
    const d = tLeg([25, 20]);
    const lp = planOf(d, rows2(0.25));
    expect(lp.skipped).toEqual([]);
    expect(lp.joints).toBe(10);
    const after = applyLooseTenons(d, lp);
    expect(faultFree(after)).toBe(true);
    expect(unpairedMortises(after)).toEqual([]);
    const front = jointMortises(after, 'Rail 0', 'Front left');
    const side = jointMortises(after, 'Rail 2', 'Front left');
    for (const m of [...front.ms, ...side.ms]) expect(m.long).toBe(0.875);
    for (const m of side.ms) expect(worldY(side.b, m) - worldY(front.b, front.ms[0]!)).toBeCloseTo(0.9375, 9);
  });
});

describe('tiers 2 and 3: narrow to fit at a typed-2 shop-made square corner (fu 947)', () => {
  // Derived by hand from the closed form: one station centred in usable = rail − 1/2" (two 1/4" stops), W = 2" (wMax), T = 1/4"; the
  // side rail's (L) start moves by a grid shift s ≥ (W_E + W_L) / 2 + TOUCH (1/32"), rounded up to 1/16", inside ±(usable − W_L) / 2.
  // Candidates W − k/8" (k = 1, 2, …) down to 2T. Tier 2 narrows L alone; tier 3 narrows both to one W'; the larger smaller-width wins.
  const PINNED: readonly (readonly [number, number, number, number])[] = [
    // rail, E width, L width, L shift (up)
    [3, 0.75, 0.75, 0.8125], // tier 3
    [4, 1.125, 1.125, 1.1875], // tier 3 (beats tier 2's 2" + 5/8")
    [5, 1.375, 1.375, 1.4375], // tier 3 (beats 2" + 1-1/8")
    [6, 1.75, 1.75, 1.8125], // tier 3 (beats 2" + 1-5/8")
    [8, 2, 2, 2.0625], // tier 1
  ];
  for (const [rail, we, wl, s] of PINNED) {
    it(`${rail}" rails, Rows 2 typed, T 1/4": 8 of 8, fault-free; E ${we}", L ${wl}", L shifted ${s}" up`, () => {
      for (const t of [1, 1.5]) {
        const d = railTable(rail, t);
        const lp = planOf(d, rows2(0.25));
        expect([t, lp.skipped]).toEqual([t, []]);
        expect(lp.joints).toBe(8);
        const after = applyLooseTenons(d, lp);
        expect(faultFree(after)).toBe(true);
        expect(unpairedMortises(after)).toEqual([]);
        const front = jointMortises(after, 'Rail 0', 'Front left');
        const side = jointMortises(after, 'Rail 2', 'Front left');
        expect(front.ms).toHaveLength(2);
        expect(side.ms).toHaveLength(2);
        for (const m of front.ms) expect(m.long).toBeCloseTo(we, 9);
        for (const m of side.ms) expect(m.long).toBeCloseTo(wl, 9);
        for (const m of side.ms) expect(worldY(side.b, m) - worldY(front.b, front.ms[0]!)).toBeCloseTo(s, 9);
      }
    });
  }

  it('typed Width 2": 4" rails skip the side rails in looseNoRoomToStagger words, nothing narrowed', () => {
    const d = railTable(4, 1.5);
    const lp = planOf(d, { ...rows2(0.25), width: 2 });
    expect(lp.skipped.length).toBeGreaterThan(0);
    for (const sk of lp.skipped) {
      expect(sk.a === 'Rail 2' || sk.a === 'Rail 3').toBe(true);
      expect(sk.reason).toBe(looseNoRoomToStagger(sk.b.startsWith('Front') ? `Rail 0 – ${sk.b}` : `Rail 1 – ${sk.b}`, sk.b, 'width'));
    }
    const after = applyLooseTenons(d, lp);
    expect(faultFree(after)).toBe(true);
    expect(unpairedMortises(after)).toEqual([]);
    for (const b of worldParts(after)) for (const m of mortisesOf(b)) expect(m.long).toBe(2);
  });

  it('every narrowed mouth\'s start along the run is a multiple of 1/16"', () => {
    for (const rail of [3, 4, 5, 6]) {
      const d = railTable(rail, 1.5);
      const after = applyLooseTenons(d, planOf(d, rows2(0.25)));
      expect([rail, unpairedMortises(after)]).toEqual([rail, []]);
      let narrowed = 0;
      // Legs AND rails (each rail's mortises run along its width, world Y, as the leg's do).
      for (const b of worldParts(after)) {
        for (const m of mortisesOf(b)) {
          if (m.long < 2) narrowed += 1;
          expect([rail, b.name, onGrid(b, m)]).toEqual([rail, b.name, true]);
        }
      }
      expect(narrowed).toBeGreaterThan(0);
    }
  });

  /** The 3" table with its front and back rails (Rail 0, Rail 1) cut to `re` wide, kept flush with the rails' tops (on the grid). */
  const mixed = (re: number): SloydDocument => {
    const base = railTable(3, 1.5);
    return { ...base, boards: base.boards.map((b) => (b.name === 'Rail 0' || b.name === 'Rail 1'
      ? { ...b, width: re, position: [b.position[0], b.position[1] + 3 - re, b.position[2]] as Board['position'] } : b)) };
  };
  const pinMixed = (re: number, we: number, wl: number, dy: number) => {
    const d = mixed(re);
    const lp = planOf(d, rows2(0.25));
    expect(lp.skipped).toEqual([]);
    expect(lp.joints).toBe(8);
    const after = applyLooseTenons(d, lp);
    expect(faultFree(after)).toBe(true);
    expect(unpairedMortises(after)).toEqual([]);
    for (const b of worldParts(after)) for (const m of mortisesOf(b)) expect([b.name, onGrid(b, m)]).toEqual([b.name, true]);
    const front = jointMortises(after, 'Rail 0', 'Front left');
    const side = jointMortises(after, 'Rail 2', 'Front left');
    for (const m of front.ms) expect(m.long).toBe(we);
    for (const m of side.ms) expect(m.long).toBe(wl);
    for (const m of side.ms) expect(worldY(side.b, m) - worldY(front.b, front.ms[0]!)).toBeCloseTo(dy, 9);
  };

  it('unequal Auto widths an ODD number of grid steps apart: tier 3 is not taken (it would leave the grid); tier 2 decides', () => {
    // Front/back rails 2-1/16" (usable 1-9/16", W_E = 1-9/16" = 25 steps), side rails 3" (W_L = 2" = 32 steps): 7 apart. Relative
    // to the rails' top: E spans −1-13/16..−1/4; L's usable −2-3/4..−1/4, centre −1-1/2. Up is impossible; down, L's top ≤
    // −1-13/16 − 1/32 and its bottom ≥ −2-3/4 hold at W' ≤ 29/32: tier 2 takes 7/8" at s = −13/16 (centre −2-5/16), E kept at
    // 1-9/16" (centre −1-1/32): L's centre sits −1-9/32 from E's.
    pinMixed(2.0625, 1.5625, 0.875, -1.28125);
  });

  it('unequal Auto widths an EVEN number of grid steps apart: tier 3 still runs', () => {
    // Front/back rails 2-1/8" (W_E = 1-5/8", 26 steps), side 3" (W_L = 2", 32): 6 apart. Tier 3 from 1-5/8": E centred at −1-1/16,
    // L's top ≤ −1-1/16 − W'/2 − 1/32 and bottom ≥ −2-3/4 hold at W' = 1" (1-1/8" needs 1-11/16" > 1-21/32"), s = −5/8 (centre −2-1/8).
    // Tier 2 (E kept at 1-5/8", spanning down to −1-7/8) gets only 3/4". Tier 3 wins: both 1", L's centre −1-1/16 from E's.
    pinMixed(2.125, 1, 1, -1.0625);
  });

  it('tier 2 wins where the earlier joint is already narrower: only the later joint narrows (the tier-3 trial undone)', () => {
    // The 4" table with its front and back rails cut to 1-1/2" wide about the same centre: E's W is 1" (usable 1"), L's 2" (usable
    // 3-1/2", ±1-1/4" either way about the shared centre). Tier 1: s = ceil16(1/2 + 1 + 1/32) = 1-9/16" > 3/4". Tier 2 (L alone):
    // 1-1/4" needs 1-3/16" > 1-1/8"; 1-1/8" needs ceil16(1/2 + 9/16 + 1/32) = 1-1/8" ≤ (3-1/2 − 1-1/8) / 2 = 1-3/16": W' = 1-1/8",
    // smaller width min(1, 1-1/8) = 1". Tier 3 starts below the smaller W (7/8" and down), so tier 2 wins and E keeps its full 1".
    const base = railTable(4, 1.5);
    const d: SloydDocument = { ...base, boards: base.boards.map((b) => (b.name === 'Rail 0' || b.name === 'Rail 1'
      ? { ...b, width: 1.5, position: [b.position[0], b.position[1] + 1.25, b.position[2]] as Board['position'] } : b)) };
    const lp = planOf(d, rows2(0.25));
    expect(lp.skipped).toEqual([]);
    expect(lp.joints).toBe(8);
    const after = applyLooseTenons(d, lp);
    expect(faultFree(after)).toBe(true);
    expect(unpairedMortises(after)).toEqual([]);
    const front = jointMortises(after, 'Rail 0', 'Front left');
    const side = jointMortises(after, 'Rail 2', 'Front left');
    for (const m of front.ms) expect(m.long).toBe(1);
    for (const m of side.ms) expect(m.long).toBe(1.125);
    for (const m of side.ms) expect(worldY(side.b, m) - worldY(front.b, front.ms[0]!)).toBeCloseTo(1.125, 9);
  });

  it('a skip after narrowing leaves no narrowed width on the replanned joints', () => {
    // The 3" table (its corners narrowed, tier 3) and, far off, a 1-1/2" table whose side rails are skipped (no room) AFTER the 3"
    // corners are narrowed: every skip re-derives the 3" corners from full widths, so they come out as planning the 3" table alone.
    const small = worldParts(railTable(1.5, 1.5)).map((b) => ({ ...b, id: `S-${b.id}`, name: `${b.name} S`, position: [b.position[0] + 200, b.position[1], b.position[2]] as Board['position'] }));
    const big = railTable(3, 1.5);
    const both = insertItems(big, null, { boards: small });
    const lp = planOf(both, rows2(0.25));
    const alone = planOf(big, rows2(0.25));
    expect(lp.skipped.length).toBeGreaterThan(0);
    expect(lp.skipped.every((s) => s.a.endsWith(' S'))).toBe(true);
    expect(lp.joints).toBe(alone.joints + 8 - lp.skipped.length);
    const mine = (d: SloydDocument) => worldParts(d).filter((b) => !b.id.startsWith('S-')).map((b) => [b.name, mortisesOf(b).map(({ id: _id, ...m }) => m)]);
    expect(mine(applyLooseTenons(both, lp))).toEqual(mine(applyLooseTenons(big, alone)));
    expect(unpairedMortises(applyLooseTenons(both, lp))).toEqual([]);
  });
});

describe('narrowing a joint with an entry on a LINKED part: one width per linked set (fu 951 B; was fu 947 final review C1)', () => {
  /** `railTable(rail, 1.5)` with the rails in `groups` linked by role (`linkByRole`: each group one Shape). */
  const linkedRails = (rail: number, groups: readonly (readonly string[])[]): SloydDocument => {
    const d = railTable(rail, 1.5);
    const roles = new Map<string, string>();
    groups.forEach((g, i) => { for (const n of g) roles.set(d.boards.find((b) => b.name === n)!.id, `rails ${i}`); });
    const out = linkByRole(d, roles);
    expect(out.boards.filter((b) => b.name.startsWith('Rail') && b.shape !== undefined).length).toBe(groups.flat().length);
    return out;
  };
  const IN_PAIRS = [['Rail 0', 'Rail 1'], ['Rail 2', 'Rail 3']] as const;
  // Re-baselined at fu 951 B (linked corner stagger spec, 2026-12-05), by hand. Before it, MASTER's plan (fe36345e, at Auto and at
  // Width 2, rails 1" or 1-1/2" thick) was pinned here: 4 joints, the four side-rail joints ('Rail 2 – Front left', 'Rail 3 – Front
  // right', 'Rail 2 – Back left', 'Rail 3 – Back right') skipped in `looseNoRoomToStagger(…, { shared: <rail> })` words, no unpaired
  // mortise, for rails linked in pairs at 3", 4", 5", 6" and for Rail 2+3 alone at 4" (fu 947 final review C1: a linked rail's joint
  // narrowed ALONE left its mouth off its Shape-mate's, 5 or 6 joints and up to 4 of 4 mortises unpaired). Now each linked SET
  // narrows ONCE, to one width every mate shares, and tier 1 staggers the side rails at the legs: 8 of 8, no unpaired mortise, at the
  // unlinked plan's width (fu 947's tier 3).
  const SET_WIDTH: Record<number, number> = { 3: 0.75, 4: 1.125, 5: 1.375, 6: 1.75 };
  for (const rail of [3, 4, 5, 6]) {
    it(`${rail}" rails linked in pairs, Rows 2 typed, T 1/4": 8 of 8, one width per set, no unpaired mortise`, () => {
      const d = linkedRails(rail, IN_PAIRS);
      const lp = planOf(d, rows2(0.25));
      expect([lp.joints, lp.skipped]).toEqual([8, []]);
      const after = applyLooseTenons(d, lp);
      expect(faultFree(after)).toBe(true);
      expect(unpairedMortises(after)).toEqual([]);
      for (const b of worldParts(after)) for (const m of mortisesOf(b)) expect(m.long).toBe(SET_WIDTH[rail]);
    });
  }

  it('4" rails, only Rail 2+3 linked: the side rails\' set narrows alone to 5/8" (the front rails stay 2"), 8 of 8, no unpaired mortise', () => {
    // Fu 951 B, re-baselined by hand: before it, master's plan (4 joints, the four side-rail joints skipped; see above). Now Rail 2+3's
    // set is judged with the unlinked front and back rails at their 2" (no set of theirs to narrow with it): the largest width at which
    // tier 1 staggers the side joint past them is 5/8", shifted 1-3/8" up (the clause-(b) case (ii)'s numbers).
    const d = linkedRails(4, [['Rail 2', 'Rail 3']]);
    const lp = planOf(d, rows2(0.25));
    expect([lp.joints, lp.skipped]).toEqual([8, []]);
    const after = applyLooseTenons(d, lp);
    expect(faultFree(after)).toBe(true);
    expect(unpairedMortises(after)).toEqual([]);
    const front = jointMortises(after, 'Rail 0', 'Front left');
    const side = jointMortises(after, 'Rail 2', 'Front left');
    for (const m of front.ms) expect(m.long).toBe(2);
    for (const m of side.ms) expect(m.long).toBeCloseTo(0.625, 9);
    for (const m of side.ms) expect(worldY(side.b, m) - worldY(front.b, front.ms[0]!)).toBeCloseTo(1.375, 9);
  });

  it('4" rails, only Rail 0+1 (the EARLIER joints\' rails) linked: tier 2 still narrows the unlinked side rail alone; tier 3 is not tried', () => {
    // Unlinked, tier 3 wins here (both 1-1/8"); with Rail 0's entries on a Shape user, only tier 2 (Rail 2 alone) is open: the
    // clause-(b) case (ii)'s numbers, E kept at 2", L 5/8" shifted 1-3/8" up. Fu 951 B: unchanged (Rail 0+1's set is judged with the
    // unlinked side rails at 2": tier 1 finds no stagger at any width, so the set is not narrowed and tier 2 decides as before).
    const d = linkedRails(4, [['Rail 0', 'Rail 1']]);
    const lp = planOf(d, rows2(0.25));
    expect([lp.joints, lp.skipped]).toEqual([8, []]);
    const after = applyLooseTenons(d, lp);
    expect(faultFree(after)).toBe(true);
    expect(unpairedMortises(after)).toEqual([]);
    const front = jointMortises(after, 'Rail 0', 'Front left');
    const side = jointMortises(after, 'Rail 2', 'Front left');
    for (const m of front.ms) expect(m.long).toBe(2);
    for (const m of side.ms) expect(m.long).toBeCloseTo(0.625, 9);
    for (const m of side.ms) expect(worldY(side.b, m) - worldY(front.b, front.ms[0]!)).toBeCloseTo(1.375, 9);
  });

  it('8" rails linked in pairs: tier 1 (a stagger, nothing narrowed) still joins all 8, no unpaired mortise', () => {
    const d = linkedRails(8, IN_PAIRS);
    const lp = planOf(d, rows2(0.25));
    expect([lp.joints, lp.skipped]).toEqual([8, []]);
    const after = applyLooseTenons(d, lp);
    expect(faultFree(after)).toBe(true);
    expect(unpairedMortises(after)).toEqual([]);
    for (const b of worldParts(after)) for (const m of mortisesOf(b)) expect(m.long).toBe(2);
  });
});

describe('clause (b): a planned typed-2 shop-made joint staggered past a STORED mortise it cannot shorten past (fu 947)', () => {
  const idOf = (d: SloydDocument, name: string) => worldParts(d).find((b) => b.name === name)!.id;
  /** `railTable(rail, t)` with Rail 0 – Front left already loose-tenoned, Rows 2 typed, T 1/4" (stored). */
  function storedFront(rail: number, t: number): SloydDocument {
    const d = railTable(rail, t);
    const lp = looseTenonPlan(d, [idOf(d, 'Rail 0'), idOf(d, 'Front left')], rows2(0.25));
    if (typeof lp === 'string') throw new Error(lp);
    expect([lp.joints, lp.skipped]).toEqual([1, []]);
    return applyLooseTenons(d, lp);
  }
  const legMortises = (d: SloydDocument) => mortisesOf(worldParts(d).find((b) => b.name === 'Front left')!);
  /** Plans Rail 2 – Front left alone, Rows 2 typed, T 1/4". */
  const side = (d: SloydDocument) => planOf(d, ...[[idOf(d, 'Rail 2'), idOf(d, 'Front left')], rows2(0.25)] as const);
  function planOf(d: SloydDocument, ids: readonly string[], f: LooseFields): Plan {
    const lp = looseTenonPlan(d, ids, f);
    if (typeof lp === 'string') throw new Error(`refused: ${lp}`);
    return lp;
  }

  it('(i) 8" rails: joined, its leg mortises 2-1/16" up, fault-free, the stored mortises unchanged byte for byte', () => {
    for (const t of [1, 1.5]) {
      const d = storedFront(8, t);
      const stored = legMortises(d);
      const lp = side(d);
      expect([t, lp.joints, lp.skipped]).toEqual([t, 1, []]);
      const after = applyLooseTenons(d, lp);
      expect(faultFree(after)).toBe(true);
      expect(unpairedMortises(after)).toEqual([]);
      for (const m of stored) expect(legMortises(after).find((x) => x.id === m.id)).toEqual(m);
      const front = jointMortises(after, 'Rail 0', 'Front left');
      const sideMs = jointMortises(after, 'Rail 2', 'Front left');
      expect(sideMs.ms).toHaveLength(2);
      for (const m of sideMs.ms) expect(worldY(sideMs.b, m) - worldY(front.b, front.ms[0]!)).toBeCloseTo(2.0625, 9);
    }
  });

  it('(ii) 4" rails: tier 2 only (E stored at 2"): L narrowed to 5/8", shifted 1-3/8" up, fault-free', () => {
    // Usable 3-1/2", E 2" centred ([-1, 1]); L's start s ≥ 1 + W'/2 + 1/32, up to 1-3/4 − W'/2. W' = 2 − k/8": 3/4" needs
    // s = 1-7/16, top 1-13/16 > 1-3/4; 5/8" needs s = ceil16(1-11/32) = 1-3/8, top 1-11/16 ≤ 1-3/4.
    for (const t of [1, 1.5]) {
      const d = storedFront(4, t);
      const stored = legMortises(d);
      const lp = side(d);
      expect([t, lp.joints, lp.skipped]).toEqual([t, 1, []]);
      const after = applyLooseTenons(d, lp);
      expect(faultFree(after)).toBe(true);
      expect(unpairedMortises(after)).toEqual([]);
      for (const m of stored) expect(legMortises(after).find((x) => x.id === m.id)).toEqual(m);
      const front = jointMortises(after, 'Rail 0', 'Front left');
      const sideMs = jointMortises(after, 'Rail 2', 'Front left');
      for (const m of front.ms) expect(m.long).toBe(2);
      expect(sideMs.ms).toHaveLength(2);
      for (const m of sideMs.ms) expect(m.long).toBeCloseTo(0.625, 9);
      for (const m of sideMs.ms) expect(worldY(sideMs.b, m) - worldY(front.b, front.ms[0]!)).toBeCloseTo(1.375, 9);
      for (const m of sideMs.ms) expect(onGrid(sideMs.b, m)).toBe(true);
    }
  });

  it('(iii) 1-1/2" rails: no room, skipped naming the stored joint; an UNPAIRED stored mortise: named as a mortise', () => {
    const d = storedFront(1.5, 1.5);
    const lp = side(d);
    expect(lp.joints).toBe(0);
    // The stored joint is named as `storedJointName` names it for Dominos (the recogniser's order: the leg is earlier in the flat
    // tree than the rails inserted after it), not as a planned joint's `Rail 0 – Front left`.
    expect(lp.skipped).toEqual([{ a: 'Rail 2', b: 'Front left', reason: looseNoRoomToStagger('Rail 0 – Front left', 'Front left') }]);
    // Rail 0's halves removed: the leg's mortises are no recognised pair.
    const bare: SloydDocument = { ...d, boards: d.boards.map((b) => { if (b.name !== 'Rail 0') return b; const x = { ...b }; delete (x as Partial<Board>).mortises; return x; }) };
    const lb = side(bare);
    expect(lb.joints).toBe(0);
    expect(lb.skipped).toEqual([{ a: 'Rail 2', b: 'Front left', reason: looseNoRoomPastStored('Front left') }]);
  });

  it('a SINGLE-ROW later joint (Rows 1 or Auto) staggers past the stored joint too: one row, 2" wide, 2-1/16" up, full depth (fu 949)', () => {
    // The 8" table with Rail 0 – Front left stored (2 rows): Rail 2 planned Rows 1 or Auto cannot shorten past it. By ruling (fu 949)
    // a single-row later joint takes the tiers (Auto: its doubled attempt keeps today's path, step 8 faults it, C10 retries it single,
    // and the single retry staggers). Old value (fu 947, master): 0 joints, skipped `its mortise in Front left's thickness min face
    // would meet another mortise, slot, hole or tenon in Front left` (step 8). Tier 1 as (i): the stored 2" mortise centred at y 24,
    // Rail 2's at its width moved by ceilGrid(2 + 1/32) = 2-1/16" up.
    for (const rows of [1, null] as const) {
      const d = storedFront(8, 1.5);
      const stored = legMortises(d);
      const lp = planOf(d, [idOf(d, 'Rail 2'), idOf(d, 'Front left')], { ...rows2(0.25), rows });
      expect([rows, lp.joints, lp.doubled, lp.skipped]).toEqual([rows, 1, 0, []]);
      const after = applyLooseTenons(d, lp);
      expect(faultFree(after)).toBe(true);
      expect(unpairedMortises(after)).toEqual([]);
      for (const m of stored) expect(legMortises(after).find((x) => x.id === m.id)).toEqual(m);
      const front = jointMortises(after, 'Rail 0', 'Front left');
      const sideMs = jointMortises(after, 'Rail 2', 'Front left');
      expect(sideMs.ms.map((m) => [m.long, m.depth])).toEqual([[2, 17 / 16]]);
      for (const m of sideMs.ms) expect(worldY(sideMs.b, m) - worldY(front.b, front.ms[0]!)).toBeCloseTo(2.0625, 9);
    }
  });

  it('a stored DOMINO mortise keeps today\'s path: Rail 2 typed Rows 2 against Rail 0 – Front left\'s stored Dominos skips as on master', () => {
    // Fix round 1: the stagger is for two SHOP-MADE entries; a stored Domino it cannot shorten past leaves step 8's fault skip (the
    // reason captured with the guard dropped and the clause-(b) call dropped, i.e. master's path).
    for (const size of ['5x30', '8x40'] as const) {
      const d0 = railTable(8, 1.5);
      const a = planOf(d0, [idOf(d0, 'Rail 0'), idOf(d0, 'Front left')], { ...FIELDS, domino: size, rows: 2 });
      expect([size, a.joints, a.skipped]).toEqual([size, 1, []]);
      const d = applyLooseTenons(d0, a);
      expect(legMortises(d).every((m) => m.domino === size)).toBe(true);
      const lp = side(d);
      expect([size, lp.joints, lp.skipped]).toEqual([size, 0, [{ a: 'Rail 2', b: 'Front left', reason: 'its mortise in Front left\'s thickness min face would meet another mortise, slot, hole or tenon in Front left' }]]);
    }
  });

  it('a HEAD-ON stored mortise staggers too (fu 950): a 1-1/2" post, Left shelf stored, Right shelf typed Rows 2 staggered past it', () => {
    // By ruling (fu 950: clause (b) accepts a stored mortise SQUARE or HEAD-ON to the entry, `squareOrHeadOn`). Old value (master,
    // captured before fu 947): 0 joints, skipped `its mortise in Post's thickness max face would meet another mortise, slot, hole or
    // tenon in Post` (step 8). Now: the stored 17/16"-deep left mortises leave the right floorGrid(1-1/2 − 17/16 − 1/16 − 1/32) =
    // 5/16" < 3/8"; tier 1 needs 2-1/16" past ±1-11/16": no; tier 2 (a stored mortise never narrows) at 1-5/8", 1-7/8" along, full
    // depth (`looseTenons.singleRowTiers.test.ts` gate 2 (f), the same arithmetic on a single row).
    const d0 = post(1.5, 1.5);
    const a = planOf(d0, ['M', 'A'], rows2(0.25));
    expect([a.joints, a.skipped]).toEqual([1, []]);
    const d = applyLooseTenons(d0, a);
    const stored = mortisesOf(worldParts(d).find((x) => x.id === 'M')!);
    const b = planOf(d, ['M', 'B'], rows2(0.25));
    expect([b.joints, b.doubled, b.skipped]).toEqual([1, 1, []]);
    const after = applyLooseTenons(d, b);
    expect(faultFree(after)).toBe(true);
    expect(unpairedMortises(after)).toEqual([]);
    expect(looseTenonJoints(flatDocument(after))).toHaveLength(2);
    const ms = mortisesOf(worldParts(after).find((x) => x.id === 'M')!);
    for (const m of stored) expect(ms.find((x) => x.id === m.id)).toEqual(m);
    expect(ms.filter((m) => m.from === 'max').map((m) => [m.station, m.long, m.depth])).toEqual(
      [163 / 16, 77 / 16].flatMap((st) => [[st, 13 / 8, 17 / 16], [st, 13 / 8, 17 / 16]]),
    );
  });

  it('(iv) Loose tenon again on the 8" table\'s staggered Rail 2 – Front left: re-made, not kept or skipped, fault-free', () => {
    const d0 = railTable(8, 1.5);
    const after = applyLooseTenons(d0, planOf(d0, ALL(d0), rows2(0.25)));
    const before = jointMortises(after, 'Rail 2', 'Front left').ms.map(({ id: _id, ...m }) => m);
    // The panel as typed, and the panel at Auto (Again keeps the joint's rows, `rowsFor`, and its thickness).
    for (const f of [rows2(0.25), FIELDS]) {
      const lp = looseAgainPlan(after, [idOf(after, 'Rail 2'), idOf(after, 'Front left')], f);
      if (typeof lp === 'string') throw new Error(lp);
      expect([f.rows, lp.joints, lp.skipped]).toEqual([f.rows, 1, []]);
      const again = applyLooseTenons(after, lp);
      expect(faultFree(again)).toBe(true);
      expect(unpairedMortises(again)).toEqual([]);
      expect(jointMortises(again, 'Rail 2', 'Front left').ms.map(({ id: _id, ...m }) => m)).toEqual(before);
    }
  });
});
