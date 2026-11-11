import { describe, expect, it } from 'vitest';
import { buildCutList, createBoard, createDocument, migrateDocument } from './document';
import type { BiscuitSlot, Board, Cut, Definition, SloydDocument } from './types';
import { biscuitSpec } from './biscuitModel';
import { biscuitSlotFaults } from './biscuitSlotFaults';
import { biscuitSlotsOf } from './biscuitSlots';
import { hardwareTotals } from './hardware';
import { linksToShapes } from './linksToShapes';
import { biscuitJoints } from './splines';
import { flatDocument, worldParts } from './tree';
import { applyButtBiscuits, buttBiscuitPlan, type BiscuitFields, type ButtPlan } from './biscuits';
import { buttBiscuitedNote } from './biscuitText';

/*
 * Doubled biscuits Task 3 (spec §3–§5, fu 851): two rows in Biscuit the joints. Every expected number is worked by hand in the
 * comments, never read off the planner. The #20 kerf `short` is 4 mm = 0.15748"; the wall 1/16" (metric 2 mm); the web 1/8"
 * (3 mm); the grid 1/16" (1 mm). Two rows sit at `c` from each across edge: `c` the grid step in [short/2 + wall, (w − short −
 * web)/2] nearest w/3, the lower on a tie. Imperial: lo = 0.07874 + 0.0625 = 0.14124.
 */

const AUTO: BiscuitFields = { size: null, count: null };
const SHORT = biscuitSpec('20').short;
const g16 = (n: number) => n / 16;
const mm = (x: number) => x / 25.4;
const METRIC = { units: { display: 'metric-mm' as const, precision: 16 } };
const docOf = (boards: Board[], over: Partial<SloydDocument> = {}): SloydDocument => ({ ...createDocument('Glue-up'), boards, ...over });
/** The glue-up: two boards 36" × 6" × `t`, flat, edge to edge along Z (one edge-edge joint, the contact 36" × t). */
const board = (id: string, z: number, t: number, o: Partial<Board> = {}) =>
  createBoard({ id, name: `Board ${id}`, length: 36, width: 6, thickness: t, position: [0, 0, z], ...o });
const glueUp = (t: number, o: { one?: Partial<Board> } = {}) => [board('1', 0, t, o.one), board('2', 6, t)];
const ALL = (doc: SloydDocument) => worldParts(doc).map((b) => b.id);

function plan(doc: SloydDocument, f: BiscuitFields = AUTO, ids = ALL(doc)): ButtPlan {
  const p = buttBiscuitPlan(doc, ids, f);
  if (typeof p === 'string') throw new Error(`refused: ${p}`);
  return p;
}
function fresh(doc: SloydDocument, p: ButtPlan, id: string): readonly BiscuitSlot[] {
  const before = new Set(biscuitSlotsOf(worldParts(doc).find((b) => b.id === id)!).map((s) => s.id));
  return biscuitSlotsOf(p.parts.get(id) ?? {}).filter((s) => !before.has(s.id));
}
/** As `biscuits.butt.test.ts`' own: every slot fault-free, every planned slot in a FACE pair of `biscuitJoints`. */
function sound(doc: SloydDocument, p: ButtPlan) {
  const after = applyButtBiscuits(doc, p);
  const flat = flatDocument(after);
  for (const b of flat.boards) for (const s of biscuitSlotsOf(b)) expect(biscuitSlotFaults(b, s, after.bandTypes)).toEqual([]);
  const paired = new Set(biscuitJoints(flat).flatMap((j) => j.pairs.filter((x) => x.kind === 'face')
    .flatMap((x) => [`${flat.boards[j.a]!.id}/${x.sa}`, `${flat.boards[j.b]!.id}/${x.sb}`])));
  const planned = [...p.parts.keys()].flatMap((id) => fresh(doc, p, id).map((s) => `${id}/${s.id}`));
  expect(planned.length).toBeGreaterThan(0);
  for (const k of planned) expect(paired.has(k)).toBe(true);
  return after;
}
/** A slot's across CENTRE from the across dimension's MIN side (`V` that dimension's size). */
const centreMin = (s: BiscuitSlot, V: number) => (s.acrossFrom === 'max' ? V - s.inset - s.short / 2 : s.inset + s.short / 2);
/** The distinct across centres of `ss` (to 1e-9), ascending. */
const centres = (ss: readonly BiscuitSlot[], V: number) =>
  ss.map((s) => centreMin(s, V)).sort((x, y) => x - y).filter((x, i, a) => i === 0 || x - a[i - 1]! > 1e-9);
