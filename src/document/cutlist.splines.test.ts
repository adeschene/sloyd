import { describe, expect, it, vi } from 'vitest';

// TODO(through-splines Task 9): `miterSlotLine` (a part row's setup line) has no through words yet and throws on a through slot,
// so the cut list cannot be built for one. Until Task 9 writes them, a through slot's setup line is stubbed HERE only; a stopped
// slot's goes to the real function (the tests below that read it are unchanged). Task 9 deletes this mock.
vi.mock('./splineText', async (orig) => {
  const real = await orig<typeof import('./splineText')>();
  return { ...real, miterSlotLine: (...a: Parameters<typeof real.miterSlotLine>) => (a[1].through ? 'through slot (Task 9)' : real.miterSlotLine(...a)) };
});
import { buildCutList, createDocument, selectionWeight, weightOf } from './document';
import type { Board, MiterSlot, SloydDocument } from './document';
import { BOX, FRAME, boxParts, frameParts } from './splineFixtures';
import { slotFace } from './miterSlots';
import { applySplines, splineJoints, splineOf, splinePlan, type SplineFields } from './splines';
import { flatDocument } from './tree';
import { miterSlotLine } from './splineText';
import { formatLength, IMPERIAL } from '../units/length';

// Splined miters spec §6 (Task 9): the cut list's slot lines, the row identity and the Splines block.

const AUTO: SplineFields = { count: 1, kerf: null, depth: null, stops: [null, null], through: false, material: null };
const docOf = (boards: Board[], over: Partial<SloydDocument> = {}): SloydDocument => ({ ...createDocument('Frame'), boards, ...over });
function splined(boards: Board[] = frameParts(), f: SplineFields = AUTO, over: Partial<SloydDocument> = {}): SloydDocument {
  const doc = docOf(boards, over);
  const p = splinePlan(doc, FRAME, f);
  if (typeof p === 'string') throw new Error(p);
  return applySplines(doc, p);
}
const listOf = (doc: SloydDocument) => buildCutList(flatDocument(doc));
const rowOf = (doc: SloydDocument, name: string) => listOf(doc).groups.flatMap((g) => g.rows).find((r) => r.names.includes(name))!;

