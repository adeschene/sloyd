import { describe, expect, it } from 'vitest';
import { rowsNote } from './biscuitRows';
import { applyBiscuits, applyButtBiscuits, biscuitPlan, buttBiscuitPlan, type BiscuitFields } from './biscuits';
import { buildCutList } from './cutlist';
import { createBoard, createDocument, type Board, type SloydDocument } from './document';
import { hardwareTotals, hardwareUseText } from './hardware';
import { hardwareLabelsOf } from './labels';
import { applyLooseTenons, looseTenonPlan } from './looseTenonPlan';
import { slotFace } from './miterSlots';
import { biscuitJoints } from './splines';
import { BOX, boxParts } from './splineFixtures';
import { flatDocument, worldParts } from './tree';

/** fu 863: the hardware line says which joints are doubled. Nothing stored, and the totals are what they were (inv 55). */
const docOf = (boards: Board[]): SloydDocument => ({ ...createDocument('Doc'), boards });
const ok = <T,>(p: T | string): T => { if (typeof p === 'string') throw new Error(p); return p; };
/** Boards of thickness `t`, 30" long, edge to edge. */
const panel = (n: number, t = 1.5): SloydDocument =>
  docOf(Array.from({ length: n }, (_, i) => createBoard({ id: `p${i}`, name: `P${i}`, length: 30, width: 6, thickness: t, position: [0, 0, i * 6] })));
const butt = (doc: SloydDocument, f: Partial<BiscuitFields>, ids = worldParts(doc).map((b) => b.id)) => {
  const p = ok(buttBiscuitPlan(doc, ids, { size: '20', count: null, ...f }));
  expect(p.skipped).toEqual([]);
  return applyButtBiscuits(doc, p);
};
const text = (doc: SloydDocument) => hardwareTotals(doc).map((t) => hardwareUseText(t));

describe('rowsNote', () => {
  it('one joint alone needs no count of joints; several say how many; the longest rows first', () => {
    expect(rowsNote([[1, 1, 2, 2]])).toBe('2 rows of 2');
    expect(rowsNote([[1, 2], [1, 2]])).toBe('2 rows of 1 in each of 2 joints');
    expect(rowsNote([[1, 1, 2, 2], [3, 3, 3]])).toBe('2 rows of 2 in 1 joint');
    expect(rowsNote([[1, 2], [1, 1, 1, 2, 2, 2], [1, 2]])).toBe('2 rows of 3 in 1 joint, 2 rows of 1 in each of 2 joints');
  });
  it('nothing doubled: null, uneven rows and three rows included (as the callouts read them)', () => {
    for (const j of [[], [[1, 1]], [[1, 1, 2]], [[1, 2, 3]]]) expect(rowsNote(j)).toBeNull();
  });
});

describe('the hardware line of doubled joints', () => {
  it('one doubled butt joint', () => {
    const doc = butt(panel(2), { rows: 2, count: 4 });
    expect(text(doc)).toEqual(['Biscuit joints: 8 (2 rows of 4)']);
    expect(hardwareTotals(doc)[0]!.total).toBe(8);
  });
  it('two alike, then one doubled beside one single', () => {
    expect(text(butt(panel(3), { rows: 2, count: 3 }))).toEqual(['Biscuit joints: 12 (2 rows of 3 in each of 2 joints)']);
    const one = butt(panel(3), { rows: 2, count: 3 }, ['p0', 'p1']);
    expect(text(butt(one, { rows: 1, count: 5 }, ['p1', 'p2']))).toEqual(['Biscuit joints: 11 (2 rows of 3 in 1 joint)']);
  });
  it('single rows print as they did, with no `rows` key', () => {
    const doc = butt(panel(2), { rows: 1, count: 4 });
    expect(text(doc)).toEqual(['Biscuit joints: 4']);
    expect(Object.keys(hardwareTotals(doc)[0]!.uses[0]!)).toEqual(['holder', 'each', 'times', 'fromHoles']);
  });
  it('mitered corners, each its own joint; the slots\' total is the pairs, as before', () => {
    const doc0 = docOf(boxParts(1.5));
    const doc = applyBiscuits(doc0, ok(biscuitPlan(doc0, BOX, { size: 'FF', count: 1, rows: 2 })));
    expect(text(doc)).toEqual(['Biscuit joints: 8 (2 rows of 1 in each of 4 joints)']);
    expect(biscuitJoints(flatDocument(doc)).reduce((n, j) => n + j.pairs.length, 0)).toBe(8);
  });
  it('a slot measured from the other side sits in the same row', () => {
    const doc = butt(panel(2), { rows: 2, count: 4 });
    const a = (doc.boards as Board[])[0]!;
    const [s, ...rest] = a.biscuitSlots!;
    const flipped = { ...a, biscuitSlots: [{ ...s!, acrossFrom: 'max' as const, inset: a.thickness - s!.inset - s!.short }, ...rest] };
    expect(s!.acrossFrom).toBe('min');
    expect(text({ ...doc, boards: [flipped, ...doc.boards.slice(1)] })).toEqual(['Biscuit joints: 8 (2 rows of 4)']);
    const m0 = docOf(boxParts(1.5));
    const m = applyBiscuits(m0, ok(biscuitPlan(m0, BOX, { size: 'FF', count: 2, rows: 2 })));
    const f = (m.boards as Board[]).find((b) => b.id === 'f')!;
    const V = slotFace(f, f.miterSlots![0]!.end)!.V;
    const turned = { ...f, miterSlots: f.miterSlots!.map((x, i) => (i === 0 ? { ...x, insetFrom: x.insetFrom === 'min' ? 'max' as const : 'min' as const, inset: V - x.inset - x.short } : x)) };
    expect(text(m)).toEqual(['Biscuit joints: 16 (2 rows of 2 in each of 4 joints)']);
    expect(text({ ...m, boards: m.boards.map((b) => (b.id === 'f' ? turned : b)) })).toEqual(text(m));
  });
  it('Dominos too', () => {
    const doc0 = panel(2);
    const p = ok(looseTenonPlan(doc0, ['p0', 'p1'], { thickness: null, width: null, depth: null, count: 3, domino: '5x30', material: null, rows: 2, ends: null }));
    const doc: SloydDocument = { ...applyLooseTenons(doc0, p) };
    expect(text(doc)).toEqual(['Domino joints: 6 (2 rows of 3)']);
  });
  it('the same words on the hardware label; the cut list rows are untouched', () => {
    const two = butt(panel(2), { rows: 2, count: 4 });
    expect(hardwareLabelsOf(two)[0]!.uses).toBe('Biscuit joints: 8 (2 rows of 4)');
    expect(JSON.stringify(buildCutList(flatDocument(two)))).not.toContain('2 rows of');
  });
});
