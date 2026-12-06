import { describe, expect, it } from 'vitest';
import type { Board, SloydDocument } from './types';
import { applyLooseTenons, looseTenonPlan, type LooseFields } from './looseTenonPlan';
import { mortiseFaults, mortisesOf } from './mortises';
import { flatDocument, worldParts } from './tree';
import { looseTenonJoints } from './looseTenons';
import { insertItems } from './treeOps';
import { storageKey } from './treeEdit';
import { migrateDocument } from './document';
import { apronPlan } from './aprons';
import { linkedTableDocument, pairNamed } from './apronTenonsFixture';
import { LOOSE_TABLE, quarterTurnedLinkedTableDocument, turnedLinkedTableDocument } from './apronLooseFixture';
import { oneTargetPerGroup } from './splines';
import { looseLinkedDisagree } from './looseTenonText';

/*
 * Fu 958: a definition placed twice, the second copy TURNED, at a loose-tenon action. Both copies plan the same mortises, but each
 * copy's list is ordered by joint, and the turned copy meets its joints end-reversed, so its list came out in the other order. The
 * link post-condition (`oneTargetPerGroup`) compared position by position and refused "would give them different mortises".
 * Master refused at Rows 1 (and, at Rows 2, skipped the joints before the post-condition); fu 951 made them reach it at Rows 2.
 */

type Legs = 'unlinked' | 'linked' | 'turned' | 'quarter';
const PAIRS = [['Front left', 'Front right'], ['Back left', 'Back right'], ['Front left', 'Back left'], ['Front right', 'Back right']] as const;
const FIELDS: LooseFields = { thickness: null, width: null, depth: null, count: null, domino: null, material: null, rows: null, ends: null };

function railsFor(fb: number, sides: number, thickness: number): Board[] {
  const base = linkedTableDocument(false);
  return PAIRS.map(([a, b], i) => {
    const p = apronPlan(base, pairNamed(base, a, b), { ...LOOSE_TABLE, width: i < 2 ? fb : sides, thickness });
    if (typeof p === 'string') throw new Error(p);
    const x: Board = { ...p.apron, name: `Rail ${i}` };
    delete (x as Partial<Board>).mortises;
    return x;
  });
}
const legBase = (legs: Legs): SloydDocument =>
  legs === 'quarter' ? quarterTurnedLinkedTableDocument() : legs === 'turned' ? turnedLinkedTableDocument() : linkedTableDocument(legs === 'linked');

/** The front and back rails ONE definition placed twice, the back copy turned `turn`, at the back rail's place; the side rails plain. */
function frontBackDefinition(legs: Legs, turn: 0 | 180, fb: number, sides: number, t: number): SloydDocument {
  const rails = railsFor(fb, sides, t);
  const [r0, r1] = [rails[0]!, rails[1]!];
  const base = insertItems(legBase(legs), null, { boards: [rails[2]!, rails[3]!] });
  const make = (p1: [number, number, number]) => migrateDocument({ ...base, definitions: [{ id: 'fb', boards: [{ ...r0, name: 'Def rail', position: [0, 0, 0] }], instances: [], hardware: [] }], instances: [
    { id: 'i0', name: 'Rail 0', definition: 'fb', position: r0.position, rotation: 0 },
    { id: 'i1', name: 'Rail 1', definition: 'fb', position: p1, rotation: turn },
  ] });
  const second = (d: SloydDocument) => worldParts(d).filter((b) => b.name === 'Def rail')[1]!.position;
  const got = second(make([...r1.position]));
  const d = make(r1.position.map((v, k) => v + r1.position[k]! - got[k]!) as [number, number, number]);
  expect(second(d)).toEqual(r1.position);
  return d;
}

/** Stored mortises no recognised loose pair uses on ANY world part of their storage key (a Shape's id, else the board's storage). */
function strays(d: SloydDocument): number {
  const flat = flatDocument(d);
  const used = new Map<string, Set<string>>();
  const key = (i: number) => { const b = flat.boards[i]!; return b.shape !== undefined ? 'shape:' + b.shape : 'k:' + (storageKey(d, b.id) ?? b.id); };
  const mark = (i: number, id: string) => { const k = key(i); (used.get(k) ?? used.set(k, new Set()).get(k)!).add(id); };
  for (const j of looseTenonJoints(flat)) for (const q of j.pairs) { mark(j.a, q.ma); mark(j.b, q.mb); }
  const seen = new Set<string>(); let n = 0;
  flat.boards.forEach((b, i) => { const k = key(i); if (seen.has(k)) return; seen.add(k); n += mortisesOf(b).filter((m) => !used.get(k)?.has(m.id)).length; });
  return n;
}
const faultFree = (d: SloydDocument) => worldParts(d).every((b) => mortisesOf(b).every((m) => mortiseFaults(b, m, d.bandTypes).length === 0));

