import { describe, expect, it, vi } from 'vitest';
import { createDocument } from './document';
import type { Board, SloydDocument } from './types';
import { looseCarcase } from './looseTenonFixtures';
import { worldParts } from './tree';

/*
 * Loose tenons Task 5, step 10 (spec §7.3): the planner ASSERTS its output against THE recogniser, partner by partner. A test
 * double of `looseTenonJoints` breaks the pairs while leaving every count the same (it rotates each joint's partners: `mb` of pair
 * i becomes `mb` of pair i + 1; the carcase's joints carry two pairs each, so a rotation is a real change), and only a check that
 * follows each mortise's partner by its world mouth centre can tell. A double that drops every joint is caught too.
 */
const mode = vi.hoisted(() => ({ value: 'rotate' as 'rotate' | 'drop' | 'none' }));
vi.mock('./looseTenons', async (importOriginal) => {
  const orig = await importOriginal<typeof import('./looseTenons')>();
  return {
    ...orig,
    looseTenonJoints: (flat: Parameters<typeof orig.looseTenonJoints>[0]) => {
      const js = orig.looseTenonJoints(flat);
      if (mode.value === 'drop') return [];
      if (mode.value === 'none') return js;
      return js.map((j) => ({ ...j, pairs: j.pairs.map((p, i, all) => ({ ...p, mb: all[(i + 1) % all.length]!.mb })) }));
    },
  };
});

const { looseTenonPlan } = await import('./looseTenonPlan');
const AUTO = { thickness: null, width: null, depth: null, count: null, domino: null, material: null };
const docOf = (boards: Board[]): SloydDocument => ({ ...createDocument('Assert'), boards });

describe('the recogniser assertion (step 10)', () => {
  const doc = docOf(looseCarcase());
  const ids = worldParts(doc).map((b) => b.id);
  it('control: the real recogniser passes (two pairs per joint)', () => {
    mode.value = 'none';
    const p = looseTenonPlan(doc, ids, AUTO);
    expect(typeof p === 'string' ? p : p.joints).toBe(4);
  });
  it('partners rotated (the same counts): throws', () => {
    mode.value = 'rotate';
    expect(() => looseTenonPlan(doc, ids, AUTO)).toThrow(/looseTenonPlan: .* and .* are not a loose-tenon joint/);
  });
  it('every joint dropped: throws', () => {
    mode.value = 'drop';
    expect(() => looseTenonPlan(doc, ids, AUTO)).toThrow(/looseTenonPlan: .* and .* are not a loose-tenon joint/);
  });
});
