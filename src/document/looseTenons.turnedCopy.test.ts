import { describe, expect, it } from 'vitest';
import type { Board, Definition, SloydDocument } from './types';
import { applyLooseTenons, looseTenonPlan, type LooseFields } from './looseTenonPlan';
import { mortiseFaults, mortisesOf } from './mortises';
import { flatDocument, worldParts } from './tree';
import { looseTenonJoints } from './looseTenons';
import { insertItems } from './treeOps';
import { storageKey } from './treeEdit';
import { createDocument, migrateDocument } from './document';
import { apronPlan } from './aprons';
import { linkedTableDocument, pairNamed } from './apronTenonsFixture';
import { LOOSE_TABLE, quarterTurnedLinkedTableDocument, turnedLinkedTableDocument } from './apronLooseFixture';
import { oneTargetPerGroup } from './splines';
import { looseCopySkip } from './looseTenonText';
import { looseCarcase } from './looseTenonFixtures';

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
function frontBackDefinition(legs: Legs, turn: 0 | 180, fb: number, sides: number, t: number, mirrored = false): SloydDocument {
  const rails = railsFor(fb, sides, t);
  const [r0, r1] = [rails[0]!, rails[1]!];
  const base = insertItems(legBase(legs), null, { boards: [rails[2]!, rails[3]!] });
  const make = (p1: [number, number, number]) => migrateDocument({ ...base, definitions: [{ id: 'fb', boards: [{ ...r0, name: 'Def rail', position: [0, 0, 0] }], instances: [], hardware: [] }], instances: [
    { id: 'i0', name: 'Rail 0', definition: 'fb', position: r0.position, rotation: 0 },
    { id: 'i1', name: 'Rail 1', definition: 'fb', position: p1, rotation: turn, ...(mirrored ? { mirrored: true as const } : {}) },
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

// Fu 959: quarter-turned linked legs with a TURN-0 copy. The legs' corner rule skips the front copy's Front right joint and the back
// copy's Back left joint, so each copy kept a different END and step 9 refused the whole action (master: refused at Rows 1, 2 joints
// at Rows 2). A joint skipped on one copy is now skipped on every copy (its twins), once the step 7–8 loop settles; the skip re-admits
// what the twin alone blamed (fu 953), so the side rails join at both ends.
describe('fu 959: quarter-turned legs, a turn-0 copy: a skip on one copy skips every copy', () => {
  for (const rows of [1, 2] as const) {
    it(`Rows ${rows}: the side rails join at both ends; every definition joint skipped, one twin in the copies' words`, () => {
      const d = frontBackDefinition('quarter', 0, 4, 8, 1);
      const lp = looseTenonPlan(d, worldParts(d).map((b) => b.id), { ...FIELDS, thickness: 0.25, rows });
      if (typeof lp === 'string') throw new Error(lp);
      expect(lp.joints).toBe(4);
      const skips = lp.skipped.map((x) => `${x.a} – ${x.b}`).sort();
      expect(skips).toEqual(['Rail 0 › Def rail – Front left', 'Rail 0 › Def rail – Front right', 'Rail 1 › Def rail – Back left', 'Rail 1 › Def rail – Back right']);
      expect(lp.skipped.find((x) => x.a === 'Rail 0 › Def rail' && x.b === 'Front left')!.reason).toBe(looseCopySkip('Rail 1 › Def rail – Back left'));
      const after = applyLooseTenons(d, lp);
      expect(looseTenonJoints(flatDocument(after))).toHaveLength(4);
      expect(faultFree(after)).toBe(true);
      expect(strays(after)).toBe(0);
      expect((after.definitions![0]!.boards[0]! as Board).mortises ?? []).toHaveLength(0);
    });
  }
});

// Fu 959 final review C1: twins are matched in the STORED frame. A carcase placed MIRRORED and plain, a bore in Top faulting both
// copies' Right–Top joints alike: the copies agree, so the plan is the parent's (6 joints, the two Right–Top faults, no copy skip).
// Keyed on the world face coordinates, a mirrored copy's reflected contacts merged Left–Top with Right–Top: 4 joints.
describe('fu 959: a MIRRORED copy\'s twins are matched in the stored frame', () => {
  it('a mirrored and a plain carcase, a bore faulting both Right–Top joints: 6 joints, no copy skip', () => {
    const T = 0.75;
    const bore = { id: 'h', face: 'thickness' as const, from: 'max' as const, diameter: 0.5, depth: 0.6, along: 'width' as const, alongFrom: 'min' as const, station: 133 / 16, count: 1, pitch: 0, acrossFrom: 'min' as const, inset: 36 - T / 2 };
    const d: Definition = { id: 'd', boards: looseCarcase({ T: { holes: [bore] } as Partial<Board> }), instances: [], hardware: [] };
    const inst = (id: string, x: number, mirrored: boolean) => ({ id, name: `Case ${id}`, definition: 'd', position: [x, 0, 0] as [number, number, number], rotation: 0 as const, ...(mirrored ? { mirrored: true as const } : {}) });
    const doc = { ...createDocument('P'), boards: [], definitions: [d], instances: [inst('i1', 100, true), inst('i2', 0, false)] } as SloydDocument;
    const lp = looseTenonPlan(doc, worldParts(doc).map((b) => b.id), FIELDS);
    if (typeof lp === 'string') throw new Error(lp);
    expect(lp.joints).toBe(6);
    expect(lp.skipped.map((x) => [x.a, x.b])).toEqual([['Case i1 › Right', 'Case i1 › Top'], ['Case i2 › Right', 'Case i2 › Top']]);
    const after = applyLooseTenons(doc, lp);
    expect(looseTenonJoints(flatDocument(after))).toHaveLength(6);
    expect(strays(after)).toBe(0);
  });
});

// The same gap through a MIRROR: the back copy mirrored and turned 180 on quarter-turned legs keeps the other END too (the parent
// refused); its twin is found in the stored frame, so 4 joints. Every other leg arrangement with the mirrored copy is the parent's.
describe('fu 959: a mirrored, turned copy on quarter-turned legs', () => {
  for (const rows of [1, 2] as const) {
    it(`Rows ${rows}: 4 joints, one copy skip, fault-free, no stray`, () => {
      const d = frontBackDefinition('quarter', 180, 4, 8, 1, true);
      const lp = looseTenonPlan(d, worldParts(d).map((b) => b.id), { ...FIELDS, thickness: 0.25, rows });
      if (typeof lp === 'string') throw new Error(lp);
      expect(lp.joints).toBe(4);
      expect(lp.skipped.filter((x) => x.reason.startsWith('the matching joint on another copy, '))).toHaveLength(1);
      const after = applyLooseTenons(d, lp);
      expect(faultFree(after)).toBe(true);
      expect(strays(after)).toBe(0);
    });
  }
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
