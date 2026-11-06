import { describe, expect, it } from 'vitest';
import { createBoard } from './document';
import type { Region } from './types';
import { stile } from './splineFixtures';
import { chamferCut } from './angleCuts';
import { stockFace } from './biscuitSlots';
import { slotMiter } from './miterSlots';
import { cutStops, stopNeed, type FoundCorner, type Side, type SlotPoint } from './splines';

/*
 * Butt biscuits Task 6 (ruling R-P2): a PLAIN side (a stock face, `plain: true`) for the stop rules. `stopNeed` exempts a side's
 * own miter only on a miter side; a plain side keeps EVERY angle cut's plane (a stock face has no own miter) and never reads
 * `slotMiter`. `cutStops` takes the caller's regions (band strips, C9) beside the stock's rectangular cuts.
 */

/** A side on stock face (`face`, `from`) of `b`, chord along `along`; only the fields the stop rules read are meaningful. */
function plainSide(b: Side['b'], end: Side['end'], face: 'length' | 'width' | 'thickness', from: 'min' | 'max', along: 'length' | 'width' | 'thickness', plain: boolean): Side {
  const f = stockFace(b, face, from, along);
  return { b, end, f, o: f.o, u: f.u, v: f.v, n: f.n, r: [0, f.U], q: [0, f.V], dir: 1, ...(plain ? { plain: true as const } : {}) };
}

describe('stopNeed on a plain side (R-P2)', () => {
  const L = stile('L', 'Left', 0, -1);   // 12 long, 1.5 wide, 0.75 thick, a 45° frame miter at each end
  // Mouth points along the length-min end of the broad face, across the whole width: the miter at that end removes the
  // corner on its short-point side, which a plain side must clear by moving inward along the length.
  const pts: SlotPoint[] = [0, 0.75, 1.5].map((y) => ({ du: 0, y, d: 0 }));

  it('the end has a usable miter (the fixture is what the test needs)', () => {
    expect(slotMiter(L, 'min')).not.toBeNull();
  });

  it('a plain side keeps the end miter\'s plane: the short-point corner needs the full width (45°) to clear it', () => {
    expect(stopNeed(plainSide(L, 'min', 'thickness', 'min', 'length', true), 0, 1, pts)).toBeCloseTo(1.5, 9);
  });

  it('a miter side (no `plain`) still exempts its own miter: nothing binds here (the miter planners unchanged)', () => {
    expect(stopNeed(plainSide(L, 'min', 'thickness', 'min', 'length', false), 0, 1, pts)).toBe(0);
  });

  it('a plain side on a SQUARE-ended part with a chamfer never reads `slotMiter` (no own miter to exempt), and keeps the chamfer', () => {
    // A 1/4" chamfer on the width-max, thickness-min edge (along the length): the broad face's points at y = 1.5 lie on it.
    const b0 = createBoard({ id: 'S', name: 'Square', length: 12, width: 1.5, thickness: 0.75 });
    const sq = { ...b0, angleCuts: [{ id: 'c', ...chamferCut({ face: 'width', from: 'max', along: 'thickness', alongFrom: 'min', legFace: 0.25, legAlong: 0.25 }, b0) }] };
    expect(slotMiter(sq, 'min')).toBeNull();
    // Moving along the length never clears a chamfer that runs the whole length: no plane binds (g1 = 0), and nothing throws.
    expect(stopNeed(plainSide(sq, 'min', 'thickness', 'min', 'length', true), 0, 1, pts)).toBe(0);
  });
});

describe('cutStops takes the caller\'s regions (C9)', () => {
  const sq = createBoard({ id: 'S', name: 'Square', length: 12, width: 1.5, thickness: 0.75 });
  const A = plainSide(sq, 'min', 'thickness', 'min', 'length', true);
  const c: FoundCorner = { sides: [A, { ...A }], first: 0 };
  const box = (): Region => ({ length: [0, 12], width: [0.5, 0.7], thickness: [0, 0.3] });
  const pts = (): SlotPoint[] => [{ du: 0, y: 0.5, d: 0 }, { du: 0, y: 0.7, d: 0.3 }];

  it('no regions: no stop', () => {
    expect(cutStops(c, box, pts)).toEqual({ cutStop: [0, 0], cutPart: null });
  });

  it('a strip at the length-min end (an edging 3/4" deep) is cleared from that end, past the strip', () => {
    const strip: Region = { length: [0, 0.75], width: [0, 1.5], thickness: [0, 0.75] };
    const r = cutStops(c, box, pts, () => [strip]);
    expect('cutStop' in r && r.cutStop[0]).toBeCloseTo(0.75, 8);
    expect('cutStop' in r && r.cutStop[1]).toBe(0);
  });
});
