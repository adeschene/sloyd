import { describe, expect, it } from 'vitest';
import { createDocument } from './document';
import type { Board, MiterSlot, SloydDocument } from './document';
import { BOX, boxParts, FRAME, frameParts, rabbetedFrameParts, rail, stile } from './splineFixtures';
import { buildCutList } from './document';
import { applyKeys, keyJoints, keyPlan } from './keyedMiters';
import { miterKeysOf } from './miterKeys';
import { linkByRole } from './roleLinks';
import { checkDesign } from './designCheck';
import { KEEP, splineAgainPlan, type SplineAgainFields } from './miterAgain';
import { miterSlotFaults } from './miterSlotFaults';
import { slotPrism } from './miterSlots';
import { applySplines, splineJoints, splinePlan, type SplineFields, type SplinePlan } from './splines';
import { splineKeysInTheWay } from './keyText';
import { SPLINE_ROWS_ACROSS, splinedMiterKeyText, splinedNote, splinedThroughNote, splineRowsTooThin } from './splineText';
import { flatDocument, worldParts } from './tree';

// Fu 798: two rows of spline slots (a double spline) across a mitered corner, stopped or through.

const docOf = (boards: Board[], metric = false): SloydDocument => {
  const d = { ...createDocument('Rows'), boards };
  return metric ? { ...d, units: { ...d.units, display: 'metric-mm' } } : d;
};
const TWO: SplineFields = { count: 1, kerf: null, depth: null, stops: [null, null], through: false, material: null, rows: 2 };
const AGAIN: SplineAgainFields = { count: null, kerf: null, depth: null, stops: [null, null], through: null, material: KEEP, rows: null };
const ok = (p: SplinePlan | string): SplinePlan => { if (typeof p === 'string') throw new Error(p); return p; };
const thick = (t: number) => [stile('L', 'Left', 0, -1, { thickness: t }), stile('R', 'Right', 10.5, 1, { thickness: t }), rail('T', 'Top', true, { thickness: t }), rail('B', 'Bottom', false, { thickness: t })];
const bare = (p: SplinePlan) => [...p.parts.values()].map((b) => b.miterSlots!.map(({ id: _i, ...x }) => x));
const atMin = (p: SplinePlan): MiterSlot[] => [...p.parts.values()][0]!.miterSlots!.filter((s) => s.end === 'min');
const pairs = (d: SloydDocument) => splineJoints(flatDocument(d)).map((j) => j.pairs.length);
const lim = { width: null, depth: null, height: null, maxParts: 20 };

