import { describe, expect, it } from 'vitest';
import { createDocument, flatDocument } from '../document/document';
import type { Board, SloydDocument } from '../document/document';
import { BOX, boxParts } from '../document/splineFixtures';
import { applyKeys, keyHalves, keyJoints, keyPlan } from '../document/keyedMiters';
import { miterKeysOf } from '../document/miterKeys';
import { chamferCut, miterLongSide } from '../document/angleCuts';
import { slotMiter } from '../document/miterSlots';

/**
 * Keyed miters drag performance (final review I1, 2026-11-04; inv 50). On a keyed project the viewport rebuilds its key halves
 * (`keyHalves` → `keyJoints`) per DOCUMENT, and the gizmo writes the document every pointer move, so a drag runs them every
 * frame. `keyJoints` used to judge every kerf with `miterKeyFaults` each time; the decider is part-local, so `cleanKerfIds`
 * caches each part's fault-free kerfs on everything but its place, and a move re-judges nothing.
 *
 * The fixture: `splineFixtures.ts`' 12 x 16 box of 3/4" case miters, keyed by the planner 8 to a corner (64 kerfs, 4 joints of 8
 * pairs). Each run MOVES the front by a micro-inch (a new document and a new front, position only: a gizmo drag frame), then
 * flattens once and finds the joints, or builds the key halves as Viewport's memo does. The MINIMUM of 9 runs (load only inflates a run).
 *
 * Bounds: 3 × the median of the minimum-of-9 on a quiet machine, rounded up. Measured 2026-11-04 (this file alone, `uptime`
 * 1-min load about 1.0, `KEYS_PERF_LOG=1` prints both minima), BEFORE the cache: `keyJoints` 5.7–6.4 ms, `keyHalves` 6.4–7.3.
 * After it, seven runs:
 * - `keyJoints`: 0.741, 0.852, 0.863, 0.885, 0.889, 0.935, 1.102 — median 0.885 → 3× = 2.66 → 3 ms.
 * - `keyHalves`: 1.855, 1.860, 2.060, 2.120, 2.223, 4.197, 4.816 — median 2.120 → 3× = 6.36 → 7 ms. What is left there is the
 *   halves' own pieces (`convexPiece` over `keyPlanes`, about 0.8 ms for 64 kerfs) and the pairing, both per document.
 * Mutation (the cache bypassed: `hit && hit.key === key` → `false`), three runs: `keyJoints` 6.14, 6.40, 6.15 ms — FAILS its
 * bound; `keyHalves` 7.25, 6.92, 6.80 — at its bound, so that guard holds the absolute frame budget only (sectionPerf's
 * honesty): the `keyJoints` guard is the one that catches a lost cache. Lowered only, never raised (inv 50).
 */
const JOINTS_BOUND = 3;
const HALVES_BOUND = 7;

function keyedBox(boards: Board[] = boxParts(0.75)): SloydDocument {
  const doc = { ...createDocument('Box'), boards };
  const plan = keyPlan(doc, BOX, { count: 8, kerf: null, depth: null, material: null });
  if (typeof plan === 'string') throw new Error(plan);
  return applyKeys(doc, plan);
}
const DOC = keyedBox();
const PARTS = DOC.boards as Board[];

let tick = 0;
/** One drag frame: a new document whose front moved by a micro-inch, then `what` on it, timed. */
function move(what: (doc: SloydDocument) => unknown, from: SloydDocument = DOC): number {
  tick += 1;
  const boards = (from.boards as Board[]).map((b, i) => (i === 0 ? { ...b, position: [b.position[0] + tick * 1e-6, b.position[1], b.position[2]] as Board['position'] } : b));
  const doc = { ...from, boards };
  const start = performance.now();
  what(doc);
  return performance.now() - start;
}
function minOf9(what: (doc: SloydDocument) => unknown, from: SloydDocument = DOC): number {
  // 20 warm-ups (fu 1015 (b), as fu 984): with 3, the first guard in the file sometimes ran all 9 cold (a minimum of 3.3 ms against
  // a warm 0.9) and failed alone; the bounds are unchanged.
  for (let i = 0; i < 20; i += 1) move(what, from);
  return Math.min(...Array.from({ length: 9 }, () => move(what, from)));
}

