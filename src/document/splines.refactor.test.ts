import { describe, expect, it } from 'vitest';
import { createDocument } from './document';
import type { Board, Definition, SloydDocument } from './document';
import { BOX, boxParts, FRAME, frameParts, rabbetedFrameParts, scarf, SLEEVE, sleeveParts } from './splineFixtures';
import { worldParts } from './tree';
import { splinePlan, type SplineFields } from './splines';

// The guard of the corner planner's factoring (biscuits plan, Task 7): `splinePlan`'s output on the spline planner's fixtures,
// recorded BEFORE the refactor (ids masked: `nextId` is clock-based) and pinned here. A refactor that changes one number, one
// flag, one key's order or one refusal sentence fails it.

const docOf = (boards: Board[], over: Partial<SloydDocument> = {}): SloydDocument => ({ ...createDocument('Frame'), boards, ...over });
const AUTO: SplineFields = { count: 1, kerf: null, depth: null, stops: [null, null], through: false, material: null };
const METRIC = { units: { display: 'metric-mm', precision: 16 } } as const;

/** The plan as plain data: parts in map order, each part's full slot list (ids masked), corners and perCorner; or the refusal. */
function shown(doc: SloydDocument, ids: readonly string[], f: SplineFields): unknown {
  const p = splinePlan(doc, ids, f);
  if (typeof p === 'string') return p;
  return {
    corners: p.corners, perCorner: p.perCorner,
    parts: [...p.parts].map(([id, b]) => [id, JSON.stringify((b.miterSlots ?? []).map((s) => ({ ...s, id: '#' })))]),
  };
}

const mirroredFrame = () => {
  const d: Definition = { id: 'd', boards: frameParts(), instances: [], hardware: [] };
  return docOf([], { definitions: [d], instances: [{ id: 'i', name: 'Frame', definition: 'd', position: [3, 0, 2], rotation: 0, mirrored: true }] });
};

const CASES: [string, () => SloydDocument, readonly string[] | null, SplineFields][] = [
  ['frame', () => docOf(frameParts()), FRAME, AUTO],
  ['frame count 3', () => docOf(frameParts()), FRAME, { ...AUTO, count: 3 }],
  ['frame typed', () => docOf(frameParts()), FRAME, { ...AUTO, kerf: 0.25, depth: 0.25, stops: [0.75, null] }],
  ['frame narrow rail', () => docOf(frameParts({ railWidth: 1.25 })), FRAME, AUTO],
  ['frame metric', () => docOf(frameParts(), METRIC), FRAME, AUTO],
  ['frame metric count 2', () => docOf(frameParts(), METRIC), FRAME, { ...AUTO, count: 2 }],
  ['box 3/4', () => docOf(boxParts(0.75)), BOX, AUTO],
  ['box 1/2', () => docOf(boxParts(0.5)), BOX, AUTO],
  // Re-recorded for D8 (code review R5, the user's ruling 2026-11-22): a case corner with both stops Auto splits the snap's
  // 3/8" remainder between its ends (stations 5/16" + 3k·13/16", were 1/8" + …, the remainder all at the stops[1] end).
  ['box 3/4 12 tall count 4', () => docOf(boxParts(0.75, 12)), BOX, { ...AUTO, count: 4 }],
  ['scarf 1', () => docOf(scarf(1)), ['A', 'B'], AUTO],
  ['scarf 30', () => docOf(scarf(Math.tan(Math.PI / 6))), ['A', 'B'], AUTO],
  ['sleeve count 3', () => docOf(sleeveParts()), SLEEVE, { ...AUTO, count: 3 }],
  ['rabbet inside', () => docOf(rabbetedFrameParts()), FRAME, AUTO],
  ['rabbet outside', () => docOf(rabbetedFrameParts({ edge: 'outside' })), FRAME, AUTO],
  ['rabbet outside short stop', () => docOf(rabbetedFrameParts({ edge: 'outside' })), FRAME, { ...AUTO, stops: [0.125, null] }],
  ['groove', () => docOf(frameParts().map((b) => (b.id === 'L'
    ? { ...b, cuts: [{ id: 'g', face: 'thickness' as const, from: 'min' as const, across: 'length' as const, offset: 0.5, width: 0.5, depth: 0.375, stopMin: 0, stopMax: 0 }] }
    : b))), FRAME, AUTO],
  ['outside rabbet meets at long point', () => docOf(rabbetedFrameParts({ edge: 'outside' })), FRAME, { ...AUTO, stops: [0.5, null] }],
  ['too short typed', () => docOf(frameParts()), FRAME, { ...AUTO, count: 8, kerf: 0.25, stops: [0.5, 0.5] }],
  ['mirrored instance', mirroredFrame, null, AUTO],
  ['through frame', () => docOf(frameParts()), FRAME, { ...AUTO, through: true }],
  ['through box', () => docOf(boxParts(0.75)), BOX, { ...AUTO, through: true }],
  ['through rabbet', () => docOf(rabbetedFrameParts()), FRAME, { ...AUTO, through: true }],
  ['through narrow rail', () => docOf(frameParts({ railWidth: 1.25 })), FRAME, { ...AUTO, through: true }],
  ['too short', () => docOf(frameParts()), FRAME, { ...AUTO, count: 8 }],
  ['count 0', () => docOf(frameParts()), FRAME, { ...AUTO, count: 0 }],
  ['no corner', () => docOf(frameParts()), ['L'], AUTO],
];

describe('splinePlan is unchanged by the corner planner\'s factoring (biscuits Task 7)', () => {
  for (const [name, make, ids, f] of CASES) {
    it(name, () => {
      const doc = make();
      expect(shown(doc, ids ?? worldParts(doc).map((b) => b.id), f)).toMatchSnapshot();
    });
  }
});
