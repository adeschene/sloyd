import { describe, expect, it } from 'vitest';
import { squareStoolDocument } from './stoolFixture';
import { applyApronPlan } from './apronTenonsFixture';
import { apronPlan, type ApronOptions } from './aprons';
import { flatDocument, worldParts } from './document';
import type { Board, SloydDocument } from './types';
import { dowelJoints } from './dowelJoints';

/**
 * `dowelJoints` on a HOLE-HEAVY project (fu 706): it runs on every `checkDesign`. Eight square stools side by side, each with four
 * aprons of four 1/4" dowels an end: 72 parts, 512 dowel rows, 64 joints. One call is `dowelJoints` over the flattened document,
 * the MINIMUM of 9 runs after 3 warm-up runs (load only inflates a run).
 *
 * Measured 2026-12-07 (minimum of 9): 11.8 / 12.6 ms (about 40% of `checkDesign`'s 30 ms on the same document); each row's mouth
 * (`dowelMouth`, its `cutEntry`) about 7 µs, and memoising it per call (fu 692's hoist) bought about 6%, not taken. The bound is the
 * house floor, 40 ms (`curvesPerf.test.ts`): it catches an order-of-magnitude regression (pairs compared without the bounds
 * gate, say), not noise. Perf guards are lowered only, never raised (inv 50).
 */
const BOUND_MS = 40;
const D: ApronOptions = { top: 16, width: 3, thickness: 0.75, dowels: 4, diameter: 1 / 4, legDepth: 5 / 16, apronDepth: 1 };

function dowelledStool(): SloydDocument {
  let doc = squareStoolDocument();
  const id = (n: string) => worldParts(doc).find((b) => b.name === n)!.id;
  for (const [a, b, top] of [['Front right', 'Front left', 16], ['Back right', 'Back left', 16], ['Front right', 'Back right', 12], ['Front left', 'Back left', 12]] as const) {
    const p = apronPlan(doc, [id(a), id(b)], { ...D, top });
    if (typeof p === 'string') throw new Error(p);
    doc = applyApronPlan(doc, p);
  }
  return doc;
}

describe('dowelJoints on a hole-heavy project (fu 706)', () => {
  const one = dowelledStool();
  const boards: Board[] = [];
  for (let k = 0; k < 8; k += 1) {
    for (const b of one.boards as Board[]) boards.push({ ...b, id: `${b.id}-${k}`, name: `${b.name} ${k}`, position: [b.position[0] + 20 * k, b.position[1], b.position[2]] });
  }
  const flat = flatDocument({ ...one, boards });

  it('the fixture is as heavy as it claims: 72 parts, 512 dowel rows, 64 joints', () => {
    expect(flat.boards).toHaveLength(72);
    expect(flat.boards.reduce((n, b) => n + b.holes.length, 0)).toBe(512);
    expect(dowelJoints(flat)).toHaveLength(64);
  });

  it(`takes under ${BOUND_MS} ms (minimum of 9)`, () => {
    for (let i = 0; i < 3; i += 1) dowelJoints(flat);
    const times: number[] = [];
    for (let i = 0; i < 9; i += 1) {
      const start = performance.now();
      dowelJoints(flat);
      times.push(performance.now() - start);
    }
    expect(Math.min(...times)).toBeLessThan(BOUND_MS);
  });
});
