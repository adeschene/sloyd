import { describe, expect, it } from 'vitest';
import { createDocument } from './document';
import type { Board, Definition, Instance, MiterKey, MiterSlot, SloydDocument } from './document';
import { BOX, boxParts, FRAME, frameParts } from './splineFixtures';
import { flatDocument, worldParts } from './tree';
import { applySplines, splineJoints, splinePlan, type SplineFields } from './splines';
import { applyKeys, keyJoints, keyPlan, type KeyFields } from './keyedMiters';
import { KEEP, keyAgainPlan, removableKeyCount, removableSplineCount, removeKeysPlan, removeSplinesPlan, splineAgainPlan, type KeyAgainFields, type SplineAgainFields } from './miterAgain';
import { writePlanned } from './splines';
import { applyBiscuits, biscuitPlan } from './biscuits';
import { isThroughSlot } from './miterSlots';
import { miterSlotFaults } from './miterSlotFaults';
import { KEY_AGAIN_NOTHING, KEY_REMOVE_NOTHING, keyAgainLinked } from './keyText';
import { SPLINE_AGAIN_NOTHING, SPLINE_REMOVE_NOTHING, SPLINE_SIZE_POSITIVE, splineAgainLinked } from './splineText';

// Fu 771 + 806 (spec §4): Spline again, Key again.

const docOf = (boards: Board[]): SloydDocument => ({ ...createDocument('Box'), boards });
const SPLINE: SplineFields = { count: 1, kerf: null, depth: null, stops: [null, null], through: false, material: null };
const AGAIN: SplineAgainFields = { ...SPLINE, count: null, through: null, material: KEEP };
const KEY: KeyFields = { count: null, kerf: null, depth: null, material: null };
const KEY_AGAIN: KeyAgainFields = { ...KEY, material: KEEP };
const ok = <T,>(p: T | string): T => { if (typeof p === 'string') throw new Error(p); return p; };
const splined = (doc: SloydDocument, ids: readonly string[], f: SplineFields) => applySplines(doc, ok(splinePlan(doc, ids, f)));
const keyed = (doc: SloydDocument, ids: readonly string[], f: KeyFields) => applyKeys(doc, ok(keyPlan(doc, ids, f)));
/** Every world part's slots without ids, in order (values only). */
const slotValues = (doc: SloydDocument) => worldParts(doc).map((b) => [b.id, (b.miterSlots ?? []).map(({ id: _i, ...x }) => x)]);
const keyValues = (doc: SloydDocument) => worldParts(doc).map((b) => [b.id, (b.miterKeys ?? []).map(({ id: _i, ...x }) => x)]);
const slots = (doc: SloydDocument, id: string): MiterSlot[] => worldParts(doc).find((b) => b.id === id)!.miterSlots ?? [];
const kerfs = (doc: SloydDocument, id: string): MiterKey[] => worldParts(doc).find((b) => b.id === id)!.miterKeys ?? [];
/** `doc` with every root part's width (the box's height) set to `w`. */
const taller = (doc: SloydDocument, w: number): SloydDocument => ({ ...doc, boards: doc.boards.map((b) => ({ ...b, width: w })) });
/** The box in a definition placed twice (two placements share every slot list). */
function twoPlacements(): { doc: SloydDocument; first: string[] } {
  const def: Definition = { id: 'd', boards: boxParts(0.75), instances: [], hardware: [] };
  const inst = (id: string, x: number): Instance => ({ id, name: `Box ${id}`, definition: 'd', position: [x, 0, 0], rotation: 0 });
  const doc: SloydDocument = { ...createDocument('Two'), boards: [], definitions: [def], instances: [inst('i1', 0), inst('i2', 30)] };
  return { doc, first: worldParts(doc).filter((b) => b.id.startsWith('i1')).map((b) => b.id) };
}

