// Loose tenon the joints over LINKED legs (fu 938, spec `2026-12-02-sloyd-loose-linked-legs-design.md`): the planner judges the UNION
// of every link-mate's planned mortises on one representative and writes it once into the Shape.
import { describe, expect, it } from 'vitest';
import type { Board, Definition, SloydDocument } from './types';
import { flatDocument, worldParts } from './tree';
import { insertItems } from './treeOps';
import { mortiseClearance, mortiseFaults, mortiseFrame, mortisesAgree, mortisesOf } from './mortises';
import { toWorld } from './snapPoints';
import { TOUCH } from './checkTolerances';
import { looseTenonJoints } from './looseTenons';
import { applyLooseTenons, looseTenonPlan, type LooseFields } from './looseTenonPlan';
import { looseAgainPlan } from './looseAgain';
import { looseTenonedNote } from './looseTenonText';
import { apronPlan } from './aprons';
import { linkByRole } from './roleLinks';
import { linkedTableDocument, pairNamed } from './apronTenonsFixture';
import { looseCarcase } from './looseTenonFixtures';
import { addLooseApron, LOOSE_TABLE, placedTwiceTableDocument, quarterTurnedLinkedTableDocument, turnedLinkedTableDocument } from './apronLooseFixture';
import type { DominoSize } from './types';

type Pair = readonly [string, string];
const PAIRS: readonly Pair[] = [['Front left', 'Front right'], ['Back left', 'Back right'], ['Front left', 'Back left'], ['Front right', 'Back right']];
const LEGS = ['Front left', 'Front right', 'Back left', 'Back right'];
const FIELDS = (domino: DominoSize | null): LooseFields =>
  ({ thickness: null, width: null, depth: null, count: null, domino, material: null, rows: null, ends: null });

/** `doc` with a plain rail where Add apron would put each pair's apron (planned on the UNLINKED table, its mortises dropped). */
function withRails(doc: SloydDocument, pairs: readonly Pair[] = PAIRS): SloydDocument {
  const base = linkedTableDocument(false);
  const rails: Board[] = pairs.map(([a, b], i) => {
    const p = apronPlan(base, pairNamed(base, a, b), LOOSE_TABLE);
    if (typeof p === 'string') throw new Error(p);
    const x: Board = { ...p.apron, name: `Rail ${i}` };
    delete (x as Partial<Board>).mortises;
    return x;
  });
  return insertItems(doc, null, { boards: rails });
}
const named = (d: SloydDocument, name: string) => worldParts(d).find((b) => b.name === name)!;
const plan = (d: SloydDocument, domino: DominoSize | null, ids = worldParts(d).map((b) => b.id)) => looseTenonPlan(d, ids, FIELDS(domino));
function applied(d: SloydDocument, domino: DominoSize | null, ids?: string[]) {
  const lp = plan(d, domino, ids);
  if (typeof lp === 'string') throw new Error(lp);
  return { lp, after: applyLooseTenons(d, lp) };
}
/** Every leg mortise's world mouth centre (1e-6), depth and Domino, sorted: ids and order aside. */
const legSig = (d: SloydDocument) => worldParts(d).filter((b) => LEGS.includes(b.name)).flatMap((b) => mortisesOf(b).map((m) => {
  const c = mortiseFrame(b, m).centre;
  const w = toWorld(b, { length: c[0], width: c[1], thickness: c[2] });
  return `${b.name} ${w.map((x) => x.toFixed(6)).join(',')} ${m.depth!.toFixed(6)} ${m.domino}`;
})).sort();
/** A leg's mortises in its own frame, ids aside, sorted: what the Shape stores (no fixture here mirrors). */
const localSig = (b: Board) => mortisesOf(b).map((m) => `${m.face}/${m.from} ${m.station.toFixed(6)} ${m.inset.toFixed(6)} ${m.depth!.toFixed(6)} ${m.long} ${m.domino}`).sort();
const legY = (b: Board, face: string) => {
  const m = mortisesOf(b).find((x) => x.face === face)!;
  const c = mortiseFrame(b, m).centre;
  return toWorld(b, { length: c[0], width: c[1], thickness: c[2] })[1];
};
const faultFree = (d: SloydDocument) => worldParts(d).every((b) => mortisesOf(b).every((m) => mortiseFaults(b, m, d.bandTypes).length === 0));

const ARRANGEMENTS = [
  ['turn 0', () => linkedTableDocument(true), 4],
  ['right pair turned 180', turnedLinkedTableDocument, 3],
  ['quarter-turned', quarterTurnedLinkedTableDocument, 2],
] as const;

