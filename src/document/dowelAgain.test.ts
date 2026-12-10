import { describe, expect, it } from 'vitest';
import { createDocument } from './document';
import type { Board, CutFrom, HoleRow, SloydDocument } from './types';
import { BOX, boxParts } from './splineFixtures';
import { flatDocument, worldParts } from './tree';
import { dowelJoints } from './dowelJoints';
import { applyDowels, dowelPlan, type DowelFields } from './dowelledMiters';
import { dowelAgainPlan, dowelEndRows, removableDowelCount, removeDowelsPlan } from './dowelAgain';
import { applyRemoveBiscuits } from './biscuits';
import { defaultCamLock } from './holes';
import { camPairRows } from './camBolt';
import { entryWoodDepth } from './holeFaults';
import { DOWEL_AGAIN_NOTHING, DOWEL_AGAIN_NO_CORNER, DOWEL_REMOVE_NOTHING, dowelAgainLinked } from './dowelText';
import type { Definition, Instance } from './types';
import { applySplines, splinePlan } from './splines';

// Fu 818 (spec section B): Dowel again.

const docOf = (boards: Board[]): SloydDocument => ({ ...createDocument('Box'), boards });
const AUTO: DowelFields = { count: null, diameter: null, depth: null };
const ok = <T,>(p: T | string): T => { if (typeof p === 'string') throw new Error(p); return p; };
const dowelled = (doc: SloydDocument, f: DowelFields = AUTO) => applyDowels(doc, ok(dowelPlan(doc, BOX, f)));
/** Every world part's rows without ids, in order (values only). */
const rowValues = (doc: SloydDocument) => worldParts(doc).map((b) => [b.id, b.holes.map(({ id: _i, ...x }) => x)]);
const taller = (doc: SloydDocument, w: number): SloydDocument => ({ ...doc, boards: doc.boards.map((b) => ({ ...b, width: w })) });
const endsOf = (b: Board): CutFrom[] => (['min', 'max'] as CutFrom[]).filter((e) => dowelEndRows(b, e).length > 0);