describe('the Splines block (spec §6)', () => {
  it('a splined 4-corner frame: ONE Splines row, `4 × <long> × 3/4 × 1/8, Pine, grain across the joint`, exact', () => {
    const doc = splined();
    const flat = flatDocument(doc);
    const joints = splineJoints(flat);
    expect(joints).toHaveLength(4);
    const s = splineOf(flat, joints[0]!, 0);
    const rows = listOf(doc).splines!.rows;
    expect(rows).toHaveLength(1);
    const r = rows[0]!;
    // The long is the planner's (snapped to 1/16", fix round 1), printed through the document's units.
    expect(r.line).toBe(`4 × ${formatLength(s.long, IMPERIAL)} × 3/4" × 1/8", Pine, grain across the joint`);
    expect(r.qty).toBe(4);
    // Exact (inv 18: machined, never rounded): the slot's own long and kerf, the width 3/8 + 3/8.
    expect(r.long).toBe(s.long);
    expect(r.width).toBe(0.375 + 0.375);
    expect(r.short).toBe(0.125);
    expect(r.material).toBe('pine');
  });

  it('the pieces: one Board per spline, the across-the-joint size along the grain (grain `width`), never a document part', () => {
    const list = listOf(splined());
    const pieces = list.splines!.pieces;
    expect(pieces).toHaveLength(4);
    for (const p of pieces) {
      expect(p).toMatchObject({ width: 0.75, thickness: 0.125, grain: 'width', material: 'pine' });
      expect(p.id.startsWith('#spline:')).toBe(true);
    }
    expect(new Set(pieces.map((p) => p.id)).size).toBe(4);
    expect(list.splines!.rows[0]!.pieceIds).toEqual(pieces.map((p) => p.id));
  });

  it('two spline sizes are two rows, exact: two frames whose kerfs differ by 1e-6', () => {
    // Splines that differ by any number are two rows, never collapsed at display precision: 1/8 and 1/8 + 1e-6.
    const a = splined();
    const b = splined(frameParts(), { ...AUTO, kerf: 0.125 + 1e-6 });
    const moved = (b.boards as Board[]).map((p) => ({ ...p, id: `${p.id}2`, name: `${p.name} 2`, position: [p.position[0] + 30, p.position[1], p.position[2]] as Board['position'] }));
    const rows = listOf(docOf([...(a.boards as Board[]), ...moved])).splines!.rows;
    expect(rows).toHaveLength(2);
    expect(rows.map((r) => r.qty)).toEqual([4, 4]);
    expect(new Set(rows.map((r) => r.short))).toEqual(new Set([0.125, 0.125 + 1e-6]));
    // Both print the same at 1/16": the split is exact, by design (spec §6: one row per distinct size, exact).
    expect(rows[0]!.line).toBe(rows[1]!.line);
  });

  it('numbered after the last cut-list row (one series: a layout labels a spline with its Splines row)', () => {
    const list = listOf(splined());
    const last = Math.max(...list.groups.flatMap((g) => g.rows.map((r) => r.number)));
    expect(list.splines!.rows.map((r) => r.number)).toEqual([last + 1]);
  });

  it('a metric project: ONE row of 4, whole mm (the planner snaps the slot length, so equal corners are bitwise equal)', () => {
    const METRIC = { display: 'metric-mm', precision: 16 } as const;
    const doc = splined(frameParts(), AUTO, { units: METRIC });
    const rows = listOf(doc).splines!.rows;
    const long = (doc.boards as Board[])[0]!.miterSlots![0]!.long;
    expect(rows.map((r) => r.line)).toEqual([`4 × ${formatLength(long!, METRIC)} × 18 mm × 3 mm, Pine, grain across the joint`]);
    expect(rows[0]!.line).toMatch(/^4 × \d+ mm × /);
  });

  it('an unmatched slot is no spline: a lone slotted part has slot lines but no Splines block', () => {
    const doc = splined();
    const lone = docOf([doc.boards[0] as Board]);
    const list = listOf(lone);
    expect(list.splines).toBeUndefined();
    expect(list.groups[0]!.rows[0]!.setup.some((l) => l.startsWith('Spline slot '))).toBe(true);
  });

  it('identity: a slot-free cut list has no `splines` key', () => {
    expect('splines' in listOf(docOf(frameParts()))).toBe(false);
  });
});