describe('splineAgainPlan (fu 771)', () => {
  it('on an unchanged splined box (Count 2, Auto) it re-cuts exactly the slots there', () => {
    const doc = splined(docOf(boxParts(0.75)), BOX, { ...SPLINE, count: 2 });
    const again = applySplines(doc, ok(splineAgainPlan(doc, BOX, AGAIN)));
    expect(slotValues(again)).toEqual(slotValues(doc));
  });

  it('after a resize (the box 2" taller) the old slots are replaced along the new run: count, kerf, depth kept, every slot fault-free and paired', () => {
    const doc0 = splined(docOf(boxParts(0.75)), BOX, { ...SPLINE, count: 2, kerf: 3 / 16, depth: 0.25 });
    const doc = taller(doc0, 6);
    const p = ok(splineAgainPlan(doc, BOX, AGAIN));
    expect(p.perCorner).toBe(2);
    const again = applySplines(doc, p);
    // The fresh plan at the kept values on the resized box is what Again cut.
    const fresh = splined(taller(docOf(boxParts(0.75)), 6), BOX, { ...SPLINE, count: 2, kerf: 3 / 16, depth: 0.25 });
    expect(slotValues(again)).toEqual(slotValues(fresh));
    for (const b of worldParts(again)) for (const s of b.miterSlots!) expect(miterSlotFaults(b, s, again.bandTypes)).toEqual([]);
    expect(splineJoints(flatDocument(again)).reduce((n, j) => n + j.pairs.length, 0)).toBe(8);
  });

  it('typed fields win: Count 3, Kerf 1/4"', () => {
    const doc = splined(docOf(boxParts(0.75)), BOX, { ...SPLINE, count: 2 });
    const again = applySplines(doc, ok(splineAgainPlan(doc, BOX, { ...AGAIN, count: 3, kerf: 0.25 })));
    expect(slots(again, 'f').filter((s) => s.end === 'min').map((s) => s.short)).toEqual([0.25, 0.25, 0.25]);
  });

  it('keeps the through flag (the field says Stopped) and the spline material on both halves', () => {
    const doc = splined(docOf(frameParts()), FRAME, { ...SPLINE, through: true, material: 'walnut' });
    const again = applySplines(doc, ok(splineAgainPlan(doc, FRAME, AGAIN)));
    expect(slotValues(again)).toEqual(slotValues(doc));
    for (const id of FRAME) expect(slots(again, id).every((s) => s.through === true && s.material === 'walnut')).toBe(true);
  });

  it('keeps a typed Across (fu 772), and a centred slot stays centred (Auto)', () => {
    const across = splined(docOf(boxParts(0.75)), BOX, { ...SPLINE, across: 0.25 });
    expect(slotValues(applySplines(across, ok(splineAgainPlan(across, BOX, AGAIN))))).toEqual(slotValues(across));
    const centred = splined(docOf(boxParts(0.75)), BOX, SPLINE);
    // A 1" taller box keeps the same thickness: the centred place is unchanged, and Again keeps it centred.
    const p = ok(splineAgainPlan(taller(centred, 5), BOX, AGAIN));
    const fresh = ok(splinePlan(taller(docOf(boxParts(0.75)), 5), BOX, SPLINE));
    expect([...p.parts].map(([id, b]) => [id, b.miterSlots!.map((s) => s.inset)])).toEqual([...fresh.parts].map(([id, b]) => [id, b.miterSlots!.map((s) => s.inset)]));
  });

  it('only the splined corners are re-planned; an unsplined corner in the selection is left alone', () => {
    const doc = splined(docOf(boxParts(0.75)), ['f', 'l'], SPLINE);
    const p = ok(splineAgainPlan(doc, BOX, AGAIN));
    expect(p.corners).toBe(1);
    expect([...p.parts.keys()].sort()).toEqual(['f', 'l']);
  });

  it('refusals: nothing splined; shared storage outside the selection (C9); a planner refusal', () => {
    expect(splineAgainPlan(docOf(boxParts(0.75)), BOX, AGAIN)).toBe(SPLINE_AGAIN_NOTHING);
    const { doc: two, first } = twoPlacements();
    const doc = splined(two, first, SPLINE);
    expect(slots(doc, worldParts(doc).find((b) => b.id.startsWith('i2'))!.id)).toHaveLength(2);
    expect(splineAgainPlan(doc, first, AGAIN)).toBe(splineAgainLinked('Box i1 › Front', 'Box i2 › Front'));
    // Selecting both placements re-plans (every sharer selected).
    expect(typeof splineAgainPlan(doc, worldParts(doc).map((b) => b.id), AGAIN)).toBe('object');
    // A typed depth through the stock refuses the whole action (nothing written: the plan is a string).
    expect(typeof splineAgainPlan(splined(docOf(boxParts(0.75)), BOX, SPLINE), BOX, { ...AGAIN, depth: 5 })).toBe('string');
    // A kept STOPPED corner reads the stops when the Slots field is As now (through null).
    expect(splineAgainPlan(splined(docOf(boxParts(0.75)), BOX, SPLINE), BOX, { ...AGAIN, stops: [-1, null] })).toBe(SPLINE_SIZE_POSITIVE);
  });
});