describe('Loose tenon the joints over linked legs (fu 938)', () => {
  for (const [name, make, perLeg] of ARRANGEMENTS) {
    for (const domino of [null, '5x30'] as const) {
      it(`${name}, ${domino ?? 'shop-made'}: 8 joints, ${perLeg} mortises a leg, every leg alike, fault-free`, () => {
        const { lp, after } = applied(withRails(make()), domino);
        expect(lp.skipped).toEqual([]);
        expect(lp.joints).toBe(8);
        expect(looseTenonJoints(flatDocument(after))).toHaveLength(8);
        const legs = LEGS.map((n) => named(after, n));
        for (const l of legs) expect(mortisesOf(l)).toHaveLength(perLeg);
        for (const l of legs) expect(localSig(l)).toEqual(localSig(legs[0]!));
        expect(faultFree(after)).toBe(true);
      });
    }
    it(`${name}, shop-made: every leg mortise as deep as the UNLINKED all-at-once plan's`, () => {
      const { after } = applied(withRails(make()), null);
      const unlinked = applied(withRails(linkedTableDocument(false)), null).after;
      const depths = new Set(worldParts(unlinked).filter((b) => LEGS.includes(b.name)).flatMap((b) => mortisesOf(b).map((m) => m.depth)));
      expect(depths.size).toBe(1);
      for (const n of LEGS) for (const m of mortisesOf(named(after, n))) expect(m.depth).toBe([...depths][0]);
    });
    it(`${name}, 5x30: the same leg mortises as four Add aprons`, () => {
      let d = make();
      for (const [a, b] of PAIRS) d = addLooseApron(d, a, b, { domino: '5x30' });
      expect(legSig(applied(withRails(make()), '5x30').after)).toEqual(legSig(d));
    });
    it(`${name}: order-free (ids reversed, shuffled)`, () => {
      for (const domino of [null, '5x30'] as const) {
        const doc = withRails(make());
        const ids = worldParts(doc).map((b) => b.id);
        const want = legSig(applied(doc, domino, ids).after);
        expect(legSig(applied(doc, domino, [...ids].reverse()).after)).toEqual(want);
        const shuffled = [ids[3]!, ids[6]!, ids[0]!, ids[7]!, ids[2]!, ids[5]!, ids[1]!, ids[4]!];
        expect(legSig(applied(doc, domino, shuffled).after)).toEqual(want);
      }
    });
  }

  it('quarter-turned 5x30: every width-face Domino centred (y 26.5), every thickness-face one up 13/16" (y 27.3125)', () => {
    const { after } = applied(withRails(quarterTurnedLinkedTableDocument()), '5x30');
    for (const n of LEGS) {
      expect(legY(named(after, n), 'width')).toBeCloseTo(26.5, 9);
      expect(legY(named(after, n), 'thickness')).toBeCloseTo(27.3125, 9);
    }
  });

  it('turn 0, TWO parallel rails: the union meets head-on, both shortened evenly by the head-on rule, fault-free', () => {
    const { lp, after } = applied(withRails(linkedTableDocument(true), [PAIRS[0]!, PAIRS[1]!]), null);
    expect(lp.skipped).toEqual([]);
    expect(lp.joints).toBe(4);
    const c = mortiseClearance(after.units);
    const h = Math.floor(((1.5 - 2 * c - TOUCH) / 2) * 16 + 1e-9) / 16;
    for (const n of LEGS) {
      const ms = mortisesOf(named(after, n));
      expect(ms.map((m) => `${m.face}/${m.from}`).sort()).toEqual(['width/max', 'width/min']);
      for (const m of ms) expect(m.depth).toBeCloseTo(h + c, 9);
    }
    expect(faultFree(after)).toBe(true);
  });

  it('turn 0, THREE rails (front, back, left; twins with different corner partners): every joint, fault-free, every leg alike', () => {
    for (const domino of [null, '5x30'] as const) {
      const { lp, after } = applied(withRails(linkedTableDocument(true), [PAIRS[0]!, PAIRS[1]!, PAIRS[2]!]), domino);
      expect(lp.skipped).toEqual([]);
      expect(lp.joints).toBe(6);
      expect(looseTenonJoints(flatDocument(after))).toHaveLength(6);
      const legs = LEGS.map((n) => named(after, n));
      for (const l of legs) expect(localSig(l)).toEqual(localSig(legs[0]!));
      expect(faultFree(after)).toBe(true);
    }
  });

  it('final review I1: thick rails, Rows Auto: every joint the unlinked table joins (an Auto-doubled joint on the Shape retried single)', () => {
    const thick = (doc: SloydDocument): SloydDocument => {
      const base = linkedTableDocument(false);
      const rails: Board[] = PAIRS.map(([a, b], i) => {
        const p = apronPlan(base, pairNamed(base, a, b), { ...LOOSE_TABLE, width: 8, thickness: 1.5 });
        if (typeof p === 'string') throw new Error(p);
        const x: Board = { ...p.apron, name: `Rail ${i}` };
        delete (x as Partial<Board>).mortises;
        return x;
      });
      return insertItems(doc, null, { boards: rails });
    };
    const f = { ...FIELDS(null), thickness: 0.25 };
    const unDoc = thick(linkedTableDocument(false));
    const un = looseTenonPlan(unDoc, worldParts(unDoc).map((b) => b.id), f);
    if (typeof un === 'string') throw new Error(un);
    expect(un.joints).toBe(8);
    for (const [, make] of ARRANGEMENTS) {
      const doc = thick(make());
      const lp = looseTenonPlan(doc, worldParts(doc).map((b) => b.id), f);
      if (typeof lp === 'string') throw new Error(lp);
      expect(lp.skipped).toEqual([]);
      expect(lp.joints).toBe(8);
      expect(faultFree(applyLooseTenons(doc, lp))).toBe(true);
    }
  });

  describe('fu 942 I2: Rows TYPED 2, shop-made: the corner rule blames the pair that SET the depth', () => {
    /** Thick rails (8" × 1-1/2") at the given PAIRS indices, named `Rail <i>`. */
    const railsAt = (doc: SloydDocument, idx: readonly number[]): SloydDocument => {
      const base = linkedTableDocument(false);
      const rails: Board[] = idx.map((i) => {
        const [a, b] = PAIRS[i]!;
        const p = apronPlan(base, pairNamed(base, a, b), { ...LOOSE_TABLE, width: 8, thickness: 1.5 });
        if (typeof p === 'string') throw new Error(p);
        const x: Board = { ...p.apron, name: `Rail ${i}` };
        delete (x as Partial<Board>).mortises;
        return x;
      });
      return insertItems(doc, null, { boards: rails });
    };
    const rows2 = { ...FIELDS(null), thickness: 0.25, rows: 2 as const };
    const planOf = (d: SloydDocument) => {
      const lp = looseTenonPlan(d, worldParts(d).map((b) => b.id), rows2);
      if (typeof lp === 'string') throw new Error(lp);
      return lp;
    };
    const MAKERS = [['unlinked', () => linkedTableDocument(false)], ...ARRANGEMENTS.map(([n, m]) => [n, m] as const)] as const;

    it('all four rails: unlinked joins 8 (fu 947\'s stagger), every linked arrangement 8 (fu 951\'s face rule), fault-free, one list per Shape', () => {
      // Fu 947 (shop-made corner stagger spec): the unlinked table's side rails are staggered past the front and back rails' mortises,
      // so it joins all 8 (before fu 947, 4). A Shape's users are `unstaggered` (the spec's non-goal); fu 951 A (linked corner
      // stagger spec, always offset) offsets their thickness-face joints instead, so every linked arrangement joins 8 too (before
      // fu 951: 4, fu 942 I2's).
      for (const [name, make] of MAKERS) {
        const d = railsAt(make(), [0, 1, 2, 3]);
        const lp = planOf(d);
        const n = 8;
        expect([name, lp.joints, lp.doubled]).toEqual([name, n, n]);
        const after = applyLooseTenons(d, lp);
        expect(faultFree(after)).toBe(true);
        if (name !== 'unlinked') expect(new Set(LEGS.map((n) => localSig(named(after, n)).join(';'))).size).toBe(1);
      }
    });

    it('turn 0: nothing is skipped (fu 951\'s face rule offsets the side rails\' leg mortises past the front and back rails\')', () => {
      // Before fu 951: the side rails were skipped, as unlinked was before fu 947's stagger ('Rail 2 – Back left', 'Rail 2 – Front
      // left', 'Rail 3 – Back right', 'Rail 3 – Front right'; never a front or back rail a side rail's corner pushed too shallow).
      const lp = planOf(railsAt(linkedTableDocument(true), [0, 1, 2, 3]));
      expect(lp.skipped).toEqual([]);
    });

    it('rail subsets: linked joins as many as unlinked (fu 951\'s face rule), never fewer than before the fix', () => {
      // Rails → joints, per arrangement. Before the fix (master 2026-12-04) turn 0 joined 1, 3, 1, 1 on the first four; every other
      // number is unchanged by it. Fu 947: the unlinked row follows the shop-made stagger (before it: 3, 4, 4, 3, 4). Fu 951 A
      // (always offset): the linked rows now join every joint, as unlinked does (before fu 951: turn 0 2, 4, 2, 2, 4; right pair
      // turned 180 2, 4; quarter-turned 2, 2; a Shape's users are never staggered, so linked could join fewer).
      const want: Record<string, Record<string, number>> = {
        'unlinked': { '0,2': 4, '0,1,2': 6, '0,2,3': 6, '0,3': 4, '0,1': 4 },
        'turn 0': { '0,2': 4, '0,1,2': 6, '0,2,3': 6, '0,3': 4, '0,1': 4 },
        'right pair turned 180': { '0,3': 4, '0,1': 4 },
        'quarter-turned': { '0,1': 4, '0,3': 4 },
      };
      for (const [name, make] of MAKERS) {
        for (const [idx, n] of Object.entries(want[name]!)) {
          const d = railsAt(make(), idx.split(',').map(Number));
          const lp = planOf(d);
          expect([name, idx, lp.joints]).toEqual([name, idx, n]);
          expect(faultFree(applyLooseTenons(d, lp))).toBe(true);
        }
      }
    });

    it('the depth-setter rule still wins where the face rule does not apply (turn 0, all four rails, only the back rail doubled): 6, not 4', () => {
      // Fu 951 A review (2026-12-05): the face rule joins every typed-Rows-2 linked case on the first rule, so this pins a case where
      // `blameSetter` joins MORE. The single-row joints (Rows 1, not in `typed2`) are not offset, and the doubled back rail enters the
      // legs' WIDTH faces, so no joint is offset. Measured: the first rule alone joins 4, the depth-setter rule 6; the planner keeps
      // the 6. Only the back rail's two joints are skipped (would meet the Rail 2 – Front left joint's mortise).
      const d = railsAt(linkedTableDocument(true), [0, 1, 2, 3]);
      const lp = looseTenonPlan(d, worldParts(d).map((b) => b.id), rows2,
        { rowsFor: (j) => (j.sides.some((s) => s.b.name === 'Rail 1') ? 2 : 1) });
      if (typeof lp === 'string') throw new Error(lp);
      expect(lp.joints).toBe(6);
      expect(lp.skipped.map((s) => `${s.a} – ${s.b}`).sort()).toEqual(['Rail 1 – Back left', 'Rail 1 – Back right']);
      expect(faultFree(applyLooseTenons(d, lp))).toBe(true);
    });

    it('best of both: where blaming the first failing pair joins more (quarter-turned, rails 0, 2, 3, front single, sides doubled), that plan is kept', () => {
      // Measured 2026-12-04: today's rule joins 3, the depth-setter rule alone 2; the planner keeps the 3. Fu 951 A (2026-12-05):
      // the doubled side joints (typed 2) take the face rule, so it joins 5 (was 3); only Rail 0 – Front right is skipped (would meet
      // the Rail 0 – Front left joint's mortise: a single-row joint is not offset).
      const d = railsAt(quarterTurnedLinkedTableDocument(), [0, 2, 3]);
      const lp = looseTenonPlan(d, worldParts(d).map((b) => b.id), rows2,
        { rowsFor: (j) => (j.sides.some((s) => s.b.name === 'Rail 0') ? 1 : 2) });
      if (typeof lp === 'string') throw new Error(lp);
      expect(lp.joints).toBe(5);
      expect(faultFree(applyLooseTenons(d, lp))).toBe(true);
    });
  });

  describe('fu 942 M3: joints the union completes on unselected parts are REPORTED (`extra`)', () => {
    /** The front rail (plain) and the back rail carrying its two Add-apron end mortises, UNPAIRED (the back legs have none). */
    const halfDone = (make: () => SloydDocument) => {
      const base = linkedTableDocument(false);
      const [fr, bk] = [PAIRS[0]!, PAIRS[1]!].map(([a, b]) => { const p = apronPlan(base, pairNamed(base, a, b), LOOSE_TABLE); if (typeof p === 'string') throw new Error(p); return p.apron; });
      const front: Board = { ...fr!, name: 'Front rail' };
      delete (front as Partial<Board>).mortises;
      return insertItems(make(), null, { boards: [front, { ...bk!, name: 'Back rail' }] });
    };
    const frontIds = (d: SloydDocument) => worldParts(d).filter((b) => ['Front rail', 'Front left', 'Front right'].includes(b.name)).map((b) => b.id);
    for (const [name, make] of ARRANGEMENTS) {
      it(`${name}: 2 planned, 2 more through linked parts, named, the unlinked rail first; the note says so`, () => {
        const doc = halfDone(make);
        const { lp, after } = applied(doc, null, frontIds(doc));
        expect(lp.joints).toBe(2);
        expect(lp.extra).toEqual([['Back rail', 'Back left'], ['Back rail', 'Back right']]);
        expect(looseTenonJoints(flatDocument(after))).toHaveLength(4);
        expect(looseTenonedNote(lp.joints, lp.skipped, lp.doubled, lp.extra))
          .toBe('Loose-tenoned 2 joints, and 2 more through linked parts: Back rail – Back left, Back rail – Back right.');
      });
    }
    it('a SELECTED part comes first, before the unlinked rule (copy review fu 943): Back left picked, the back rail not', () => {
      const doc = halfDone(ARRANGEMENTS[0]![1]);
      const ids = [...frontIds(doc), ...worldParts(doc).filter((b) => b.name === 'Back left').map((b) => b.id)];
      const { lp } = applied(doc, null, ids);
      expect(lp.joints).toBe(2);
      expect(lp.extra).toEqual([['Back left', 'Back rail'], ['Back rail', 'Back right']]);
    });
    it('no extras: no `extra` key (every other plan as before)', () => {
      const lp = plan(withRails(quarterTurnedLinkedTableDocument()), null);
      if (typeof lp === 'string') throw new Error(lp);
      expect('extra' in lp).toBe(false);
      const un = plan(withRails(linkedTableDocument(false)), null);
      if (typeof un === 'string') throw new Error(un);
      expect('extra' in un).toBe(false);
    });
    it('a pair already joined before the action is never extra', () => {
      // The front rail already loose-tenoned; then everything selected with a plain back rail: the front pair is recognised before
      // and after (skipped, already joined), never reported as completed by this plan.
      const d1 = applied(withRails(linkedTableDocument(false), [PAIRS[0]!]), null).after;
      const doc = withRails(d1, [PAIRS[1]!]);
      const { lp, after } = applied(doc, null);
      expect(lp.joints).toBe(2);
      expect(lp.skipped).toHaveLength(2);
      expect('extra' in lp).toBe(false);
      expect(looseTenonJoints(flatDocument(after))).toHaveLength(4);
    });
    it('a definition placed twice, one copy selected: the other copy\'s joint is a COPY of the planned one, never extra', () => {
      // Final review I1: the write lands in the definition, so every placement gains the joint (inv 46); that is not a joint a
      // union completed. Two parts of one carcase, placed as i1 and i2; only i1's pair selected.
      const d: Definition = { id: 'd', boards: looseCarcase(), instances: [], hardware: [] };
      const inst = (id: string, x: number) => ({ id, name: `Box ${id}`, definition: 'd', position: [x, 0, 0] as [number, number, number], rotation: 0 as const });
      const doc: SloydDocument = { ...linkedTableDocument(false), boards: [], definitions: [d], instances: [inst('i1', 0), inst('i2', 100)] };
      const { lp, after } = applied(doc, null, ['i1/B', 'i1/L']);
      expect(lp.joints).toBe(1);
      expect('extra' in lp).toBe(false);
      expect(looseTenonJoints(flatDocument(after))).toHaveLength(2);
    });
    it('the note: one extra, and none', () => {
      expect(looseTenonedNote(1, [], 0, [['A', 'B']])).toBe('Loose-tenoned 1 joint, and 1 more through linked parts: A – B.');
      expect(looseTenonedNote(4, [], 0, [])).toBe('Loose-tenoned 4 joints.');
    });
  });

  it('an unselected link-mate receives the union (one Shape, one list)', () => {
    const doc = withRails(linkedTableDocument(true), [PAIRS[0]!]);
    const ids = ['Rail 0', 'Front left', 'Front right'].map((n) => named(doc, n).id);
    const { lp, after } = applied(doc, null, ids);
    expect(lp.joints).toBe(2);
    for (const n of ['Back left', 'Back right']) expect(mortisesOf(named(after, n))).toHaveLength(2);
  });

  it('a skip names the entry\'s own part, never an unselected link-mate', () => {
    // 2" legs would not hold 5x30 head-on; here the 1-1/2" turn-0 legs with TWO parallel 5x30 rails: the union's opposite Dominos
    // (2 × 15 mm + clearance) clear a 1-1/2" leg, so nothing is skipped; any skip that did occur must name a SELECTED part.
    const doc = withRails(linkedTableDocument(true), [PAIRS[0]!, PAIRS[1]!]);
    const lp = plan(doc, '5x30');
    if (typeof lp === 'string') throw new Error(lp);
    const selected = new Set(worldParts(doc).map((b) => b.name));
    for (const s of lp.skipped) { expect(selected.has(s.a)).toBe(true); expect(selected.has(s.b)).toBe(true); }
  });

  it('a mirrored link-mate: the same joints as unlinked, the union fault-free', () => {
    const d0 = linkedTableDocument(false);
    const mirrored = { ...d0, boards: d0.boards.map((b) => (b.name.endsWith('right') ? { ...b, mirrored: true as const } : b)) };
    const linked = linkByRole(mirrored, new Map(mirrored.boards.map((b) => [b.id, 'leg'])));
    expect(linked.shapes).toHaveLength(1);
    const { lp, after } = applied(withRails(linked), null);
    expect(lp.skipped).toEqual([]);
    expect(lp.joints).toBe(8);
    expect(looseTenonJoints(flatDocument(after))).toHaveLength(8);
    expect(faultFree(after)).toBe(true);
    // The corner rule judged the mirrored mates' entries in the representative's frame: every leg as deep as unlinked.
    const unlinked = applied(withRails(linkedTableDocument(false)), null).after;
    const depth = mortisesOf(named(unlinked, 'Front left'))[0]!.depth;
    for (const n of LEGS) for (const m of mortisesOf(named(after, n))) expect(m.depth).toBe(depth);
    // And the world mortises are where the unlinked plan cuts them (plus the mates' on the other faces).
    const want = new Set(legSig(unlinked));
    expect(legSig(after).filter((x) => want.has(x))).toHaveLength(want.size);
  });

  it('MIXED mirrored link-mates (some faces only a mirrored mate needs): the corner rule judges them in the representative\'s frame', () => {
    for (const set of [['Back left'], ['Front right'], ['Back left', 'Back right'], ['Front right', 'Back left']]) {
      const d0 = linkedTableDocument(false);
      const m = { ...d0, boards: d0.boards.map((b) => (set.includes(b.name) ? { ...b, mirrored: true as const } : b)) };
      const linked = linkByRole(m, new Map(m.boards.map((b) => [b.id, 'leg'])));
      expect(linked.shapes).toHaveLength(1);
      const { lp, after } = applied(withRails(linked), null);
      expect(lp.skipped).toEqual([]);
      expect(lp.joints).toBe(8);
      expect(looseTenonJoints(flatDocument(after))).toHaveLength(8);
      for (const n of LEGS) expect(mortisesOf(named(after, n))).toHaveLength(4);
      expect(faultFree(after)).toBe(true);
    }
  });

  it('STORED aprons on the Shape (Add apron, front): the side rails meet BOTH stored width-face mortises and are shortened clear of both (fu 940)', () => {
    // Before fu 940, fu 922 shortened a new mortise against exactly ONE stored mortise; on turn-0 linked legs Add apron's union leaves
    // both width faces on every leg, so each side joint was skipped (`would meet`). Now every one is cleared.
    for (const set of [[], ['Back left']]) {
      const d0 = linkedTableDocument(false);
      const m = { ...d0, boards: d0.boards.map((b) => (set.includes(b.name) ? { ...b, mirrored: true as const } : b)) };
      let d = linkByRole(m, new Map(m.boards.map((b) => [b.id, 'leg'])));
      d = addLooseApron(d, 'Front left', 'Front right');
      const doc = withRails(d, [PAIRS[2]!, PAIRS[3]!]);
      const ids = ['Rail 0', 'Rail 1', ...LEGS].map((n) => named(doc, n).id);
      const { lp, after } = applied(doc, null, ids);
      expect(lp.skipped).toEqual([]);
      expect(lp.joints).toBe(4);
      expect(faultFree(after)).toBe(true);
      expect(looseTenonJoints(flatDocument(after))).toHaveLength(6);
      for (const n of LEGS) expect(localSig(named(after, n))).toEqual(localSig(named(after, 'Front left')));
    }
  });

  describe('fu 940: fu 922 clears SEVERAL existing mortises', () => {
    /** Turn-0 legs after Add apron front, UNLINKED: every leg carries both width-face mortises as its own; the two side rails added. */
    const unlinkedTwoFaces = () => {
      const d = addLooseApron(linkedTableDocument(true), 'Front left', 'Front right');
      const un: SloydDocument = { ...d, shapes: [], boards: worldParts(d).map((b) => { const x = { ...b } as Partial<Board>; delete x.shape; return x as Board; }) };
      return withRails(un, [PAIRS[2]!, PAIRS[3]!]);
    };
    const sideIds = (d: SloydDocument) => ['Rail 0', 'Rail 1', ...LEGS].map((n) => named(d, n).id);
    it('unlinked legs with two stored width-face mortises: each side mortise is shortened clear of BOTH, every joint joins', () => {
      const doc = unlinkedTwoFaces();
      for (const n of LEGS) expect(mortisesOf(named(doc, n))).toHaveLength(2);
      const { lp, after } = applied(doc, null, sideIds(doc));
      expect(lp.skipped).toEqual([]);
      expect(lp.joints).toBe(4);
      expect(faultFree(after)).toBe(true);
      expect(looseTenonJoints(flatDocument(after))).toHaveLength(6);
    });
    it('one of the two TILTED: step 8 judges as before (the side joint at that leg is skipped, would meet)', () => {
      const doc0 = unlinkedTwoFaces();
      const fl = named(doc0, 'Front left');
      const doc = { ...doc0, boards: (doc0.boards as Board[]).map((b) => (b.id === fl.id
        ? { ...b, mortises: mortisesOf(b).map((m, i) => (i === 0 ? { ...m, tiltAlong: 0.1 } : m)) } : b)) };
      const lp = plan(doc, null, sideIds(doc));
      if (typeof lp === 'string') throw new Error(lp);
      expect(lp.skipped.map((x) => `${x.a}/${x.b}`)).toEqual(['Rail 0/Front left']);
      expect(lp.skipped[0]!.reason).toMatch(/would meet another mortise/);
    });
  });

  describe('fu 940: Add apron then Loose tenon the joints on linked legs (a spare union mortise is RE-USED)', () => {
    const MIRROR_BACK_LEFT = () => {
      const d0 = linkedTableDocument(false);
      const m = { ...d0, boards: d0.boards.map((b) => (b.name === 'Back left' ? { ...b, mirrored: true as const } : b)) };
      return linkByRole(m, new Map(m.boards.map((b) => [b.id, 'leg'])));
    };
    const CASES = [...ARRANGEMENTS.map(([n, mk]) => [n, mk] as const), ['mixed mirrored (Back left)', MIRROR_BACK_LEFT] as const];
    /** Add apron the front (Ruling: the user's order A), then plain rails at the other three. */
    const orderA = (make: () => SloydDocument, domino: DominoSize | null) =>
      withRails(addLooseApron(make(), 'Front left', 'Front right', domino ? { domino } : {}), PAIRS.slice(1));
    /** Loose tenon the front first, then Add apron the other three (already worked before fu 940). */
    const orderB = (make: () => SloydDocument, domino: DominoSize | null) => {
      let d = applied(withRails(make(), [PAIRS[0]!]), domino).after;
      for (const [a, b] of PAIRS.slice(1)) d = addLooseApron(d, a, b, domino ? { domino } : {});
      return d;
    };
    /** The three plain rails and the four legs (the front apron is already joined: selecting it only adds its two skips). */
    const railsAndLegs = (d: SloydDocument) => worldParts(d).filter((b) => b.name.startsWith('Rail') || LEGS.includes(b.name)).map((b) => b.id);
    const storedSig = (d: SloydDocument) => worldParts(d).flatMap((b) => mortisesOf(b).map((m) => ({ part: b.id, m })));

    for (const [name, make] of CASES) {
      for (const domino of [null, '5x30'] as const) {
        it(`${name}, ${domino ?? 'shop-made'}: order A joins 6 more (8 in all), fault-free; every stored mortise kept, id and numbers`, () => {
          const doc = orderA(make, domino);
          const before = storedSig(doc);
          const { lp, after } = applied(doc, domino, railsAndLegs(doc));
          expect(lp.skipped).toEqual([]);
          expect(lp.joints).toBe(6);
          expect('extra' in lp).toBe(false);
          expect(looseTenonJoints(flatDocument(after))).toHaveLength(8);
          expect(faultFree(after)).toBe(true);
          const now = worldParts(after);
          for (const { part, m } of before) {
            const kept = mortisesOf(now.find((b) => b.id === part)!).find((x) => x.id === m.id);
            expect(kept && mortisesAgree(kept, m)).toBe(true);
          }
          // Order B already gave 8; measured 2026-12-04, the two orders cut the SAME leg mortises (world place, depth, size).
          const b = orderB(make, domino);
          expect(looseTenonJoints(flatDocument(b))).toHaveLength(8);
          expect(legSig(after)).toEqual(legSig(b));
        });
      }
    }

    /** Turn 0 shop-made, order A: the back legs' spare (the union's copy of the front apron's mortise) on the back rail's contact. */
    const spare = (d: SloydDocument) => {
      const bl = named(d, 'Back left');
      const flat = flatDocument(d);
      const paired = new Set(looseTenonJoints(flat).flatMap((j) => j.pairs.flatMap((p) => [`${flat.boards[j.a]!.id}|${p.ma}`, `${flat.boards[j.b]!.id}|${p.mb}`])));
      return mortisesOf(bl).find((m) => m.face === 'width' && m.from === 'max' && !paired.has(`${bl.id}|${m.id}`))!;
    };
    const backRailSkip = (lp: { skipped: { a: string; b: string; reason: string }[] }) => lp.skipped.filter((x) => x.a === 'Rail 0' || x.b === 'Rail 0');

    it('a TYPED depth equal to the spare\'s re-uses it; a sixteenth deeper skips both back-rail joints, named', () => {
      const doc = orderA(() => linkedTableDocument(true), null);
      const c = mortiseClearance(doc.units);
      const h = spare(doc).depth! - c;
      const same = looseTenonPlan(doc, railsAndLegs(doc), { ...FIELDS(null), depth: h });
      if (typeof same === 'string') throw new Error(same);
      expect(backRailSkip(same)).toEqual([]);
      const deeper = looseTenonPlan(doc, railsAndLegs(doc), { ...FIELDS(null), depth: h + 1 / 16 });
      if (typeof deeper === 'string') throw new Error(deeper);
      // Both of the back rail's joints (one per back leg): each leg's spare is not the typed depth.
      expect(backRailSkip(deeper).map((x) => [x.b, x.reason])).toEqual([
        ['Back left', 'Back left already has a different mortise there through its link — match its size and depth, or unlink Back left'], ['Back right', 'Back right already has a different mortise there through its link — match its size and depth, or unlink Back right']]);
    });

    it('on Auto, a spare DEEPER than Auto\'s depth is not re-used: the back rail is skipped, named', () => {
      const doc0 = orderA(() => linkedTableDocument(true), null);
      const id = spare(doc0).id;
      const doc: SloydDocument = { ...doc0, shapes: doc0.shapes.map((s) => ({ ...s, mortises: s.mortises?.map((m) => (m.id === id ? { ...m, depth: 1.5 - 0.25 } : m)) })) };
      const lp = plan(doc, null, railsAndLegs(doc));
      if (typeof lp === 'string') throw new Error(lp);
      // Back left's spare is deeper than Auto: not re-used. The deepened mortise is the Shape's, so on Back right it now reaches
      // across from the outer face into the contact's spare: that joint meets it (named as a meet, honestly).
      expect(backRailSkip(lp).map((x) => [x.b, x.reason])).toEqual([
        ['Back left', 'Back left already has a different mortise there through its link — match its size and depth, or unlink Back left'],
        ['Back right', "its mortise in Back right's width min edge would meet another mortise, slot, hole or tenon in Back right"]]);
    });

    it('ONE TO ONE: a typed Count of 2 against each leg\'s one spare re-uses nothing (never one re-used and one appended)', () => {
      const doc = orderA(() => linkedTableDocument(true), null);
      const lp = looseTenonPlan(doc, railsAndLegs(doc), { ...FIELDS(null), count: 2 });
      if (typeof lp === 'string') throw new Error(lp);
      expect(backRailSkip(lp).map((x) => [x.b, x.reason])).toEqual([
        ['Back left', 'Back left already has a different mortise there through its link — match its size and depth, or unlink Back left'], ['Back right', 'Back right already has a different mortise there through its link — match its size and depth, or unlink Back right']]);
      const after = applyLooseTenons(doc, lp);
      for (const n of ['Back left', 'Back right']) expect(mortisesOf(named(after, n)).filter((m) => m.face === 'width')).toHaveLength(2);
    });

    it('only the back rail and Back left selected: that joint re-uses Back left\'s spare; nothing else is joined or reported', () => {
      const doc = orderA(() => linkedTableDocument(true), null);
      const before = mortisesOf(named(doc, 'Back left')).length;
      const { lp, after } = applied(doc, null, ['Rail 0', 'Back left'].map((n) => named(doc, n).id));
      expect(lp.skipped).toEqual([]);
      expect(lp.joints).toBe(1);
      expect('extra' in lp).toBe(false);
      expect(mortisesOf(named(after, 'Back left'))).toHaveLength(before);
      expect(looseTenonJoints(flatDocument(after))).toHaveLength(3);
      expect(faultFree(after)).toBe(true);
    });

    it('a re-using Domino joint that meets a mortise in the RAIL is never staggered (it would leave the stored leg mortise): skipped, named honestly', () => {
      // Final review I2: without the guard the rail-side Domino was staggered, the re-used leg entry moved off its stored mortise and
      // step 10 threw.
      const wide = { ...LOOSE_TABLE, width: 5 };
      let d = addLooseApron(linkedTableDocument(true), 'Front left', 'Front right', { domino: '5x30', width: 5 });
      const base = linkedTableDocument(false);
      const p = apronPlan(base, pairNamed(base, 'Back left', 'Back right'), wide);
      if (typeof p === 'string') throw new Error(p);
      const rail: Board = { ...p.apron, name: 'Rail 0', mortises: [
        { id: 'top', face: 'width', from: 'max', along: 'length', alongFrom: 'min', station: 0.45, acrossFrom: 'min', inset: 0.375, long: 0.5, short: 0.25, depth: 2.2 }] };
      d = insertItems(d, null, { boards: [rail] });
      const lp = looseTenonPlan(d, ['Rail 0', 'Back left', 'Back right'].map((n) => named(d, n).id), FIELDS('5x30'));
      if (typeof lp === 'string') throw new Error(lp);
      const left = lp.skipped.find((x) => x.b === 'Back left');
      expect(left?.reason).toBe('its Dominos would meet a mortise already in Rail 0 and can\'t be offset, since they use Back left\'s existing mortise (try a shorter size, or move the other mortise)');
      expect(() => applyLooseTenons(d, lp)).not.toThrow();
    });

    it('DOUBLED rows: Loose tenon the front with Rows 2, then the other three: each side re-uses BOTH spare rows (final review M3)', () => {
      const thick = (doc: SloydDocument, pairs: readonly Pair[], from: number) => {
        const base = linkedTableDocument(false);
        return insertItems(doc, null, { boards: pairs.map(([a, b], i) => {
          const p = apronPlan(base, pairNamed(base, a, b), { ...LOOSE_TABLE, thickness: 1.25 });
          if (typeof p === 'string') throw new Error(p);
          const x: Board = { ...p.apron, name: `Rail ${from + i}` };
          delete (x as Partial<Board>).mortises;
          return x;
        }) });
      };
      const rows2 = { ...FIELDS('5x30'), rows: 2 as const };
      const d0 = thick(linkedTableDocument(true), [PAIRS[0]!], 0);
      const first = looseTenonPlan(d0, worldParts(d0).map((b) => b.id), rows2);
      if (typeof first === 'string') throw new Error(first);
      expect(first.doubled).toBe(2);
      const d1 = thick(applyLooseTenons(d0, first), PAIRS.slice(1), 1);
      const before = mortisesOf(named(d1, 'Back left')).length;
      const ids = worldParts(d1).filter((b) => b.name !== 'Rail 0').map((b) => b.id);
      const lp = looseTenonPlan(d1, ids, rows2);
      if (typeof lp === 'string') throw new Error(lp);
      expect(lp.skipped).toEqual([]);
      expect(lp.joints).toBe(6);
      const after = applyLooseTenons(d1, lp);
      expect(looseTenonJoints(flatDocument(after))).toHaveLength(8);
      expect(faultFree(after)).toBe(true);
      // The back rail's two rows on each back leg are the spare rows re-used: the back legs gained only the side rails' rows.
      expect(mortisesOf(named(after, 'Back left')).length - before).toBe(mortisesOf(named(after, 'Front left')).length - mortisesOf(named(d1, 'Front left')).length);
    });

    it('unchanged: UNLINKED legs with a spare mortise on the contact still skip `already joined`', () => {
      const d = addLooseApron(linkedTableDocument(true), 'Front left', 'Front right');
      const un: SloydDocument = { ...d, shapes: [], boards: worldParts(d).map((b) => { const x = { ...b } as Partial<Board>; delete x.shape; return x as Board; }) };
      const lp = plan(withRails(un, PAIRS.slice(1)), null);
      if (typeof lp === 'string') throw new Error(lp);
      expect(backRailSkip(lp).map((x) => x.reason)).toEqual(["Back left's width max edge is already joined", "Back right's width min edge is already joined"]);
    });
  });

  it('unchanged: a definition placed twice still refuses as today', () => {
    const doc = placedTwiceTableDocument();
    const lp = plan(withRails(doc), null);
    expect(lp).toMatchInlineSnapshot(`"Legs › Front left's partner is outside Legs, so Legs's other copies would get a mortise with no tenon — loose tenon the copies together or make this one unique."`);
  });
});

