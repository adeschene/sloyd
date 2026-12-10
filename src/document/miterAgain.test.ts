import { describe, expect, it } from 'vitest';
import { createDocument } from './document';
import type { Board, Definition, Instance, MiterKey, MiterSlot, SloydDocument } from './document';
import { BOX, boxParts, FRAME, frameParts } from './splineFixtures';
import { flatDocument, worldParts } from './tree';
import { applySplines, splineJoints, splinePlan, type SplineFields } from './splines';
import { applyKeys, keyJoints, keyPlan, type KeyFields } from './keyedMiters';
import { keyAgainPlan, splineAgainPlan, type SplineAgainFields } from './miterAgain';
import { miterSlotFaults } from './miterSlotFaults';
import { KEY_AGAIN_NOTHING, keyAgainLinked } from './keyText';
import { SPLINE_AGAIN_NOTHING, SPLINE_SIZE_POSITIVE, splineAgainLinked } from './splineText';

// Fu 771 + 806 (spec §4): Spline again, Key again.

const docOf = (boards: Board[]): SloydDocument => ({ ...createDocument('Box'), boards });
const SPLINE: SplineFields = { count: 1, kerf: null, depth: null, stops: [null, null], through: false, material: null };
const AGAIN: SplineAgainFields = { ...SPLINE, count: null };
const KEY: KeyFields = { count: null, kerf: null, depth: null, material: null };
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
    // A kept STOPPED corner reads the stops even when the Slots field says Through (Again keeps each corner's kind).
    expect(splineAgainPlan(splined(docOf(boxParts(0.75)), BOX, SPLINE), BOX, { ...AGAIN, through: true, stops: [-1, null] })).toBe(SPLINE_SIZE_POSITIVE);
  });
});

describe('keyAgainPlan (fu 806)', () => {
  it('on an unchanged keyed frame (Auto) it re-saws exactly the kerfs there', () => {
    const doc = keyed(docOf(frameParts()), FRAME, KEY);
    expect(keyValues(applyKeys(doc, ok(keyAgainPlan(doc, FRAME, KEY))))).toEqual(keyValues(doc));
  });

  it('keeps kerf, depth and material on Auto; the count follows the field (Auto re-derived)', () => {
    const doc = keyed(docOf(boxParts(0.75)), BOX, { count: 1, kerf: 3 / 16, depth: 0.25, material: 'walnut' });
    expect(kerfs(doc, 'f').filter((k) => k.end === 'min')).toHaveLength(1);
    const again = applyKeys(doc, ok(keyAgainPlan(doc, BOX, KEY)));
    const fresh = keyed(docOf(boxParts(0.75)), BOX, { count: null, kerf: 3 / 16, depth: 0.25, material: 'walnut' });
    expect(keyValues(again)).toEqual(keyValues(fresh));
    expect(kerfs(again, 'f').filter((k) => k.end === 'min').length).toBeGreaterThan(1);
    expect(keyJoints(flatDocument(again))).toHaveLength(4);
  });

  it('refusals: nothing keyed; shared storage outside the selection (C9)', () => {
    expect(keyAgainPlan(docOf(boxParts(0.75)), BOX, KEY)).toBe(KEY_AGAIN_NOTHING);
    const { doc: two, first } = twoPlacements();
    const doc = keyed(two, first, KEY);
    expect(keyAgainPlan(doc, first, KEY)).toBe(keyAgainLinked('Box i1 › Front', 'Box i2 › Front'));
    expect(typeof keyAgainPlan(doc, worldParts(doc).map((b) => b.id), KEY)).toBe('object');
  });
});