describe('fu 958: a TURNED definition copy at a loose-tenon action', () => {
  // The bisect layout (linked legs, 4" front/back one definition turned 180, 8" sides, 1", T 1/4"): master refused at Rows 1 and joined
  // 4 at Rows 2 (all four definition joints skipped); production refused both. Every joint joins.
  for (const rows of [1, 2] as const) {
    it(`Rows ${rows}: the bisect layout joins all 8, fault-free, no stray, nothing skipped`, () => {
      const d = frontBackDefinition('linked', 180, 4, 8, 1);
      const lp = looseTenonPlan(d, worldParts(d).map((b) => b.id), { ...FIELDS, thickness: 0.25, rows });
      if (typeof lp === 'string') throw new Error(lp);
      expect(lp.joints).toBe(8);
      expect(lp.skipped).toEqual([]);
      const after = applyLooseTenons(d, lp);
      expect(faultFree(after)).toBe(true);
      expect(strays(after)).toBe(0);
      // ONE stored list: the definition's single board carries exactly the copies' mortises (two ends × rows).
      expect((after.definitions![0]!.boards[0]! as Board).mortises).toHaveLength(2 * rows);
    });
  }
  // The scan's regressed arrangements (fu 958) the order fix clears: linked and 180-turned legs with a 180 copy.
  it('linked and turned legs: never refused, fault-free, no stray', () => {
    for (const [legs, turn] of [['linked', 180], ['turned', 180]] as const) for (const rows of [1, 2] as const) for (const T of [0.25, null]) {
      const label = `${legs} turn ${turn} rows ${rows} T ${T}`;
      const d = frontBackDefinition(legs, turn, 4, 8, 1);
      const lp = looseTenonPlan(d, worldParts(d).map((b) => b.id), { ...FIELDS, thickness: T, rows });
      expect(typeof lp, `${label}: ${String(lp)}`).not.toBe('string');
      if (typeof lp === 'string') continue;
      const after = applyLooseTenons(d, lp);
      expect(faultFree(after), label).toBe(true);
      expect(strays(after), label).toBe(0);
    }
  });
});

// KNOWN GAP (fu 959): quarter-turned legs with a TURN-0 copy. The linked legs' corner rule skips the front copy's Front right joint and
// the back copy's Back left joint, so each copy keeps a different END: a REAL disagreement, not an order, and the action is refused.
// Master joined part of the table at Rows 2 (its definition joints skipped); production and this round refuse. Pinned so a fix is seen.
describe('fu 959 (known gap): quarter-turned legs, a turn-0 copy', () => {
  it('refuses: the copies keep different ends', () => {
    for (const rows of [1, 2] as const) {
      const d = frontBackDefinition('quarter', 0, 4, 8, 1);
      expect(looseTenonPlan(d, worldParts(d).map((b) => b.id), { ...FIELDS, thickness: 0.25, rows })).toBe(looseLinkedDisagree(['Rail 0 › Def rail', 'Rail 1 › Def rail']));
    }
  });
});

describe('fu 958: oneTargetPerGroup matches a group\'s lists regardless of order', () => {
  // Two world copies of one definition board: `fresh` holds each copy's planned list; `stored` is the identity (already stored form).
  const twoCopies = () => {
    const d = frontBackDefinition('unlinked', 180, 4, 8, 1);
    const copies = worldParts(d).filter((b) => b.name === 'Def rail');
    return { d, byId: new Map(copies.map((b) => [b.id, b])), ids: copies.map((b) => b.id) };
  };
  const same = (x: readonly { v: number }[], y: readonly { v: number }[]) => x.length === y.length && x.every((a, i) => a.v === y[i]!.v);
  const refuse = (names: readonly string[]) => `refused ${names.length}`;

  it('the same items in another order agree, and every copy is given the representative\'s list', () => {
    const { d, byId, ids } = twoCopies();
    const fresh = new Map([[ids[0]!, [{ v: 1 }, { v: 2 }, { v: 2 }]], [ids[1]!, [{ v: 2 }, { v: 1 }, { v: 2 }]]]);
    expect(oneTargetPerGroup(d, byId, fresh, (_b, ks) => ks, same, (id) => id, refuse)).toBeNull();
    expect(fresh.get(ids[1]!)).toEqual([{ v: 1 }, { v: 2 }, { v: 2 }]);
  });
  it('different items still refuse (a multiset, never a set: one 1 and two 2s is not two 1s and one 2)', () => {
    const { d, byId, ids } = twoCopies();
    for (const other of [[{ v: 1 }, { v: 2 }, { v: 3 }], [{ v: 1 }, { v: 1 }, { v: 2 }], [{ v: 1 }, { v: 2 }]]) {
      const fresh = new Map([[ids[0]!, [{ v: 1 }, { v: 2 }, { v: 2 }]], [ids[1]!, other]]);
      expect(oneTargetPerGroup(d, byId, fresh, (_b, ks) => ks, same, (id) => id, refuse)).toBe('refused 2');
    }
  });
});