describe('splinePlan: two rows (fu 798)', () => {
  it('no rows field, null and 1 are one plan', () => {
    const { rows: _r, ...bareFields } = TWO;
    const one = bare(ok(splinePlan(docOf(frameParts()), FRAME, bareFields)));
    expect(bare(ok(splinePlan(docOf(frameParts()), FRAME, { ...TWO, rows: null })))).toEqual(one);
    expect(bare(ok(splinePlan(docOf(frameParts()), FRAME, { ...TWO, rows: 1 })))).toEqual(one);
  });

  it('a 3/4" frame: two slots 3/16" from each face, 1/8" between them, stopped or through', () => {
    for (const through of [false, true]) {
      const doc = docOf(frameParts());
      const p = ok(splinePlan(doc, FRAME, { ...TWO, through }));
      expect(atMin(p).map((s) => s.inset)).toEqual([0.1875, 0.4375]);
      expect(p).toMatchObject({ corners: 4, perCorner: 1, rows: 2 });
      const after = applySplines(doc, p);
      expect(pairs(after)).toEqual([2, 2, 2, 2]);
      expect(checkDesign(flatDocument(after), lim)).toEqual([]);
      for (const b of worldParts(after)) for (const s of b.miterSlots!) expect(miterSlotFaults(b, s, doc.bandTypes)).toEqual([]);
    }
  });

  it('Count is per row', () => {
    const doc = docOf(thick(1.5));
    const p = ok(splinePlan(doc, FRAME, { ...TWO, count: 2 }));
    expect(p.perCorner).toBe(2);
    expect(pairs(applySplines(doc, p))).toEqual([4, 4, 4, 4]);
  });

  it('a case corner: both rows keep the wall to the thickness faces, and the rows pair the same way round', () => {
    for (const [t, metric] of [[0.75, false], [1, false], [1.5, false], [0.75, true], [1, true]] as const) {
      const wall = metric ? 2 / 25.4 : 1 / 16;
      const doc = docOf(boxParts(t), metric);
      const p = ok(splinePlan(doc, BOX, TWO));
      expect(pairs(applySplines(doc, p))).toEqual([2, 2, 2, 2]);
      for (const b of p.parts.values()) for (const s of b.miterSlots!) {
        const ts = slotPrism(b, s)!.floor.map((q) => q[2]);
        expect(Math.min(...ts)).toBeGreaterThanOrEqual(wall - 1e-9);
        expect(Math.max(...ts)).toBeLessThanOrEqual(t - wall + 1e-9);
      }
    }
  });

  it('a 3/4" box: the rows move in a step so that 3/16" of depth stands behind the outer one', () => {
    // Equal wall and web would put them 5/16" in, with 0.16" behind the outer row; at 3/8" there is 0.22".
    const s = atMin(ok(splinePlan(docOf(boxParts(0.75)), BOX, TWO)));
    expect(s.map((x) => x.depth)).toEqual([0.1875, 0.1875]);
    expect(s[0]!.inset).toBeCloseTo(0.3125, 12);
    expect(s[1]!.inset).toBeCloseTo(0.75 * Math.SQRT2 - 0.375 - 0.0625, 12);
  });

  it('too thin: no room for the rows, or no depth behind them; a typed depth is the user\'s', () => {
    expect(splinePlan(docOf(thick(0.375)), FRAME, TWO)).toBe(splineRowsTooThin('Left', 'Top'));
    expect(splinePlan(docOf(boxParts(0.5)), BOX, { ...TWO, kerf: 1 / 16 })).toBe(splineRowsTooThin('Front', 'Side left'));
    expect(splinePlan(docOf(boxParts(0.5)), BOX, { ...TWO, kerf: 1 / 16, depth: 1 / 16 })).toMatchObject({ corners: 4, rows: 2 });
  });

  it('one key in line with only one of the rows, either one: both rows stop short of it', () => {
    const doc = docOf(thick(1.5));
    const k = keyPlan(doc, FRAME, { count: 2, kerf: null, depth: null, material: null });
    if (typeof k === 'string') throw new Error(k);
    const free = atMin(ok(splinePlan(doc, FRAME, TWO)))[0]!.long!;
    for (const back of [true, false]) {
      // The stiles' thickness runs from the back, the rails' from the front: the same key on every part.
      const lone: SloydDocument = { ...doc, boards: worldParts(applyKeys(doc, k)).map((b) => ({ ...b, miterKeys: miterKeysOf(b).filter((x) => (x.at < 0.7) === ((b.id === 'L' || b.id === 'R') === back)) })) };
      expect(keyJoints(flatDocument(lone)).map((j) => j.pairs.length)).toEqual([1, 1, 1, 1]);
      const p = ok(splinePlan(lone, FRAME, TWO));
      const [r0, r1] = atMin(p);
      expect(r0!.long).toBe(r1!.long);
      expect(r0!.long).toBeLessThan(free);
      expect(pairs(applySplines(lone, p))).toEqual([2, 2, 2, 2]);
    }
  });

  it('a rabbet on ONE part, on the back row or the front row alone, stops both rows clear of it', () => {
    // One part only: a stile and a rail read their thickness from opposite faces, so with both rabbeted either row would find it.
    const free = atMin(ok(splinePlan(docOf(frameParts()), FRAME, TWO)))[0]!.long!;
    for (const flip of [false, true]) {
      const boards = rabbetedFrameParts().map((b) => ({ ...b, cuts: b.id !== 'L' ? [] : b.cuts.map((c) => ({ ...c, from: flip ? ('max' as const) : ('min' as const) })) }));
      const p = ok(splinePlan(docOf(boards), FRAME, TWO));
      expect(new Set(atMin(p).map((s) => s.long)).size).toBe(1);
      expect(atMin(p)[0]!.long).toBeLessThan(free);
      expect(pairs(applySplines(docOf(boards), p))).toEqual([2, 2, 2, 2]);
    }
  });

  it('a rabbet on one row alone stops both rows clear of it', () => {
    // The rabbet is 3/8" up from the back (z 0): it takes the row at 3/16", the other row (7/16") stands beyond it.
    const doc = docOf(rabbetedFrameParts());
    const p = ok(splinePlan(doc, FRAME, TWO));
    const clear = ok(splinePlan(docOf(frameParts()), FRAME, TWO));
    const [r0, r1] = atMin(p);
    expect(r0!.long).toBe(r1!.long);
    expect(r0!.long).toBeLessThan(atMin(clear)[0]!.long!);
    expect(pairs(applySplines(doc, p))).toEqual([2, 2, 2, 2]);
  });

  it('keys at the corner: the stop clears a kerf in line with EITHER row, and a through pair is refused', () => {
    // One key centred stands between the rows of a 1-1/2" frame; three put one in line with a row.
    const doc = docOf(thick(1.5));
    for (const count of [1, 2, 3]) {
      const k = keyPlan(doc, FRAME, { count, kerf: null, depth: null, material: null });
      if (typeof k === 'string') throw new Error(k);
      const keyed = applyKeys(doc, k);
      const after = applySplines(keyed, ok(splinePlan(keyed, FRAME, TWO)));
      expect(pairs(after)).toEqual([2, 2, 2, 2]);
      expect(keyJoints(flatDocument(after))).toHaveLength(4);
      for (const b of worldParts(after)) for (const s of b.miterSlots!) expect(miterSlotFaults(b, s, doc.bandTypes)).toEqual([]);
    }
    const k = keyPlan(doc, FRAME, { count: 2, kerf: null, depth: null, material: null });
    if (typeof k === 'string') throw new Error(k);
    expect(splinePlan(applyKeys(doc, k), FRAME, { ...TWO, through: true })).toBe(splineKeysInTheWay('Left', 'max'));
  });

  it('the cut list buys a spline for each row', () => {
    for (const through of [false, true]) {
      const doc = docOf(frameParts());
      const rows = buildCutList(flatDocument(applySplines(doc, ok(splinePlan(doc, FRAME, { ...TWO, through }))))).splines!.rows;
      expect(rows.map((r) => r.qty)).toEqual([8]);
    }
  });

  it('a typed Across is refused with two rows', () => {
    expect(splinePlan(docOf(boxParts(1.5)), BOX, { ...TWO, across: 0.25 })).toBe(SPLINE_ROWS_ACROSS);
  });
});

