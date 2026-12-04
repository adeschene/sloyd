// `sameMortiseBox` (fu 940): moved from `aprons.ts` (fu 931's `sameBox`) so Add apron and Loose tenon the joints share ONE test of
// "the same mortise". A mirrored link-mate writes the same box from its max side.
import { describe, expect, it } from 'vitest';
import { createBoard } from './document';
import type { Mortise } from './types';
import { mortisesAgree, sameMortiseBox } from './mortises';

const leg = createBoard({ name: 'Leg', posture: 'upright', length: 28, width: 1.5, thickness: 1.5, position: [0, 0, 0] });
const m: Mortise = { id: 'a', face: 'width', from: 'max', along: 'length', alongFrom: 'min', station: 26.5, acrossFrom: 'min', inset: 0.75, long: 2, short: 0.25, depth: 0.6875 };

describe('sameMortiseBox', () => {
  it('the same box written from the other side along and across agrees; ids are ignored', () => {
    const flipped: Mortise = { ...m, id: 'b', alongFrom: 'max', station: 28 - 26.5, acrossFrom: 'max', inset: 1.5 - 0.75 };
    expect(sameMortiseBox(leg, m, flipped)).toBe(true);
    expect(mortisesAgree(m, flipped)).toBe(false);
  });
  it('a sixteenth deeper, or another face, is a different box', () => {
    expect(sameMortiseBox(leg, m, { ...m, id: 'b', depth: m.depth! + 1 / 16 })).toBe(false);
    expect(sameMortiseBox(leg, m, { ...m, id: 'b', from: 'min' })).toBe(false);
  });
  it('numbers agree to 1e-9, never exactly', () => {
    expect(mortisesAgree(m, { ...m, station: m.station + 1e-12 })).toBe(true);
    expect(mortisesAgree(m, { ...m, station: m.station + 1e-6 })).toBe(false);
  });
});
