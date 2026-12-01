import { describe, expect, it } from 'vitest';
import { checkDesign, type DesignLimits } from './designCheck';
import { createBoard } from './document';
import { doorFrame, withBoardPatch, withMortisePatch } from './looseTenonFixtures';
import { looseTenonJoints } from './looseTenons';
import type { FlatDocument } from './types';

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
  it('the fixture recognises its four pairs; the stiles hang from the bottom rail through them, and nothing overlaps', () => {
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
