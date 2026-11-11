import { describe, expect, it, vi } from 'vitest';
import { createBoard, createDocument } from './document';
import type { Board, SloydDocument } from './document';
import { rail, stile } from './splineFixtures';
import { worldParts } from './tree';

/*
 * C9: the planners' recogniser assertions check each slot's PARTNER, not a count. The recogniser is mocked to ROTATE the
 * partners within each joint's pairs (`sb` of pair i becomes `sb` of pair i+1), so the totals are unchanged and only a check
 * that follows the partner can tell.
 */
vi.mock('./splines', async (importOriginal) => {
  const orig = await importOriginal<typeof import('./splines')>();
  return {
    ...orig,
    biscuitJoints: (flat: Parameters<typeof orig.biscuitJoints>[0]) =>
      orig.biscuitJoints(flat).map((j) => ({ ...j, pairs: j.pairs.map((p, i, all) => ({ ...p, sb: all[(i + 1) % all.length]!.sb })) })),
  };
});

const { biscuitPlan, buttBiscuitPlan } = await import('./biscuits');

const T = 0.75;
const docOf = (boards: Board[]): SloydDocument => ({ ...createDocument('Doc'), boards });
const frame = (w: number) => [stile('L', 'Left', 0, -1, { width: w }), stile('R', 'Right', 12 - w, 1, { width: w }), rail('T', 'Top', true, { width: w }), rail('B', 'Bottom', false, { width: w })];
const side = (id: string, name: string, x: number) =>
  createBoard({ id, name, length: 30, width: 11.25, thickness: T, posture: 'upright', rotation: 90, position: [x, T, 0] });
const flatP = (id: string, name: string, y: number) => createBoard({ id, name, length: 36, width: 11.25, thickness: T, position: [0, y, 0] });
const carcase = () => [flatP('B', 'Bottom', 0), side('L', 'Left', 0), side('R', 'Right', 36 - T), flatP('T', 'Top', 30 + T)];

describe('the planners assert each slot\'s partner (C9)', () => {
  it('miter: a recogniser that pairs slot k with its neighbour\'s partner (same total) makes biscuitPlan throw', () => {
    expect(() => biscuitPlan(docOf(frame(6)), ['L', 'R', 'T', 'B'], { size: null, count: 2 })).toThrow(/biscuitPlan: .* are not a biscuit joint/);
  });
  it('butt: the same rotation makes buttBiscuitPlan throw', () => {
    const doc = docOf(carcase());
    expect(() => buttBiscuitPlan(doc, worldParts(doc).map((b) => b.id), { size: null, count: 3 })).toThrow(/buttBiscuitPlan: .* are not a biscuit joint/);
  });
});