/** The stations of the slots at across centre `c` (to 1e-9), ascending. */
const stationsAt = (ss: readonly BiscuitSlot[], V: number, c: number) =>
  ss.filter((s) => Math.abs(centreMin(s, V) - c) <= 1e-9).map((s) => s.station).sort((x, y) => x - y);
/** The JSON of a document with every minted id (`nextId`'s `id_…_…`) renumbered in order of first appearance. */
function canonical(doc: SloydDocument): string {
  const seen = new Map<string, string>();
  return JSON.stringify(doc).replace(/id_[0-9a-z]+_[0-9a-z]+/g, (m) => {
    if (!seen.has(m)) seen.set(m, `#${seen.size}`);
    return seen.get(m)!;
  });
}
const reasons = (p: ButtPlan) => p.skipped.map((s) => s.reason);

describe('two rows on a thick glue-up (spec §3)', () => {
  it('Auto on a 1 3/4" glue-up: two rows of #20 at c = 9/16" from each face, the same stations, 2N pairs, 2N biscuits', () => {
    // w = 1.75: hi = (1.75 − 0.15748 − 0.125)/2 = 0.73376; w/3 = 0.58333; 9/16 = 0.5625 (0.0208 off) beats 10/16 (0.0417 off).
    const T = 1.75;
    const doc = docOf(glueUp(T));
    const p = plan(doc);
    expect(p.joints).toBe(1);
    expect(p.sizes).toEqual(['20']);
    expect(p.doubled).toBe(1);
    for (const id of ['1', '2']) {
      const ss = fresh(doc, p, id);
      expect(new Set(ss.map((s) => s.biscuit))).toEqual(new Set(['20']));
      expect(centres(ss, T)).toEqual([g16(9), T - g16(9)]);
      const [lo, hi] = [stationsAt(ss, T, g16(9)), stationsAt(ss, T, T - g16(9))];
      expect(lo.length).toBeGreaterThan(0);
      expect(hi).toEqual(lo);
      expect(lo.length * 2).toBe(ss.length);
    }
    // The two parts' stations agree (the same world mouths along the run: both boards start at x = 0, stored from the min side).
    expect(fresh(doc, p, '2').map((s) => s.station).sort()).toEqual(fresh(doc, p, '1').map((s) => s.station).sort());
    const after = sound(doc, p);
    const N = fresh(doc, p, '1').length / 2;
    const flat = flatDocument(after);
    const pairs = biscuitJoints(flat).flatMap((j) => j.pairs.filter((x) => x.kind === 'face'));
    expect(pairs).toHaveLength(2 * N);
    const t = hardwareTotals(after).find((x) => x.type.biscuit === '20')!;
    expect(t.total).toBe(2 * N);
  });

  it('Rows 1 on the same glue-up is byte for byte today\'s plan', () => {
    // A 1 1/4" glue-up is not thick (1.25 < 1.5): Auto, Rows omitted, Rows null and Rows 1 write the same document.
    const thin = docOf(glueUp(1.25));
    const base = canonical(applyButtBiscuits(thin, plan(thin)));
    expect(canonical(applyButtBiscuits(thin, plan(thin, { ...AUTO, rows: 1 })))).toBe(base);
    expect(canonical(applyButtBiscuits(thin, plan(thin, { ...AUTO, rows: null })))).toBe(base);
    expect(plan(thin).doubled).toBe(0);
    // On the 1 3/4" one Rows 1 is today's single row: one row centred EXACTLY at 7/8" (C2: no rounding), inset (T − short)/2.
    const T = 1.75;
    const doc = docOf(glueUp(T));
    const p = plan(doc, { ...AUTO, rows: 1 });
    expect(p.doubled).toBe(0);
    for (const id of ['1', '2']) {
      const ss = fresh(doc, p, id);
      expect(ss.length).toBeGreaterThan(0);
      for (const s of ss) {
        expect(s.inset).toBe((T - SHORT) / 2);
        expect(centreMin(s, T)).toBeCloseTo(7 / 8, 12);
      }
    }
    sound(doc, p);
  });

  it('exactly 1 1/2" doubles on Auto; 1 7/16" does not (Review Focus 1)', () => {
    // 1.5 ≥ thick (1.5): two rows; hi = (1.5 − 0.15748 − 0.125)/2 = 0.60876; w/3 = 0.5 = 8/16 exactly.
    const at = docOf(glueUp(1.5));
    const p = plan(at);
    expect(p.doubled).toBe(1);
    expect(centres(fresh(at, p, '1'), 1.5)).toEqual([g16(8), 1.5 - g16(8)]);
    sound(at, p);
    // 1 7/16 = 1.4375 < 1.5: one row, centred at 1.4375/2.
    const under = docOf(glueUp(1.4375));
    const q = plan(under);
    expect(q.doubled).toBe(0);
    expect(centres(fresh(under, q, '1'), 1.4375)).toEqual([1.4375 / 2]);
  });

  it('a 1" joint: Auto one row; typed 2 fits, c = 5/16"', () => {
    // hi = (1 − 0.15748 − 0.125)/2 = 0.35876; w/3 = 0.3333: 5/16 = 0.3125 (0.0208 off) and 6/16 = 0.375 (0.0417 off, and above
    // hi): 5/16. Rows at 5/16 and 11/16; the web 11/16 − 5/16 − 0.15748 = 0.2175 ≥ 1/8.
    const doc = docOf(glueUp(1));
    const a = plan(doc);
    expect(a.doubled).toBe(0);
    expect(centres(fresh(doc, a, '1'), 1)).toEqual([0.5]);
    const p = plan(doc, { ...AUTO, rows: 2 });
    expect(p.doubled).toBe(1);
    expect(p.skipped).toEqual([]);
    for (const id of ['1', '2']) expect(centres(fresh(doc, p, id), 1)).toEqual([g16(5), g16(11)]);
    sound(doc, p);
  });

  it('a 3/4" joint typed 2: c = 3/16" (web-bound, webBound = 0.2338)', () => {
    // hi = (0.75 − 0.15748 − 0.125)/2 = 0.23376 < w/3 = 0.25, so 4/16 is out; the only step in [0.14124, 0.23376] is 3/16.
    const doc = docOf(glueUp(0.75));
    const p = plan(doc, { ...AUTO, rows: 2 });
    expect(p.doubled).toBe(1);
    for (const id of ['1', '2']) expect(centres(fresh(doc, p, id), 0.75)).toEqual([g16(3), g16(9)]);
    sound(doc, p);
  });

  it('a 5/8" joint typed 2: skipped, the joint is too thin for 2 rows of #20 biscuits (needs 11/16")', () => {
    // hi = (0.625 − 0.15748 − 0.125)/2 = 0.17126; no 1/16" step in [0.14124, 0.17126] (2/16 below, 3/16 above). The need: the
    // least c* = 3/16 (ceil(0.14124 · 16)/16), so 2 · 3/16 + 0.15748 + 0.125 = 0.65748, up to the grid: 11/16.
    const doc = docOf(glueUp(0.625));
    const p = plan(doc, { size: '20', count: null, rows: 2 });
    expect(p.joints).toBe(0);
    expect(p.doubled).toBe(0);
    expect(p.skipped).toEqual([{ a: 'Board 1', b: 'Board 2', reason: 'the joint is too thin for 2 rows of #20 biscuits (needs 11/16")' }]);
    // Never a silent fall back to one row: Rows Auto on the same joint cuts one.
    expect(plan(doc).joints).toBe(1);
  });

  it('typed 2 with Size Auto on a 5/8" joint: skipped, naming #0, the smallest tried', () => {
    // #20, #10 and #0 share the 4 mm kerf, so each needs the same 11/16"; the last tried (#0) is named, with no FF/H9 tail (the
    // miss is not a too-narrow one).
    const doc = docOf(glueUp(0.625));
    const p = plan(doc, { ...AUTO, rows: 2 });
    expect(reasons(p)).toEqual(['the joint is too thin for 2 rows of #0 biscuits (needs 11/16")']);
  });

  it('a rabbet near one row\'s end only: both rows take the larger stop (Review Focus 3)', () => {
    // A rabbet across Board 1's x = 0 end, 6" along the run, 3/4" deep from one broad face: on the top it spans y 1..1 3/4 and meets
    // only the upper row (mouth y 1.1875 ± 0.0787); on the bottom y 0..3/4 meets only the lower (0.5625 ± 0.0787). Either way both
    // rows' first slot must start at x ≥ 6 (the rabbet's far side), and the rows keep one set of stations.
    const T = 1.75;
    for (const from of ['max', 'min'] as const) {
      const rabbet: Cut = { id: 'r', face: 'thickness', from, across: 'width', offset: 0, width: 6, depth: 0.75, stopMin: 0, stopMax: 0 };
      const doc = docOf(glueUp(T, { one: { cuts: [rabbet] } }));
      const p = plan(doc);
      expect(p.skipped, from).toEqual([]);
      expect(p.doubled, from).toBe(1);
      for (const id of ['1', '2']) {
        const ss = fresh(doc, p, id);
        const [lo, hi] = [stationsAt(ss, T, g16(9)), stationsAt(ss, T, T - g16(9))];
        expect(hi, `${from} ${id}`).toEqual(lo);
        expect(lo[0]!, `${from} ${id}`).toBeGreaterThanOrEqual(6 - 1e-9);
      }
      sound(doc, p);
    }
    // The control: without the rabbet the first station sits inside the rabbet's 6" (stop 1/8", the allowance; four slots over
    // 35.75": the first centred at 1/8 + 35.75/8 = 4.59, its start under 6), so the bound above is the rabbet's doing.
    const plain = docOf(glueUp(T));
    expect(Math.min(...fresh(plain, plan(plain), '1').map((s) => s.station))).toBeLessThan(6);
  });

  it('Auto on a thick joint two rows cannot take: one row at the same size (C4); typed 2 skips it', () => {
    // A rabbet the whole length of Board 1's top at the joint edge (z 5..6, y 1..1 3/4): the upper row (mouth y 1.1875 ± 0.0787)
    // meets it at every station, so no stop clears it and two rows are in the way; the single row (y 0.875 ± 0.0787, under 1)
    // is clear of it.
    const T = 1.75;
    const rabbet: Cut = { id: 'r', face: 'thickness', from: 'max', across: 'length', offset: 5, width: 1, depth: 0.75, stopMin: 0, stopMax: 0 };
    const doc = docOf(glueUp(T, { one: { cuts: [rabbet] } }));
    const p = plan(doc);
    expect(p.skipped).toEqual([]);
    expect(p.sizes).toEqual(['20']);
    expect(p.doubled).toBe(0);
    for (const id of ['1', '2']) expect(centres(fresh(doc, p, id), T)).toEqual([T / 2]);
    sound(doc, p);
    expect(reasons(plan(doc, { size: '20', count: null, rows: 2 }))).toEqual(['a cut or edging on Board 1 is in the way']);
  });

  it('a carcase side turned the other way (rotation 270, its across v opposed): two rows pair row to row', () => {
    // 1 3/4" sides into a 3/4" bottom and top: each end-face contact is 1 3/4" across (the side's thickness): two rows at 9/16".
    const T = 1.75;
    const side = (id: string, x: number, rotation: 90 | 270) =>
      createBoard({ id, name: `Side ${id}`, length: 30, width: 11.25, thickness: T, posture: 'upright', rotation, position: [x, 0.75, 0] });
    const flatP = (id: string, y: number) => createBoard({ id, name: `Flat ${id}`, length: 36, width: 11.25, thickness: 0.75, position: [0, y, 0] });
    const doc = docOf([flatP('B', 0), side('L', 0, 270), side('R', 36 - T, 90), flatP('T', 30.75)]);
    const p = plan(doc);
    expect(p.joints).toBe(4);
    expect(p.doubled).toBe(4);
    for (const id of ['L', 'R']) expect(centres(fresh(doc, p, id), T)).toEqual([g16(9), T - g16(9)]);
    sound(doc, p);
  });
});