describe('the Splines block, through (through splines spec §5.1)', () => {
  // Hand-placed through slots (the planner writes them in Task 7): one per mitered end, the kerf centred, 3/8 deep.
  const throughAll = (parts: Board[], over: Partial<MiterSlot> = {}): Board[] => parts.map((b) => ({ ...b, miterSlots: (['min', 'max'] as const).map((end) => {
    const f = slotFace(b, end)!;
    return { id: `t${end}`, end, through: true as const, insetFrom: 'min' as const, inset: (f.V - 0.125) / 2, short: 0.125, depth: 0.375, ...over };
  }) }));

  it('four identical 45° frame corners make ONE row of 4, the blank rounded UP (2-1/2"), trim flush', () => {
    const rows = listOf(docOf(throughAll(frameParts()))).splines!.rows;
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ qty: 4, long: 2.5, width: 0.75, short: 0.125, material: 'pine' });
    expect(rows[0]!.line).toBe('4 × 2-1/2" × 3/4" × 1/8", Pine, grain across the joint, trim flush');
  });

  it('the box: ONE row of 4 at the part\'s width exactly; the pieces are the blanks', () => {
    const list = listOf(docOf(throughAll(boxParts(0.75))));
    expect(BOX).toHaveLength(4);
    expect(list.splines!.rows.map((r) => r.line)).toEqual(['4 × 4" × 3/4" × 1/8", Pine, grain across the joint, trim flush']);
    expect(list.splines!.pieces.map((p) => p.length)).toEqual([4, 4, 4, 4]);
  });

  it('a through and a stopped spline of the same numbers are two rows (the key carries `through`)', () => {
    const t = throughAll(boxParts(0.75));
    // A stopped spline 4" long in a 4-1/8" tall box (1/16" in from each width face, so fault-free): the same four numbers.
    const stopped = boxParts(0.75, 4.125).map((b) => ({ ...b, id: `${b.id}2`, name: `${b.name} 2`, position: [b.position[0] + 30, b.position[1], b.position[2]] as Board['position'],
      miterSlots: (['min', 'max'] as const).map((end): MiterSlot => {
        const f = slotFace(b, end)!;
        return { id: `s${end}`, end, stationFrom: 'min', station: 1 / 16, long: 4, insetFrom: 'min', inset: (f.V - 0.125) / 2, short: 0.125, depth: 0.375 };
      }) }));
    expect(listOf(docOf(stopped)).splines!.rows.map((r) => r.line)).toEqual(['4 × 4" × 3/4" × 1/8", Pine, grain across the joint']);
    const rows = listOf(docOf([...t, ...stopped])).splines!.rows;
    expect(rows).toHaveLength(2);
    expect(rows.map((r) => r.qty)).toEqual([4, 4]);
    expect(rows.filter((r) => r.line.endsWith(', trim flush'))).toHaveLength(1);
  });

  it('a stopped row\'s key is unchanged (no through part)', () => {
    const r = listOf(splined()).splines!.rows[0]!;
    expect(r.key).toBe(['pine', String(r.long), '0.75', '0.125'].join('|'));
  });

  it('the spline\'s picked material names the row; two materials are two rows', () => {
    const parts = throughAll(frameParts()).map((b) => (b.id !== 'L' ? b : { ...b, miterSlots: b.miterSlots!.map((s) => ({ ...s, material: 'walnut' })) }));
    const rows = listOf(docOf(parts)).splines!.rows;
    expect(rows.map((r) => [r.material, r.qty])).toEqual([['pine', 2], ['walnut', 2]]);
  });
});

describe('the planner\'s through splines in the cut list (through splines Task 7, Review Focus 4)', () => {
  it('metric, through: the depth whole mm (9: 19.05/2 rounded down) and the blank long a whole mm, rounded UP (63, by hand)', () => {
    const doc = splined(frameParts(), { ...AUTO, through: true }, { units: { display: 'metric-mm', precision: 16 } });
    for (const b of doc.boards as Board[]) for (const x of b.miterSlots!) {
      expect(x.through).toBe(true);
      expect(x.depth * 25.4).toBeCloseTo(9, 9);
      expect(x.short * 25.4).toBeCloseTo(3, 9);
    }
    // By hand, at 45° the blank is U + depth: 1.5·√2" (53.88 mm) + 9 mm = 62.88 mm, UP to 63 mm (never down: it must reach the edge).
    expect((1.5 * Math.SQRT2 + 9 / 25.4) * 25.4).toBeCloseTo(62.88, 2);
    const rows = listOf(doc).splines!.rows;
    expect(rows).toHaveLength(1);
    expect(rows[0]!.qty).toBe(4);
    expect(rows[0]!.long * 25.4).toBeCloseTo(63, 9);
    expect(rows[0]!.width * 25.4).toBeCloseTo(18, 9);
  });
});