/** The same box with a 3/8" cove on every corner (fu 804): each half key is its prism inside the part's bodies. Measured 2026-12-22,
 *  the clipped pieces memoised per shape (`keySolids.ts`): 3.2 ms; without the memo 11.5. Bound: 3 × the measured, rounded up; it
 *  fails without the memo. */
const EASED_BOUND = 10;
const EASED = keyedBox(boxParts(0.75).map((b) => ({
  ...b,
  profiles: (['min', 'max'] as const).map((from) => {
    const s = { across: 'length', from } as const;
    return { id: `e-${from}`, face: b.angleCuts[0]!.alongFrom, kind: 'cove', size: 0.375, fillet: 0, facing: 'face', run: { start: { side: s, through: 'min' }, end: { side: s, through: 'max' } } } as const;
  }),
})));

/** The same box with a 1/8" chamfer on every corner, cut through Angles (fu 1207 (a)): clipped and memoised as the coves are. */
const CHAMFERED = keyedBox(boxParts(0.75).map((b) => ({
  ...b,
  angleCuts: [...b.angleCuts, ...(['min', 'max'] as const).map((end) => ({
    id: `c-${end}`, ...chamferCut({ face: 'length', from: end, along: 'thickness', alongFrom: miterLongSide(slotMiter(b, end)!, b), legFace: 0.125, legAlong: 0.125 }, b),
  }))],
})));

describe('keys perf: a keyed box moved, its joints and key halves rebuilt inside a frame', () => {
  it('the fixture: four parts, 16 kerfs each, four joints of 8 pairs', () => {
    expect(PARTS.map((b) => miterKeysOf(b).length)).toEqual([16, 16, 16, 16]);
    expect(keyJoints(flatDocument(DOC)).map((j) => j.pairs.length)).toEqual([8, 8, 8, 8]);
  });
  it(`keyJoints per move: at most ${JOINTS_BOUND} ms (the minimum of 9)`, () => {
    const min = minOf9((doc) => keyJoints(flatDocument(doc)));
    if (process.env.KEYS_PERF_LOG) console.log(`KEYS_PERF_JOINTS_MIN ${min.toFixed(3)}`);
    expect(min).toBeLessThanOrEqual(JOINTS_BOUND);
  });
  it(`keyHalves per move (Viewport's memo: one flatten): at most ${HALVES_BOUND} ms (the minimum of 9)`, () => {
    const min = minOf9((doc) => keyHalves(flatDocument(doc)));
    if (process.env.KEYS_PERF_LOG) console.log(`KEYS_PERF_HALVES_MIN ${min.toFixed(3)}`);
    expect(min).toBeLessThanOrEqual(HALVES_BOUND);
  });
  it(`keyHalves per move on coved corners (fu 804): at most ${EASED_BOUND} ms (the minimum of 9)`, () => {
    expect(keyJoints(flatDocument(EASED)).map((j) => j.pairs.length)).toEqual([8, 8, 8, 8]);
    const min = minOf9((doc) => keyHalves(flatDocument(doc)), EASED);
    if (process.env.KEYS_PERF_LOG) console.log(`KEYS_PERF_EASED_MIN ${min.toFixed(3)}`);
    expect(min).toBeLessThanOrEqual(EASED_BOUND);
  });
  it(`keyHalves per move on corners chamfered through Angles (fu 1207 (a)): at most ${EASED_BOUND} ms (the minimum of 9)`, () => {
    expect(keyJoints(flatDocument(CHAMFERED)).map((j) => j.pairs.length)).toEqual([8, 8, 8, 8]);
    const min = minOf9((doc) => keyHalves(flatDocument(doc)), CHAMFERED);
    if (process.env.KEYS_PERF_LOG) console.log(`KEYS_PERF_CHAMFERED_MIN ${min.toFixed(3)}`);
    expect(min).toBeLessThanOrEqual(EASED_BOUND);
  });
});