describe('copies (Review Focus 2)', () => {
  /** Every stored (definition) slot without its id. */
  const stored = (after: SloydDocument) => (after.definitions[0]!.boards as Board[]).map((b) => biscuitSlotsOf(b).map(({ id: _id, ...rest }) => rest));

  it('a mirrored instance: the stored slots are min-flagged and equal the unmirrored plan\'s', () => {
    const d: Definition = { id: 'd', boards: glueUp(1.75), instances: [], hardware: [] };
    const placed = (mirrored: boolean) => docOf([], { definitions: [d],
      instances: [{ id: 'i', name: 'Top', definition: 'd', position: [3, 0, 2], rotation: 0, ...(mirrored ? { mirrored: true as const } : {}) }] });
    const run = (doc: SloydDocument) => { const p = plan(doc); expect(p.doubled).toBe(1); return stored(sound(doc, p)); };
    const plain = run(placed(false));
    const mirrored = run(placed(true));
    expect(plain.flat()).toHaveLength(mirrored.flat().length);
    mirrored.forEach((ss, i) => ss.forEach((s, k) => {
      const t = plain[i]![k]!;
      expect([s.alongFrom, s.acrossFrom, s.face, s.from, s.biscuit]).toEqual(['min', 'min', t.face, t.from, t.biscuit]);
      for (const key of ['station', 'long', 'inset', 'short', 'depth'] as const) expect(s[key]).toBeCloseTo(t[key], 12);
    }));
    // Two rows on each stored part: centres 9/16 and 1 3/16 from the thickness min side.
    for (const ss of mirrored) expect(centres(ss as BiscuitSlot[], 1.75)).toEqual([g16(9), 1.75 - g16(9)]);
  });

  it('a definition placed twice, both copies selected: one stored list per part, two rows, both copies\' joints sound (spec §7)', () => {
    // The 1 3/4" glue-up (c = 9/16": hi = 0.73376, w/3 = 0.58333) as a definition placed at x = 0 and x = 50: two world joints, one
    // storage target per definition part (inv 46), so the stored lists carry ONE joint's slots: two rows, 9/16" and 1 3/16".
    const d: Definition = { id: 'd', boards: glueUp(1.75), instances: [], hardware: [] };
    const inst = (id: string, x: number) => ({ id, name: `Top ${id}`, definition: 'd', position: [x, 0, 0] as [number, number, number], rotation: 0 as const });
    const doc = docOf([], { definitions: [d], instances: [inst('i1', 0), inst('i2', 50)] });
    expect(worldParts(doc)).toHaveLength(4);
    const p = plan(doc);
    expect(p.joints).toBe(2);
    expect(p.doubled).toBe(2);
    const after = sound(doc, p);
    for (const ss of stored(after)) expect(centres(ss as BiscuitSlot[], 1.75)).toEqual([g16(9), 1.75 - g16(9)]);
    // Each stored list equals the lone glue-up's, ids aside.
    const lone = docOf(glueUp(1.75));
    const strip = (ss: readonly BiscuitSlot[]) => ss.map(({ id: _id, ...rest }) => rest);
    const loneAfter = applyButtBiscuits(lone, plan(lone));
    stored(after).forEach((ss, i) => expect(strip(ss as BiscuitSlot[])).toEqual(strip(biscuitSlotsOf(loneAfter.boards[i] as Board))));
  });

  it('a Shape\'s two users: one stored list, two rows, both joints sound', () => {
    // Two glue-ups side by side; their two Board 1s linked as a Shape (the same face, the same slots).
    const raw = docOf([board('1', 0, 1.75), board('2', 6, 1.75), board('3', 0, 1.75, { position: [50, 0, 0] }), board('4', 6, 1.75, { position: [50, 0, 6] })]);
    const doc = migrateDocument(linksToShapes(raw, new Map([[raw.boards[0]!, 'L'], [raw.boards[2]!, 'L']])));
    expect(doc.shapes).toHaveLength(1);
    const p = plan(doc);
    expect(p.joints).toBe(2);
    expect(p.doubled).toBe(2);
    const after = sound(doc, p);
    const shared = after.shapes[0]!.biscuitSlots!;
    expect(centres(shared, 1.75)).toEqual([g16(9), 1.75 - g16(9)]);
    // The shape's list equals the unlinked glue-up's Board 1 list, ids aside.
    const lone = docOf(glueUp(1.75));
    const strip = (ss: readonly BiscuitSlot[]) => ss.map(({ id: _id, ...rest }) => rest);
    expect(strip(shared)).toEqual(strip(biscuitSlotsOf(applyButtBiscuits(lone, plan(lone)).boards[0] as Board)));
  });
});

