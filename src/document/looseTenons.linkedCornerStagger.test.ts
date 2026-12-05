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
import { LOOSE_TABLE, placedTwiceTableDocument, quarterTurnedLinkedTableDocument, turnedLinkedTableDocument } from './apronLooseFixture';
import { linkByRole } from './roleLinks';

/*
 * Linked tables, shop-made loose tenons (fu 951): the snapshots below were taken on
 * MASTER's code, before the change. Every one except the typed-Width one must stay green through the round; the stray counter
 * (`strays`) is what later tasks assert reads 0.
 */

type Pair = readonly [string, string];
const PAIRS: readonly Pair[] = [['Front left', 'Front right'], ['Back left', 'Back right'], ['Front left', 'Back left'], ['Front right', 'Back right']];
const FIELDS: LooseFields = { thickness: null, width: null, depth: null, count: null, domino: null, material: null, rows: null, ends: null };
const ALL = (d: SloydDocument) => worldParts(d).map((b) => b.id);
type Legs = 'unlinked' | 'linked' | 'turned' | 'quarter';

/** The table's legs per `legs`, with four plain rails `Rail 0..3`, `width` × `thickness`, where Add apron would put each pair's apron
 *  (planned on the UNLINKED table, its mortises dropped; `looseTenons.cornerStagger.test.ts`' `railTable`). */
function railTable(width: number, thickness: number, legs: Legs): SloydDocument {
  return insertItems(legBase(legs), null, { boards: railsFor(width, thickness) });
}
function railsFor(width: number, thickness: number): Board[] {
  const base = linkedTableDocument(false);
  return PAIRS.map(([a, b], i) => {
    const p = apronPlan(base, pairNamed(base, a, b), { ...LOOSE_TABLE, width, thickness });
    if (typeof p === 'string') throw new Error(p);
    const x: Board = { ...p.apron, name: `Rail ${i}` };
    delete (x as Partial<Board>).mortises;
    return x;
  });
}
const legBase = (legs: Legs): SloydDocument =>
  legs === 'quarter' ? quarterTurnedLinkedTableDocument() : legs === 'turned' ? turnedLinkedTableDocument() : linkedTableDocument(legs === 'linked');

/** Rail 0 + Rail 1 one Shape, Rail 2 + Rail 3 another. */
function linkRails(d: SloydDocument): SloydDocument {
  const roles = new Map<string, string>();
  for (const b of d.boards) if (b.name === 'Rail 0' || b.name === 'Rail 1') roles.set(b.id, 'r0'); else if (b.name.startsWith('Rail')) roles.set(b.id, 'r1');
  return linkByRole(d, roles);
}

/** Stored mortises no recognised loose pair uses on ANY world part of their storage key (a Shape's id, else the board). */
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
const rows2 = (T: number | null): LooseFields => ({ ...FIELDS, thickness: T, rows: 2 });
const planOf = (d: SloydDocument, f: LooseFields, opts?: Record<string, unknown>) => looseTenonPlan(d, ALL(d), f, opts as never);

/** What a plan writes, for a snapshot: the joints, the skips, and every part's mortises after writing (ids are minted: stripped). */
function written(d: SloydDocument, f: LooseFields) {
  const lp = planOf(d, f);
  if (typeof lp === 'string') return lp;
  return {
    joints: lp.joints, skipped: lp.skipped,
    mortises: worldParts(applyLooseTenons(d, lp)).map((b) => [b.name, mortisesOf(b).map(({ id: _id, ...m }) => m)]),
  };
}

const LEGS: readonly Legs[] = ['linked', 'turned', 'quarter'];
const WIDTHS = [3, 4, 8, 9];
const THICKS = [1, 1.5];
/** Every table of the matrix: legs × (rails linked or not) × width × thickness. */
function* tables() {
  for (const legs of LEGS) for (const linked of [false, true]) for (const w of WIDTHS) for (const t of THICKS) {
    const d = railTable(w, t, legs);
    yield { name: `${legs} ${linked ? 'linked rails' : 'plain rails'} ${w}x${t}`, d: linked ? linkRails(d) : d };
  }
}