describe('keyAgainPlan (fu 806)', () => {
  it('on an unchanged keyed frame (Auto) it re-saws exactly the kerfs there', () => {
    const doc = keyed(docOf(frameParts()), FRAME, KEY);
    expect(keyValues(applyKeys(doc, ok(keyAgainPlan(doc, FRAME, KEY_AGAIN))))).toEqual(keyValues(doc));
  });

  it('keeps kerf, depth and material on Auto; the count follows the field (Auto re-derived)', () => {
    const doc = keyed(docOf(boxParts(0.75)), BOX, { count: 1, kerf: 3 / 16, depth: 0.25, material: 'walnut' });
    expect(kerfs(doc, 'f').filter((k) => k.end === 'min')).toHaveLength(1);
    const again = applyKeys(doc, ok(keyAgainPlan(doc, BOX, KEY_AGAIN)));
    const fresh = keyed(docOf(boxParts(0.75)), BOX, { count: null, kerf: 3 / 16, depth: 0.25, material: 'walnut' });
    expect(keyValues(again)).toEqual(keyValues(fresh));
    expect(kerfs(again, 'f').filter((k) => k.end === 'min').length).toBeGreaterThan(1);
    expect(keyJoints(flatDocument(again))).toHaveLength(4);
  });

  it('refusals: nothing keyed; shared storage outside the selection (C9)', () => {
    expect(keyAgainPlan(docOf(boxParts(0.75)), BOX, KEY_AGAIN)).toBe(KEY_AGAIN_NOTHING);
    const { doc: two, first } = twoPlacements();
    const doc = keyed(two, first, KEY);
    expect(keyAgainPlan(doc, first, KEY_AGAIN)).toBe(keyAgainLinked('Box i1 › Front', 'Box i2 › Front'));
    expect(typeof keyAgainPlan(doc, worldParts(doc).map((b) => b.id), KEY_AGAIN)).toBe('object');
  });
});