describe('metric (Review Focus 5)', () => {
  it('a 45 mm glue-up: c = 15 mm (nearest 1 mm to 15 inside [4, 19]); a 14 mm joint typed 2 skips needing 15 mm', () => {
    // 45 ≥ 38 mm: thick. lo = 2 + 2 = 4 mm, hi = (45 − 4 − 3)/2 = 19 mm, w/3 = 15 mm exactly.
    const g = (id: string, z: number, t: number) => createBoard({ id, name: `Board ${id}`, length: mm(900), width: mm(150), thickness: mm(t), position: [0, 0, z] });
    const doc = docOf([g('1', 0, 45), g('2', mm(150), 45)], METRIC);
    const p = plan(doc);
    expect(p.doubled).toBe(1);
    for (const id of ['1', '2']) {
      const cs = centres(fresh(doc, p, id), mm(45));
      expect(cs).toHaveLength(2);
      expect(cs[0]!).toBeCloseTo(mm(15), 12);
      expect(cs[1]!).toBeCloseTo(mm(30), 12);
    }
    sound(doc, p);
    // 14 mm: hi = (14 − 4 − 3)/2 = 3.5 mm < lo = 4 mm, none; the need 2 · 4 + 4 + 3 = 15 mm.
    const thin = docOf([g('1', 0, 14), g('2', mm(150), 14)], METRIC);
    expect(reasons(plan(thin, { size: '20', count: null, rows: 2 }))).toEqual(['the joint is too thin for 2 rows of #20 biscuits (needs 15 mm)']);
  });
});