describe('dowelAgainPlan (fu 818)', () => {
  it('Auto on an unchanged dowelled frame re-plans the same rows', () => {
    const doc = dowelled(docOf(boxParts(0.75)), { ...AUTO, count: 3 });
    const again = applyDowels(doc, ok(dowelAgainPlan(doc, BOX, AUTO)));
    expect(rowValues(again)).toEqual(rowValues(doc));
  });

  it('METRIC: Auto on an unchanged dowelled frame re-plans the same rows (whole-mm depths stay exact)', () => {
    for (const depth of [null, 12 / 25.4]) {
      const doc = dowelled({ ...docOf(boxParts(0.75)), units: { display: 'metric-mm', precision: 16 } }, { ...AUTO, count: 3, depth });
      const again = applyDowels(doc, ok(dowelAgainPlan(doc, BOX, AUTO)));
      expect(rowValues(again)).toEqual(rowValues(doc));
    }
  });

  it('a taller box (every part widened) re-plans along the new run, keeping count, diameter and depth', () => {
    const doc0 = dowelled(docOf(boxParts(0.75)), { ...AUTO, count: 3, diameter: 5 / 16 });
    const before = worldParts(doc0)[0]!;
    const e = endsOf(before)[0]!;
    const depth0 = entryWoodDepth(before, dowelEndRows(before, e)[0]!)!;
    const doc = taller(doc0, 6);
    const again = applyDowels(doc, ok(dowelAgainPlan(doc, BOX, AUTO)));
    for (const b of worldParts(again)) {
      for (const end of endsOf(b)) {
        const rows = dowelEndRows(b, end);
        expect(rows).toHaveLength(3);
        expect(rows.every((r) => r.diameter === 5 / 16)).toBe(true);
        expect(Math.abs(entryWoodDepth(b, rows[0]!)! - depth0)).toBeLessThanOrEqual(1e-9);
      }
      expect(b.holes.length).toBe(6);
    }
    expect(rowValues(again)).not.toEqual(rowValues(doc));
    expect(dowelJoints(flatDocument(again))).toHaveLength(4);
  });

  it('typed fields apply: count 3 and diameter 3/8, the new dowel type added once', () => {
    const doc = dowelled(docOf(boxParts(0.75)));
    const plan = ok(dowelAgainPlan(doc, BOX, { count: 3, diameter: 3 / 8, depth: null }));
    expect(plan.d).toBe(3 / 8);
    expect(plan.newTypes).toHaveLength(1);
    const again = applyDowels(doc, plan);
    for (const b of worldParts(again)) {
      expect(b.holes).toHaveLength(6);
      expect(b.holes.every((r) => r.diameter === 3 / 8)).toBe(true);
    }
    expect(dowelJoints(flatDocument(again))).toHaveLength(4);
  });

  it('refusals: nothing dowelled', () => {
    expect(dowelAgainPlan(docOf(boxParts(0.75)), BOX, AUTO)).toBe(DOWEL_AGAIN_NOTHING);
  });

  it('refusals: two dowelled parts that meet at no mitered corner (fu 1016 (e)) say so', () => {
    // Front and back of a dowelled box hold dowel rows but meet at no corner.
    expect(dowelAgainPlan(dowelled(docOf(boxParts(0.75))), ['f', 'k'], AUTO)).toBe(DOWEL_AGAIN_NO_CORNER);
  });

  it('refusals: two placements with one selected name the linked part', () => {
    const def: Definition = { id: 'd', boards: boxParts(0.75), instances: [], hardware: [] };
    const inst = (id: string, x: number): Instance => ({ id, name: `Box ${id}`, definition: 'd', position: [x, 0, 0], rotation: 0 });
    const doc0: SloydDocument = { ...createDocument('Two'), boards: [], definitions: [def], instances: [inst('i1', 0), inst('i2', 30)] };
    const first = worldParts(doc0).filter((b) => b.id.startsWith('i1')).map((b) => b.id);
    const doc = applyDowels(doc0, ok(dowelPlan(doc0, first, AUTO)));
    const p = dowelAgainPlan(doc, first, AUTO);
    expect(typeof p).toBe('string');
    expect(p).toMatch(/is linked to .* which isn't selected/);
    const m = /^(.*) is linked to (.*), which isn't selected/.exec(String(p))!;
    expect(p).toBe(dowelAgainLinked(m[1]!, m[2]!));
    expect(m[1]).toMatch(/^Box i1/);
    expect(m[2]).toMatch(/^Box i2/);
  });

  it('refusals: a headed bore on a dowelled end refuses the whole action (the decider names it), and writes nothing', () => {
    const doc0 = dowelled(docOf(boxParts(0.75)));
    const target = worldParts(doc0)[0]!;
    const end = endsOf(target)[0]!;
    const row = dowelEndRows(target, end)[0]!;
    const headed: HoleRow = { ...row, id: 'hd', head: 'counterbore', headDiameter: row.diameter * 2, headDepth: 0.1 };
    const doc = docOf(worldParts(doc0).map((b) => (b.id === target.id ? { ...b, holes: [...b.holes, headed] } : b)));
    const before = JSON.stringify(doc);
    // A headed bore is not an ENTERING bore (`hasEnteringBore` is headless only), so `dowelAlready` cannot fire on it: the planner's
    // decider refuses the re-dowelled row meeting it. Either way the action refuses before any mutation.
    const p = dowelAgainPlan(doc, BOX, AUTO);
    expect(typeof p).toBe('string');
    expect(p).toMatch(/would run into another hole/);
    expect(JSON.stringify(doc)).toBe(before);
  });

  it('an end with ONE dowel row and Count blank plans with Auto count and does not refuse', () => {
    const doc0 = dowelled(docOf(boxParts(0.75)), { ...AUTO, count: 2 });
    const doc = docOf(worldParts(doc0).map((b) => {
      const e = endsOf(b)[0]!;
      const drop = dowelEndRows(b, e)[0]!.id;
      return { ...b, holes: b.holes.filter((r) => r.id !== drop) };
    }));
    for (const b of worldParts(doc)) expect(dowelEndRows(b, endsOf(b)[0]!)).toHaveLength(1);
    const plan = ok(dowelAgainPlan(doc, BOX, AUTO));
    expect(plan.perCorner).toBe(2); // Auto: floor(4 / 2) = 2
    expect(dowelJoints(flatDocument(applyDowels(doc, plan)))).toHaveLength(4);
  });

  it('only the dowelled corners are re-planned: another corner splined on its own is left alone, not refused', () => {
    const base = docOf(boxParts(0.75));
    const pair = (ids: string[]) => { const p = dowelPlan(base, ids, AUTO); return typeof p === 'string' ? null : ids; };
    const [one, other] = [['f', 'l'], ['k', 'r'], ['f', 'r'], ['k', 'l']].filter((x) => pair(x)).slice(0, 2);
    expect(one && other).toBeTruthy();
    const d1 = applyDowels(base, ok(dowelPlan(base, one!, AUTO)));
    const sp = splinePlan(d1, other!, { count: 1, kerf: null, depth: null, stops: [null, null], through: false, material: null });
    const doc = applySplines(d1, ok(sp));
    const plan = ok(dowelAgainPlan(doc, BOX, AUTO));
    expect(plan.corners).toBe(1);
    expect(new Set([...plan.parts.keys()])).toEqual(new Set(one!));
  });

  it('a kept depth shallower than the diameter is kept (the typed path: the Auto too-thin rule does not apply)', () => {
    const doc = dowelled(docOf(boxParts(0.75)), { ...AUTO, depth: 0.2 });
    const again = applyDowels(doc, ok(dowelAgainPlan(doc, BOX, AUTO)));
    // 0.2 is off the 1/16 grid, so its read-back stays raw (ulp noise): equal to 1e-9, not bitwise.
    expect(worldParts(again).map((b) => b.holes.length)).toEqual(worldParts(doc).map((b) => b.holes.length));
    const b = worldParts(again)[0]!;
    expect(entryWoodDepth(b, dowelEndRows(b, endsOf(b)[0]!)[0]!)).toBeCloseTo(0.2, 9);
  });

  it('the recogniser covers every corner after Dowel again', () => {
    const doc = dowelled(docOf(boxParts(0.75)));
    const after = applyDowels(doc, ok(dowelAgainPlan(doc, BOX, { count: 4, diameter: null, depth: null })));
    expect(dowelJoints(flatDocument(after))).toHaveLength(4);
  });
});

describe('removeDowelsPlan (fu 818)', () => {
  const rowsOf = (doc: SloydDocument, id: string) => worldParts(doc).find((b) => b.id === id)!.holes;

  it('takes both halves of every joint touching the selection; the count agrees', () => {
    const doc = dowelled(docOf(boxParts(0.75)), { ...AUTO, count: 3 });
    const plan = ok(removeDowelsPlan(doc, ['f']));
    expect(removableDowelCount(doc, ['f'])).toBe(plan.slots);
    expect(plan.slots).toBe(12); // f's two corners: 3 rows each on f, 3 on each partner
    const after = applyRemoveBiscuits(doc, plan);
    expect(rowsOf(after, 'f')).toHaveLength(0);
    // each partner lost the rows at its corner with f, and kept the rows at its other corner (with k)
    for (const id of ['l', 'r']) {
      expect(rowsOf(doc, id)).toHaveLength(6);
      expect(rowsOf(after, id)).toHaveLength(3);
    }
    expect(rowsOf(after, 'k')).toHaveLength(6);
    expect(dowelJoints(flatDocument(after))).toHaveLength(2);
  });

  it('takes a lone half entering through an end cut (its partner deleted first)', () => {
    const full = dowelled(docOf(boxParts(0.75)), { ...AUTO, count: 3 });
    const doc = docOf(worldParts(full).filter((b) => b.id !== 'l'));
    const plan = ok(removeDowelsPlan(doc, ['f']));
    expect(removableDowelCount(doc, ['f'])).toBe(plan.slots);
    // f: 3 lone rows at the l corner + 3 paired with r + r's 3
    expect(plan.slots).toBe(9);
    const after = applyRemoveBiscuits(doc, plan);
    expect(rowsOf(after, 'f')).toHaveLength(0);
    expect(rowsOf(after, 'r')).toHaveLength(3);
  });

  it('keeps a shelf-pin row, a single blind face bore and a cam pair on the selected part', () => {
    const base = dowelled(docOf(boxParts(0.75)), { ...AUTO, count: 3 });
    const f0 = worldParts(base).find((b) => b.id === 'f')!;
    const shelf: HoleRow = { id: 'shelf', face: 'thickness', from: 'max', diameter: 0.2, depth: 0.3, along: 'length', alongFrom: 'min', station: 2, count: 4, pitch: 1.2, acrossFrom: 'min', inset: 1 };
    const face: HoleRow = { ...shelf, id: 'faceBore', count: 1, pitch: 0, station: 6, inset: 2 };
    const camRows = defaultCamLock({ ...f0, width: 4 }, 'min')!.map((r, i) => ({ ...r, id: `cam${i}` }));
    const withExtras = { ...f0, holes: [...f0.holes, shelf, face, ...camRows] };
    expect(camPairRows(withExtras)).toHaveLength(1);
    const doc = docOf(worldParts(base).map((b) => (b.id === 'f' ? withExtras : b)));
    const after = applyRemoveBiscuits(doc, ok(removeDowelsPlan(doc, ['f'])));
    expect(rowsOf(after, 'f').map((r) => r.id).sort()).toEqual(['cam0', 'cam1', 'faceBore', 'shelf']);
  });

  it('refusals: nothing to remove, and a placement linked to one not selected', () => {
    const doc = docOf(boxParts(0.75));
    expect(removeDowelsPlan(doc, BOX)).toBe(DOWEL_REMOVE_NOTHING);
    expect(removableDowelCount(doc, BOX)).toBeNull();
    const def: Definition = { id: 'd', boards: boxParts(0.75), instances: [], hardware: [] };
    const inst = (id: string, x: number): Instance => ({ id, name: `Box ${id}`, definition: 'd', position: [x, 0, 0], rotation: 0 });
    const doc0: SloydDocument = { ...createDocument('Two'), boards: [], definitions: [def], instances: [inst('i1', 0), inst('i2', 30)] };
    const first = worldParts(doc0).filter((b) => b.id.startsWith('i1')).map((b) => b.id);
    const d = applyDowels(doc0, ok(dowelPlan(doc0, first, AUTO)));
    const p = removeDowelsPlan(d, first);
    expect(typeof p).toBe('string');
    const m = /^(.*) is linked to (.*), which isn't selected/.exec(String(p))!;
    expect(p).toBe(dowelAgainLinked(m[1]!, m[2]!));
    expect(removableDowelCount(d, first)).toBeNull();
  });
});

describe('Shapes survive Dowel again and Remove dowels (fu 818, review round 1)', () => {
  const linkedBox = async () => {
    const { linkByRole } = await import('./roleLinks');
    const linked = linkByRole(docOf(boxParts(0.75)), new Map([['f', 'fb'], ['k', 'fb'], ['l', 'sd'], ['r', 'sd']]));
    return dowelled(linked, { ...AUTO, count: 3 });
  };
  const shapes = (doc: SloydDocument) => worldParts(doc).map((b) => [b.id, b.shape]);

  it('Dowel again on linked mates keeps every Shape (its planner has the link post-condition)', async () => {
    const doc = await linkedBox();
    expect(new Set(shapes(doc).map((x) => x[1])).size).toBe(2);
    const after = applyDowels(doc, ok(dowelAgainPlan(doc, BOX, AUTO)));
    expect(shapes(after)).toEqual(shapes(doc));
  });

  it('Remove dowels on one linked mate takes the other with it (C9 refuses unselected); selected mates keep their Shape', async () => {
    const doc = await linkedBox();
    expect(removeDowelsPlan(doc, ['f'])).toMatch(/is linked to .*, which isn't selected/);
    const plan = ok(removeDowelsPlan(doc, BOX));
    expect(plan.slots).toBe(24);
    const after = applyRemoveBiscuits(doc, plan);
    expect(shapes(after)).toEqual(shapes(doc));
    expect(worldParts(after).every((b) => b.holes.length === 0)).toBe(true);
  });
});
