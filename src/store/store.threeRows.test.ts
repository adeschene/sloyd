import { describe, expect, it } from 'vitest';
import { applyBiscuits, applyButtBiscuits, biscuitAgainPlan, biscuitPlan, buttAgainPlan, buttBiscuitPlan, type BiscuitFields } from '../document/biscuits';
import { printedRows, rowsKept, rowsNeed, rowsNote, webBound } from '../document/biscuitRows';
import { faceSlotPlace } from '../document/biscuitSlots';
import { biscuitSlotFaults } from '../document/biscuitSlotFaults';
import { biscuitJointKeyText, biscuitSlotRow, biscuitedNote, buttBiscuitedNote, faceBiscuitNote } from '../document/biscuitText';
import { buildCutList, createBoard, createDocument } from '../document/document';
import { hardwareTotals } from '../document/hardware';
import { miterSlotFaults } from '../document/miterSlotFaults';
import { biscuitPlace, slotFace } from '../document/miterSlots';
import { biscuitJoints } from '../document/splines';
import { BOX, boxParts, rail, stile } from '../document/splineFixtures';
import { flatDocument, worldParts } from '../document/tree';
import { useStore } from './store';
import type { Board, Definition, SloydDocument } from '../document/types';

/*
 * Fu 864: THREE rows of biscuits, typed only. By hand: the #20 kerf is 4 mm = 0.15748", the wall 1/16", the web 1/8", the grid 1/16".
 * The outer rows sit `c` in from each edge, the third down the exact middle: c is the step nearest w/4 in [0.14124, w/2 − 0.28248].
 */
const S = 4 / 25.4;
const THREE: BiscuitFields = { size: '20', count: null, rows: 3 };
const ok = <T,>(p: T | string): T => { if (typeof p === 'string') throw new Error(p); return p; };
const docOf = (boards: Board[], over: Partial<SloydDocument> = {}): SloydDocument => ({ ...createDocument('Doc'), boards, ...over });
const board = (id: string, z: number, t: number, o: Partial<Board> = {}) => createBoard({ id, name: `Board ${id}`, length: 36, width: 6, thickness: t, position: [0, 0, z], ...o });
const glueUp = (t: number) => docOf([board('1', 0, t), board('2', 6, t)]);
const IDS = ['1', '2'];
const distinct = (xs: number[]) => xs.sort((a, b) => a - b).filter((x, i, a) => i === 0 || x - a[i - 1]! > 1e-9);
const buttCentres = (doc: SloydDocument, id: string) => {
  const b = worldParts(doc).find((x) => x.id === id)!;
  return distinct(b.biscuitSlots!.map((s) => (s.acrossFrom === 'max' ? b.thickness - s.inset - s.short / 2 : s.inset + s.short / 2)));
};
const frame = (t: number, w = 2.5) => docOf([stile('L', 'Left', 0, -1, { width: w, thickness: t }), stile('R', 'Right', 12 - w, 1, { width: w, thickness: t }),
  rail('T', 'Top', true, { width: w, thickness: t }), rail('B', 'Bottom', false, { width: w, thickness: t })]);
const FR = ['L', 'R', 'T', 'B'];
const miterCentres = (b: Board, end: 'min' | 'max') => {
  const V = slotFace(b, end)!.V;
  return distinct(b.miterSlots!.filter((s) => s.end === end).map((s) => (s.insetFrom === 'max' ? V - s.inset - s.short / 2 : s.inset + s.short / 2)));
};
const near = (got: number[], want: number[]) => { expect(got).toHaveLength(want.length); got.forEach((x, i) => expect(x).toBeCloseTo(want[i]!, 9)); };

