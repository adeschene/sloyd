import { describe, expect, it, vi } from 'vitest';
import type { Board, Mortise, SloydDocument } from './types';
import type { ButtJoint } from './biscuits';
import { applyLooseTenons, faceOffset, looseTenonPlan, type LooseFields } from './looseTenonPlan';
import { mortiseFaults, mortiseFrame, mortisesOf } from './mortises';
import { toWorld } from './snapPoints';
import { flatDocument, worldParts } from './tree';
import { looseTenonJoints } from './looseTenons';
import { looseAgainNote, looseCopySkip, looseDifferentMortise, looseNoRoomToStagger, looseWouldMeet } from './looseTenonText';
import { looseAgainPlan } from './looseAgain';
import { insertItems } from './treeOps';
import { storageKey } from './treeEdit';
import { createBoard, createDocument, migrateDocument } from './document';
import { apronPlan } from './aprons';
import { linkedTableDocument, pairNamed } from './apronTenonsFixture';
import { LOOSE_TABLE, placedTwiceTableDocument, quarterTurnedLinkedTableDocument, turnedLinkedTableDocument } from './apronLooseFixture';
import { linkByRole } from './roleLinks';

// Planner runs on linked tables: alone, the slowest case is 3.3 s (fu 968 Again) and several others 1.5-2.1 s, so a loaded run passed Vitest's
// 5 s default (fu 1015 (b)). It is legitimate work, not a needless rebuild; the matrix case below sets its own longer limit.
vi.setConfig({ testTimeout: 30_000 });

/*
 * Linked tables, shop-made loose tenons (fu 951): the snapshots below were taken on
 * MASTER's code, before the change. Every one except the typed-Width one must stay green through the round; the stray counter
 * (`strays`) is what later tasks assert reads 0. The `rows 2 width 1` snapshots were re-taken at fu 951 A (the face rule for
 * typed-2 shop-made joints on Shape users): every linked leg's thickness-face joints moved 17/16" (up then; DOWN since fix round 5, re-taken).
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

/** Every world part's mortises, ids dropped: the stored table as Again compares it. */
const asStoredAll = (d: SloydDocument) => worldParts(d).map((b) => [b.name, mortisesOf(b).map(({ id: _id, ...m }) => m)]);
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

