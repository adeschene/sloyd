import { describe, expect, it } from 'vitest';
import { buildCutList, createDocument, selectionWeight } from './document';
import { weightOf } from './weight';
import type { Board, MiterKey, SloydDocument } from './document';
import { BOX, boxParts, FRAME, frameParts } from './splineFixtures';
import { applyKeys, keyFills, keyJoints, keyOf, keyPlan, type KeyFields } from './keyedMiters';
import { keyVolume } from './miterKeys';
import { miterKeyFaults } from './miterKeyFaults';
import { applySplines, splineFills, splinePlan } from './splines';
import { catalogOf } from './materials';
import { coreWeight } from './weight';
import { flatDocument } from './tree';
import { formatLength, IMPERIAL, imperialAt } from '../units/length';

// Keyed miters spec §6 (Task 9): the cut list's Keys block, each keyed part's line, the row identity and weight (`keyFills`).

const docOf = (boards: Board[], over: Partial<SloydDocument> = {}): SloydDocument => ({ ...createDocument('Frame'), boards, ...over });
/** One key per corner, 1/8" kerf, 1/2" deep (the brief's frame: each key's blank 1" × 1/2" at 45°). */
const ONE: KeyFields = { count: 1, kerf: 0.125, depth: 0.5, material: null };
function keyed(boards: Board[] = frameParts(), f: KeyFields = ONE, ids: readonly string[] = FRAME, over: Partial<SloydDocument> = {}): SloydDocument {
  const doc = docOf(boards, over);
  const p = keyPlan(doc, ids, f);
  if (typeof p === 'string') throw new Error(p);
  return applyKeys(doc, p);
}
const listOf = (doc: SloydDocument) => buildCutList(flatDocument(doc));
const rowsOf = (doc: SloydDocument) => listOf(doc).groups.flatMap((g) => g.rows);
const rowOf = (doc: SloydDocument, name: string) => rowsOf(doc).find((r) => r.names.includes(name))!;
const moved = (bs: Board[], dx: number, tag: string): Board[] =>
  bs.map((p) => ({ ...p, id: `${p.id}${tag}`, name: `${p.name} ${tag}`, position: [p.position[0] + dx, p.position[1], p.position[2]] as Board['position'] }));
const withoutKeys = (b: Board): Board => { const { miterKeys: _, ...rest } = b; return rest; };

