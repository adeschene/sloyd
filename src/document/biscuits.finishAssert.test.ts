import { describe, expect, it, vi } from 'vitest';
import { createDocument } from './document';
import type { Board, SloydDocument } from './document';
import { rail, stile } from './splineFixtures';

/*
 * BB-R29: `finishSlotPlan`'s recogniser assertion counts only MITER pairs (`kind` 'miter', or none: the spline and key
 * recognisers' pairs carry no kind). Face pairs are separate `biscuitJoints` entries (BB-R12) and never stand in for a miter
 * joint. The recogniser is mocked to relabel every miter pair as a face pair: the planner's output is then NOT a miter joint, and
 * the assertion must throw rather than pass on the face entry.
 */
vi.mock('./splines', async (importOriginal) => {
  const orig = await importOriginal<typeof import('./splines')>();
  return {
    ...orig,
    biscuitJoints: (flat: Parameters<typeof orig.biscuitJoints>[0]) =>
      orig.biscuitJoints(flat).map((j) => ({ ...j, pairs: j.pairs.map((p) => ({ ...p, kind: 'face' as const })) })),
  };
});

const { biscuitPlan } = await import('./biscuits');

const docOf = (boards: Board[]): SloydDocument => ({ ...createDocument('Frame'), boards });
const frame = (w: number) => [stile('L', 'Left', 0, -1, { width: w }), stile('R', 'Right', 12 - w, 1, { width: w }), rail('T', 'Top', true, { width: w }), rail('B', 'Bottom', false, { width: w })];

describe('finishSlotPlan asserts MITER pairs only (BB-R29)', () => {
  it('a recogniser that returns only face pairs for the corners: the miter planner throws, never passes on a face entry', () => {
    expect(() => biscuitPlan(docOf(frame(2)), ['L', 'R', 'T', 'B'], { size: null, count: null })).toThrow(/biscuitPlan: .* are not a biscuit joint/);
  });
});