describe('Q6 (fu 951 C): definition copies plan at least master\'s plan', () => {
  /*
   * Fu 951 C (the controller's ruling): the Q6 gate (no tier-1 shift into a definition's storage, 9610863e) is GONE. Its premise, that
   * Q6 could not be reached on master, was wrong: a definition of side rails alone, placed twice with every partner a world leg, is
   * planned by master, and fu 947's tier 1 staggers into the definition consistently (every copy gets the same mortises). Where the
   * copies would disagree, master's link post-condition refuses the whole action. The gate turned the first into 4 joints of 8 and the
   * second into 4 joints; both are master's again.
   * The whole-table definition (every partner inside it): fault-free, no stray, every copy one set of mortises.
   */
  it('a whole-table definition placed twice, Rows 2: fault-free, no stray, every copy alike', () => {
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

  /** `legs` (unlinked unless named), Rail 0 and Rail 1 plain, the side rails ONE definition (`Side rail`) placed as `Rail 2` and
   *  `Rail 3`: the second copy a translate of the first (`turn` 0) or turned 180 (`turn` 180), at Rail 3's place either way. */
  function sideRailDefinition(w: number, t: number, turn: 0 | 180, legs: Legs = 'unlinked'): SloydDocument {
    const rails = railsFor(w, t);
    const [r2, r3] = [rails[2]!, rails[3]!];
    const base = insertItems(legBase(legs), null, { boards: [rails[0]!, rails[1]!] });
    const make = (p3: [number, number, number]) => migrateDocument({ ...base, definitions: [{ id: 'sr', boards: [{ ...r2, name: 'Side rail', position: [0, 0, 0] }], instances: [], hardware: [] }], instances: [
      { id: 'i2', name: 'Rail 2', definition: 'sr', position: r2.position, rotation: 0 },
      { id: 'i3', name: 'Rail 3', definition: 'sr', position: p3, rotation: turn },
    ] });
    const second = (d: SloydDocument) => worldParts(d).filter((b) => b.name === 'Side rail')[1]!.position;
    const got = second(make([...r3.position]));
    const d = make(r3.position.map((v, k) => v + r3.position[k]! - got[k]!) as [number, number, number]);
    expect(second(d)).toEqual(r3.position);
    return d;
  }
  // Fu 952 (CLOSED with fu 958, 2026-12-06): test (iii)'s definition clause in `setWidth` is DROPPED. It was kept because, without it,
  // a TURNED copy refused the whole action ("copies' mortises disagree"); that was step 9's order bug (fu 958: the same mortises,
  // listed end-reversed). With it fixed the turned 6" copy joins all 8 (master and the clause: 4), fault-free, no stray.
  it('fu 952: a TURNED definition copy at a typed-2 corner joins all 8 (test (iii)\'s definition clause dropped)', () => {
    for (const t of THICKS) for (const T of [0.25, null]) {
      const label = `6x${t} T ${T}`;
      const d0 = sideRailDefinition(6, t, 180);
      const d = linkByRole(d0, new Map(d0.boards.filter((b) => b.name === 'Rail 0' || b.name === 'Rail 1').map((b) => [b.id, 'fb'])));
      const lp = planOf(d, rows2(T));
      if (typeof lp === 'string') throw new Error(`${label}: ${lp}`);
      expect([label, lp.joints, lp.skipped]).toEqual([label, 8, []]);
      const after = applyLooseTenons(d, lp);
      expect(looseTenonJoints(flatDocument(after)), label).toHaveLength(8);
      expect(faultFree(after), label).toBe(true);
      expect(strays(after), label).toBe(0);
    }
  });
  // Measured on master (1d418a6c, the scratch master tree, 2026-12-05) and on HEAD: equal. With the gate (9610863e..ab491f67) the
  // translate was 4 (the side joints skipped "would meet the Rail 0 – … joint's mortise") and the turned copy 4.
  // Fu 958 (ruling, 2026-12-06): the turned copy's refusal was the order bug (its copies planned the same mortises, listed end-reversed);
  // it now plans all 8 too, fault-free, no stray: a gain past master.
  it('cross-boundary: side rails one definition placed twice, 8" rails: the translate plans master\'s 8; the turned copy 8 too (fu 958)', () => {
    for (const t of THICKS) for (const T of [0.25, null]) {
      const label = `8x${t} T ${T}`;
      const d = sideRailDefinition(8, t, 0);
      const lp = planOf(d, rows2(T));
      if (typeof lp === 'string') throw new Error(`${label}: ${lp}`);
      expect([label, lp.joints, lp.skipped]).toEqual([label, 8, []]);
      const after = applyLooseTenons(d, lp);
      expect(looseTenonJoints(flatDocument(after)), label).toHaveLength(8);
      expect(faultFree(after), label).toBe(true);
      expect(strays(after), label).toBe(0);
      const turned = sideRailDefinition(8, t, 180);
      const tp = planOf(turned, rows2(T));
      if (typeof tp === 'string') throw new Error(`${label} turned: ${tp}`);
      expect([label, tp.joints, tp.skipped]).toEqual([label, 8, []]);
      const tafter = applyLooseTenons(turned, tp);
      expect(looseTenonJoints(flatDocument(tafter)), label).toHaveLength(8);
      expect(faultFree(tafter), label).toBe(true);
      expect(strays(tafter), label).toBe(0);
    }
  });
  it('cross-boundary, 4" rails: master\'s 4, the side joints skipped in master\'s words (they share their mortises)', () => {
    for (const t of THICKS) for (const T of [0.25, null]) {
      const label = `4x${t} T ${T}`;
      const d = sideRailDefinition(4, t, 0);
      const lp = planOf(d, rows2(T));
      if (typeof lp === 'string') throw new Error(`${label}: ${lp}`);
      expect([label, lp.joints]).toEqual([label, 4]);
      expect(lp.skipped.map((s) => [s.a, s.b, s.reason]), label).toEqual([
        ['Rail 2 › Side rail', 'Front left', looseNoRoomToStagger('Rail 0 – Front left', 'Front left', { shared: 'Rail 2 › Side rail' })],
        ['Rail 3 › Side rail', 'Front right', looseNoRoomToStagger('Rail 0 – Front right', 'Front right', { shared: 'Rail 3 › Side rail' })],
        ['Rail 2 › Side rail', 'Back left', looseNoRoomToStagger('Rail 1 – Back left', 'Back left', { shared: 'Rail 2 › Side rail' })],
        ['Rail 3 › Side rail', 'Back right', looseNoRoomToStagger('Rail 1 – Back right', 'Back right', { shared: 'Rail 3 › Side rail' })],
      ]);
      const after = applyLooseTenons(d, lp);
      expect(faultFree(after), label).toBe(true);
      expect(strays(after), label).toBe(0);
    }
  });
  // Fu 951 final review (Critical): the same definition on LINKED, 180-turned and quarter-turned legs, Rows 2 typed. Two fixes:
  // (a) a typed-2 shop-made joint with an entry on a definition's copy is not face-ruled (as `linkedSets` and test (iii) already
  // exclude it); (b) test (ii)'s blockers are every UNSHIFTED planned entry (a definition copy's, a typed-width or a Rows-1 joint's
  // stay centred outside any set), not only the set's own. Measured, every t and T alike:
  //   linked, turned, every turn and width: master 4 (these skips); before the fixes 8" turn 180 REFUSED the whole action
  //     ("…linked, but their joints would give them different mortises…").
  //   quarter, turn 0: master's refusal.
  //   quarter, 4" turn 180: master 4 (these skips); before the fixes 2.
  //   quarter, 8" turn 180: 6, fault-free (master 4; before the fixes the refusal): a gain past master, accepted by the controller.
  // HEAD before the fixes also gave MORE than master on two rows (linked/turned 8" turn 0: 8; quarter 4" turn 0: 2), each through a
  // face offset into a definition's copy, which (a) withdraws: master's plan there. Mutated (the fix report): reverting (a) fails
  // first at linked 8" turn 0 (8 joints); reverting (b) at quarter 4" turn 0 (2 joints, not master's refusal).
  it('linked legs, side rails one definition at turn 0 and 180 (fu 951 final review): never fewer than master', () => {
    const lt = [['Rail 2 › Side rail', 'Front left'], ['Rail 3 › Side rail', 'Front right'], ['Rail 2 › Side rail', 'Back left'], ['Rail 3 › Side rail', 'Back right']];
    const quarter4 = [['Rail 2 › Side rail', 'Front left'], ['Rail 0', 'Front right'], ['Rail 1', 'Back left'], ['Rail 3 › Side rail', 'Back right']];
    const quarter8 = [['Rail 2 › Side rail', 'Front left'], ['Rail 3 › Side rail', 'Back right']];
    // Fu 959: quarter-turned legs at turn 0 refused here (each copy kept a different end); a skip on one copy now skips its twin on
    // the other (the last two skips, in the copies' words): 4" rails join 2, 8" rails 4, where master refused.
    const twinSkips = [['Rail 3 › Side rail', 'Front right', looseCopySkip('Rail 2 › Side rail – Front left')], ['Rail 2 › Side rail', 'Back left', looseCopySkip('Rail 3 › Side rail – Back right')]];
    for (const legs of LEGS) for (const w of [4, 8]) for (const turn of [0, 180] as const) for (const t of THICKS) for (const T of [0.25, null]) {
      const label = `${legs} ${w}x${t} T ${T} turn ${turn}`;
      const d = sideRailDefinition(w, t, turn, legs);
      const lp = planOf(d, rows2(T));
      if (typeof lp === 'string') throw new Error(`${label}: ${lp}`);
      const skips = legs !== 'quarter' ? lt : w === 4 ? quarter4 : quarter8;
      const q0 = legs === 'quarter' && turn === 0;
      const met = skips.map(([a, b]) => [a, b, looseWouldMeet('Rail 0 – Front left')]);
      expect([label, lp.joints, lp.skipped.map((x) => [x.a, x.b, x.reason])])
        .toEqual([label, q0 ? (w === 4 ? 2 : 4) : skips === quarter8 ? 6 : 4, q0 ? [...met, ...twinSkips] : met]);
      const after = applyLooseTenons(d, lp);
      expect(looseTenonJoints(flatDocument(after)), label).toHaveLength(lp.joints);
      expect(faultFree(after), label).toBe(true);
      expect(strays(after), label).toBe(0);
    }
  });
});

const LEG_NAMES = ['Front left', 'Front right', 'Back left', 'Back right'];
/** Every rail–leg joint of the four-rail table, rail first (the skip lists' order of names). */
const PAIRS_ALL: [string, string][] = PAIRS.flatMap(([l, r], i) => [[`Rail ${i}`, l], [`Rail ${i}`, r]] as [string, string][]);
/** A leg's distinct world mouth-centre heights (1e-6) of its mortises entering `face`, sorted. */
const ys = (b: Board, face: 'width' | 'thickness') => [...new Set(mortisesOf(b).filter((m) => m.face === face).map((m) => {
  const c = mortiseFrame(b, m).centre;
  return Math.round(toWorld(b, { length: c[0], width: c[1], thickness: c[2] })[1] * 1e6) / 1e6;
}))].sort((x, y) => x - y);
/** Every leg: its thickness-face stations are its width-face ones moved `by` along world Y (negative: DOWN; the joints' layouts are
 *  alike). */
const offsetBy = (d: SloydDocument, by: number, label: string) => {
  for (const b of worldParts(d).filter((x) => LEG_NAMES.includes(x.name))) {
    const wy = ys(b, 'width'); const ty = ys(b, 'thickness');
    expect(wy.length, `${label} ${b.name}`).toBeGreaterThan(0);
    expect(ty.map((y) => y - by).map((y) => y.toFixed(6)), `${label} ${b.name}`).toEqual(wy.map((y) => y.toFixed(6)));
  }
};

describe('A (fu 951): the face rule for typed-2 shop-made joints on Shape users', () => {
  it('linked legs, 7" and 8" rails, Rows 2: 8 of 8, fault-free, no stray', () => {
    for (const legs of LEGS) for (const w of [7, 8]) for (const t of [1, 1.5]) for (const T of [0.25, null]) {
      const label = `${legs} ${w}x${t} T ${T}`;
      const d = railTable(w, t, legs);
      const lp = planOf(d, rows2(T));
      if (typeof lp === 'string') throw new Error(`${label}: ${lp}`);
      expect([label, lp.joints, lp.skipped]).toEqual([label, 8, []]);
      const after = applyLooseTenons(d, lp);
      expect(faultFree(after), label).toBe(true);
      expect(strays(after), label).toBe(0);
      // Auto W = 2": ceilGrid(2 + 1/32) = 33/16, DOWN the world (the run is vertical; fu 951 fix round 5: a shop-made joint's
      // face rule goes down, away from the legs' tops where a narrower rail's mortises sit).
      offsetBy(after, -33 / 16, label);
    }
  });

  it('linked legs, a typed Width 1": offset, never narrowed', () => {
    for (const legs of LEGS) for (const w of [7, 8]) for (const t of [1, 1.5]) {
      const label = `${legs} ${w}x${t}`;
      const d = railTable(w, t, legs);
      const lp = planOf(d, { ...rows2(0.25), width: 1 });
      if (typeof lp === 'string') throw new Error(`${label}: ${lp}`);
      const after = applyLooseTenons(d, lp);
      expect(worldParts(after).flatMap((b) => mortisesOf(b).map((m) => m.long)).every((x) => x === 1), label).toBe(true);
      expect(faultFree(after), label).toBe(true);
      // ceilGrid(1 + 1/32) = 17/16 down, well inside a 7" or 8" rail's run.
      offsetBy(after, -17 / 16, label);
    }

    // Where the offset does NOT fit (a 3" rail's usable run is too short for 17/16"), the joint stays CENTRED (offset 0). With all four
    // rails those joints are then skipped (they meet, as on master: the unchanged 3" snapshots above), so each rail is planned here
    // alone with the legs: every thickness-face leg mortise sits at the rail's own centre height.
    let checked = 0;
    for (const legs of LEGS) for (const t of [1, 1.5]) for (const r of [0, 1, 2, 3]) {
      const label = `${legs} 3x${t} Rail ${r}`;
      const d = railTable(3, t, legs);
      const rail = worldParts(d).find((b) => b.name === `Rail ${r}`)!;
      const lp = looseTenonPlan(d, worldParts(d).filter((b) => !b.name.startsWith('Rail') || b === rail).map((b) => b.id), { ...rows2(0.25), width: 1 });
      if (typeof lp === 'string') throw new Error(`${label}: ${lp}`);
      const after = applyLooseTenons(d, lp);
      expect(lp.joints, label).toBeGreaterThan(0);
      // The rails are on edge: their world height runs along `width`.
      const centre = rail.position[1] + rail.width / 2;
      for (const b of worldParts(after).filter((x) => LEG_NAMES.includes(x.name))) {
        for (const y of ys(b, 'thickness')) { expect(y, `${label} ${b.name}`).toBeCloseTo(centre, 9); checked++; }
      }
    }
    expect(checked).toBeGreaterThan(0);
  });
});

/** Whether every mortise's start along its run (world Y less half its `long`: every run here is vertical) is on the 1/16" grid. */
const startsOnGrid = (d: SloydDocument) => worldParts(d).every((b) => mortisesOf(b).every((m) => {
  const c = mortiseFrame(b, m).centre;
  const start = (toWorld(b, { length: c[0], width: c[1], thickness: c[2] })[1] - m.long / 2) * 16;
  return Math.abs(start - Math.round(start)) < 1e-6;
}));
/** `railTable` with the front rail (Rail 0) `front` wide, the back rail (Rail 1) `back` wide (default `front`) and the side rails
 *  (Rail 2, 3) `side` wide. */
function mixedTable(front: number, side: number, thickness: number, legs: Legs, back = front): SloydDocument {
  const f = railsFor(front, thickness); const k = railsFor(back, thickness); const s = railsFor(side, thickness);
  return insertItems(legBase(legs), null, { boards: [f[0]!, k[1]!, s[2]!, s[3]!] });
}
/** The distinct `long`s of a part's mortises. */
const longsOf = (d: SloydDocument, name: string) => [...new Set(mortisesOf(worldParts(d).find((b) => b.name === name)!).map((m) => m.long))];

describe('B (fu 951): one width per linked set', () => {
  /** The spike's widths (the unlinked plan's), per rail width: every linked arrangement, both thicknesses, T 1/4" and Auto. */
  const WANT: Record<number, number> = { 3: 0.75, 4: 1.125, 5: 1.375, 6: 1.75, 7: 2, 8: 2, 9: 1.375, 10: 1.5, 11: 1.625, 12: 1.875 };
  const ARRANGEMENTS: readonly { legs: Legs; rails: boolean }[] = [
    ...LEGS.flatMap((legs) => [{ legs, rails: false }, { legs, rails: true }]),
    { legs: 'unlinked', rails: true },
  ];

  it('the matrix: every linked arrangement, rails 3"–12", 8 of 8, fault-free, no stray, the spike\'s widths', () => {
    for (const { legs, rails } of ARRANGEMENTS) for (let w = 3; w <= 12; w += 1) for (const t of THICKS) for (const T of [0.25, null]) {
      const label = `${legs} ${rails ? 'linked rails' : 'plain rails'} ${w}x${t} T ${T}`;
      const d0 = railTable(w, t, legs);
      const d = rails ? linkRails(d0) : d0;
      const lp = planOf(d, rows2(T));
      if (typeof lp === 'string') throw new Error(`${label}: ${lp}`);
      expect([label, lp.joints, lp.skipped]).toEqual([label, 8, []]);
      const after = applyLooseTenons(d, lp);
      expect(faultFree(after), label).toBe(true);
      expect(strays(after), label).toBe(0);
      const longs = [...new Set(worldParts(after).filter((b) => b.name.startsWith('Rail')).flatMap((b) => mortisesOf(b).map((m) => m.long)))];
      expect([label, longs]).toEqual([label, [WANT[w]]]);
      expect(startsOnGrid(after), label).toBe(true);
    }
  }, 300_000);

  it('shifts: 4" rails offset by ceilGrid(1.125 + 1/32) = 19/16; 9" by 23/16', () => {
    // By hand: 1.125 + 1/32 = 18.5/16, up to the grid 19/16; 1.375 + 1/32 = 22.5/16, up to 23/16 (the run is vertical: DOWN, fix round 5).
    for (const [w, by] of [[4, -19 / 16], [9, -23 / 16]] as const) for (const t of THICKS) for (const T of [0.25, null]) {
      const label = `linked ${w}x${t} T ${T}`;
      const d = railTable(w, t, 'linked');
      const lp = planOf(d, rows2(T));
      if (typeof lp === 'string') throw new Error(`${label}: ${lp}`);
      const after = applyLooseTenons(d, lp);
      offsetBy(after, by, label);
    }
  });

  it('a mirrored Shape user, Rows 2, 4" rails: 8 of 8, no stray', () => {
    // `looseTenons.linked.test.ts`' "a mirrored link-mate": the right legs mirrored, all four legs one Shape.
    const d0 = linkedTableDocument(false);
    const mirrored = { ...d0, boards: d0.boards.map((b) => (b.name.endsWith('right') ? { ...b, mirrored: true as const } : b)) };
    const linked = linkByRole(mirrored, new Map(mirrored.boards.map((b) => [b.id, 'leg'])));
    expect(linked.shapes).toHaveLength(1);
    for (const t of THICKS) for (const T of [0.25, null]) {
      const label = `mirrored 4x${t} T ${T}`;
      const d = insertItems(linked, null, { boards: railsFor(4, t) });
      const lp = planOf(d, rows2(T));
      if (typeof lp === 'string') throw new Error(`${label}: ${lp}`);
      expect([label, lp.joints, lp.skipped]).toEqual([label, 8, []]);
      const after = applyLooseTenons(d, lp);
      expect(faultFree(after), label).toBe(true);
      expect(strays(after), label).toBe(0);
    }
  });

  // Master's joints (1d418a6c, measured in a side worktree 2026-12-05) on turn-0 linked legs, 4" x 1-1/2" rails, Rows 2, T 1/4" and
  // Auto alike: fu 942 I2's subsets.
  const MASTER_SUBSETS: Record<string, number> = { '0,2': 2, '0,1,2': 4, '0,2,3': 2 };
  it('subsets: a linked set forms from LIVE joints; extras leave no stray', () => {
    // Only some rails present (and so selected) on turn-0 linked legs at 4".
    for (const [idx, least] of Object.entries(MASTER_SUBSETS)) for (const T of [0.25, null]) {
      const label = `subset ${idx} T ${T}`;
      const all = railsFor(4, 1.5);
      const d = insertItems(linkedTableDocument(true), null, { boards: idx.split(',').map((i) => all[Number(i)]!) });
      const lp = planOf(d, rows2(T));
      if (typeof lp === 'string') throw new Error(`${label}: ${lp}`);
      expect(lp.joints, label).toBeGreaterThanOrEqual(least);
      const after = applyLooseTenons(d, lp);
      expect(faultFree(after), label).toBe(true);
      expect(strays(after), label).toBe(0);
    }
  });

  // Fix round 1 (review Important 1): Rail 0/1 2-5/16" (Auto W 1-13/16") and Rail 2/3 7" or 8" (W 2"), an ODD number of grid steps
  // apart. Before the fix no W' was an even number of steps below both, the set was not narrowed, and the face rule moved the side
  // joints' thickness-face mortises 33/16" up into the front joints' (centred, square): the four side joints skipped (4 of 8; master,
  // with no offset, 8 at 1-13/16" / 2"). Now each member narrows on its OWN parity under one nominal W'.
  it('mixed widths an odd number of steps apart (2-5/16" front/back, 7" and 8" sides): never fewer than master\'s 8', () => {
    // Fix round 5 (offset DOWN): the sides narrowed 4/16", from 2" to 1-3/4" (offset up they narrowed to 1-1/16" / 1-1/8" at 7" and
    // 1-5/16" / 1-3/8" at 8"); the fronts keep master's 1-13/16". Fu 954: the width search starts at the set's WIDEST Auto `W` (2"),
    // so its first trial is "nobody narrows", and it passes: the sides keep master's 2" (from the fronts' 1-13/16", `at`'s parity put
    // them a step under it though nothing met them).
    const WANT: Record<number, [number, number]> = { 7: [1.8125, 2], 8: [1.8125, 2] };
    for (const legs of ['linked', 'turned'] as const) for (const side of [7, 8]) for (const t of THICKS) for (const T of [0.25, null]) {
      const label = `${legs} 2.3125/${side}x${t} T ${T}`;
      const d = mixedTable(2.3125, side, t, legs);
      const lp = planOf(d, rows2(T));
      if (typeof lp === 'string') throw new Error(`${label}: ${lp}`);
      expect([label, lp.joints, lp.skipped]).toEqual([label, 8, []]);
      const after = applyLooseTenons(d, lp);
      expect(faultFree(after), label).toBe(true);
      expect(strays(after), label).toBe(0);
      expect(startsOnGrid(after), label).toBe(true);
      expect([label, longsOf(after, 'Rail 0'), longsOf(after, 'Rail 2')]).toEqual([label, [WANT[side]![0]], [WANT[side]![1]]]);
    }
  });

  // Fix round 1 (review Important 2): the parity rule. 2-5/16" front/back (W 29/16") and 5" sides (W 32/16") both narrow: the
  // fronts to 23/16" (6 steps below their W), the sides to 22/16" (10 steps below theirs); offset up (before fix round 5) they took
  // 9/16" and 10/16". One shared width would put one of them an odd number of steps below its W, its start (centre kept) off the grid.
  it('a set whose Auto widths differ by an odd number of steps: each narrows on its own parity, every start on the grid', () => {
    for (const legs of ['linked', 'turned'] as const) for (const [t, T] of [[1, 0.25], [1, null], [1.5, 0.25]] as const) {
      const label = `${legs} 2.3125/5x${t} T ${T}`;
      const d = mixedTable(2.3125, 5, t, legs);
      const lp = planOf(d, rows2(T));
      if (typeof lp === 'string') throw new Error(`${label}: ${lp}`);
      expect([label, lp.joints]).toEqual([label, 8]);
      const after = applyLooseTenons(d, lp);
      expect(faultFree(after), label).toBe(true);
      expect(strays(after), label).toBe(0);
      expect(startsOnGrid(after), label).toBe(true);
      expect([label, longsOf(after, 'Rail 0'), longsOf(after, 'Rail 2')]).toEqual([label, [1.4375], [1.375]]);
    }
  });

  // Review minor: the `{ shared }` skip words. Unlinked legs, only the side rails linked, 3" x 1-1/2", T Auto: the side set finds no
  // width (the unlinked front and back rails stay 2"), tiers 2 and 3 never narrow a Shape user's joint: 4 joints, as master.
  it('only the side rails linked, 3" x 1-1/2", T Auto: 4 (master\'s 4), the side joints skipped naming the shared rail', () => {
    const d0 = railTable(3, 1.5, 'unlinked');
    const d = linkByRole(d0, new Map(d0.boards.filter((b) => b.name === 'Rail 2' || b.name === 'Rail 3').map((b) => [b.id, 'sides'])));
    const lp = planOf(d, rows2(null));
    if (typeof lp === 'string') throw new Error(lp);
    expect(lp.joints).toBe(4);
    expect(lp.skipped.map((s) => [s.a, s.b])).toEqual([['Rail 2', 'Front left'], ['Rail 3', 'Front right'], ['Rail 2', 'Back left'], ['Rail 3', 'Back right']]);
    for (const s of lp.skipped) {
      expect(s.reason).toBe(looseNoRoomToStagger(`${s.b.startsWith('Front') ? 'Rail 0' : 'Rail 1'} – ${s.b}`, s.b, { shared: s.a }));
    }
    expect(faultFree(applyLooseTenons(d, lp))).toBe(true);
  });

  // Fix round 2 (review): front 2-5/16", back 5", sides 7", linked legs. Offset UP, every side station landed in the union's front or
  // back width-face mortises, no width passed B's test, and the set stayed CENTRED (master's plan, 1-13/16" / 2"). Offset DOWN (fix
  // round 5) the set passed one step narrower, 1-3/4" for the sides: still master's 6 (the back joints meet the front ones on the
  // union's width face and are skipped, as on master). Fu 954: the search starts at the set's widest `W`, and the sides keep master's 2".
  it('front 2-5/16", back 5", sides 7", linked legs: master\'s 6', () => {
    for (const legs of ['linked', 'turned'] as const) for (const t of THICKS) for (const T of [0.25, null]) {
      const label = `${legs} 2.3125|5|7 x${t} T ${T}`;
      const d = mixedTable(2.3125, 7, t, legs, 5);
      const lp = planOf(d, rows2(T));
      if (typeof lp === 'string') throw new Error(`${label}: ${lp}`);
      expect([label, lp.joints]).toEqual([label, 6]);
      expect(lp.skipped.map((s) => [s.a, s.b])).toEqual([['Rail 1', 'Back left'], ['Rail 1', 'Back right']]);
      const after = applyLooseTenons(d, lp);
      expect(faultFree(after), label).toBe(true);
      expect(strays(after), label).toBe(0);
      expect(startsOnGrid(after), label).toBe(true);
      expect([label, longsOf(after, 'Rail 0'), longsOf(after, 'Rail 2')]).toEqual([label, [1.8125], [2]]);
    }
  });
  // Fix round 2's ruling, re-pinned on a layout where it still fires with the offset DOWN: front 3", back 8", sides 7", linked legs.
  // No width passes the sides' set, so it stays CENTRED (never offset) and the plan is master's, 4: the side joints meet the front and
  // back ones and are skipped, as on master.
  it('front 3", back 8", sides 7", linked legs: a set no width passes stays centred (master\'s 4)', () => {
    for (const legs of ['linked', 'turned'] as const) for (const t of THICKS) for (const T of [0.25, null]) {
      const label = `${legs} 3|8|7 x${t} T ${T}`;
      const d = mixedTable(3, 7, t, legs, 8);
      const lp = planOf(d, rows2(T));
      if (typeof lp === 'string') throw new Error(`${label}: ${lp}`);
      expect([label, lp.joints, lp.skipped.map((s) => s.a).sort()]).toEqual([label, 4, ['Rail 2', 'Rail 2', 'Rail 3', 'Rail 3']]);
      const after = applyLooseTenons(d, lp);
      expect(faultFree(after), label).toBe(true);
      expect(strays(after), label).toBe(0);
      expect(startsOnGrid(after), label).toBe(true);
    }
  });

  // Fix round 3 (review): the same table in TWO actions, front and back rails first, then the sides. The second action's sides set
  // was judged against PLANNED entries only, so it "passed" at full width and was offset into the stored front and back mortises:
  // 2 + 0 against master's 2 + 4. Test (ii) now counts the target's stored square mortises too; the set finds no width and stays
  // centred, as on master. And Loose tenon again over the all-at-once result re-plans master's 4 (it kept all 6 before).
  const ids = (d: SloydDocument, keep: (n: string) => boolean) => worldParts(d).filter((b) => !b.name.startsWith('Rail') || keep(b.name)).map((b) => b.id);
  const frontBack = (n: string) => n === 'Rail 0' || n === 'Rail 1';
  // Fu 955: front legs linked (one Shape), the front/back rails one Shape, the side rails another; the back legs plain. The sets fail
  // test (iii) alone (its tier-1 prediction inside the unshared back legs) at every width, so before fu 955 they stayed CENTRED and
  // the side joints were skipped (production 4, or 5 at 5"|6"). Offset at the widest width passing (i) and (ii), step 7 joins all but
  // one: 7, fault-free, no stray, on the grid. The tenons are narrower than the centred plan's (the offset needs it): fewer joints at
  // a wider width was the trade, and the joint count wins (the spec's pass bar refuses narrower only at an EQUAL count).
  const frontLegsPairs = (d: SloydDocument) => linkByRole(d, new Map(d.boards.flatMap((b): [string, string][] => {
    const role = b.name === 'Front left' || b.name === 'Front right' ? 'fl' : b.name === 'Rail 0' || b.name === 'Rail 1' ? 'fb'
      : b.name === 'Rail 2' || b.name === 'Rail 3' ? 'sd' : null;
    return role ? [[b.id, role]] : [];
  })));
  it('fu 955: front legs and rail pairs linked, a set failing only test (iii) is offset: 7 (production 4 or 5)', () => {
    const WANT: Record<number, [number, number]> = { 2.3125: [0.8125, 0.75], 3: [1.125, 1.125], 4: [1.375, 1.375], 5: [1.75, 1.75] };
    for (const [front, side] of [[2.3125, 3], [3, 4], [4, 5], [5, 6]] as const) for (const t of THICKS) for (const T of [0.25, null]) {
      const label = `frontLegsPairs ${front}|${side} x${t} T ${T}`;
      const d = frontLegsPairs(mixedTable(front, side, t, 'unlinked'));
      const lp = planOf(d, rows2(T));
      if (typeof lp === 'string') throw new Error(`${label}: ${lp}`);
      expect([label, lp.joints, lp.skipped.map((s) => [s.a, s.b])]).toEqual([label, 7, [['Rail 3', 'Back right']]]);
      const after = applyLooseTenons(d, lp);
      expect(faultFree(after), label).toBe(true);
      expect(strays(after), label).toBe(0);
      expect(startsOnGrid(after), label).toBe(true);
      expect([label, longsOf(after, 'Rail 0'), longsOf(after, 'Rail 2')]).toEqual([label, [WANT[front]![0]], [WANT[front]![1]]]);
    }
  });
  // Fu 968 (and fu 964 (a) before it): Rail 3 – Back right, which the plan skipped, has no loose tenons: its contact's only old
  // mortise is Rail 2 – Back left's, BORROWED through the side rails' Shape. Its re-plan still skips, but a borrowing job holds
  // nothing, so Rail 2 – Back left is re-made too: Again over the fresh plan re-makes all 7 and leaves the table exactly as stored
  // (production re-made 6, kept Rail 2 – Back left through the borrowed mortise, and moved mortises).
  it('fu 968: Again over fu 955\'s 7 re-makes all 7, the table unchanged', () => {
    for (const [front, side] of [[2.3125, 3], [3, 4], [4, 5], [5, 6]] as const) for (const t of THICKS) for (const T of [0.25, null]) for (const rows of [2, null] as const) {
      const label = `frontLegsPairs ${front}|${side} x${t} T ${T} rows ${rows}`;
      const d = frontLegsPairs(mixedTable(front, side, t, 'unlinked'));
      const lp = planOf(d, rows2(T));
      if (typeof lp === 'string') throw new Error(`${label}: ${lp}`);
      const all = applyLooseTenons(d, lp);
      const ag = looseAgainPlan(all, ALL(all), { ...FIELDS, thickness: T, rows });
      if (typeof ag === 'string') throw new Error(`${label}: ${ag}`);
      expect([label, looseAgainNote(ag.joints, ag.skipped, ag.doubled)]).toEqual([label, 'Loose-tenoned 7 joints again in 2 rows. '
        + 'Skipped Rail 3 – Back right: would meet the Rail 2 – Back left joint\'s mortise.']);
      const after = applyLooseTenons(all, ag);
      expect([label, asStoredAll(after)]).toEqual([label, asStoredAll(all)]);
      expect(looseTenonJoints(flatDocument(after)), label).toHaveLength(7);
      expect(faultFree(after), label).toBe(true);
      expect(strays(after), label).toBe(0);
    }
  });
  // Fu 968: a LONE half holds nothing either. Quarter-turned linked legs, linked rail pairs, 2-5/16" front/back and 3" sides: the plan
  // joins Front left – Rail 0 and Back right – Rail 1; deleting Front left's half (the legs' Shape) leaves every half lone. Production
  // kept them all (Nothing loose-tenoned again, 4 strays); now Again re-makes both joints, no stray.
  it('fu 968: lone halves through linked legs: Again re-makes both joints (production none, 4 strays)', () => {
    for (const t of THICKS) {
      const d = linkRails(mixedTable(2.3125, 3, t, 'quarter'));
      const lp = planOf(d, rows2(0.25));
      if (typeof lp === 'string') throw new Error(lp);
      const all = applyLooseTenons(d, lp);
      const flat = flatDocument(all);
      const lj = looseTenonJoints(flat).find((x) => [flat.boards[x.a]!.name, flat.boards[x.b]!.name].sort().join('|') === 'Front left|Rail 0')!;
      const legIsA = flat.boards[lj.a]!.name === 'Front left';
      const gone = new Set(lj.pairs.map((p) => (legIsA ? p.ma : p.mb)));
      const shape = (all.boards.find((b) => b.name === 'Front left') as { shape?: string }).shape;
      expect(shape).toBeDefined();
      const lone: SloydDocument = { ...all, shapes: all.shapes.map((x) => (x.id === shape ? { ...x, mortises: x.mortises!.filter((m) => !gone.has(m.id)) } : x)) };
      expect(looseTenonJoints(flatDocument(lone)), `x${t}`).toHaveLength(0);
      const ag = looseAgainPlan(lone, ALL(lone), { ...FIELDS, thickness: 0.25 });
      if (typeof ag === 'string') throw new Error(ag);
      const after = applyLooseTenons(lone, ag);
      expect([t, ag.joints, looseTenonJoints(flatDocument(after)).length, strays(after), faultFree(after)]).toEqual([t, 2, 2, 0, true]);
    }
  });
  it('front 2-5/16", back 5", sides 7", linked legs, front and back FIRST then the sides: master\'s 2 + 4', () => {
    for (const legs of ['linked', 'turned'] as const) for (const t of THICKS) for (const T of [0.25, null]) {
      const label = `${legs} 2.3125|5|7 x${t} T ${T}`;
      const d = mixedTable(2.3125, 7, t, legs, 5);
      const p1 = looseTenonPlan(d, ids(d, frontBack), rows2(T));
      if (typeof p1 === 'string') throw new Error(`${label}: ${p1}`);
      const d1 = applyLooseTenons(d, p1);
      const p2 = looseTenonPlan(d1, ids(d1, (n) => !frontBack(n)), rows2(T));
      if (typeof p2 === 'string') throw new Error(`${label}: ${p2}`);
      expect([label, p1.joints, p2.joints, p2.skipped]).toEqual([label, 2, 4, []]);
      const after = applyLooseTenons(d1, p2);
      expect(looseTenonJoints(flatDocument(after)), label).toHaveLength(6);
      expect(faultFree(after), label).toBe(true);
      expect(strays(after), label).toBe(0);
      expect(startsOnGrid(after), label).toBe(true);
    }
  });
  // Fu 968: re-makes all 6 (master and production re-planned 4, keeping two through contacts that only borrow a mortise).
  it('front 2-5/16", back 5", sides 7", linked legs: Loose tenon again over all six re-plans all 6', () => {
    for (const legs of ['linked', 'turned'] as const) for (const t of THICKS) for (const T of [0.25, null]) {
      const label = `${legs} 2.3125|5|7 x${t} T ${T}`;
      const d = mixedTable(2.3125, 7, t, legs, 5);
      const lp = planOf(d, rows2(T));
      if (typeof lp === 'string') throw new Error(`${label}: ${lp}`);
      const all = applyLooseTenons(d, lp);
      const ag = looseAgainPlan(all, ALL(all), rows2(T));
      if (typeof ag === 'string') throw new Error(`${label}: ${ag}`);
      expect([label, ag.joints]).toEqual([label, 6]);
      const after = applyLooseTenons(all, ag);
      expect(looseTenonJoints(flatDocument(after)), label).toHaveLength(6);
      expect(faultFree(after), label).toBe(true);
      expect(strays(after), label).toBe(0);
      expect(startsOnGrid(after), label).toBe(true);
    }
  });
  // Fix round 3: quarter-turned legs, front 2-5/16", back and sides 7", 1-1/2" rails, T Auto, front and back first. The first action
  // leaves on the Shape the union's copies of the front and back joints (centred, full width) on faces the side joints enter: two
  // side joints RE-USE them (fu 940). Narrowing or offsetting those (B's set, the face rule) left no match: all four side joints were
  // skipped ("a different mortise there"), 2 + 0 against master's 2 + 2. A joint whose centred full-width entries already match the
  // spares is now planned as before fu 951.
  it('quarter-turned legs, front and back first: a side joint that re-uses the union\'s spare mortises is neither narrowed nor offset', () => {
    const d = mixedTable(2.3125, 7, 1.5, 'quarter', 7);
    const p1 = looseTenonPlan(d, ids(d, frontBack), rows2(null));
    if (typeof p1 === 'string') throw new Error(p1);
    const d1 = applyLooseTenons(d, p1);
    const p2 = looseTenonPlan(d1, ids(d1, (n) => !frontBack(n)), rows2(null));
    if (typeof p2 === 'string') throw new Error(p2);
    expect([p1.joints, p2.joints]).toEqual([2, 2]);
    expect(p2.skipped.map((s) => [s.a, s.b])).toEqual([['Rail 3', 'Front right'], ['Rail 2', 'Back left']]);
    const after = applyLooseTenons(d1, p2);
    expect(faultFree(after)).toBe(true);
    expect(strays(after)).toBe(0);
    expect(startsOnGrid(after)).toBe(true);
  });

  // Fix round 4 (review finding 1): the same two actions, with every stored mortise on the legs' Shape TILTED across (fault-free).
  // Test (ii)'s square filter ran before `staggerProbe` could see the tilt (a tilted axis is not square), so the tilted mortises were
  // no blockers: the sides set passed at full width, was offset into them, and step 8 skipped all four (0 against master's 4). A
  // tilted stored mortise overlapping across now fails the set (fu 947: a tilted blocker is unavailable), which stays centred. The
  // tilt breaks the first action's recognised pairs (their halves no longer agree), so strays are counted from the tilted document:
  // the second action adds none.
  it('front and back first, their stored mortises then TILTED across: the sides set stays centred, master\'s 4', () => {
    for (const legs of ['linked', 'turned'] as const) for (const t of THICKS) for (const T of [0.25, null]) for (const tilt of [0.05, -0.05]) {
      const label = `${legs} 2.3125|5|7 x${t} T ${T} tiltAcross ${tilt}`;
      const d = mixedTable(2.3125, 7, t, legs, 5);
      const p1 = looseTenonPlan(d, ids(d, frontBack), rows2(T));
      if (typeof p1 === 'string') throw new Error(`${label}: ${p1}`);
      const stored = applyLooseTenons(d, p1);
      const d1: SloydDocument = { ...stored, shapes: stored.shapes.map((s) => (s.mortises ? { ...s, mortises: s.mortises.map((m) => ({ ...m, tiltAcross: tilt })) } : s)) };
      expect(faultFree(d1), label).toBe(true);
      const p2 = looseTenonPlan(d1, ids(d1, (n) => !frontBack(n)), rows2(T));
      if (typeof p2 === 'string') throw new Error(`${label}: ${p2}`);
      expect([label, p1.joints, p2.joints, p2.skipped]).toEqual([label, 2, 4, []]);
      const after = applyLooseTenons(d1, p2);
      expect(faultFree(after), label).toBe(true);
      expect(strays(after), label).toBe(strays(d1));
      expect(startsOnGrid(after), label).toBe(true);
    }
  });

  // Fix round 4 (review finding 2) and fix round 5 (the controller's ruling on the DIRECTION): the SIDES first, then front and back,
  // where a front or back rail is narrower than the sides. Offset UP (fu 936's Domino tie rule), the first action's side joints went
  // to 25-9/16"–27-9/16" on every leg (ceilGrid(2 + 1/32) = 33/16 over the centre, 24-1/2"), exactly where the 2-5/16" front rail's
  // centred mortise must go (25-15/16"–27-3/4", the rail flush with the legs' tops): no lever cleared it, and the second action
  // skipped all four (4 + 0 against master's 4 + 2). A shop-made joint's face rule now offsets DOWN (`faceDir`), clear of the high,
  // narrow rails: master's 4 + 2 (the back joints still meet the front ones on the union's width face, as on master).
  it('sides FIRST, front 2-5/16", back 2-1/2", sides 7": master\'s 4 + 2 exactly (the face rule offsets DOWN)', () => {
    for (const legs of ['linked', 'turned'] as const) for (const t of THICKS) for (const T of [0.25, null]) {
      const label = `${legs} 2.3125|2.5|7 x${t} T ${T}`;
      const d = mixedTable(2.3125, 7, t, legs, 2.5);
      const p1 = looseTenonPlan(d, ids(d, (n) => !frontBack(n)), rows2(T));
      if (typeof p1 === 'string') throw new Error(`${label}: ${p1}`);
      const d1 = applyLooseTenons(d, p1);
      const p2 = looseTenonPlan(d1, ids(d1, frontBack), rows2(T));
      if (typeof p2 === 'string') throw new Error(`${label}: ${p2}`);
      // Master's 4 + 2 exactly (measured, 2026-12-05): the back joints are skipped, meeting the front ones on the union's width face.
      expect([label, p1.joints, p2.joints, p2.skipped.map((x) => [x.a, x.b])]).toEqual([label, 4, 2, [['Rail 1', 'Back left'], ['Rail 1', 'Back right']]]);
      const after = applyLooseTenons(d1, p2);
      expect(faultFree(after), label).toBe(true);
      expect(strays(after), label).toBe(0);
      expect(startsOnGrid(after), label).toBe(true);
    }
  });
});

// Task 5 (fu 951): two actions, Again, definition copies, fu 940's spares, the face rule off the vertical, and a known order gap.
// Master's numbers below were measured on the scratch master tree (1d418a6c's `looseTenonPlan.ts`), 2026-12-05.
describe('two actions, Again, definition copies (fu 951)', () => {
  const idsOf = (d: SloydDocument, keep: (n: string) => boolean) => worldParts(d).filter((b) => !b.name.startsWith('Rail') || keep(b.name)).map((b) => b.id);
  const fb = (n: string) => n === 'Rail 0' || n === 'Rail 1';
  const sides = (n: string) => !fb(n);
  /** Two actions on `d`: the rails `first` keeps, then the others (legs always selected). */
  const twoActions = (d: SloydDocument, first: (n: string) => boolean, T: number | null, label: string) => {
    const p1 = looseTenonPlan(d, idsOf(d, first), rows2(T));
    if (typeof p1 === 'string') throw new Error(`${label}: ${p1}`);
    const d1 = applyLooseTenons(d, p1);
    const p2 = looseTenonPlan(d1, idsOf(d1, (n) => !first(n)), rows2(T));
    if (typeof p2 === 'string') throw new Error(`${label}: ${p2}`);
    return { p1, d1, p2, after: applyLooseTenons(d1, p2) };
  };
  const railLongs = (d: SloydDocument) => [...new Set(worldParts(d).filter((b) => b.name.startsWith('Rail')).flatMap((b) => mortisesOf(b).map((m) => m.long)))];
  /** Every world part's mortises with ids stripped, for an unchanged-check across a re-plan (ids are re-minted). */
  const stripped = (d: SloydDocument) => worldParts(d).map((b) => [b.name, mortisesOf(b).map(({ id: _id, ...m }) => m)]);
  /** `its mortise in <leg>'s <face> <side> … would meet …`: step 8's words for a planned mortise meeting another on the leg. */
  const meetsIn = (leg: string, where: string) => `its mortise in ${leg}'s ${where} would meet another mortise, slot, hole or tenon in ${leg}`;

  // Master: 4 + 0 on linked and turned legs (the sides skipped, "its mortise in <leg>'s thickness … face would meet …"), 2 + 0 on
  // quarter-turned legs.
  it('two actions, 8" rails: front and back first, then the sides: 8 joints in all, fault-free, no stray', () => {
    for (const legs of LEGS) for (const t of THICKS) for (const T of [0.25, null]) {
      const label = `${legs} 8x${t} T ${T}`;
      const { p1, p2, after } = twoActions(railTable(8, t, legs), fb, T, label);
      expect([label, p1.joints, p1.skipped, p2.joints, p2.skipped]).toEqual([label, 4, [], 4, []]);
      expect(looseTenonJoints(flatDocument(after)), label).toHaveLength(8);
      expect(faultFree(after), label).toBe(true);
      expect(strays(after), label).toBe(0);
      expect([label, railLongs(after)]).toEqual([label, [2]]);
    }
  });

  // Linked and turned legs: master's 4 + 0 exactly, in master's words (the first action's centred 2" mortises cannot move).
  // Quarter-turned legs: 4 + 4 at 1-1/8" (master 2 + 0).
  it('two actions, 4" rails: pinned', () => {
    const SKIPS: Record<'linked' | 'turned', string[][]> = {
      linked: [['Rail 2', 'Front left', meetsIn('Front left', 'thickness min face')], ['Rail 3', 'Front right', meetsIn('Front right', 'thickness min face')],
        ['Rail 2', 'Back left', meetsIn('Back left', 'thickness max face')], ['Rail 3', 'Back right', meetsIn('Back right', 'thickness max face')]],
      turned: [['Rail 2', 'Front left', meetsIn('Front left', 'thickness min face')], ['Rail 3', 'Front right', meetsIn('Front right', 'thickness max face')],
        ['Rail 2', 'Back left', meetsIn('Back left', 'thickness max face')], ['Rail 3', 'Back right', meetsIn('Back right', 'thickness min face')]],
    };
    for (const legs of LEGS) for (const t of THICKS) for (const T of [0.25, null]) {
      const label = `${legs} 4x${t} T ${T}`;
      const { p1, p2, after } = twoActions(railTable(4, t, legs), fb, T, label);
      if (legs === 'quarter') {
        expect([label, p1.joints, p2.joints, p2.skipped]).toEqual([label, 4, 4, []]);
        expect([label, railLongs(after)]).toEqual([label, [1.125]]);
      } else {
        expect([label, p1.joints, p2.joints]).toEqual([label, 4, 0]);
        expect([label, p2.skipped.map((x) => [x.a, x.b, x.reason])]).toEqual([label, SKIPS[legs as 'linked' | 'turned']]);
      }
      expect(looseTenonJoints(flatDocument(after)), label).toHaveLength(legs === 'quarter' ? 8 : 4);
      expect(faultFree(after), label).toBe(true);
      expect(strays(after), label).toBe(0);
    }
  });

  it('Again over a whole narrowed set re-makes it at the same width', () => {
    // Master: 4 of its 4, at 2".
    for (const t of THICKS) for (const T of [0.25, null]) {
      const label = `4x${t} T ${T}`;
      const d = railTable(4, t, 'linked');
      const lp = planOf(d, rows2(T));
      if (typeof lp === 'string') throw new Error(`${label}: ${lp}`);
      const all = applyLooseTenons(d, lp);
      expect([label, lp.joints, railLongs(all)]).toEqual([label, 8, [1.125]]);
      const ag = looseAgainPlan(all, ALL(all), rows2(T));
      if (typeof ag === 'string') throw new Error(`${label}: ${ag}`);
      expect([label, ag.joints, ag.skipped]).toEqual([label, 8, []]);
      const after = applyLooseTenons(all, ag);
      expect(stripped(after), label).toEqual(stripped(all));
      expect(strays(after), label).toBe(0);
      expect(faultFree(after), label).toBe(true);
    }
  });

  // The fu 941 call shape (`looseTenons.linked.test.ts`: every leg and the one rail). HEAD keeps both of Rail 0's joints: re-planned
  // alone, Rail 0's joint at its own Auto width meets the stored narrowed side mortises (step 8's words, fu 941's keep). Master
  // re-plans 2 of 2 on its own 4-joint plan (2" centred). HEAD keeps 2: never fewer than master's 2.
  it('Again over ONE joint of a narrowed set: kept and named (fu 941), every other mortise untouched', () => {
    for (const t of THICKS) for (const T of [0.25, null]) {
      const label = `4x${t} T ${T}`;
      const d = railTable(4, t, 'linked');
      const lp = planOf(d, rows2(T));
      if (typeof lp === 'string') throw new Error(`${label}: ${lp}`);
      const all = applyLooseTenons(d, lp);
      const sel = worldParts(all).filter((b) => LEG_NAMES.includes(b.name) || b.name === 'Rail 0').map((b) => b.id);
      const ag = looseAgainPlan(all, sel, rows2(T));
      if (typeof ag === 'string') throw new Error(`${label}: ${ag}`);
      expect([label, ag.joints, ag.skipped.map((x) => `${x.a} – ${x.b}: ${x.reason}`)]).toEqual([label, 0, [
        `Rail 0 – Front left: ${meetsIn('Front left', 'width max edge')} — its old loose tenons are kept`,
        `Rail 0 – Front right: ${meetsIn('Front right', 'width min edge')} — its old loose tenons are kept`,
      ]]);
      const after = applyLooseTenons(all, ag);
      expect(stripped(after), label).toEqual(stripped(all));
      expect(looseTenonJoints(flatDocument(after)), label).toHaveLength(8);
      expect(strays(after), label).toBe(0);
    }
  });
  // Fu 957 (fu 951 final review, Important; fixed): Again after a Rows AUTO plan leaves every linked-leg mortise as stored. Only the
  // side rails (Rail 2, Rail 3), 1-1/2" thick, so Rows Auto doubles them, CENTRED, 2" wide. Again passes the STORED rows through
  // `rowsFor` (a stored 2 reads as typed), and with it each joint's stored face placement (`faceRuleFor`, measured by `faceOffset`):
  // centred, so fu 951's face rule and linked-set width leave it alone. Before the fix every mortise moved DOWN 19/16" (4", narrowed
  // 2" -> 1-1/8") or 33/16" (8", at 2"). MASTER: every mortise identical after Again.
  const AUTO = (T: number | null): LooseFields => ({ ...FIELDS, thickness: T });
  /** Every world part's stored mortises, ids aside (Again re-mints them), per world part. */
  const asStored = (d: SloydDocument) => worldParts(d).map((b) => [b.name, mortisesOf(b).map(({ id: _id, ...m }) => m)]);
  /** The legs' six placement fields, per world part. */
  const legPlaces = (d: SloydDocument) => worldParts(d).filter((b) => LEG_NAMES.includes(b.name)).map((b) =>
    [b.name, mortisesOf(b).map(({ station, inset, long, short, depth, face }) => ({ station, inset, long, short, depth, face }))]);
  /** The legs' world heights per face and their distinct widths. */
  const legAt = (x: SloydDocument) => worldParts(x).filter((b) => LEG_NAMES.includes(b.name)).map((b) =>
    [b.name, ys(b, 'width'), ys(b, 'thickness'), [...new Set(mortisesOf(b).map((m) => m.long))]]);
  /** The side rails alone (Rail 2, Rail 3) at `w` x 1-1/2" on `legs`. */
  const sideTable = (legs: Legs, w: number) => { const rails = railsFor(w, 1.5); return insertItems(legBase(legs), null, { boards: [rails[2]!, rails[3]!] }); };
  /** Centred heights `[y0, l0]` and the typed-2 face rule's `[y1, l1]` (DOWN 19/16" at 4", narrowed; 33/16" at 8"). */
  const AT: Record<number, [number, number, number, number]> = { 4: [26, 2, 24.8125, 1.125], 8: [24, 2, 21.9375, 2] };

  it('fu 957: Again after a Rows Auto plan leaves every linked-leg mortise as stored', () => {
    for (const legs of ['linked', 'turned'] as const) for (const w of [4, 8]) for (const T of [0.25, null]) {
      const label = `${legs} ${w} T ${T}`;
      const d = sideTable(legs, w);
      const lp = planOf(d, AUTO(T));
      if (typeof lp === 'string') throw new Error(`${label}: ${lp}`);
      const all = applyLooseTenons(d, lp);
      const ag = looseAgainPlan(all, ALL(all), AUTO(T));
      if (typeof ag === 'string') throw new Error(`${label}: ${ag}`);
      expect([label, lp.joints, ag.joints, ag.skipped]).toEqual([label, 4, 4, []]);
      const after = applyLooseTenons(all, ag);
      const [y0, l0] = AT[w]!;
      expect(legAt(all), label).toEqual(LEG_NAMES.map((n) => [n, [], [y0], [l0]]));
      expect(legAt(after), label).toEqual(legAt(all));
      expect(legPlaces(after), label).toEqual(legPlaces(all));
      expect(asStored(after), label).toEqual(asStored(all));
      expect(faultFree(after), label).toBe(true);
      expect(strays(after), label).toBe(0);
    }
    // The linked-set gate (fu 957's `linkedSets` half): front and back 2-5/16", sides 7" or 8", all 1-1/2" (every joint Auto-doubled,
    // centred). Without the gate the centred side joints form a set with the front and back and are narrowed in Again (measured: 32
    // Auto layouts of the scan lose identity, these among them).
    for (const legs of ['linked', 'turned'] as const) for (const side of [7, 8]) for (const T of [0.25, null]) {
      const label = `${legs} 2.3125|${side} T ${T}`;
      const [fb, sd] = [railsFor(2.3125, 1.5), railsFor(side, 1.5)];
      const d = insertItems(legBase(legs), null, { boards: [fb[0]!, fb[1]!, sd[2]!, sd[3]!] });
      const lp = planOf(d, AUTO(T));
      if (typeof lp === 'string') throw new Error(`${label}: ${lp}`);
      const all = applyLooseTenons(d, lp);
      const ag = looseAgainPlan(all, ALL(all), AUTO(T));
      if (typeof ag === 'string') throw new Error(`${label}: ${ag}`);
      expect([label, lp.joints, ag.joints, ag.skipped]).toEqual([label, 8, 8, []]);
      const after = applyLooseTenons(all, ag);
      expect(asStored(after), label).toEqual(asStored(all));
      expect(faultFree(after), label).toBe(true);
      expect(strays(after), label).toBe(0);
    }
  });

  // The reverse flow (fu 957): a typed-2 plan's face-offset (and, at 4", narrowed) layout, then Again with Rows Auto: each joint's
  // stored placement is OFFSET, so it is planned as fu 951 plans it (a gate on `f.rows` alone would have re-centred it).
  it('fu 957 reverse flow: a typed-2 plan, then Again with Rows Auto, leaves every mortise as stored', () => {
    for (const legs of ['linked', 'turned'] as const) for (const w of [4, 8]) for (const T of [0.25, null]) {
      const label = `${legs} ${w} T ${T}`;
      const d = railTable(w, 1.5, legs);
      const lp = planOf(d, rows2(T));
      if (typeof lp === 'string') throw new Error(`${label}: ${lp}`);
      const all = applyLooseTenons(d, lp);
      const ag = looseAgainPlan(all, ALL(all), AUTO(T));
      if (typeof ag === 'string') throw new Error(`${label}: ${ag}`);
      expect([label, lp.joints, lp.skipped, ag.joints, ag.skipped]).toEqual([label, 8, [], 8, []]);
      const after = applyLooseTenons(all, ag);
      expect(asStored(after), label).toEqual(asStored(all));
      expect(looseTenonJoints(flatDocument(after)), label).toHaveLength(8);
      expect(faultFree(after), label).toBe(true);
      expect(strays(after), label).toBe(0);
    }
  });

  // Fu 957 final review (Important; fixed): a linked leg's Shape carries the union of every corner's mortises, so after a first Again
  // adds Rail 1's joint at Back left, its mortise (24-1/2" up) also sits on Front left's thickness face INSIDE the Front left – Rail 2
  // contact. Measured over every old mortise of the contact, the mean read (24 + 24 + 24.5) / 3, the centred joint read as OFFSET, and
  // the second Again moved Rail 2 and Rail 3 DOWN 33/16" to 21-15/16". `faceOffset` is now handed the joint's OWN recognised halves.
  // MASTER: idempotent here.
  it('fu 957: Again with Rows Auto run twice after a typed-2 plan changes nothing (another corner\'s union mortise is not this joint\'s)', () => {
    const places = (d: SloydDocument) => worldParts(d).map((b) =>
      [b.name, mortisesOf(b).map(({ station, inset, long, short, depth, face }) => ({ station, inset, long, short, depth, face }))]);
    for (const ws of [[2.3125, 7, 8, 8], [2.3125, 8, 7, 7]]) {
      const label = `quarter ${ws.join('|')}`;
      const d = insertItems(legBase('quarter'), null, { boards: ws.map((w, i) => railsFor(w, 1.5)[i]!) });
      const lp = planOf(d, rows2(0.25));
      if (typeof lp === 'string') throw new Error(`${label}: ${lp}`);
      const all = applyLooseTenons(d, lp);
      const ag1 = looseAgainPlan(all, ALL(all), AUTO(0.25));
      if (typeof ag1 === 'string') throw new Error(`${label}: ${ag1}`);
      const first = applyLooseTenons(all, ag1);
      const ag2 = looseAgainPlan(first, ALL(first), AUTO(0.25));
      if (typeof ag2 === 'string') throw new Error(`${label}: ${ag2}`);
      const second = applyLooseTenons(first, ag2);
      expect(places(second), label).toEqual(places(first));
      expect(faultFree(second), label).toBe(true);
      expect(strays(second), label).toBe(0);
    }
  });

  // The fallback of the fix above: a joint with NO recognised pair (here Front left's half of Rail 2's joint taken off the legs' Shape,
  // so every corner it served is a LONE rail half, 33/16" below centre) is measured on all of its contact's old mortises, so the lone
  // half reads OFFSET and Again re-completes each joint where it stands. Measured with the fallback emptied: those joints read centred,
  // re-plan at 24", and two are kept (6 re-planned, 2 kept).
  it('fu 957: Again with Rows Auto measures a joint with no recognised pair on its lone half', () => {
    for (const legs of ['linked', 'turned'] as const) for (const T of [0.25, null]) {
      const label = `${legs} T ${T}`;
      const d = railTable(8, 1.5, legs);
      const lp = planOf(d, rows2(T));
      if (typeof lp === 'string') throw new Error(`${label}: ${lp}`);
      const all = applyLooseTenons(d, lp);
      const flat = flatDocument(all);
      const lj = looseTenonJoints(flat).find((x) => [flat.boards[x.a]!.name, flat.boards[x.b]!.name].sort().join('|') === 'Front left|Rail 2')!;
      const legIsA = flat.boards[lj.a]!.name === 'Front left';
      const gone = new Set(lj.pairs.map((p) => (legIsA ? p.ma : p.mb)));
      const shape = (all.boards.find((b) => b.name === 'Front left') as { shape?: string }).shape;
      expect(shape, label).toBeDefined();
      const lone: SloydDocument = { ...all, shapes: all.shapes.map((x) => (x.id === shape ? { ...x, mortises: x.mortises!.filter((m) => !gone.has(m.id)) } : x)) };
      const ag = looseAgainPlan(lone, ALL(lone), AUTO(T));
      if (typeof ag === 'string') throw new Error(`${label}: ${ag}`);
      expect([label, ag.joints, ag.skipped]).toEqual([label, 8, []]);
      const after = applyLooseTenons(lone, ag);
      const rail2 = worldParts(after).find((b) => b.name === 'Rail 2')!;
      const heights = [...new Set(mortisesOf(rail2).map((m) => { const c = mortiseFrame(rail2, m).centre; return toWorld(rail2, { length: c[0], width: c[1], thickness: c[2] })[1]; }))];
      expect(heights, label).toEqual([21.9375]);
      expect(looseTenonJoints(flatDocument(after)), label).toHaveLength(8);
      expect(faultFree(after), label).toBe(true);
      expect(strays(after), label).toBe(0);
    }
  });

  // The controller's ruling (fu 957, accepted 2026-12-06; SUPERSEDED by fu 968 below): on 17 quarter-turned layouts of the scan, HEAD
  // before fu 957 (fu 951) re-planned MORE in a reverse-flow Again (here 6, the table re-laid, through jobs at contacts the union's
  // copies reach); fu 957 then left the stored table as it is, as master does. MASTER (pre-fu 951, measured 2026-12-05): plan 3, Again 2 re-planned and 4 kept, 3 joints, every
  // mortise as stored; fu 951's HEAD: Again 6, none kept, 6 joints, re-laid.
  // AMENDED by the user (fu 968, 2026-12-07: "join the extra one"): the three jobs kept above held the table only through contacts
  // that BORROW a mortise; a borrowing job now holds nothing, so Again re-makes the table and joins 4 (production 3, kept as stored).
  it('fu 957, amended by fu 968: a quarter-turned reverse flow re-lays the table and joins 4', () => {
    const [r0, r1, r8] = [railsFor(3, 1.5), railsFor(2.3125, 1.5), railsFor(8, 1.5)];
    const d = insertItems(legBase('quarter'), null, { boards: [r0[0]!, r1[1]!, r8[2]!, r8[3]!] });
    const lp = planOf(d, rows2(0.25));
    if (typeof lp === 'string') throw new Error(lp);
    const all = applyLooseTenons(d, lp);
    const ag = looseAgainPlan(all, ALL(all), AUTO(0.25));
    if (typeof ag === 'string') throw new Error(ag);
    const said = (p: { joints: number; skipped: { a: string; b: string; reason: string }[] }) => [p.joints, p.skipped.map((x) => `${x.a} – ${x.b}: ${x.reason}`)];
    const meets = (k: string) => `would meet the ${k} joint's mortise`;
    expect([said(lp), said(ag)]).toEqual([
      [3, [`Rail 1 – Back right: ${meets('Rail 0 – Front left')}`, `Rail 1 – Back left: ${meets('Rail 0 – Front right')}`,
        `Rail 0 – Front right: ${meets('Rail 0 – Front left')}`, `Rail 3 – Front right: ${meets('Rail 2 – Front left')}`,
        `Rail 2 – Back left: ${meets('Rail 2 – Front left')}`]],
      // Fu 968: the two joints named here have no loose pair of their own (the plan skipped them): they skip again and hold
      // nothing, so the plan's 3 joints re-make and one more joins (4).
      [4, [`Rail 3 – Front right: ${meets('Rail 2 – Front left')}`, `Rail 2 – Back left: ${meets('Rail 2 – Front left')}`]],
    ]);
    const after = applyLooseTenons(all, ag);
    expect(looseTenonJoints(flatDocument(after))).toHaveLength(4);
    expect(faultFree(after)).toBe(true);
    expect(strays(after)).toBe(0);
  });

  // Fu 953 final review (the Rows Auto reverse flow scan): re-admission must never SWAP joints at an equal count. Quarter-turned legs,
  // front 2-5/16", back 7", sides 3" x 1-1/2", T 1/4": the typed-2 plan joins 2 either way, but re-admitting `Rail 1 – Back left`
  // (blamed on the later-skipped `Rail 2 – Front left`) made it win its corner against `Rail 1 – Back right`, which production keeps;
  // Again on Auto then re-plans production's table to 4 joints and keeps the swapped one at 2. A re-admitting plan is kept only
  // when it joins MORE (fu 942 I2's rule): a tie keeps the plan without re-admission, byte for byte production's.
  it('fu 953: re-admission never swaps joints at an equal count (quarter-turned reverse flow keeps production\'s 4)', () => {
    const rails = [railsFor(2.3125, 1.5)[0]!, railsFor(7, 1.5)[1]!, ...railsFor(3, 1.5).slice(2)];
    const d = insertItems(legBase('quarter'), null, { boards: rails });
    const lp = planOf(d, rows2(0.25));
    if (typeof lp === 'string') throw new Error(lp);
    const joined = (x: { skipped: { a: string; b: string }[] }) => PAIRS_ALL.filter(([a, b]) => !x.skipped.some((k) => k.a === a && k.b === b));
    expect([lp.joints, joined(lp)]).toEqual([2, [['Rail 0', 'Front left'], ['Rail 1', 'Back right']]]);
    const all = applyLooseTenons(d, lp);
    const ag = looseAgainPlan(all, ALL(all), AUTO(0.25));
    if (typeof ag === 'string') throw new Error(ag);
    const after = applyLooseTenons(all, ag);
    expect(looseTenonJoints(flatDocument(after))).toHaveLength(4);
    expect(faultFree(after)).toBe(true);
    expect(strays(after)).toBe(0);
  });

  // A TYPED Rows in Again passes no answer: the field governs, and a typed 2 is face-ruled as a fresh typed-2 plan is.
  it('fu 957: Again with Rows typed 2 over an Auto plan face-rules as a fresh typed-2 plan', () => {
    for (const legs of ['linked', 'turned'] as const) for (const w of [4, 8]) for (const T of [0.25, null]) {
      const label = `${legs} ${w} T ${T}`;
      const d = sideTable(legs, w);
      const lp = planOf(d, AUTO(T));
      if (typeof lp === 'string') throw new Error(`${label}: ${lp}`);
      const all = applyLooseTenons(d, lp);
      const ag = looseAgainPlan(all, ALL(all), rows2(T));
      if (typeof ag === 'string') throw new Error(`${label}: ${ag}`);
      expect([label, ag.joints, ag.skipped]).toEqual([label, 4, []]);
      const after = applyLooseTenons(all, ag);
      const fresh = planOf(d, rows2(T));
      if (typeof fresh === 'string') throw new Error(`${label}: ${fresh}`);
      const [, , y1, l1] = AT[w]!;
      expect(legAt(after), label).toEqual(LEG_NAMES.map((n) => [n, [], [y1], [l1]]));
      expect(legPlaces(after), label).toEqual(legPlaces(applyLooseTenons(d, fresh)));
      expect(faultFree(after), label).toBe(true);
      expect(strays(after), label).toBe(0);
    }
  });

  // Review Focus 1 (fu 957): Again over PART of a linked table. The brief's selection (legs + Rail 0, then legs + Rail 2) never
  // reaches the planner: fu 941's closure keeps every joint first (each shares a stored mortise with an unselected joint through the
  // linked legs). Legs + Rail 0 + Rail 1 (Auto: kept centred), then legs + Rail 2 + Rail 3 typed 2 does: at 8" a centred and an
  // offset joint then share each leg's Shape. Fault-free and no stray after each step.
  it('fu 957: Again over part of a table keeps a mixed Shape face clean', () => {
    const sel = (x: SloydDocument, rails: readonly string[]) => worldParts(x).filter((b) => LEG_NAMES.includes(b.name) || rails.includes(b.name)).map((b) => b.id);
    const said = (p: { joints: number; skipped: { a: string; b: string; reason: string }[] }) => [p.joints, p.skipped.map((x) => `${x.a} – ${x.b}: ${x.reason}`)];
    const kept = (a: string, b: string, c: string, e: string) => `${a} – ${b}: it shares a mortise with ${c} – ${e} through linked parts; select that joint too, or unlink ${c} — its old loose tenons are kept`;
    const steps = (legs: Legs, w: number, T: number | null, first: readonly string[], then: readonly string[]) => {
      const d = railTable(w, 1.5, legs);
      const lp = planOf(d, AUTO(T));
      if (typeof lp === 'string') throw new Error(lp);
      const all = applyLooseTenons(d, lp);
      const a1 = looseAgainPlan(all, sel(all, first), AUTO(T));
      if (typeof a1 === 'string') throw new Error(a1);
      const d1 = applyLooseTenons(all, a1);
      const a2 = looseAgainPlan(d1, sel(d1, then), rows2(T));
      if (typeof a2 === 'string') throw new Error(a2);
      const d2 = applyLooseTenons(d1, a2);
      for (const x of [all, d1, d2]) { expect(faultFree(x)).toBe(true); expect(strays(x)).toBe(0); }
      return { lp, a1, a2, all, d1, d2 };
    };
    // The brief's selection: closure-kept, both steps, in fu 941's words.
    {
      const { lp, a1, a2, all, d2 } = steps('linked', 4, null, ['Rail 0'], ['Rail 2']);
      expect([lp.joints, said(a1), said(a2)]).toEqual([8,
        [0, [kept('Rail 0', 'Front left', 'Back left', 'Rail 1'), kept('Rail 0', 'Front right', 'Back right', 'Rail 1')]],
        [0, [kept('Rail 2', 'Front left', 'Front right', 'Rail 3'), kept('Rail 2', 'Back left', 'Back right', 'Rail 3')]]]);
      expect(asStored(d2)).toEqual(asStored(all));
    }
    // Pairs: the front and back kept centred, then the sides offset DOWN beside them on each leg's Shape.
    for (const legs of ['linked', 'turned'] as const) for (const w of [4, 8]) for (const T of [0.25, null]) {
      const label = `${legs} ${w} T ${T}`;
      const { lp, a1, a2, d1, d2 } = steps(legs, w, T, ['Rail 0', 'Rail 1'], ['Rail 2', 'Rail 3']);
      expect([label, lp.joints, said(a1), said(a2)]).toEqual([label, 8, [4, []], [4, []]]);
      const [y0, , y1] = AT[w]!;
      // After step 1 every leg is still centred (a partial Again re-orders and may re-depth mortises: fu 922, not this change).
      expect(worldParts(d1).filter((b) => LEG_NAMES.includes(b.name)).map((b) => [b.name, ys(b, 'width'), ys(b, 'thickness')]), label)
        .toEqual(LEG_NAMES.map((n) => [n, [y0], [y0]]));
      // Step 2, measured: at 8" the sides are offset DOWN 33/16" at 2" beside the centred front and back; at 4" no width passes fu 951
      // B's set test against the stored centred front and back, so the sides stay CENTRED at 2" (fu 951 fix round 2's rule).
      expect(legAt(d2), label).toEqual(LEG_NAMES.map((n) => [n, [y0], [w === 8 ? y1 : y0], [2]]));
      expect(looseTenonJoints(flatDocument(d2)), label).toHaveLength(8);
    }
    // Quarter-turned legs, the same selection (fix round 1, minor 1): step 1 re-plans 4; step 2 is CLOSURE-kept, 0 of 4, in fu 941's words
    // (each side joint shares a stored leg mortise, through the quarter-turned link, with a front or back joint left unselected).
    for (const w of [4, 8]) for (const T of [0.25, null]) {
      const label = `quarter ${w} T ${T}`;
      const { lp, a1, a2 } = steps('quarter', w, T, ['Rail 0', 'Rail 1'], ['Rail 2', 'Rail 3']);
      expect([label, lp.joints, said(a1), said(a2)]).toEqual([label, 8, [4, []], [0, [
        kept('Rail 2', 'Front left', 'Front right', 'Rail 0'), kept('Rail 3', 'Front right', 'Front left', 'Rail 0'),
        kept('Rail 2', 'Back left', 'Front left', 'Rail 0'), kept('Rail 3', 'Back right', 'Front right', 'Rail 0'),
      ]]]);
    }
  });

  // Fix round 1 (review, Important): a CENTRED Rows Auto plan made with a typed Count 2, then Again with everything Auto (Count 1).
  // The stored stations are the Count-2 layout's, symmetric about the centre: their MEAN is the centred one, so the joint reads
  // centred and stays at [24] (a fresh Auto plan and master: [24]). Per-station, neither matched Count 1's station: face-ruled, 33/16" DOWN.
  it('fu 957: a typed-Count centred plan, then Again all Auto, stays centred', () => {
    for (const legs of ['linked', 'turned'] as const) for (const T of [0.25, null]) {
      const label = `${legs} 8 T ${T}`;
      const d = sideTable(legs, 8);
      const lp = planOf(d, { ...AUTO(T), count: 2 });
      if (typeof lp === 'string') throw new Error(`${label}: ${lp}`);
      const all = applyLooseTenons(d, lp);
      expect(legAt(all), label).toEqual(LEG_NAMES.map((n) => [n, [], [22.125, 25.875], [2]]));
      const ag = looseAgainPlan(all, ALL(all), AUTO(T));
      if (typeof ag === 'string') throw new Error(`${label}: ${ag}`);
      expect([label, lp.joints, ag.joints, ag.skipped]).toEqual([label, 4, 4, []]);
      const after = applyLooseTenons(all, ag);
      expect(legAt(after), label).toEqual(LEG_NAMES.map((n) => [n, [], [24], [2]]));
      expect(faultFree(after), label).toBe(true);
      expect(strays(after), label).toBe(0);
    }
  });
  // Definition copies (the brief's step 4): the legs as a definition placed twice with 4" rails refuse on master and HEAD alike
  // (every t and T measured); pinned by `a definition-copies table (four legs placed twice, rails 4x1.5): master's refusal` above.

  // Fu 940's spares under fu 951 B's widths: quarter-turned legs, front and back FIRST, T Auto, 1-1/2" rails.
  it('fu 940 spares: a narrowed set re-uses spares of its own width; a set facing full-width spares claims none', () => {
    // 4" all round: the first action's union copies (1-1/8", narrowed) are exactly where the side joints go: all four RE-USE them
    // (their stored ids), at 1-1/8". Master: 2 + 0.
    {
      const { p1, d1, p2, after } = twoActions(mixedTable(4, 4, 1.5, 'quarter', 4), fb, null, '4|4|4');
      expect([p1.joints, p2.joints, p2.skipped]).toEqual([4, 4, []]);
      const before = new Set(worldParts(d1).flatMap((b) => mortisesOf(b).map((m) => m.id)));
      const flat = flatDocument(after);
      // A side rail's joint whose LEG halves are all stored ids from before the second action.
      const reused = looseTenonJoints(flat).filter((j) => {
        const railIsA = flat.boards[j.a]!.name.startsWith('Rail');
        const rail = flat.boards[railIsA ? j.a : j.b]!.name;
        return rail.startsWith('Rail') && sides(rail) && j.pairs.every((q) => before.has(railIsA ? q.mb : q.ma));
      });
      expect(reused).toHaveLength(4);
      expect(railLongs(after)).toEqual([1.125]);
      expect(faultFree(after)).toBe(true);
      expect(strays(after)).toBe(0);
    }
    // Front 2-5/16" (its set at 1-13/16"), back 7" (2"): the spares are those widths, at those rails' heights. 4" side rails do not
    // match them: every side joint is skipped in fu 940's words and none claims a spare (master the same, 2 + 0).
    // (This half is guarded only by an over-permissive match mutation, M6: a spare match that ignores the box.)
    for (const side of [4, 5]) {
      const { p1, p2, after } = twoActions(mixedTable(2.3125, side, 1.5, 'quarter', 7), fb, null, `2.3125|7|${side}`);
      expect([side, p1.joints, p2.joints]).toEqual([side, 2, 0]);
      expect(p2.skipped.map((x) => [x.a, x.b, x.reason])).toEqual([
        ['Rail 2', 'Front left', looseDifferentMortise('Front left')], ['Rail 3', 'Front right', looseDifferentMortise('Front right')],
        ['Rail 2', 'Back left', looseDifferentMortise('Back left')], ['Rail 3', 'Back right', looseDifferentMortise('Back right')],
      ]);
      expect(faultFree(after)).toBe(true);
      expect(strays(after)).toBe(0);
    }
  });

  // The face rule OFF the vertical (`faceDir`'s other branch, `run.prefer`): a frame lying flat. Two on-edge 1-1/2" stiles along X,
  // linked; two flat rails along Z (`rotation` 90, their width along X) entering the stiles' THICKNESS faces, so each joint's run is
  // along world X. Every joint moves ceilGrid(2 + 1/32) = 33/16 toward −X (A's run start in its stored frame); unlinked, centred.
  // Master: centred always (no face rule for shop-made); with Stile B turned and linked, 7" rails, it plans 2.
  it('a frame lying flat, linked stiles, Rows 2: the face rule offsets along the horizontal run by −33/16"', () => {
    for (const turnB of [false, true]) for (const link of [false, true]) for (const rw of [7, 8]) for (const T of [0.25, null]) {
      const label = `turnB ${turnB} link ${link} ${rw} T ${T}`;
      const stile = (name: string, z: number, rotation: 0 | 180) => createBoard({ name, posture: 'on-edge', length: 30, width: 1.5, thickness: 1.5, position: [0, 0, z], rotation });
      const rail = (name: string, x: number) => createBoard({ name, posture: 'flat', length: 16.5, width: rw, thickness: 1, position: [x, 0.25, 1.5], rotation: 90 });
      const d0 = migrateDocument({ ...createDocument('Frame'), boards: [stile('Stile A', 0, 0), stile('Stile B', 18, turnB ? 180 : 0), rail('Rail 0', 3), rail('Rail 1', 19)] });
      const d = link ? linkByRole(d0, new Map(d0.boards.filter((b) => b.name.startsWith('Stile')).map((b) => [b.id, 's']))) : d0;
      const lp = planOf(d, rows2(T));
      if (typeof lp === 'string') throw new Error(`${label}: ${lp}`);
      expect([label, lp.joints, lp.skipped]).toEqual([label, 4, []]);
      const after = applyLooseTenons(d, lp);
      expect(looseTenonJoints(flatDocument(after)), label).toHaveLength(4);
      expect(faultFree(after), label).toBe(true);
      expect(strays(after), label).toBe(0);
      const by = link ? -33 / 16 : 0;
      for (const r of worldParts(after).filter((b) => b.name.startsWith('Rail'))) {
        const centre = r.position[0] + rw / 2;
        const xs = mortisesOf(r).map((m) => { const c = mortiseFrame(r, m).centre; return toWorld(r, { length: c[0], width: c[1], thickness: c[2] })[0]; });
        expect(xs.length, label).toBe(4);
        for (const x of xs) expect(x - centre, `${label} ${r.name}`).toBeCloseTo(by, 9);
      }
    }
  });

  // Fu 953 (was the KNOWN GAP of fu 951's order-dependence follow-up; re-pinned by ruling, old value 4 + 0): the SIDES first, then a
  // WIDE front (9") with a NARROW back. The sides' face rule offsets DOWN by 33/16 (fu 951 fix round 5); in the second action step 7
  // skips the back joints (they meet the front's PLANNED mortises in the union), then step 8 skips the front ones (they meet the
  // sides' STORED mortises). Fu 953 RE-ADMITS the back joints when the front, their only blamer, is skipped: 4 + 2, master's plan
  // (the back rail joined, the 9" front skipped).
  const GAP: readonly [number, number, number][] = [[9, 2.3125, 7], [9, 2.5, 8], [9, 3, 8]];
  it('sides first, then a 9" front and a narrow back: 4 + 2, master\'s plan (fu 953)', () => {
    for (const legs of ['linked', 'turned'] as const) for (const [front, back, side] of GAP) for (const t of THICKS) for (const T of [0.25, null]) {
      const label = `${legs} ${front}|${back}|${side} x${t} T ${T}`;
      const { p1, p2, after } = twoActions(mixedTable(front, side, t, legs, back), sides, T, label);
      expect([label, p1.joints, p2.joints]).toEqual([label, 4, 2]);
      expect([label, p2.skipped.map((x) => [x.a, x.b, x.reason])]).toEqual([label, [
        ['Rail 0', 'Front left', meetsIn('Front left', 'width max edge')],
        ['Rail 0', 'Front right', meetsIn('Front right', legs === 'linked' ? 'width min edge' : 'width max edge')],
      ]]);
      expect(faultFree(after), label).toBe(true);
      expect(strays(after), label).toBe(0);
    }
  });
  // The same layouts in ONE action: 6 (master 2).
  it('the gap\'s layouts in one action: 6 (master 2)', () => {
    for (const legs of ['linked', 'turned'] as const) for (const [front, back, side] of GAP) for (const t of THICKS) for (const T of [0.25, null]) {
      const label = `${legs} ${front}|${back}|${side} x${t} T ${T}`;
      const d = mixedTable(front, side, t, legs, back);
      const lp = planOf(d, rows2(T));
      if (typeof lp === 'string') throw new Error(`${label}: ${lp}`);
      expect([label, lp.joints]).toEqual([label, 6]);
      const after = applyLooseTenons(d, lp);
      expect(faultFree(after), label).toBe(true);
      expect(strays(after), label).toBe(0);
    }
  });
});

describe('faceOffset (fu 957, fix round 1): the ONE face-placement measure, the MEAN station along the run', () => {
  // Two 2"-wide parts; every mortise enters `thickness` along `length` (`station` is its centre along the run), `inset` across.
  const A = createBoard({ length: 30, width: 2, thickness: 2 });
  const B = createBoard({ length: 30, width: 2, thickness: 2 });
  const j = { sides: [{ b: A }, { b: B }] } as unknown as ButtJoint;
  const m = (station: number, inset = 1): Mortise => ({ id: `m${station}-${inset}`, face: 'thickness', from: 'min', along: 'length', alongFrom: 'min', station, acrossFrom: 'min', inset, long: 2, short: 0.25, depth: 1 });
  const C1: [Mortise[], Mortise[]] = [[m(15)], [m(15)]]; // the centred plan, Count 1, at 15 on both sides

  it('a side with no stored mortises is never offset; one with stored mortises and no centred one is offset', () => {
    expect(faceOffset(j, [[], []], C1)).toBe(false);
    expect(faceOffset(j, [[m(15)], []], [[], [m(15)]])).toBe(true);
  });
  it('ANY side offset makes the joint offset; both centred is centred', () => {
    expect(faceOffset(j, [[m(15)], [m(15)]], C1)).toBe(false);
    expect(faceOffset(j, [[m(15)], [m(12.9375)]], C1)).toBe(true);
    expect(faceOffset(j, [[m(12.9375)], [m(15)]], C1)).toBe(true);
  });
  it('a stored layout of another count is centred when its mean is the centred one, offset when not', () => {
    expect(faceOffset(j, [[m(13.125), m(16.875)], [m(13.125), m(16.875)]], C1)).toBe(false);
    expect(faceOffset(j, [[m(11.0625), m(14.8125)], [m(11.0625), m(14.8125)]], C1)).toBe(true);
  });
  it('compares ALONG the run, never across', () => {
    // Across only (one row at another inset; two rows): centred. Along at one inset: offset.
    expect(faceOffset(j, [[m(15, 0.5)], [m(15, 0.5)]], C1)).toBe(false);
    expect(faceOffset(j, [[m(15, 0.6), m(15, 1.4)], [m(15, 0.6), m(15, 1.4)]], C1)).toBe(false);
    expect(faceOffset(j, [[m(15.0625)], [m(15)]], C1)).toBe(true);
  });
});