describe('Spline again keeps the rows (fu 798)', () => {
  for (const [name, boards, ids] of [['frame', thick(1.5), FRAME], ['box', boxParts(1.5), BOX]] as const) for (const through of [false, true]) {
    it(`${name}, ${through ? 'through' : 'stopped'}: as now, to one row, and back`, () => {
      const doc = docOf([...boards]);
      const count = through ? 1 : 2;
      const first = ok(splinePlan(doc, ids, { ...TWO, through, count }));
      const after = applySplines(doc, first);
      const again = ok(splineAgainPlan(after, ids, AGAIN));
      expect(bare(again)).toEqual(bare(first));
      expect(again.rows).toBe(2);
      const one = ok(splineAgainPlan(after, ids, { ...AGAIN, rows: 1 }));
      expect(bare(one)).toEqual(bare(ok(splinePlan(doc, ids, { ...TWO, through, count, rows: 1 }))));
      expect(bare(ok(splineAgainPlan(applySplines(after, one), ids, { ...AGAIN, rows: 2 })))).toEqual(bare(first));
    });
  }

  it('one row to two on a case corner derives the depth again; a frame corner keeps it', () => {
    const box = docOf(boxParts(1));
    const one = applySplines(box, ok(splinePlan(box, BOX, { ...TWO, rows: 1 })));
    expect(atMin(ok(splineAgainPlan(one, BOX, { ...AGAIN, rows: 2 }))).map((s) => s.depth)).toEqual([0.25, 0.25]);
    const frame = docOf(frameParts());
    const shallow = applySplines(frame, ok(splinePlan(frame, FRAME, { ...TWO, rows: 1, depth: 0.25 })));
    expect(atMin(ok(splineAgainPlan(shallow, FRAME, { ...AGAIN, rows: 2 }))).map((s) => s.depth)).toEqual([0.25, 0.25]);
  });

  it('corners kept with different rows report no one number', () => {
    const doc = docOf(frameParts());
    const half = applySplines(doc, ok(splinePlan(doc, ['L', 'T'], TWO)));
    const mixed = applySplines(half, ok(splinePlan(half, ['R', 'B'], { ...TWO, rows: 1 })));
    expect(ok(splineAgainPlan(mixed, FRAME, AGAIN)).rows).toBeNull();
  });
});

