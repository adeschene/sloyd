import { describe, expect, it } from 'vitest';
import { createDocument } from './document';
import type { Board, MiterSlot, SloydDocument } from './document';
import { BOX, boxParts, FRAME, frameParts } from './splineFixtures';
import { miterLongSide } from './angleCuts';
import { slotFace, slotMiter, slotPrism } from './miterSlots';
import { miterSlotFaults } from './miterSlotFaults';
import { flatDocument, worldParts } from './tree';
import { groupItems, setMirrored } from './treeOps';
import { applySplines, splineJoints, splinePlan, type SplineFields, type SplinePlan } from './splines';
import { splineAcrossFrame, splineAcrossOut, splineAcrossWall, SPLINE_SIZE_POSITIVE } from './splineText';

// Fu 772 (ruling R4): the spline `Across` field, from the miter's INSIDE (heel) face; Auto keeps today's centred slot.

const docOf = (boards: Board[]): SloydDocument => ({ ...createDocument('Box'), boards });
const AUTO: SplineFields = { count: 1, kerf: null, depth: null, stops: [null, null], through: false, material: null };
const WALL = 1 / 16;
function planOf(doc: SloydDocument, ids: readonly string[], f: SplineFields): SplinePlan {
  const p = splinePlan(doc, ids, f);
  if (typeof p === 'string') throw new Error(p);
  return p;
}
/** The slot's near face from its part's inside face, measured along the face's v (the stored form is canonical, no mirror). */
function fromInside(b: Board, s: MiterSlot): number {
  const m = slotMiter(b, s.end)!;
  const V = slotFace(b, s.end)!.V;
  const y = s.insetFrom === 'min' ? s.inset : V - s.inset - s.short;
  return miterLongSide(m, b) === 'max' ? y : V - y - s.short;
}

describe('splinePlan: Across (fu 772)', () => {
  it('Auto (absent or null) is byte for byte the centred plan', () => {
    const doc = docOf(boxParts(0.75));
    const strip = (p: SplinePlan) => JSON.stringify([...p.parts].map(([id, b]) => [id, b.miterSlots!.map(({ id: _i, ...x }) => x)]));
    expect(strip(planOf(doc, BOX, { ...AUTO, across: null }))).toBe(strip(planOf(doc, BOX, AUTO)));
    expect(strip(planOf(docOf(frameParts()), FRAME, { ...AUTO, across: null }))).toBe(strip(planOf(docOf(frameParts()), FRAME, AUTO)));
  });

  it('a typed Across puts every slot\'s near face that far from ITS part\'s inside face, and the corners stay joints', () => {
    const doc = docOf(boxParts(0.75));
    for (const across of [3 / 16, 0.25, 0.5]) {
      const p = planOf(doc, BOX, { ...AUTO, across });
      for (const [, b] of p.parts) for (const s of b.miterSlots!) expect(fromInside(b, s)).toBeCloseTo(across, 9);
      const after = applySplines(doc, p);
      expect(splineJoints(flatDocument(after))).toHaveLength(4);
    }
  });

  it('the Auto depth keeps the wall to both thickness faces on BOTH sides at the typed place, and every slot is fault-free', () => {
    const doc = docOf(boxParts(0.75));
    for (const across of [1 / 16 + 1e-6, 0.125, 0.5, 0.75]) {
      const p = splinePlan(doc, BOX, { ...AUTO, across });
      if (typeof p === 'string') { expect(p).toBe(splineAcrossWall('Front', 'Side left')); continue; }
      for (const [, b] of p.parts) for (const s of b.miterSlots!) {
        expect(miterSlotFaults(b, s, doc.bandTypes)).toEqual([]);
        const ts = slotPrism(b, s)!.floor.map((q) => q[2]);
        expect(Math.min(...ts)).toBeGreaterThanOrEqual(WALL - 1e-9);
        expect(Math.max(...ts)).toBeLessThanOrEqual(b.thickness - WALL + 1e-9);
      }
    }
  });

  it('in a MIRRORED assembly: the stored flags flip (inv 44) and the corners are still joints', () => {
    const g = groupItems(docOf(boxParts(0.75)), null, BOX)!;
    const doc = setMirrored(g.doc, g.path, true);
    const ids = worldParts(doc).map((b) => b.id);
    const p = planOf(doc, ids, { ...AUTO, across: 0.25 });
    for (const [, b] of p.parts) for (const s of b.miterSlots!) expect(fromInside(b, s)).toBeCloseTo(0.25, 9);
    expect(splineJoints(flatDocument(applySplines(doc, p)))).toHaveLength(4);
  });

  it('refusals: a frame corner, off the shared face, inside the wall, not positive', () => {
    expect(splinePlan(docOf(frameParts()), FRAME, { ...AUTO, across: 0.25 })).toBe(splineAcrossFrame('Left', 'Top'));
    const doc = docOf(boxParts(0.75));
    const V = slotFace(doc.boards[0] as Board, 'min')!.V;
    expect(splinePlan(doc, BOX, { ...AUTO, across: V })).toBe(splineAcrossOut('Front', 'Side left'));
    expect(splinePlan(doc, BOX, { ...AUTO, across: 1 / 32 })).toBe(splineAcrossWall('Front', 'Side left'));
    expect(splinePlan(doc, BOX, { ...AUTO, across: V - 0.125 - 1 / 32 })).toBe(splineAcrossWall('Front', 'Side left'));
    // A wall's width along the face from the outside edge is less than a wall in the thickness (the face runs at 45°), so Auto
    // has no depth there: the same refusal, from `depthLimit` per side.
    expect(splinePlan(doc, BOX, { ...AUTO, across: V - 0.125 - WALL })).toBe(splineAcrossWall('Front', 'Side left'));
    expect(splinePlan(doc, BOX, { ...AUTO, across: 0 })).toBe(SPLINE_SIZE_POSITIVE);
    expect(splinePlan(doc, BOX, { ...AUTO, across: -1 })).toBe(SPLINE_SIZE_POSITIVE);
  });

  it('through slots take a typed Across too', () => {
    const doc = docOf(boxParts(0.75));
    const p = planOf(doc, BOX, { ...AUTO, through: true, across: 0.25 });
    for (const [, b] of p.parts) for (const s of b.miterSlots!) expect(fromInside(b, s)).toBeCloseTo(0.25, 9);
  });
});
