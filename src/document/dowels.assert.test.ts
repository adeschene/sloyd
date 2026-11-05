import { describe, expect, it, vi } from 'vitest';
import type { FlatDocument } from './types';

// Dowelled miters spec §7.4, C9 (Task 6): the planner ASSERTS its output against THE recogniser. Here `dowelJoints` is the
// real one judging a document whose first part's dowel mouths are moved 1e-3 along its width (so its pairs are no longer
// coaxial), as if `isDowelPair` had a bug: the plan must throw, never return a joint the checks don't see.
// A second mode keeps every joint and its pair COUNT but crosses the first joint's two pairs (a's first row with b's second):
// the assertion compares the planned pairs themselves, not a count.
const mode = vi.hoisted(() => ({ value: 'moved' as 'moved' | 'crossed' }));
vi.mock('./dowelJoints', async (importOriginal) => {
  const real = await importOriginal<typeof import('./dowelJoints')>();
  return {
    ...real,
    dowelJoints: (doc: FlatDocument) => {
      if (mode.value === 'moved') {
        return real.dowelJoints({
          ...doc, boards: doc.boards.map((b, i) => (i === 0 ? { ...b, holes: b.holes.map((r) => ({ ...r, station: r.station + 1e-3 })) } : b)),
        });
      }
      const js = real.dowelJoints(doc);
      const [p, q] = js[0]!.pairs;
      return [{ ...js[0]!, pairs: [{ rowA: p!.rowA, rowB: q!.rowB }, { rowA: q!.rowA, rowB: p!.rowB }] }, ...js.slice(1)];
    },
  };
});

const { createDocument } = await import('./document');
const { frameParts, FRAME } = await import('./splineFixtures');
const { dowelPlan } = await import('./dowelledMiters');

describe('the recogniser assertion (C9)', () => {
  it('a planned corner that is not exactly the planned dowel joint throws', () => {
    const doc = { ...createDocument('Frame'), boards: frameParts() };
    mode.value = 'moved';
    expect(() => dowelPlan(doc, FRAME, { count: null, diameter: null, depth: null })).toThrow(/not the planned dowel joint/);
    mode.value = 'crossed';
    expect(() => dowelPlan(doc, FRAME, { count: null, diameter: null, depth: null })).toThrow(/not the planned dowel joint/);
  });
});
