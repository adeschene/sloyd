import { describe, expect, it } from 'vitest';
import { createDocument } from '../document/document';
import type { Board, SloydDocument } from '../document/document';
import { BOX, boxParts } from '../document/splineFixtures';
import { applyKeys, keyPlan } from '../document/keyedMiters';
import { applySplines, splinePlan } from '../document/splines';
import { applyBiscuits, biscuitPlan } from '../document/biscuits';
import { jointInserts } from '../document/insertCaps';
import { insertsSignature } from './halvesSignature';

/** Section inserts under a drag (fu 796; inv 50): with a section on, Viewport builds `jointInserts` per DOCUMENT, so once a pointer move.
 *  Each run moves one part by a micro-inch, as a drag frame does; the MINIMUM of 9 after 100 warm-ups (load only inflates a run).
 *  Bounds: 3 × the median, rounded up. Measured 2026-12-22, five runs: keys (64 kerfs) 2.16–4.24, median 2.27; splines 0.56–0.80, median 0.59;
 *  biscuits 1.04–1.11, median 1.09; splines out of a rounded edge (fu 790) 1.04–1.23, median 1.06. Lowered only, never raised (inv 50). */
const box = (): SloydDocument => ({ ...createDocument('Box'), boards: boxParts(0.75) });
const rounded = () => {
  const s = { across: 'width', from: 'max' } as const;
  return boxParts(0.75).map((b): Board => ({ ...b, profiles: [{ id: 'e', face: 'max', kind: 'roundover', size: 0.375, fillet: 0, facing: 'face', run: { start: { side: s, through: 'min' }, end: { side: s, through: 'max' } } }] }));
};
const ok = <T,>(p: T | string): T => { if (typeof p === 'string') throw new Error(p); return p; };
const DOCS: Record<string, [SloydDocument, number]> = {
  keys: [((d) => applyKeys(d, ok(keyPlan(d, BOX, { count: 8, kerf: null, depth: null, material: null }))))(box()), 7],
  splines: [((d) => applySplines(d, ok(splinePlan(d, BOX, { count: 1, kerf: null, depth: null, stops: [null, null], through: true, material: null }))))(box()), 2],
  // Fu 790: every top edge rounded over, so each half is its prism inside the bodies (memoised per shape).
  'splines out of a rounded edge': [((d) => applySplines(d, ok(splinePlan(d, BOX, { count: 1, kerf: null, depth: null, stops: [null, null], through: true, material: null }))))({ ...box(), boards: rounded() }), 4],
  biscuits: [((d) => applyBiscuits(d, ok(biscuitPlan(d, BOX, { size: 'FF', count: null }))))(box()), 4],
};
let tick = 0;
const moved = (doc: SloydDocument): SloydDocument => {
  tick += 1;
  return { ...doc, boards: (doc.boards as Board[]).map((b, i) => (i === 0 ? { ...b, position: [b.position[0] + tick * 1e-6, b.position[1], b.position[2]] as Board['position'] } : b)) };
};
function minOf9(what: () => number): number {
  for (let i = 0; i < 100; i += 1) what();
  return Math.min(...Array.from({ length: 9 }, what));
}

describe('section inserts under a drag', () => {
  for (const [name, [doc, bound]] of Object.entries(DOCS)) {
    it(`${name}: recognised per move in at most ${bound} ms (the minimum of 9)`, () => {
      expect(jointInserts(doc).size).toBe(4);
      const min = minOf9(() => { const d = moved(doc); const t = performance.now(); jointInserts(d); return performance.now() - t; });
      expect(min).toBeLessThanOrEqual(bound);
    });
  }

  it('a move leaves every signature as it was, so no fill is rebuilt; another wood or another slot does not', () => {
    const doc = DOCS.keys![0];
    const sig = (d: SloydDocument) => [...jointInserts(d)].map(([id, hs]) => `${id}=${insertsSignature(hs)}`);
    expect(jointInserts(moved(doc)).get('f')).not.toBe(jointInserts(doc).get('f'));
    expect(sig(moved(doc))).toEqual(sig(doc));
    expect(insertsSignature(undefined)).toBe('');
    const hs = jointInserts(doc).get('f')!;
    expect(insertsSignature(hs.map((h) => ({ ...h, material: 'walnut' })))).not.toBe(insertsSignature(hs));
    expect(insertsSignature(hs.slice(1))).not.toBe(insertsSignature(hs));
  });
});
