import { describe, expect, it } from 'vitest';
import { checkDesign, type DesignLimits } from './designCheck';
import { createBoard, createDocument } from './document';
import { doorFrame, withBoardPatch, withMortisePatch } from './looseTenonFixtures';
import { looseTenonJoints } from './looseTenons';
import type { FlatDocument, SloydDocument } from './types';
import { applyLooseTenons, looseTenonPlan } from './looseTenonPlan';

/** Loose tenons (fu 674, spec §6): a recognised loose pair is the seventh kind of `partners` entry (inv 39 (d)), toward the
 *  floor only, and never an overlap (inv 38: a mortise is hole-like, the tenon is derived). */
const NO_LIMITS: DesignLimits = { width: null, depth: null, height: null, maxParts: 100 };
const reports = (doc: FlatDocument) => checkDesign(doc, NO_LIMITS).map((v) => `${v.kind}:${v.parts.join(',')}`);
const [LS, RS, RB, RT] = [0, 1, 2, 3];

/** The door frame lifted 3" and stood on a block under the BOTTOM rail only: the rail rests on the block; each stile beside
 *  it touches rails only at their ends (16% cover) and has nothing under it, so only a loose pair can hold it. */
function raisedFrame(): FlatDocument {
  let d = doorFrame();
  for (const i of [LS, RS]) d = withBoardPatch(d, i, { position: [d.boards[i]!.position[0]!, 3, 0] });
  const stations: [string, number][] = [['b', 1.25], ['t', 22.75]];
  for (const [i, pre] of [[LS, 'sl'], [RS, 'sr']] as const) for (const [k, s] of stations) d = withMortisePatch(d, i, `${pre}-${k}`, { station: s });
  const block = createBoard({ id: 'blk', name: 'Block', posture: 'upright', length: 3, width: 10, thickness: 0.75, position: [4, 0, 0] });
  return { ...d, boards: [...d.boards, block] };
}
const noMortises = (d: FlatDocument, i: number) => withBoardPatch(d, i, { mortises: undefined });

describe('loose tenons in the design check', () => {
  it('the fixture recognises its four pairs; the stiles are held from the bottom rail through them, and the check reports nothing', () => {
    const doc = raisedFrame();
    expect(looseTenonJoints(doc).length).toBe(4);
    expect(reports(doc)).toEqual([]);
  });

  it('the stood-on frame is held with its pairs, and the control (no mortises) hangs both stiles', () => {
    const doc = raisedFrame();
    expect(reports(noMortises(noMortises(doc, RB), RT))).toEqual(expect.arrayContaining(['hangs:Left stile', 'hangs:Right stile']));
  });

  it('removing one stile\'s pairs hangs that stile only', () => {
    expect(reports(noMortises(raisedFrame(), LS)).filter((r) => r.startsWith('hangs'))).toEqual(['hangs:Left stile']);
  });

  it('held WITHOUT me: parts that hold each other only through their pairs hang (the bottom rail is joined to nothing)', () => {
    // Only the top rail and the stiles are paired (the bottom rail carries no mortise): they lean on each other, nothing under them.
    const doc = noMortises(raisedFrame(), RB);
    // One report per loop (inv 39 C1): the three parts hold each other, and none reaches the floor without the others.
    expect(reports(doc).filter((r) => r.startsWith('hangs'))).toEqual(['hangs:Left stile,Right stile,Top rail']);
  });
});

describe('loose tenons in the design check: the inner test\'s top contact (fu 911 (c), inv 39 N1-d, R8b)', () => {
  // A block standing on end, loose-tenoned up into a cleat screwed under a table top: the cleat is held only by its TOP face (against the top's
  // underside), and the top rests on four legs without it. The block is held only through the pair, so (d) asks the inner test
  // whether the cleat is held without the block, and only `innerTop` lets the cleat's top contact count (dowelJoints.test.ts'
  // dowelled block is the same geometry).
  const leg = (name: string, x: number, z: number) => createBoard({ name, posture: 'flat', length: 2, thickness: 29, width: 2, position: [x, 0, z] });
  const span = (name: string, mn: [number, number, number], mx: [number, number, number]) =>
    createBoard({ name, posture: 'flat', length: mx[0] - mn[0], thickness: mx[1] - mn[1], width: mx[2] - mn[2], position: mn });
  function cleatTable(join: boolean): FlatDocument {
    const doc: SloydDocument = { ...createDocument('Cleat table'), boards: [leg('Leg 1', 0, 0), leg('Leg 2', 28, 0), leg('Leg 3', 0, 18), leg('Leg 4', 28, 18),
      span('Top', [0, 29, 0], [30, 30, 20]), span('Cleat', [10, 27.5, 4], [20, 29, 8]), createBoard({ name: 'Block', posture: 'upright', length: 3, width: 4, thickness: 1.5, position: [12, 24.5, 5] })] };
    if (!join) return doc as FlatDocument;
    const ids = doc.boards.filter((b) => b.name === 'Cleat' || b.name === 'Block').map((b) => b.id);
    const p = looseTenonPlan(doc, ids, { thickness: null, width: null, depth: null, count: null, domino: null, material: null, rows: null, ends: null });
    if (typeof p === 'string') throw new Error(p);
    return applyLooseTenons(doc, p) as FlatDocument;
  }
  it('the joined block is held; the control (no pair) hangs the block', () => {
    const doc = cleatTable(true);
    expect(looseTenonJoints(doc).map((j) => [doc.boards[j.a]!.name, doc.boards[j.b]!.name])).toEqual([['Cleat', 'Block']]);
    expect(reports(doc)).toEqual([]);
    expect(reports(cleatTable(false))).toEqual(['hangs:Block']);
  });
});