describe('the note and the cut list', () => {
  it('the note', () => {
    expect(buttBiscuitedNote(6, ['20'], [], 6)).toBe('Biscuited 6 joints in 2 rows.');
    expect(buttBiscuitedNote(6, ['20'], [], 2)).toBe('Biscuited 6 joints, 2 in 2 rows.');
    expect(buttBiscuitedNote(6, ['20', '10'], [], 2)).toBe('Biscuited 6 joints with #20 and #10 biscuits, 2 in 2 rows.');
    expect(buttBiscuitedNote(6, ['20'], [])).toBe('Biscuited 6 joints.');
    expect(buttBiscuitedNote(0, [], [], 0)).toBe('Nothing biscuited.');
  });

  it('the cut list (spec §5.2): two face-slot lines per side, one per row, 9/16" from each thickness side', () => {
    const doc = docOf(glueUp(1.75));
    const after = applyButtBiscuits(doc, plan(doc));
    const rows = buildCutList(flatDocument(after)).groups.flatMap((g) => g.rows);
    for (const name of ['Board 1', 'Board 2']) {
      const lines = rows.find((r) => r.names.includes(name))!.setup.filter((l) => l.includes('biscuit'));
      expect(lines, name).toHaveLength(2);
      expect(lines.filter((l) => l.endsWith(', 9/16" from the thickness min side')), name).toHaveLength(1);
      expect(lines.filter((l) => l.endsWith(', 9/16" from the thickness max side')), name).toHaveLength(1);
    }
  });
});
