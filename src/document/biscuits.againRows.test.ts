import { describe, expect, it } from 'vitest';
import { createBoard, createDocument } from './document';
import type { BiscuitSlot, Board, MiterSlot, SloydDocument } from './types';
import { biscuitSlotsOf } from './biscuitSlots';
import { slotFace } from './miterSlots';
import { rail, stile } from './splineFixtures';
import { flatDocument, worldParts } from './tree';
import {
  applyBiscuits, applyButtBiscuits, biscuitAgainPlan, biscuitCorners, biscuitPlan, buttAgainPlan, buttBiscuitPlan, type BiscuitFields,
} from './biscuits';
import { biscuitNoRoomRows } from './biscuitText';

/*
 * Doubled biscuits Task 5 (spec §4, C5): Biscuit again keeps a joint's rows. Rows kept = the distinct across places of side 0's
 * old slots (2 when two, else 1), passed as `rowsFor` only when the typed Rows is Auto (BA-R1's rule, as `sizeFor`). Numbers are
 * worked by hand from the Task 3-4 tables: #20 kerf 4 mm = 0.15748", wall 1/16", web 1/8", grid 1/16"; two rows need
 * 2c* + short + web with c* = 3/16" (the least step >= short/2 + wall = 0.14124): 0.375 + 0.15748 + 0.125 = 0.65748".
 */

const AUTO: BiscuitFields = { size: null, count: null };
const docOf = (boards: Board[]): SloydDocument => ({ ...createDocument('Again rows'), boards });
const ALL = (doc: SloydDocument) => worldParts(doc).map((b) => b.id);
const part = (doc: SloydDocument, id: string) => worldParts(doc).find((b) => b.id === id)!;
const setBoard = (doc: SloydDocument, id: string, o: Partial<Board>): SloydDocument =>
  ({ ...doc, boards: doc.boards.map((b) => (b.id === id ? { ...b, ...o } : b)) });

/** Two boards 36" x 6" x `t`, flat, edge to edge along Z (one edge-edge joint; the across dimension is the thickness). */
const board = (id: string, z: number, t: number) =>
  createBoard({ id, name: `Board ${id}`, length: 36, width: 6, thickness: t, position: [0, 0, z] });
const glueUp = (t: number) => [board('1', 0, t), board('2', 6, t)];
function buttDone(doc: SloydDocument, f: BiscuitFields): SloydDocument {
  const p = buttBiscuitPlan(doc, ALL(doc), f);
  if (typeof p === 'string') throw new Error(p);
  return applyButtBiscuits(doc, p);
}
function buttAgain(doc: SloydDocument, f: BiscuitFields = AUTO) {
  const p = buttAgainPlan(doc, ALL(doc), f);
  if (typeof p === 'string') throw new Error(`refused: ${p}`);
  return p;
}
const centreMin = (s: BiscuitSlot, V: number) => (s.acrossFrom === 'max' ? V - s.inset - s.short / 2 : s.inset + s.short / 2);
const centres = (ss: readonly BiscuitSlot[], V: number) =>
  ss.map((s) => centreMin(s, V)).sort((x, y) => x - y).filter((x, i, a) => i === 0 || x - a[i - 1]! > 1e-9);
/** The mean slot middle along the run over the DISTINCT stations of `ss` (along 'min' on a part at x = 0). */
const runMiddle = (ss: readonly BiscuitSlot[]) => {
  const st = [...new Set(ss.map((s) => s.station))];
  return st.reduce((a, x) => a + x + ss[0]!.long / 2, 0) / st.length;
};