describe('the Keys block (spec §6, C6)', () => {
  it('a 4-corner frame keyed once per corner: ONE row, `4 × 1" × 1/2" × 1/8", Pine, cut to a triangle, trim flush`', () => {
    const doc = keyed();
    const flat = flatDocument(doc);
    const joints = keyJoints(flat);
    expect(joints).toHaveLength(4);
    expect(keyOf(flat, joints[0]!, 0)).toEqual({ base: 1, height: 0.5, kerf: 0.125, material: 'pine' });
    const rows = listOf(doc).keys!.rows;
    expect(rows).toHaveLength(1);
    expect(rows[0]!.line).toBe('4 × 1" × 1/2" × 1/8", Pine, cut to a triangle, trim flush');
    expect(rows[0]).toMatchObject({ qty: 4, base: 1, height: 0.5, kerf: 0.125, material: 'pine' });
  });

  it('the pieces: one Board per key, the blank `height` × `base` × `kerf`, grain across the joint (`width`), never a part', () => {
    const list = listOf(keyed());
    const pieces = list.keys!.pieces;
    expect(pieces).toHaveLength(4);
    for (const p of pieces) {
      expect(p).toMatchObject({ length: 0.5, width: 1, thickness: 0.125, grain: 'width', material: 'pine' });
      expect(p.id.startsWith('#key:')).toBe(true);
    }
    expect(new Set(pieces.map((p) => p.id)).size).toBe(4);
    expect(list.keys!.rows[0]!.pieceIds).toEqual(pieces.map((p) => p.id));
  });

  it('numbered after the last row of the series: the parts, then the Splines block', () => {
    const list = listOf(keyed());
    const last = Math.max(...list.groups.flatMap((g) => g.rows.map((r) => r.number)));
    expect(list.keys!.rows.map((r) => r.number)).toEqual([last + 1]);
    // A splined frame beside a keyed one: the Keys rows follow the Splines rows.
    const sp = docOf(frameParts());
    const plan = splinePlan(sp, FRAME, { count: 1, kerf: null, depth: null, stops: [null, null], through: false, material: null });
    if (typeof plan === 'string') throw new Error(plan);
    const both = listOf(docOf([...(applySplines(sp, plan).boards as Board[]), ...moved(keyed().boards as Board[], 30, 'k')]));
    const lastPart = Math.max(...both.groups.flatMap((g) => g.rows.map((r) => r.number)));
    expect(both.splines!.rows.map((r) => r.number)).toEqual([lastPart + 1]);
    expect(both.keys!.rows.map((r) => r.number)).toEqual([lastPart + 2]);
  });

  it('a picked key material names the row (walnut keys in a maple frame), and two materials are two rows', () => {
    const maple = frameParts().map((b) => ({ ...b, material: 'maple' }));
    const rows = listOf(keyed(maple, { ...ONE, material: 'walnut' })).keys!.rows;
    expect(rows.map((r) => r.line)).toEqual(['4 × 1" × 1/2" × 1/8", Walnut, cut to a triangle, trim flush']);
    const mixed = [...(keyed(maple, { ...ONE, material: 'walnut' }).boards as Board[]), ...moved(keyed(maple).boards as Board[], 30, 'm')];
    expect(listOf(docOf(mixed)).keys!.rows.map((r) => [r.material, r.qty])).toEqual([['maple', 4], ['walnut', 4]]);
  });

  it('a blank never reads short: an un-gridded depth prints its blank rounded UP', () => {
    // 0.51 deep at 45°: base 1.02 → 1-1/16", height 0.51 → 9/16" (each UP to 1/16", C6).
    const rows = listOf(keyed(frameParts(), { ...ONE, depth: 0.51 })).keys!.rows;
    expect(rows[0]!.line).toBe('4 × 1-1/16" × 9/16" × 1/8", Pine, cut to a triangle, trim flush');
  });

  it('a blank never reads short at a coarse display precision: 1/4" prints the 1-1/8" × 9/16" blank UP, as are the pieces', () => {
    const coarse = imperialAt(4);
    const list = listOf(keyed(frameParts(), { ...ONE, depth: 0.5625 }, FRAME, { units: coarse }));
    expect(list.keys!.rows[0]).toMatchObject({ base: 1.125, height: 0.5625 });
    expect(list.keys!.rows[0]!.line.startsWith('4 × 1-1/4" × 3/4" × ')).toBe(true);
    expect(list.keys!.pieces.map((p) => [p.length, p.width])).toEqual(Array(4).fill([0.75, 1.25]));
  });

  it('an unjoined kerf is no key: a lone keyed part has key lines but no Keys block', () => {
    const lone = docOf([keyed().boards[0] as Board]);
    const list = listOf(lone);
    expect('keys' in list).toBe(false);
    expect(list.groups[0]!.rows[0]!.setup.some((l) => / keys? 1\/8" wide/.test(l))).toBe(true);
  });

  it('identity: a key-free cut list has no `keys` key', () => {
    expect('keys' in listOf(docOf(frameParts()))).toBe(false);
  });
});

describe('a keyed part\'s row (spec §6)', () => {
  it('one `N keys` line per end, after its slot lines (equal kerfs at one end grouped)', () => {
    const doc = keyed(boxParts(0.75), { ...ONE, count: 2 }, BOX);
    const front = (doc.boards as Board[]).find((b) => b.id === 'f')!;
    expect(front.miterKeys).toHaveLength(4);
    const setup = rowOf(doc, 'Front').setup;
    expect(setup.slice(-2)).toEqual([
      '2 keys 1/8" wide, 1/2" deep, in the miter at the length min end',
      '2 keys 1/8" wide, 1/2" deep, in the miter at the length max end',
    ]);
  });

  it('one key at an end reads `1 key`', () => {
    expect(rowOf(keyed(), 'Left').setup.slice(-2)).toEqual([
      '1 key 1/8" wide, 1/2" deep, in the miter at the length min end',
      '1 key 1/8" wide, 1/2" deep, in the miter at the length max end',
    ]);
  });

  it('kerfs of different sizes at one end, and a faulted kerf, each get their own line; a fault is noted', () => {
    const left = (keyed().boards as Board[]).find((b) => b.id === 'L')!;
    const [a, b] = left.miterKeys!;
    const deep: MiterKey = { ...a!, id: 'd', depth: 0.375, at: 0 };
    const off: MiterKey = { ...a!, id: 'o', at: 5 };
    const part: Board = { ...left, miterKeys: [a!, deep, off, b!] };
    expect(miterKeyFaults(part, off).length).toBeGreaterThan(0);
    expect([a!, deep, b!].map((k) => miterKeyFaults(part, k))).toEqual([[], [], []]);
    const setup = rowOf(docOf([part]), 'Left').setup.filter((l) => /\bkeys? 1\/8"/.test(l));
    expect(setup).toHaveLength(4);
    expect(setup.filter((l) => l.includes(' — check:'))).toHaveLength(1);
    expect(setup).toContain('1 key 1/8" wide, 3/8" deep, in the miter at the length min end');
  });

  it('two parts differing only in their kerfs are two rows; ids and order are ignored (a multiset)', () => {
    const left = (keyed().boards as Board[]).find((b) => b.id === 'L')!;
    const ks = left.miterKeys!;
    const twin = (id: string, list: MiterKey[]): Board => ({ ...left, id, name: id, miterKeys: list });
    const sameButIds = twin('A', ks.map((k, i) => ({ ...k, id: `other${i}` })));
    const shifted = twin('B', ks.map((k, i) => (i === 0 ? { ...k, at: k.at + 1e-6 } : k)));
    const reversed = twin('R', [...ks].reverse());
    const plain = { ...withoutKeys(left), id: 'C', name: 'C' };
    const rows = rowsOf(docOf([left, sameButIds, shifted, reversed, plain]));
    expect(rows.map((r) => r.names.slice().sort())).toEqual(expect.arrayContaining([['A', 'Left', 'R'], ['B'], ['C']]));
    expect(rows).toHaveLength(3);
  });
});

describe('weight (spec §6, inv 63, C7)', () => {
  const maple = () => frameParts().map((b) => ({ ...b, material: 'maple' }));

  it('with NO key material the keyed frame weighs exactly as the unkeyed one, and `keyFills` is empty', () => {
    const plain = listOf(docOf(maple()));
    const doc = keyed(maple());
    const list = listOf(doc);
    expect(keyFills(flatDocument(doc)).size).toBe(0);
    expect(list.pounds).toBe(plain.pounds);
    expect(list.groups.map((g) => g.pounds)).toEqual(plain.groups.map((g) => g.pounds));
    expect(list.weight).toBe(plain.weight);
    expect(weightOf(flatDocument(doc))).toEqual(weightOf(flatDocument(docOf(maple()))));
  });

  it('walnut keys: each part changes by exactly pounds(keyVolume, ρ_walnut) − pounds(keyVolume, ρ_maple) per kerf', () => {
    const doc = keyed(maple(), { ...ONE, material: 'walnut' });
    const flat = flatDocument(doc);
    const catalog = catalogOf(flat);
    const rw = catalog.get('walnut')!.density!;
    const rm = catalog.get('maple')!.density!;
    const lb = (v: number, d: number) => (v / 1728) * d;
    const fills = keyFills(flat);
    expect(fills.size).toBe(4);
    let sum = 0;
    for (const b of flat.boards) {
      const ks = b.miterKeys!;
      expect(fills.get(b.id)!.map((f) => f.volume)).toEqual(ks.map((k) => keyVolume(b, k)));
      expect(fills.get(b.id)!.every((f) => f.material === 'walnut')).toBe(true);
      // The same arithmetic `selectionWeight` does, in its order: the core, then each fill's two-term delta.
      let delta = 0;
      for (const k of ks) delta += lb(keyVolume(b, k), rw) - lb(keyVolume(b, k), rm);
      const expected = 0 + coreWeight(b, [], catalog)! + delta;
      expect(selectionWeight(flat, new Set([b.id])).pounds).toBe(expected);
      sum += expected;
    }
    const list = buildCutList(flat);
    expect(list.pounds).toBe(list.groups.reduce((s, g) => s + (g.pounds ?? 0), 0));
    expect(list.pounds).toBeCloseTo(sum, 12);
    expect(list.pounds).toBeCloseTo(weightOf(flat).pounds, 12);
    expect(list.pounds).not.toBe(listOf(docOf(maple())).pounds);   // walnut is lighter than maple
  });

  it('an unjoined walnut kerf is an empty kerf: no walnut, and its wood comes off the part (fu 809)', () => {
    const lone = (keyed(maple(), { ...ONE, material: 'walnut' }).boards as Board[])[0]!;
    const fills = keyFills(flatDocument(docOf([lone]))).get(lone.id)!;
    expect(fills.map((f) => f.material)).toEqual(lone.miterKeys!.map(() => null));
    const removed = lone.miterKeys!.reduce((t, k) => t + keyVolume(lone, k), 0);
    const rho = catalogOf(docOf([lone])).get(lone.material)!.density as number;
    expect(weightOf(flatDocument(docOf([lone]))).pounds)
      .toBeCloseTo(weightOf(flatDocument(docOf([withoutKeys(lone)]))).pounds - (removed * rho) / 1728, 12);
  });

  it('a no-density key material: the total is partial and names it, the parts lose that wood, no group is marked', () => {
    const nd = { id: 'm-s-key00002', label: 'NoDens', color: '#a08060', kind: 'solid' as const };
    const doc = keyed(maple(), { ...ONE, material: nd.id }, FRAME, { materials: [nd] });
    const flat = flatDocument(doc);
    const list = buildCutList(flat);
    const plain = listOf(docOf(maple()));
    expect(list.groups.every((g) => g.pounds !== null)).toBe(true);
    expect(list.weight).toContain('not counting NoDens');
    expect(list.pounds).toBeLessThan(plain.pounds);
    expect(weightOf(flat).unweighed).toEqual([nd.id]);
    expect(list.pounds).toBeCloseTo(weightOf(flat).pounds, 12);
  });

  it('a part with a walnut spline on one end and a walnut key on the other weighs BOTH fills (joined, never replaced)', () => {
    const k = keyed(maple(), { ...ONE, material: 'walnut' }, ['L', 'T']);
    const plan = splinePlan(k, ['L', 'B'], { count: 1, kerf: null, depth: null, stops: [null, null], through: false, material: 'walnut' });
    if (typeof plan === 'string') throw new Error(plan);
    const flat = flatDocument(applySplines(k, plan));
    const L = flat.boards.find((b) => b.id === 'L')!;
    expect(L.miterKeys).toHaveLength(1);
    expect(L.miterSlots).toHaveLength(1);
    const catalog = catalogOf(flat);
    const rw = catalog.get('walnut')!.density!;
    const rm = catalog.get('maple')!.density!;
    const lb = (v: number, d: number) => (v / 1728) * d;
    const spline = splineFills(flat).get('L')!;
    expect(spline).toHaveLength(1);
    const kv = keyVolume(L, L.miterKeys![0]!);
    // `fillDelta`'s order: the spline's fills first, then the key's.
    const expected = 0 + coreWeight(L, [], catalog)! + (0 + (lb(spline[0]!.volume, rw) - lb(spline[0]!.volume, rm)) + (lb(kv, rw) - lb(kv, rm)));
    expect(selectionWeight(flat, new Set(['L'])).pounds).toBe(expected);
    const list = buildCutList(flat);
    expect(list.pounds).toBeCloseTo(weightOf(flat).pounds, 12);
  });
});

describe('a metric keyed frame (inv 52)', () => {
  it('the row prints whole mm', () => {
    const METRIC = { display: 'metric-mm', precision: 16 } as const;
    const doc = keyed(frameParts(), { count: 1, kerf: 3 / 25.4, depth: 12 / 25.4, material: null }, FRAME, { units: METRIC });
    const r = listOf(doc).keys!.rows[0]!;
    expect(r.line).toBe(`4 × ${formatLength(r.base, METRIC)} × 12 mm × 3 mm, Pine, cut to a triangle, trim flush`);
    expect(r.line).toMatch(/^4 × \d+ mm × /);
    void IMPERIAL;
  });
});