describe('As now, Slots and Material conversions (fu 792, 793)', () => {
  it('As now (through null, material KEEP) is byte for byte today\'s Auto', () => {
    const doc = splined(docOf(boxParts(0.75)), BOX, { ...SPLINE, count: 2, kerf: 3 / 16, depth: 0.25, material: 'walnut' });
    const again = applySplines(doc, ok(splineAgainPlan(doc, BOX, { ...AGAIN, through: null, material: KEEP })));
    expect(slotValues(again)).toEqual(slotValues(doc));
  });

  it('Slots Through converts a stopped corner, and Stopped converts back', () => {
    const doc = splined(docOf(boxParts(0.75)), BOX, SPLINE);
    const thru = applySplines(doc, ok(splineAgainPlan(doc, BOX, { ...AGAIN, through: true })));
    for (const b of worldParts(thru)) for (const x of b.miterSlots!) {
      expect(isThroughSlot(x)).toBe(true);
      expect('station' in x).toBe(false);
      expect('long' in x).toBe(false);
    }
    expect(splineJoints(flatDocument(thru))).toHaveLength(4);
    const back = applySplines(thru, ok(splineAgainPlan(thru, BOX, { ...AGAIN, through: false })));
    for (const b of worldParts(back)) {
      expect(b.miterSlots!.every((x) => !isThroughSlot(x))).toBe(true);
      expect(b.miterSlots!.filter((x) => x.end === 'min')).toHaveLength(1);
    }
    expect(splineJoints(flatDocument(back))).toHaveLength(4);
  });

  it('a stopped corner of two slots converts to ONE through slot per end on Auto count', () => {
    const doc = splined(docOf(boxParts(0.75)), BOX, { ...SPLINE, count: 2 });
    const thru = applySplines(doc, ok(splineAgainPlan(doc, BOX, { ...AGAIN, through: true })));
    for (const b of worldParts(thru)) expect(b.miterSlots!.filter((x) => x.end === 'min')).toHaveLength(1);
  });

  it('a mixed selection with Slots Through comes back all through', () => {
    const mixed = splined(splined(splined(splined(docOf(boxParts(0.75)), ['f', 'l'], { ...SPLINE, through: true }), ['l', 'k'], SPLINE), ['k', 'r'], SPLINE), ['r', 'f'], SPLINE);
    const out = applySplines(mixed, ok(splineAgainPlan(mixed, BOX, { ...AGAIN, through: true })));
    for (const b of worldParts(out)) expect(b.miterSlots!.every(isThroughSlot)).toBe(true);
    expect(splineJoints(flatDocument(out))).toHaveLength(4);
  });

  it('Material: Same as the part removes a picked material; an id sets it on both halves (splines)', () => {
    const doc = splined(docOf(boxParts(0.75)), BOX, { ...SPLINE, material: 'walnut' });
    const none = applySplines(doc, ok(splineAgainPlan(doc, BOX, { ...AGAIN, material: null })));
    for (const b of worldParts(none)) for (const x of b.miterSlots!) expect('material' in x).toBe(false);
    const cherry = applySplines(none, ok(splineAgainPlan(none, BOX, { ...AGAIN, material: 'cherry' })));
    for (const b of worldParts(cherry)) for (const x of b.miterSlots!) expect(x.material).toBe('cherry');
  });

  it('Material: Same as the part removes a picked material; an id sets it on both halves (keys)', () => {
    const doc = keyed(docOf(boxParts(0.75)), BOX, { ...KEY, material: 'walnut' });
    const none = applyKeys(doc, ok(keyAgainPlan(doc, BOX, { ...KEY_AGAIN, material: null })));
    for (const b of worldParts(none)) for (const x of b.miterKeys!) expect('material' in x).toBe(false);
    const cherry = applyKeys(none, ok(keyAgainPlan(none, BOX, { ...KEY_AGAIN, material: 'cherry' })));
    for (const b of worldParts(cherry)) for (const x of b.miterKeys!) expect(x.material).toBe('cherry');
  });

  it('Key again with a typed kerf, depth and count edits in place (fu 810)', () => {
    const doc = keyed(docOf(boxParts(0.75)), BOX, { count: 2, kerf: 1 / 8, depth: 0.25, material: null });
    const out = applyKeys(doc, ok(keyAgainPlan(doc, BOX, { count: 2, kerf: 3 / 16, depth: 5 / 16, material: KEEP })));
    for (const b of worldParts(out)) {
      expect(b.miterKeys!.filter((k) => k.end === 'min')).toHaveLength(2);
      expect(b.miterKeys!.every((k) => k.kerf === 3 / 16 && k.depth === 5 / 16)).toBe(true);
    }
    expect(keyJoints(flatDocument(out))).toHaveLength(4);
  });
});