// Loose tenon AGAIN over linked parts (fu 941, spec `2026-12-04-sloyd-loose-again-linked-design.md`): Again plans the union too.
describe('Loose tenon again over linked parts (fu 941)', () => {
  const ALL = (d: SloydDocument) => worldParts(d).map((b) => b.id);
  const legsAnd = (d: SloydDocument, part: string) => worldParts(d).filter((b) => LEGS.includes(b.name) || b.name === part).map((b) => b.id);
  const opt = (domino: DominoSize | null) => (domino ? { domino } : {});
  const TABLES = [
    ['rails', (make: () => SloydDocument, domino: DominoSize | null) => applied(withRails(make()), domino).after],
    ['Add apron x4', (make: () => SloydDocument, domino: DominoSize | null) => {
      let d = make();
      for (const [a, b] of PAIRS) d = addLooseApron(d, a, b, opt(domino));
      return d;
    }],
    ['fu 940 mix', (make: () => SloydDocument, domino: DominoSize | null) =>
      applied(withRails(addLooseApron(make(), 'Front left', 'Front right', opt(domino)), PAIRS.slice(1)), domino).after],
  ] as const;
  for (const [table, build] of TABLES) {
    for (const [name, make] of ARRANGEMENTS) {
      for (const domino of [null, '5x30'] as const) {
        it(`${table}, ${name}, ${domino ?? 'shop-made'}: Again over everything re-plans all 8, every leg alike, fault-free`, () => {
          const d = build(make, domino);
          const r = looseAgainPlan(d, ALL(d), FIELDS(domino));
          if (typeof r === 'string') throw new Error(r);
          expect(r.joints).toBe(8);
          expect(r.skipped).toEqual([]);
          expect(r.extra).toBeUndefined();
          const after = applyLooseTenons(d, r);
          expect(looseTenonJoints(flatDocument(after))).toHaveLength(8);
          const legs = LEGS.map((n) => named(after, n));
          for (const l of legs) expect(localSig(l)).toEqual(localSig(legs[0]!));
          expect(faultFree(after)).toBe(true);
        });
      }
    }
  }

  it('quarter-turned, legs + Rail 0 on Auto: 2 re-planned; the joints the union rewrote as exact twins are NOT reported as extra', () => {
    const d = applied(withRails(quarterTurnedLinkedTableDocument()), null).after;
    const r = looseAgainPlan(d, legsAnd(d, 'Rail 0'), FIELDS(null));
    if (typeof r === 'string') throw new Error(r);
    expect(r.joints).toBe(2);
    expect(r.skipped).toEqual([]);
    expect(r.extra).toBeUndefined();
    const after = applyLooseTenons(d, r);
    expect(looseTenonJoints(flatDocument(after))).toHaveLength(8);
    // The link is kept whole: one Shape, every leg alike (a strip or write of SOME users would regroup them into two).
    expect(after.shapes).toHaveLength(d.shapes.length);
    const legs = LEGS.map((n) => named(after, n));
    for (const l of legs) expect(l.shape).toBe(legs[0]!.shape);
  });

  it('turn 0, legs + Rail 0, typed Width and Thickness: Rail 0\'s leg mortises ARE Rail 1\'s (one stored mortise each), so both joints are kept and named', () => {
    const d = applied(withRails(linkedTableDocument(true)), null).after;
    const sel = legsAnd(d, 'Rail 0');
    const r = looseAgainPlan(d, sel, { ...FIELDS(null), width: 1, thickness: 0.25 });
    if (typeof r === 'string') throw new Error(r);
    expect(r.joints).toBe(0);
    expect(r.skipped.map((x) => `${x.a} – ${x.b}: ${x.reason}`)).toMatchInlineSnapshot(`
      [
        "Rail 0 – Front left: it shares a mortise with Back left – Rail 1 through linked parts; select that joint too, or unlink Back left — its old loose tenons are kept",
        "Rail 0 – Front right: it shares a mortise with Back right – Rail 1 through linked parts; select that joint too, or unlink Back right — its old loose tenons are kept",
      ]
    `);
    expect(twinned(d, applyLooseTenons(d, r), protectedHalves(d, sel))).toEqual([]);
  });

  for (const [name, make] of ARRANGEMENTS) {
    it(`${name}, legs + Rails 0 and 1, typed Width and Thickness: what the selection's re-plan changes is the selection's own; the link stays ONE Shape`, () => {
      const d = applied(withRails(make()), null).after;
      const sel = worldParts(d).filter((b) => LEGS.includes(b.name) || b.name === 'Rail 0' || b.name === 'Rail 1').map((b) => b.id);
      const r = looseAgainPlan(d, sel, { ...FIELDS(null), width: 1, thickness: 0.25 });
      if (typeof r === 'string') throw new Error(r);
      expect({ joints: r.joints, kept: r.skipped.length }).toEqual(name === 'quarter-turned' ? { joints: 0, kept: 4 } : { joints: 4, kept: 0 });
      const after = applyLooseTenons(d, r);
      expect(after.shapes).toHaveLength(1);
      const legs = LEGS.map((n) => named(after, n));
      for (const l of legs) expect(localSig(l)).toEqual(localSig(legs[0]!));
      expect(twinned(d, after, protectedHalves(d, sel))).toEqual([]);
      expect(looseTenonJoints(flatDocument(after))).toHaveLength(8);
      expect(faultFree(after)).toBe(true);
    });
  }

  it('turn 0, legs + Rail 0 on AUTO, shop-made: still kept (final review I1): re-planned alone, Rail 0\'s leg mortise is shortened only against the stored side mortises (fu 922), so it comes out deeper than the shared one the first pass shortened evenly — not an exact twin', () => {
    const d = applied(withRails(linkedTableDocument(true)), null).after;
    const sel = legsAnd(d, 'Rail 0');
    const r = looseAgainPlan(d, sel, FIELDS(null));
    if (typeof r === 'string') throw new Error(r);
    expect(r.joints).toBe(0);
    expect(r.skipped.map((x) => `${x.a} – ${x.b}: ${x.reason}`)).toMatchInlineSnapshot(`
      [
        "Rail 0 – Front left: it shares a mortise with Back left – Rail 1 through linked parts; select that joint too, or unlink Back left — its old loose tenons are kept",
        "Rail 0 – Front right: it shares a mortise with Back right – Rail 1 through linked parts; select that joint too, or unlink Back right — its old loose tenons are kept",
      ]
    `);
    // The advice works: with Rail 1 selected too, both pairs re-plan and nothing is kept.
    const both = looseAgainPlan(d, worldParts(d).filter((b) => LEGS.includes(b.name) || b.name === 'Rail 0' || b.name === 'Rail 1').map((b) => b.id), FIELDS(null));
    if (typeof both === 'string') throw new Error(both);
    expect({ joints: both.joints, kept: both.skipped.length }).toEqual({ joints: 4, kept: 0 });
  });

  for (const [label, f, domino] of [
    ['typed Width and Thickness, shop-made', { width: 1, thickness: 0.25 }, null],
    ['a picked material, shop-made', { material: 'maple' }, null],
    ['a picked material, 5x30', { material: 'maple' }, '5x30'],
  ] as const) {
    it(`quarter-turned, legs + Rail 0, ${label}: a joint whose re-plan would change a shared mortise is KEPT and named; every other joint's mortises untouched`, () => {
      const d = applied(withRails(quarterTurnedLinkedTableDocument()), domino).after;
      const sel = legsAnd(d, 'Rail 0');
      const r = looseAgainPlan(d, sel, { ...FIELDS(domino), ...f });
      if (typeof r === 'string') throw new Error(r);
      expect(r.skipped.length).toBeGreaterThan(0);
      expect(r.skipped.map((x) => x.reason)).toMatchInlineSnapshot(`
        [
          "it shares a mortise with Front right – Rail 3 through linked parts; select that joint too, or unlink Front right — its old loose tenons are kept",
          "it shares a mortise with Front left – Rail 2 through linked parts; select that joint too, or unlink Front left — its old loose tenons are kept",
        ]
      `);
      const after = applyLooseTenons(d, r);
      expect(after.shapes).toHaveLength(1);
      expect(twinned(d, after, protectedHalves(d, sel))).toEqual([]);
      expect(looseTenonJoints(flatDocument(after))).toHaveLength(8);
      expect(faultFree(after)).toBe(true);
    });
  }

  it('quarter-turned, legs + Rail 0, 5x30, typed Width and Thickness: a Domino keeps its size, so nothing shared changes and nothing is kept', () => {
    const d = applied(withRails(quarterTurnedLinkedTableDocument()), '5x30').after;
    const r = looseAgainPlan(d, legsAnd(d, 'Rail 0'), { ...FIELDS('5x30'), width: 1, thickness: 0.25 });
    if (typeof r === 'string') throw new Error(r);
    expect(r.skipped).toEqual([]);
    expect(r.joints).toBe(2);
  });
});

