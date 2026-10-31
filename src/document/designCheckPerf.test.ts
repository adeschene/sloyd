import { describe, expect, it } from 'vitest';
import { checkDesign } from './designCheck';
import type { DesignLimits } from './designCheck';
import { hallTable } from './hallTableFixture';

/**
 * The design checks on a CURVED table (AI-curves plan Task 4, fu 363). Curved parts are measured on their real bodies, which
 * costs more than the boxes they used to be read as. The fixture is a hall table: two arched aprons, two box aprons, four
 * legs and a top with four r = 2 corners (hallTableFixture.ts). One call is `checkDesign` over a fresh document, the
 * MINIMUM of 9 runs (load only inflates a run; the first run is cold and never the minimum).
 *
 * Measured 2026-10-31 (minimum of 9, two runs each): before any curve check change (commit 3342cffb, the curves ignored)
 * 0.4 / 0.4 ms; after (Tasks 1-3) 3.1 / 3.4 ms. The bound is ⌈after × 1.25⌉ = 5 ms, so the 40 ms default (the house floor,
 * `curvesPerf.test.ts`): it catches an order-of-magnitude regression (bodies rebuilt per pair, say), not noise.
 */
const NO_LIMITS: DesignLimits = { width: null, depth: null, height: null, maxParts: 100 };
const BOUND_MS = 40;

describe('design checks on a curved table', () => {
  it('the fixture is curved as it claims (final review M2): an inert curve path cannot pass fast', () => {
    const curves = Object.fromEntries(hallTable().boards.map((b) => [b.name, b.curves.length]));
    expect(curves).toEqual({ 'Leg FL': 0, 'Leg FR': 0, 'Leg BL': 0, 'Leg BR': 0, 'Apron F': 1, 'Apron B': 0, 'Apron L': 1, 'Apron R': 0, Top: 4 });
  });

  it(`take under ${BOUND_MS} ms (minimum of 9)`, () => {
    const times: number[] = [];
    for (let i = 0; i < 9; i++) {
      const doc = hallTable();
      const start = performance.now();
      const out = checkDesign(doc, NO_LIMITS);
      times.push(performance.now() - start);
      expect(out).toEqual([]);
    }
    expect(Math.min(...times)).toBeLessThan(BOUND_MS);
  });
});