describe('Biscuit again on butt joints keeps the rows', () => {
  it('a doubled 1 3/4" glue-up, one board shortened by 4": Again on Auto: two rows, re-centred on the new run, c still 9/16"', () => {
    // w = 1.75: hi = (1.75 - 0.15748 - 0.125)/2 = 0.73376, w/3 = 0.58333, 9/16 beats 10/16: c = 0.5625 (centres 9/16, 1 3/16).
    // Board 1 shortened to 32": the contact run is 0..32, so the slots' middles centre on 16 (within the grid's 1/32).
    const T = 1.75;
    const doc = setBoard(buttDone(docOf(glueUp(T)), AUTO), '1', { length: 32 });
    expect(centres(biscuitSlotsOf(part(doc, '1')), T)).toHaveLength(2);
    const p = buttAgain(doc);
    const fresh = biscuitSlotsOf(p.parts.get('1')!);
    expect(p.skipped).toEqual([]);
    const cs = centres(fresh, T);
    expect(cs).toHaveLength(2);
    expect(cs[0]).toBeCloseTo(9 / 16, 12);
    expect(cs[1]).toBeCloseTo(T - 9 / 16, 12);
    expect(Math.abs(runMiddle(fresh) - 16)).toBeLessThanOrEqual(1 / 32 + 1e-9);
  });

  it('the same doubled joint, Again with typed Rows 1: one row, centred exactly (T/2)', () => {
    // Typed Rows replaces the kept rows: one row centred across: 1.75/2 = 0.875 exactly.
    const T = 1.75;
    const doc = buttDone(docOf(glueUp(T)), AUTO);
    const p = buttAgain(doc, { size: null, count: null, rows: 1 });
    const cs = centres(biscuitSlotsOf(p.parts.get('1')!), T);
    expect(cs).toHaveLength(1);
    expect(cs[0]).toBeCloseTo(0.875, 12);
  });

  it('a single-row joint on 1 3/4" stock (typed Rows 1 first): Again on Auto keeps ONE row, not re-decided to two', () => {
    const T = 1.75;
    const doc = buttDone(docOf(glueUp(T)), { size: null, count: null, rows: 1 });
    expect(centres(biscuitSlotsOf(part(doc, '1')), T)).toHaveLength(1);
    const p = buttAgain(doc);
    expect(p.doubled).toBe(0);
    const cs = centres(biscuitSlotsOf(p.parts.get('1')!), T);
    expect(cs).toHaveLength(1);
    expect(cs[0]).toBeCloseTo(0.875, 12);
  });

  it('the doubled glue-up made 5/8" thick: the second row (centre 1 3/16") lies outside the contact, so the joint is one row now and Again keeps ONE, centred at 5/16"', () => {
    // Contact = the boards' thickness overlap, [0, 0.625]; the old rows' centres 0.5625 (in) and 1.1875 (out): by CONTACT (spec §3)
    // one slot per board remains, so rowsKept sees one distinct place and keeps one row. One row at 5/8" centres at 0.3125.
    // (A skip with BISCUIT_AGAIN_KEPT needs both old rows in contact yet two rows not fitting: both in contact means a contact
    // wider than 1.109", which always holds two rows (need 0.65748"); the keep-skip is therefore not reachable on thickness alone.)
    const doc0 = buttDone(docOf(glueUp(1.75)), AUTO);
    const doc = setBoard(setBoard(doc0, '1', { thickness: 0.625 }), '2', { thickness: 0.625 });
    const p = buttAgain(doc);
    expect(p.skipped).toEqual([]);
    expect(p.doubled).toBe(0);
    const fresh = biscuitSlotsOf(p.parts.get('1')!).filter((x) => !biscuitSlotsOf(part(doc, '1')).some((o) => o.id === x.id));
    const cs = centres(fresh, 0.625);
    expect(cs).toHaveLength(1);
    expect(cs[0]).toBeCloseTo(0.3125, 12);
  });
});

/** A 12" frame `w` wide and `t` thick, mitered at 45 degrees (the miterRows pattern). */
const frame = (w: number, t: number) => [
  stile('L', 'Left', 0, -1, { width: w, thickness: t }), stile('R', 'Right', 12 - w, 1, { width: w, thickness: t }),
  rail('T', 'Top', true, { width: w, thickness: t }), rail('B', 'Bottom', false, { width: w, thickness: t }),
];
const FR = ['L', 'R', 'T', 'B'];
function miterDone(doc: SloydDocument, f: BiscuitFields): SloydDocument {
  const p = biscuitPlan(doc, FR, f);
  if (typeof p === 'string') throw new Error(p);
  return applyBiscuits(doc, p);
}
const centreV = (b: Board, s: MiterSlot) => {
  const V = slotFace(b, s.end)!.V;
  return s.insetFrom === 'max' ? V - s.inset - s.short / 2 : s.inset + s.short / 2;
};
const centresAt = (b: Board, end: 'min' | 'max') => (b.miterSlots ?? []).filter((s) => s.end === end).map((s) => centreV(b, s))
  .sort((x, y) => x - y).filter((x, i, a) => i === 0 || x - a[i - 1]! > 1e-9);
