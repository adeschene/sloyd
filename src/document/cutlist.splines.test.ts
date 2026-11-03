import { describe, expect, it } from 'vitest';
import { buildCutList, createDocument } from './document';
import type { Board, MiterSlot, SloydDocument } from './document';
import { FRAME, frameParts } from './splineFixtures';
import { applySplines, splineJoints, splineOf, splinePlan, type SplineFields } from './splines';
import { flatDocument } from './tree';
import { miterSlotLine } from './splineText';
import { IMPERIAL } from '../units/length';

// Splined miters spec §6 (Task 9): the cut list's slot lines, the row identity and the Splines block.

const AUTO: SplineFields = { count: 1, kerf: null, depth: null, stops: [null, null] };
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
    expect(r.line).toBe('4 × 1-1/2" × 3/4" × 1/8", Pine, grain across the joint');
    expect(r.qty).toBe(4);
    // Exact (inv 18: machined, never rounded): the slot's own long and kerf, the width 3/8 + 3/8.
    expect(r.long).toBe(s.long);
    expect(r.long).not.toBe(1.5);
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

  it('a metric project prints whole mm; rows stay EXACT (the metric planner\'s longs differ by an ulp per corner: two rows)', () => {
    const rows = listOf(splined(frameParts(), AUTO, { units: { display: 'metric-mm', precision: 16 } })).splines!.rows;
    // Pinned as found: Auto's metric slot length is `(run − stops) / (2N − 1)` over runs an ulp apart, so the frame's two kinds of
    // corner give longs 2.2e-16 apart. Exact grouping (inv 18) keeps them two rows that print alike — a planner matter (Task 9
    // report), never a reason to round here.
    expect(rows.map((r) => r.line)).toEqual(['2 × 39 mm × 18 mm × 3 mm, Pine, grain across the joint', '2 × 39 mm × 18 mm × 3 mm, Pine, grain across the joint']);
    expect(Math.abs(rows[0]!.long - rows[1]!.long)).toBeLessThan(1e-12);
    expect(rows[0]!.long).not.toBe(rows[1]!.long);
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

describe('a slotted part\'s row (spec §6)', () => {
  it('prints one `Spline slot …` line per slot, after its other lines', () => {
    const doc = splined();
    const left = (doc.boards as Board[]).find((b) => b.id === 'L')!;
    const setup = rowOf(doc, 'Left').setup;
    const lines = left.miterSlots!.map((s) => miterSlotLine(s, IMPERIAL));
    expect(lines).toHaveLength(2);
    expect(setup.slice(-2)).toEqual(lines);
    expect(lines[0]).toMatch(/^Spline slot 1-1\/2" × 1\/8", 3\/8" deep, in the (min|max) end miter$/);
  });

  it('two parts differing only in their slots are two rows; slot ids are ignored', () => {
    const left = (splined().boards as Board[]).find((b) => b.id === 'L')!;
    const slots = left.miterSlots!;
    const twin = (id: string, ss: MiterSlot[]): Board => ({ ...left, id, name: id, miterSlots: ss });
    const sameButIds = twin('A', slots.map((s, i) => ({ ...s, id: `other${i}` })));
    const moved = twin('B', slots.map((s, i) => (i === 0 ? { ...s, station: s.station + 1e-6 } : s)));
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