describe('removeSplinesPlan / removeKeysPlan (R3)', () => {
  it('one selected part: its spline slots and each one\'s recognised partner, both sides of the joint; the count agrees', () => {
    const doc = splined(docOf(boxParts(0.75)), BOX, { ...SPLINE, count: 2 });
    const p = ok(removeSplinesPlan(doc, ['f']));
    // Front's two ends: 2 slots each, and the partner slots on both sides.
    expect(p.slots).toBe(8);
    expect(removableSplineCount(doc, ['f'])).toBe(8);
    const after = writePlanned(doc, p.parts);
    expect(slots(after, 'f')).toEqual([]);
    expect(worldParts(after).find((b) => b.id === 'f')!.miterSlots).toBeUndefined();
    // Each side keeps only the end it shares with Back.
    expect([slots(doc, 'l').length, slots(after, 'l').length, slots(after, 'r').length]).toEqual([4, 2, 2]);
    // The corner Front is not in keeps its slots.
    expect(slots(after, 'k').length).toBe(4);
    expect(splineJoints(flatDocument(after))).toHaveLength(2);
  });

  it('the selected part LAST in the document: its partners earlier in it are taken too (either side of a joint)', () => {
    const doc = splined(docOf(boxParts(0.75)), BOX, SPLINE);
    expect(doc.boards.at(-1)!.id).toBe('r');
    const after = writePlanned(doc, ok(removeSplinesPlan(doc, ['r'])).parts);
    expect(slots(after, 'r')).toEqual([]);
    expect(splineJoints(flatDocument(after))).toHaveLength(2);
    expect(worldParts(after).reduce((n, b) => n + slots(after, b.id).length, 0)).toBe(4);
  });

  it('a biscuit slot is never taken by Remove splines', () => {
    const doc0 = splined(docOf(boxParts(0.75)), ['f', 'l'], SPLINE);
    const doc = applyBiscuits(doc0, ok(biscuitPlan(doc0, ['k', 'r'], { size: null, count: null })));
    expect(removeSplinesPlan(doc, ['k', 'r'])).toBe(SPLINE_REMOVE_NOTHING);
    const p = ok(removeSplinesPlan(doc, BOX));
    const after = writePlanned(doc, p.parts);
    expect(slots(after, 'k').every((x) => x.biscuit !== undefined)).toBe(true);
    expect(slots(after, 'k').length).toBeGreaterThan(0);
  });

  it('keys: the selection\'s kerfs and their partners', () => {
    const doc = keyed(docOf(boxParts(0.75)), BOX, { ...KEY, count: 1 });
    const p = ok(removeKeysPlan(doc, ['f', 'k']));
    expect(p.slots).toBe(8);
    expect(removableKeyCount(doc, ['f', 'k'])).toBe(8);
    const after = writePlanned(doc, p.parts);
    for (const id of BOX) expect(kerfs(after, id)).toEqual([]);
  });

  it('refusals: nothing to remove; shared storage outside the selection (C9); the counts are null', () => {
    expect(removeSplinesPlan(docOf(boxParts(0.75)), BOX)).toBe(SPLINE_REMOVE_NOTHING);
    expect(removeKeysPlan(docOf(boxParts(0.75)), BOX)).toBe(KEY_REMOVE_NOTHING);
    expect(removableSplineCount(docOf(boxParts(0.75)), BOX)).toBeNull();
    const { doc: two, first } = twoPlacements();
    const s1 = splined(two, first, SPLINE);
    expect(removeSplinesPlan(s1, first)).toBe(splineAgainLinked('Box i1 › Front', 'Box i2 › Front'));
    expect(removableSplineCount(s1, first)).toBeNull();
    const k1 = keyed(two, first, KEY);
    expect(removeKeysPlan(k1, first)).toBe(keyAgainLinked('Box i1 › Front', 'Box i2 › Front'));
  });
});