const rowCounts = (parts: Iterable<Board>) => [...parts].flatMap((b) => (['min', 'max'] as const).map((e) => centresAt(b, e).length).filter((n) => n > 0));

describe('Biscuit again on miters keeps the rows', () => {
  it('a doubled 1 1/2" frame, a typed Count 1: Again on Auto: two rows on every corner (c = 1/2": w/3 = 0.5 exact)', () => {
    const doc = miterDone(docOf(frame(2.5, 1.5)), AUTO);
    const p = biscuitAgainPlan(doc, FR, { size: null, count: 1 });
    if (typeof p === 'string') throw new Error(p);
    expect(rowCounts(p.parts.values())).toEqual([2, 2, 2, 2, 2, 2, 2, 2]);
    for (const b of p.parts.values()) for (const e of ['min', 'max'] as const) {
      const cs = centresAt(b, e);
      if (cs.length) { expect(cs[0]).toBeCloseTo(0.5, 12); expect(cs[1]).toBeCloseTo(1.0, 12); }
    }
  });

  it('a single-row 1 1/2" frame (typed Rows 1 first): Again on Auto keeps ONE row on every corner', () => {
    const doc = miterDone(docOf(frame(2.5, 1.5)), { size: null, count: null, rows: 1 });
    for (const n of rowCounts(worldParts(doc))) expect(n).toBe(1);
    const p = biscuitAgainPlan(doc, FR, AUTO);
    if (typeof p === 'string') throw new Error(p);
    expect(p.rows).toBe(1);
    expect(rowCounts(p.parts.values()).every((n) => n === 1)).toBe(true);
    expect(rowCounts(p.parts.values())).toHaveLength(8);
  });

  it('a doubled corner whose side 0 end lost its slots by hand: Again on Auto reads side 1\'s old slots and keeps TWO rows (as buttAgainPlan does)', () => {
    // The doubled 1 1/2" frame (c = 1/2": centres 1/2" and 1" on every end). One corner's side 0 (by the finder, never assumed)
    // has its biscuit slots at that end deleted; side 1's two rows remain, so the corner is still biscuited and its rows kept are
    // side 1's two distinct places. The corner is planned with two rows, c = 1/2" again.
    const doc0 = miterDone(docOf(frame(2.5, 1.5)), AUTO);
    const corners = biscuitCorners(flatDocument(doc0), FR);
    if (typeof corners === 'string') throw new Error(corners);
    const s0 = corners[0]!.sides[0]!;
    const s1 = corners[0]!.sides[1]!;
    const doc = { ...doc0, boards: (doc0.boards as Board[]).map((b) => (b.id === s0.b.id
      ? { ...b, miterSlots: (b.miterSlots ?? []).filter((x) => x.end !== s0.end) } : b)) };
    expect(centresAt(part(doc, s0.b.id), s0.end)).toEqual([]);
    expect(centresAt(part(doc, s1.b.id), s1.end)).toHaveLength(2);
    const p = biscuitAgainPlan(doc, FR, AUTO);
    if (typeof p === 'string') throw new Error(p);
    expect(p.rows).toBe(2);
    for (const s of [s0, s1]) {
      const cs = centresAt(p.parts.get(s.b.id)!, s.end);
      expect(cs).toHaveLength(2);
      expect(cs[0]).toBeCloseTo(0.5, 12);
      expect(cs[1]).toBeCloseTo(1.0, 12);
    }
  });

  it('a doubled corner made too thin (5/8"): Again on Auto refuses whole, biscuitNoRoomRows; typed Rows 1 plans', () => {
    // Two rows need 0.65748" > 0.625": no place across; Size is fixed at the kept #20 (sizeFor), so no step down.
    const doc0 = miterDone(docOf(frame(2.5, 1.5)), AUTO);
    const doc = { ...doc0, boards: doc0.boards.map((b) => ({ ...b, thickness: 0.625 })) };
    const r = biscuitAgainPlan(doc, FR, AUTO);
    expect(typeof r).toBe('string');
    expect(r).toMatch(/has no room for 2 rows of #20 biscuits\.$/);
    expect(r).toBe(biscuitNoRoomRows((r as string).match(/between (.+?) and (.+?) has/)![1]!, (r as string).match(/between (.+?) and (.+?) has/)![2]!, '20'));
    expect(typeof biscuitAgainPlan(doc, FR, { size: null, count: null, rows: 1 })).not.toBe('string');
  });
});