/** Every half of a recognised loose pair NOT between two parts of `sel`, as (world part id, mortise): what Again must not change. */
function protectedHalves(d: SloydDocument, sel: readonly string[]): { part: string; m: import('./types').Mortise }[] {
  const flat = flatDocument(d);
  const picked = new Set(sel);
  return looseTenonJoints(flat).flatMap((j) => {
    const [a, b] = [flat.boards[j.a]!, flat.boards[j.b]!];
    if (picked.has(a.id) && picked.has(b.id)) return [];
    return j.pairs.flatMap((p) => [{ part: a.id, m: mortisesOf(a).find((m) => m.id === p.ma)! }, { part: b.id, m: mortisesOf(b).find((m) => m.id === p.mb)! }]);
  });
}
/** The protected halves with no exact twin (every field but `id`, numbers to 1e-9) on their own world part in `after`. */
function twinned(_d: SloydDocument, after: SloydDocument, halves: readonly { part: string; m: import('./types').Mortise }[]): string[] {
  const same = (x: import('./types').Mortise, y: import('./types').Mortise) => {
    const keys = new Set([...Object.keys(x), ...Object.keys(y)].filter((k) => k !== 'id'));
    return [...keys].every((k) => {
      const [u, v] = [(x as unknown as Record<string, unknown>)[k], (y as unknown as Record<string, unknown>)[k]];
      return typeof u === 'number' && typeof v === 'number' ? Math.abs(u - v) <= 1e-9 : u === v;
    });
  };
  const world = new Map(worldParts(after).map((b) => [b.id, b]));
  return halves.filter((h) => !mortisesOf(world.get(h.part)!).some((m) => same(m, h.m))).map((h) => `${world.get(h.part)!.name} ${h.m.id}`);
}
