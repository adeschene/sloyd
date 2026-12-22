import { describe, expect, it } from 'vitest';
import { createDocument, flatDocument } from '../document/document';
import type { Board, SloydDocument } from '../document/document';
import { looseCarcase } from '../document/looseTenonFixtures';
import { tenonStoolDocument } from '../document/apronTenonsFixture';
import { applyLooseTenons, looseTenonPlan } from '../document/looseTenonPlan';
import { hasLooseCandidates, looseTenonHalves, looseTenonJoints } from '../document/looseTenons';
import { worldParts } from '../document/tree';

/**
 * Loose tenon halves drag performance (fu 909, 910; loose tenon callouts spec §5.3; inv 50). Viewport's memo rebuilds the halves
 * per DOCUMENT (one flatten, then `looseTenonHalves`), and a gizmo drag writes the document every pointer move. The gate
 * (`hasBlindMortise`) is weak: every tenoned-apron table's legs carry blind, step-free mortises, so such a project, with no loose
 * tenon at all, pays the recogniser (`mortiseJoints` claims first, then each candidate's `mortiseFaults`) on every frame.
 *
 * Fixtures: (a) the tenoned stool (`tenonStoolDocument`: 8 blind leg mortises seated by cut tenons, no loose pair); (b) a 3/4"
 * carcase with a divider, loose-tenoned by the planner at Auto. Each run MOVES one part by a micro-inch (a new document: a drag
 * frame), then flattens once and builds the halves as the memo does. The MINIMUM of 9 runs after 300 warm-ups (3 left the stool's
 * minimum bimodal, 0.4 or 1.5 ms run to run: JIT warm-up, not the code; by 2026-12-22 so did 20, 0.3 or 1.0–1.6 ms on unchanged
 * code, fu 1181: at 300, seven runs 0.24–0.69 ms, and with the pre-check removed 1.33–1.54 ms, so the bound still tells them apart).
 *
 * Measured 2026-12-01 (this file alone, `uptime` 1-min load about 2, `LOOSE_PERF_LOG=1` with `--silent=false` prints both minima).
 * BEFORE `looseTenonJoints`' geometric pre-check (`someLoosePair`): the stool 1.76–2.13 ms (median 1.98), nearly all of it
 * `mortiseJoints` (1.59 ms alone) claiming the cut tenons' mortises, paid by a project with no loose tenon on every frame.
 * After it, seven runs:
 * - stool: 0.253, 0.265, 0.270, 0.272, 0.273, 0.301, 0.314 — median 0.272 → 3× = 0.82 → 1 ms.
 * - carcase: 1.948, 2.070, 2.109, 2.151, 2.214, 2.283, 2.293 — median 2.151 → 3× = 6.45 → 7 ms (the pre-check costs it about
 *   0.35 ms: it builds each candidate's world half once more; recorded, fu 910).
 * Mutation (the pre-check removed), three runs: the stool 1.70, 3.19, 1.55 ms — FAILS its bound. Lowered only, never raised (inv 50).
 */
const STOOL_BOUND = 1;
const CARCASE_BOUND = 7;

function carcase(): SloydDocument {
  const doc: SloydDocument = { ...createDocument('Carcase'), boards: looseCarcase({ divider: true }) };
  const p = looseTenonPlan(doc, doc.boards.map((b) => b.id), { thickness: null, width: null, depth: null, count: null, domino: null, material: null });
  if (typeof p === 'string') throw new Error(p);
  return applyLooseTenons(doc, p);
}
const STOOL = tenonStoolDocument();
const CARCASE = carcase();

let tick = 0;
/** One drag frame: a new document whose first stored part moved by a micro-inch, then `what` on it, timed. */
function move(doc0: SloydDocument, what: (doc: SloydDocument) => unknown): number {
  tick += 1;
  const boards = (doc0.boards as Board[]).map((b, i) => (i === 0 ? { ...b, position: [b.position[0] + tick * 1e-6, b.position[1], b.position[2]] as Board['position'] } : b));
  const doc = { ...doc0, boards };
  const start = performance.now();
  what(doc);
  return performance.now() - start;
}
function minOf9(doc: SloydDocument, what: (doc: SloydDocument) => unknown): number {
  for (let i = 0; i < 300; i += 1) move(doc, what);
  return Math.min(...Array.from({ length: 9 }, () => move(doc, what)));
}
const memo = (doc: SloydDocument) => looseTenonHalves(flatDocument(doc));

describe('loose halves perf: the Viewport memo per drag frame', () => {
  it('the fixtures: the stool has candidates and no loose joint; the carcase six joints', () => {
    expect(hasLooseCandidates(flatDocument(STOOL))).toBe(true);
    expect(looseTenonJoints(flatDocument(STOOL))).toEqual([]);
    expect(worldParts(STOOL).length).toBeGreaterThan(4);
    expect(looseTenonJoints(flatDocument(CARCASE)).length).toBe(6);
  });
  it(`the tenoned stool (no loose pair): at most ${STOOL_BOUND} ms (the minimum of 9)`, () => {
    const min = minOf9(STOOL, memo);
    if (process.env.LOOSE_PERF_LOG) console.log(`LOOSE_PERF_STOOL_MIN ${min.toFixed(3)}`);
    expect(min).toBeLessThanOrEqual(STOOL_BOUND);
  });
  it(`the loose-tenoned carcase: at most ${CARCASE_BOUND} ms (the minimum of 9)`, () => {
    const min = minOf9(CARCASE, memo);
    if (process.env.LOOSE_PERF_LOG) console.log(`LOOSE_PERF_CARCASE_MIN ${min.toFixed(3)}`);
    expect(min).toBeLessThanOrEqual(CARCASE_BOUND);
  });
});