describe('the words (fu 798)', () => {
  const units = createDocument('x').units;
  it('the notes say two rows, and nothing for one or mixed', () => {
    expect(splinedNote(4, 2, 2)).toBe('Splined 4 corners, 2 rows of 2 splines each');
    expect(splinedNote(4, 2, 1)).toBe('Splined 4 corners, 2 splines each');
    expect(splinedNote(4, null, null)).toBe('Splined 4 corners');
    expect(splinedThroughNote(4, 2)).toBe('Splined 4 corners with 2 rows of through splines');
  });
  it('the Plans line', () => {
    const slots = atMin(ok(splinePlan(docOf(thick(1.5)), FRAME, { ...TWO, count: 2 })));
    expect(splinedMiterKeyText(slots, units, 2)).toMatch(/^Splined miter, 2 rows of 2 slots /);
    expect(splinedMiterKeyText(slots.slice(0, 2), units, 2)).toMatch(/^Splined miter, 2 rows of 1 slot /);
    const through = atMin(ok(splinePlan(docOf(frameParts()), FRAME, { ...TWO, through: true })));
    expect(splinedMiterKeyText(through, units, 2)).toMatch(/^Splined miter, 2 through slots /);
  });
});

describe('linked, mirrored and turned copies (fu 798): two rows plan wherever one row does', () => {
  const inst = (boards: Board[], over: object) => ({ ...createDocument('Placed'), boards: [], definitions: [{ id: 'd', boards, instances: [], hardware: [] }],
    instances: [{ id: 'i', name: 'One', definition: 'd', position: [0, 0, 0], rotation: 0 }, { id: 'j', name: 'Two', definition: 'd', position: [40, 0, 3], rotation: 0, ...over }] }) as SloydDocument;
  const frameRoles = new Map([['L', 'stile'], ['R', 'stile'], ['T', 'rail'], ['B', 'rail']]);
  const boxRoles = new Map([['f', 'end'], ['k', 'end'], ['l', 'side'], ['r', 'side']]);
  const docs: [string, SloydDocument][] = [
    ['linked frame', linkByRole(docOf(thick(1.5)), frameRoles)], ['linked 3/4" box', linkByRole(docOf(boxParts(0.75)), boxRoles)], ['linked 1-1/2" box', linkByRole(docOf(boxParts(1.5)), boxRoles)],
    ['a mirrored frame', inst(thick(1.5), { mirrored: true })], ['a turned frame', inst(thick(1.5), { rotation: 180 })], ['a mirrored box', inst(boxParts(0.75), { mirrored: true })], ['a turned box', inst(boxParts(0.75), { rotation: 90 })],
  ];
  for (const [name, doc] of docs) it(name, () => {
    const ids = worldParts(doc).map((b) => b.id);
    const corners = ids.length;
    if (doc.definitions.length === 0) expect(doc.shapes.length).toBeGreaterThan(0);
    for (const [through, count] of [[false, 1], [false, 2], [true, 1]] as const) {
      expect(splinePlan(doc, ids, { ...TWO, through, count, rows: 1 })).toMatchObject({ corners, rows: 1 });
      const p = ok(splinePlan(doc, ids, { ...TWO, through, count }));
      const after = applySplines(doc, p);
      expect(pairs(after)).toEqual(Array.from({ length: corners }, () => 2 * count));
      expect(after.shapes).toHaveLength(doc.shapes.length);
      expect(bare(ok(splineAgainPlan(after, ids, AGAIN)))).toEqual(bare(p));
    }
  });
});