describe('byte for byte (fu 951): linked plans outside the change, master\'s snapshot', () => {
  const CASES: readonly [string, LooseFields][] = [
    ['rows Auto', { ...FIELDS, rows: null }],
    ['rows 1', { ...FIELDS, rows: 1 }],
    ['domino 5x30 rows 2', { ...FIELDS, domino: '5x30', rows: 2 }],
    ['rows 2 width 1', { ...FIELDS, rows: 2, width: 1 }],
  ];
  for (const [label, f] of CASES) {
    it(`${label}: the linked matrix is master's plan`, () => {
      for (const { name, d } of tables()) expect(written(d, f)).toMatchSnapshot(`${name} ${label}`);
    });
  }

  /** The WHOLE table (four legs and four rails, 4x1.5) as ONE definition placed twice: every partner is inside the definition. */
  function definitionTable(): SloydDocument {
    const d = insertItems(linkedTableDocument(false), null, { boards: railsFor(4, 1.5) });
    return migrateDocument({ ...d, boards: [], definitions: [{ id: 'd', boards: d.boards, instances: [], hardware: [] }], instances: [
      { id: 'i1', name: 'Table', definition: 'd', position: [0, 0, 0], rotation: 0 },
      { id: 'i2', name: 'Table', definition: 'd', position: [60, 0, 0], rotation: 0 },
    ] });
  }
  for (const [label, f] of [['rows 2 T 0.25', rows2(0.25)], ['rows Auto', { ...FIELDS, rows: null }], ['domino 5x30 rows 2', { ...FIELDS, domino: '5x30', rows: 2 }]] as const) {
    it(`a definition table (legs and rails in one definition, placed twice), ${label}: master's plan`, () => {
      expect(written(definitionTable(), f)).toMatchSnapshot(`definition table 4x1.5 ${label}`);
    });
  }

  // Pins the REFUSAL only (legs in the definition, rails outside it); the definition-table snapshots above pin a plan master makes.
  it('a definition-copies table (four legs placed twice, rails 4x1.5): master\'s refusal', () => {
    const d = insertItems(placedTwiceTableDocument(), null, { boards: railsFor(4, 1.5) });
    expect(written(d, rows2(0.25))).toMatchSnapshot('definition copies 4x1.5 rows 2 T 0.25');
  });
});

describe('the stray counter (fu 951)', () => {
  it('strays: master leaves none on the linked matrix', () => {
    for (const { name, d } of tables()) {
      const lp = planOf(d, rows2(0.25));
      if (typeof lp === 'string') throw new Error(`${name}: ${lp}`);
      expect(strays(applyLooseTenons(d, lp)), name).toBe(0);
    }
  });
});

describe('Q6 (fu 951): no tier-1 shift into a definition\'s storage', () => {
  /*
   * A pin, not a red test: Q6 is UNREACHABLE on master. A joint touching a definition copy needs its partner inside the same
   * definition (master refuses a definition of rails alone, "partner is outside"), so the corner part is itself a copy, which
   * `unstaggered(b)` already refuses. The `definitionShared` gate in `shopStagger` is a latent guard (the spec rules it in).
   * Here: with Rows 2 on the whole-table definition, the plan is fault-free, strays nothing, and every definition copy shares one
   * set of mortises (the same storage), none shifted off its unstaggered station (the snapshots above pin the stations).
   */
  it('Q6: a later joint whose FAR side is a definition copy is never tier-1 shifted', () => {
    const d = (() => {
      const base = insertItems(linkedTableDocument(false), null, { boards: railsFor(4, 1.5) });
      return migrateDocument({ ...base, boards: [], definitions: [{ id: 'd', boards: base.boards, instances: [], hardware: [] }], instances: [
        { id: 'i1', name: 'Table', definition: 'd', position: [0, 0, 0], rotation: 0 },
        { id: 'i2', name: 'Table', definition: 'd', position: [60, 0, 0], rotation: 0 },
      ] });
    })();
    const lp = planOf(d, rows2(0.25));
    if (typeof lp === 'string') throw new Error(lp);
    const after = applyLooseTenons(d, lp);
    expect(faultFree(after)).toBe(true);
    expect(strays(after)).toBe(0);
    const parts = worldParts(after);
    const byName = new Map<string, string>();
    for (const b of parts) {
      const sig = JSON.stringify(mortisesOf(b).map(({ id: _id, ...m }) => m));
      const first = byName.get(b.name);
      if (first === undefined) byName.set(b.name, sig); else expect(sig, b.name).toBe(first);
    }
  });
});