describe('three rows in Biscuit the joints (fu 864)', () => {
  it('a 2 1/2" glue-up: 5/8" in from each face and one down the middle, the same stations, every slot sound, 3N biscuits', () => {
    const doc = glueUp(2.5);
    const p = ok(buttBiscuitPlan(doc, IDS, THREE));
    expect([p.joints, p.doubled, p.tripled, p.skipped]).toEqual([1, 0, 1, []]);
    const after = applyButtBiscuits(doc, p);
    for (const id of IDS) near(buttCentres(after, id), [0.625, 1.25, 1.875]);
    const b = worldParts(after)[0]!;
    const n = new Set(b.biscuitSlots!.map((s) => s.station)).size;
    expect(b.biscuitSlots).toHaveLength(3 * n);
    for (const w of worldParts(after)) for (const s of w.biscuitSlots!) expect(biscuitSlotFaults(w, s, [])).toEqual([]);
    expect(biscuitJoints(flatDocument(after))[0]!.pairs).toHaveLength(3 * n);
    const t = hardwareTotals(after).find((x) => x.type.biscuit === '20')!;
    expect(t.total).toBe(3 * n);
    expect(t.uses[0]!.rows).toBe(`3 rows of ${n}`);
  });

  it('the web pulls the outer rows out on 1" stock; 15/16" is too thin, and says what it needs', () => {
    // 1": [0.14124, 0.21752], 1/4" aimed at: 3/16". 15/16": the bound 0.18627 is under 3/16". Need 2 · 3/16 + 2 · 0.28248 = 0.93996, so 1".
    const p = ok(buttBiscuitPlan(glueUp(1), IDS, THREE));
    near(buttCentres(applyButtBiscuits(glueUp(1), p), '1'), [3 / 16, 0.5, 13 / 16]);
    expect(ok(buttBiscuitPlan(glueUp(15 / 16), IDS, THREE)).skipped.map((s) => s.reason)).toEqual(['the joint is too thin for 3 rows of #20 biscuits (needs 1")']);
    // Metric: 2 · 4 + 2 · 7 = 22 mm.
    const mm = { ...glueUp(21 / 25.4), units: { display: 'metric-mm' as const, precision: 16 } };
    expect(ok(buttBiscuitPlan(mm, IDS, THREE)).skipped.map((s) => s.reason)).toEqual(['the joint is too thin for 3 rows of #20 biscuits (needs 22 mm)']);
  });

  it('a run too short for three rows of any size offers no small size: those are for one row', () => {
    // 1 1/2" long, 1 1/4" thick: the rows fit across, #0 does not fit along; one row of FF (1.483") would.
    const short = docOf([board('1', 0, 1.25, { length: 1.5 }), board('2', 6, 1.25, { length: 1.5 })]);
    const why = (rows: 1 | 3) => ok(buttBiscuitPlan(short, IDS, { size: null, count: null, rows })).skipped.map((s) => s.reason).join();
    expect(why(1)).toContain('pick it in Size');
    expect(why(3)).toMatch(/a #0 biscuit needs 2-7\/16"$/);
  });

  it('the store says three rows in its note, and one undo takes it all back', () => {
    const s = () => useStore.getState();
    s().replaceDocument(glueUp(2.5));
    const before = s().doc;
    expect(s().biscuitButts(IDS, THREE)).toEqual({ joints: 1, skipped: 0, note: 'Biscuited 1 joint in 3 rows.' });
    expect(s().biscuitButtsAgain(IDS, { size: null, count: null })).toMatchObject({ note: 'Biscuited 1 joint in 3 rows.' });
    s().undo(); s().undo();
    expect(s().doc).toEqual(before);
  });

  it('Auto never takes three, however thick', () => {
    const p = ok(buttBiscuitPlan(glueUp(5), IDS, { size: null, count: null }));
    expect([p.doubled, p.tripled]).toEqual([1, 0]);
  });

  it('Biscuit again on Auto keeps three on the new thickness; typed 1 makes it one', () => {
    const three = applyButtBiscuits(glueUp(2.5), ok(buttBiscuitPlan(glueUp(2.5), IDS, THREE)));
    const thicker = { ...three, boards: (three.boards as Board[]).map((b) => ({ ...b, thickness: 3 })) };
    const p = ok(buttAgainPlan(thicker, IDS, { size: null, count: null }));
    expect([p.tripled, p.skipped]).toEqual([1, []]);
    near(buttCentres(applyButtBiscuits(thicker, p), '2'), [0.75, 1.5, 2.25]);
    const one = ok(buttAgainPlan(three, IDS, { size: null, count: null, rows: 1 }));
    near(buttCentres(applyButtBiscuits(three, one), '1'), [1.25]);
  });
});

describe('three rows in Biscuit the miters (fu 864)', () => {
  it('a 2 1/2" thick frame: 5/8", 1 1/4", 1 7/8" on every end, every slot sound and paired with its own row', () => {
    const doc = frame(2.5);
    const p = ok(biscuitPlan(doc, FR, THREE));
    expect([p.rows, p.corners]).toEqual([3, 4]);
    const after = applyBiscuits(doc, p);
    for (const b of worldParts(after)) {
      for (const end of ['min', 'max'] as const) near(miterCentres(b, end), [0.625, 1.25, 1.875]);
      for (const s of b.miterSlots!) expect(miterSlotFaults(b, s, [])).toEqual([]);
    }
    expect(biscuitJoints(flatDocument(after)).map((j) => j.pairs.length)).toEqual(Array(4).fill(3 * p.perCorner!));
    expect(ok(biscuitAgainPlan(after, FR, { size: null, count: null })).rows).toBe(3);
  });

  it('a 1 1/2" case: the outer row near the long point is held off by its depth, the third stays in the middle', () => {
    // w = 1.5·√2 = 2.12132, w/4 = 0.530; from 0.65138 (depth, wall, half a kerf from the long point) to 1.06066 − 0.28248 = 0.77818: 11/16".
    const doc = docOf(boxParts(1.5, 4));
    const p = ok(biscuitPlan(doc, BOX, THREE));
    const w = 1.5 * Math.SQRT2;
    const after = applyBiscuits(doc, p);
    for (const b of worldParts(after)) {
      for (const end of ['min', 'max'] as const) near(miterCentres(b, end), [11 / 16, w / 2, w - 11 / 16]);
      for (const s of b.miterSlots!) expect(miterSlotFaults(b, s, [])).toEqual([]);
    }
  });

  it('no room refuses the whole action, naming three', () => {
    expect(biscuitPlan(frame(0.75), FR, THREE)).toMatch(/^The miter between .+ has no room for 3 rows of #20 biscuits\.$/);
  });

  it('two placements of one frame, one mirrored, take the same slots', () => {
    const def: Definition = { id: 'd', boards: frame(2.5).boards as Board[], instances: [], hardware: [] };
    const at = (id: string, x: number) => ({ id, name: id, definition: 'd', position: [x, 0, 0] as [number, number, number], rotation: 0 as const });
    const doc = docOf([], { definitions: [def], instances: [at('i', 0), { ...at('j', 30), mirrored: true as const }] });
    const ids = worldParts(doc).map((b) => b.id);
    const p = biscuitPlan(doc, ids, THREE);
    expect(p).not.toBeTypeOf('string');
    expect(biscuitJoints(flatDocument(applyBiscuits(doc, ok(p))))).toHaveLength(8);
  });
});

describe('three rows: cut list, metric, the next size down (review)', () => {
  it('the cut list groups the parts as two rows do, each with one more slot line an end (the middle row is off the grid)', () => {
    for (const [doc, ids] of [[docOf(boxParts(1.5, 4)), BOX], [frame(2.5), FR]] as const) {
      const lists = ([2, 3] as const).map((rows) => buildCutList(flatDocument(applyBiscuits(doc, ok(biscuitPlan(doc, ids, { ...THREE, rows }))))));
      const [two, three] = lists.map((l) => l.groups.flatMap((g) => g.rows.map((r) => [r.qty, r.boardIds])));
      expect(two!.length).toBeGreaterThan(0);
      expect(three).toEqual(two);
      const lines = lists.map((l) => (JSON.stringify(l).match(/biscuit slot/g) ?? []).length);
      expect(lines[0]).toBeGreaterThan(0);
      expect(lines[1]! * 2).toBe(lines[0]! * 3);
    }
  });
  it('the middle row says it is centred, between two rows that print a setting; a single row and two rows are as before', () => {
    const setup = (d: SloydDocument) => buildCutList(flatDocument(d)).groups[0]!.rows[0]!.setup.filter((l) => l.includes('biscuit slot'));
    const f = frame(2.5);
    const miter = (rows: 1 | 2 | 3) => applyBiscuits(f, ok(biscuitPlan(f, FR, { ...THREE, rows })));
    expect(setup(miter(3)).slice(0, 3)).toEqual([
      '1 #20 biscuit slot, centre 5/8" from the thickness min side, in the miter at the length min end',
      '1 #20 biscuit slot, centred across, in the miter at the length min end',
      '1 #20 biscuit slot, centre 5/8" from the thickness max side, in the miter at the length min end']);
    const g = glueUp(2.5);
    const butt = (rows: 1 | 2 | 3) => applyButtBiscuits(g, ok(buttBiscuitPlan(g, IDS, { ...THREE, rows })));
    expect(setup(butt(3)).filter((l) => l.includes('centred across'))).toHaveLength(1);
    for (const d of [miter(1), miter(2), butt(1), butt(2)]) expect(setup(d).join()).not.toContain('centred');
    // The slot's own row and drawing note, on both kinds.
    const L = worldParts(miter(3)).find((b) => b.id === 'L')!;
    expect(L.miterSlots!.map((s) => biscuitSlotRow({ ...s, biscuit: s.biscuit! }, f.units, biscuitPlace(L, s))).filter((t) => t.includes(' and centred across, in the miter'))).toHaveLength(2);
    // Rows at the OTHER end say nothing of a lone centred slot at this one.
    const [mid] = L.miterSlots!.filter((s) => s.end === 'min' && biscuitPlace(L, s)!.amid);
    const lone = { ...L, miterSlots: L.miterSlots!.filter((s) => s.end === 'max' || s === mid) };
    expect(biscuitPlace(lone, mid!)!.amid).toBeUndefined();
    const one = worldParts(butt(3))[0]!;
    const notes = one.biscuitSlots!.map((s) => faceBiscuitNote(s, faceSlotPlace(one, s), [], g.units));
    expect(notes.filter((t) => t.endsWith(' and centred across'))).toHaveLength(notes.length / 3);
  });
  it('METRIC: 22 mm is the least that takes three: 4, 11 and 18 mm', () => {
    const doc = { ...glueUp(22 / 25.4), units: { display: 'metric-mm' as const, precision: 16 } };
    const p = ok(buttBiscuitPlan(doc, IDS, THREE));
    expect(p.skipped).toEqual([]);
    near(buttCentres(applyButtBiscuits(doc, p), '1').map((x) => x * 25.4), [4, 11, 18]);
  });
  it('Size Auto: a 1 1/4" case has no room for three #20, and takes three #10', () => {
    // w = 1.76777; the web allows up to 0.88388 − 0.28248 = 0.60140. #20 starts at 0.65138; #10 at 0.39370 + 0.08839 + 0.07874 = 0.56083: 9/16".
    const doc = docOf(boxParts(1.25, 4));
    expect(biscuitPlan(doc, BOX, THREE)).toBeTypeOf('string');
    const p = ok(biscuitPlan(doc, BOX, { ...THREE, size: null }));
    expect([p.size, p.rows]).toEqual(['10', 3]);
    const w = 1.25 * Math.SQRT2;
    near(miterCentres(worldParts(applyBiscuits(doc, p))[0]!, 'min'), [9 / 16, w / 2, w - 9 / 16]);
  });
});

describe('the numbers and words of three rows', () => {
  it('bounds', () => {
    expect(webBound(2, S, 1 / 8, 3)).toBeCloseTo(1 - S - 1 / 8, 12);
    expect(rowsNeed(S, 1 / 16, 1 / 8, 16, 3)).toBeCloseTo(0.93996, 4);
  });
  it('rows kept and printed: three only for a reader that asks for it', () => {
    expect([rowsKept([1, 2, 3]), rowsKept([1, 2, 3], 3), rowsKept([1, 2, 3, 4], 3), rowsKept([], 3), rowsKept([1, 1 + 1e-12, 2], 3)]).toEqual([2, 3, 3, 1, 2]);
    expect([printedRows([1, 2, 3]), printedRows([1, 2, 3], 3), printedRows([1, 2, 3, 3], 3), printedRows([1, 2, 3, 4], 3), printedRows([1, 1, 2, 2], 3)]).toEqual([1, 3, 1, 1, 2]);
    expect(rowsNote([[1, 2, 3]])).toBeNull();
    expect(rowsNote([[1, 2, 3], [1, 1, 2, 2], [1, 2, 3], [5]], 3)).toBe('3 rows of 1 in each of 2 joints, 2 rows of 2 in 1 joint');
  });
  it('sentences', () => {
    expect(biscuitedNote(4, 2, '20', 3)).toBe('Biscuited 4 corners, 3 rows of 2 #20 biscuits each');
    expect(biscuitJointKeyText('face', '20', 12, 3)).toBe('Biscuit joint, 3 rows of 4 #20 biscuits each');
    expect(buttBiscuitedNote(2, ['20'], [], 0, 2)).toBe('Biscuited 2 joints in 3 rows.');
    expect(buttBiscuitedNote(4, ['20'], [], 2, 1)).toBe('Biscuited 4 joints, 2 in 2 rows and 1 in 3 rows.');
    expect(buttBiscuitedNote(4, ['20'], [], 2)).toBe('Biscuited 4 joints, 2 in 2 rows.');
  });
});
