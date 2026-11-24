import { describe, expect, it } from 'vitest';
import { createBoard } from './document';
import { biscuitSlotFaults } from './biscuitSlotFaults';
import type { BiscuitSlot, RectTenon } from './types';

/**
 * Code review R10: a slot meets a RECT tenon by inv 67's ONE `clear` zone (the slab from the shoulder's DEEPEST corner to the
 * end), never the round tenon's `tenonZone` (from the end's centre depth). They agree on a square end; on a mitered tip the
 * round zone stops short, and a slot in the shoulder's waste was reported by neither side (`rectTenonFaults` leaves slots to
 * the slot's decider).
 */
// A 20 x 6 x 1 rail, its max end mitered at 45° across the width (tip at x = 20 - y), a 3" rect tenon there: the shoulder
// runs x = 17 - y, so its deepest corner is at x = 11 (y = 6); the round zone would start at 14.
const b0 = createBoard({ length: 20, width: 6, thickness: 1, angleCuts: [{ id: 'mi', kind: 'miter', face: 'length', from: 'max', along: 'width', alongFrom: 'min', points: [[0, 0], [6, 6]] }] });
const t: RectTenon = { id: 'rt', end: 'max', length: 3, width: 1, widthFrom: 'min', widthInset: 1, thickness: 0.4, thicknessFrom: 'min', thicknessInset: 0.3 };
const slot = (inset: number): BiscuitSlot => ({ id: 'bs', face: 'thickness', from: 'max', along: 'width', alongFrom: 'max', station: 1.5, long: 1.5, acrossFrom: 'min', inset, short: 0.157, depth: 0.35, biscuit: 'H9' });

describe('a slot in a mitered rect tenon\'s shoulder waste (code review R10)', () => {
  it('the slot alone is clean (the fixture places it in sound wood)', () => {
    expect(biscuitSlotFaults({ ...b0, biscuitSlots: [slot(13.4)] }, slot(13.4), [])).toEqual([]);
  });
  it('inside the round zone it meets (the zone test itself works)', () => {
    expect(biscuitSlotFaults({ ...b0, rectTenons: [t], biscuitSlots: [slot(14.2)] }, slot(14.2), [])).toEqual(['meets']);
  });
  it('between the deepest shoulder corner and the round zone it meets too', () => {
    expect(biscuitSlotFaults({ ...b0, rectTenons: [t], biscuitSlots: [slot(13.4)] }, slot(13.4), [])).toEqual(['meets']);
  });
});