describe('a slotted part\'s row (spec §6)', () => {
  it('prints one `Spline slot …` line per slot, after its other lines', () => {
    const doc = splined();
    const left = (doc.boards as Board[]).find((b) => b.id === 'L')!;
    const setup = rowOf(doc, 'Left').setup;
    const lines = left.miterSlots!.map((s) => miterSlotLine(left, s, IMPERIAL));
    expect(lines).toHaveLength(2);
    expect(setup.slice(-2)).toEqual(lines);
    expect(lines[0]).toBe(`Spline slot ${formatLength(left.miterSlots![0]!.long!, IMPERIAL)} × 1/8", 3/8" deep, in the miter at the length min end`);
  });

  it('two parts differing only in their slots are two rows; slot ids are ignored', () => {
    const left = (splined().boards as Board[]).find((b) => b.id === 'L')!;
    const slots = left.miterSlots!;
    const twin = (id: string, ss: MiterSlot[]): Board => ({ ...left, id, name: id, miterSlots: ss });
    const sameButIds = twin('A', slots.map((s, i) => ({ ...s, id: `other${i}` })));
    const moved = twin('B', slots.map((s, i) => (i === 0 ? { ...s, station: s.station! + 1e-6 } : s)));
    const unslotted: Board = (() => { const { miterSlots: _, ...rest } = left; return { ...rest, id: 'C', name: 'C' }; })();
    const rows = listOf(docOf([left, sameButIds, moved, unslotted])).groups.flatMap((g) => g.rows);
    expect(rows.map((r) => r.names.slice().sort())).toEqual(expect.arrayContaining([['A', 'Left'], ['B'], ['C']]));
    expect(rows).toHaveLength(3);
  });

  it('slot order does not split a row (a multiset)', () => {
    const left = (splined().boards as Board[]).find((b) => b.id === 'L')!;
    const flipped: Board = { ...left, id: 'F', name: 'F', miterSlots: [...left.miterSlots!].reverse() };
    expect(listOf(docOf([left, flipped])).groups.flatMap((g) => g.rows)).toHaveLength(1);
  });
});

describe('weight (C7): neither the slot nor the spline is weighed', () => {
  it('the splined frame weighs exactly what the unsplined frame does', () => {
    const plain = listOf(docOf(frameParts()));
    const withSplines = listOf(splined());
    expect(withSplines.pounds).toBe(plain.pounds);
    expect(withSplines.groups.map((g) => g.pounds)).toEqual(plain.groups.map((g) => g.pounds));
    expect(withSplines.weight).toBe(plain.weight);
  });
});

describe('weight with a spline material (through splines spec §6a, C13)', () => {
  const maple = () => frameParts().map((b) => ({ ...b, material: 'maple' }));
  for (const through of [false, true]) {
    it(`${through ? 'through' : 'stopped'} walnut splines: the cut list, weightOf and selectionWeight agree`, () => {
      const plain = listOf(docOf(maple()));
      const doc = splined(maple(), { ...AUTO, material: 'walnut', through });
      const flat = flatDocument(doc);
      const list = buildCutList(flat);
      expect(list.pounds).not.toBe(plain.pounds);
      expect(list.pounds).toBeCloseTo(weightOf(flat).pounds, 12);
      for (const g of list.groups) {
        const ids = new Set(g.rows.flatMap((r) => r.boardIds));
        expect(g.pounds).toBeCloseTo(selectionWeight(flat, ids).pounds, 12);
      }
    });
  }
  it('a spline material with no density: the part loses that wood, the material is named, no group is marked', () => {
    const nd = { id: 'm-s-spl00002', label: 'NoDens', color: '#a08060', kind: 'solid' as const };
    const doc = splined(maple(), { ...AUTO, material: nd.id }, { materials: [nd] });
    const flat = flatDocument(doc);
    const list = buildCutList(flat);
    const plain = buildCutList(flatDocument(docOf(maple())));
    expect(list.groups.every((g) => g.pounds !== null)).toBe(true);
    expect(list.weight).toContain('NoDens');
    expect(list.pounds).toBeLessThan(plain.pounds);
    expect(list.pounds).toBeCloseTo(weightOf(flat).pounds, 12);
    expect(weightOf(flat).unweighed).toEqual([nd.id]);
  });
});
