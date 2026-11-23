import { describe, expect, it } from 'vitest';
import { boardBodies, bodyVolume } from './bodies';
import { profileFaults } from './profiles';
import { archCurve } from './curves';
import { createBoard } from './document';
import type { ProfileCut } from './types';

// Code review R7b (fu 878 G-a): the truncated skeleton has edge events only, so two NON-adjacent stretches of a loop — an
// arch's crown and the edge under it — offset into each other unnoticed once the neck between them is narrower than twice
// the profile's reach: the swept bodies overlapped (at a 0.4" neck, 2.3 in³ counted twice), the weight read high (inv 63),
// and no fault was reported. Now the wavefront crossing itself is the skeleton's null: too tight, decided once for the
// fault decider and the build alike.

const part = (neck: number, kind: 'roundover' | 'cove', fillet: number) => createBoard({
  length: 30, width: 3, thickness: 0.75,
  curves: [{ id: 'a1', ...archCurve({ through: 'thickness', along: 'length', side: 'min', from: 'min', start: 3, span: 24, rise: 3 - neck }) }],
  profiles: [{ id: 'p1', face: 'max', kind, size: 0.25, fillet, facing: 'face', run: { loop: true } } as ProfileCut],
});
const volume = (b: ReturnType<typeof part>) => boardBodies(b).reduce((s, x) => s + bodyVolume(x), 0);

describe('a loop profile under a narrow neck (code review R7b)', () => {
  it.each([['roundover', 0], ['roundover', 1 / 16], ['cove', 0], ['cove', 1 / 16]] as const)('%s, fillet %s: too tight below twice the reach, and never double-counted above it', (kind, fillet) => {
    const reach = 0.25 + fillet;
    let last = Infinity;
    for (const neck of [1, 0.75, 0.625, 0.5, 0.45, 0.4]) {
      const b = part(neck, kind, fillet);
      const tight = profileFaults(b, b.profiles[0]!).some((f) => f.kind === 'too-tight');
      if (neck < 2 * reach - 1e-9) expect(tight, `neck ${neck}`).toBe(true);
      if (!tight) {
        // Less wood as the neck narrows (each step removes about 1.2 in³ under the crown); overlapping bodies stalled it.
        const v = volume(b);
        expect(v, `neck ${neck}`).toBeLessThan(last - 0.05);
        last = v;
      }
    }
  });
  it('a wide neck is untouched: no fault', () => {
    const b = part(1, 'roundover', 1 / 16);
    expect(profileFaults(b, b.profiles[0]!)).toEqual([]);
  });
});
