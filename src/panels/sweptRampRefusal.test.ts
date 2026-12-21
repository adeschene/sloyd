import { describe, expect, it } from 'vitest';
import { canonicalRun } from '../document/profiles';
import { apronArch } from '../document/sweepFixtures';
import { profileRefusal } from './curveRefusal';
import type { Board, CurveCut, ProfileCut } from '../document/types';

/**
 * fu 1134 (b) (swept ramps spec S1, S7): a CURVE edit is refused for a ramp only when it puts a stop on an arc. The arched
 * apron (arch from 3" to 27" on its width-min side) with a ramped chamfer on that side from 1" to 29".
 */
const run = canonicalRun({ length: 30, width: 5, thickness: 0.75 }, 'max', { start: { side: { across: 'width', from: 'min' }, from: 'min', at: 1 }, end: { side: { across: 'width', from: 'min' }, from: 'max', at: 1 } });
const apron = (runout: 'ramp' | 'tongue'): Board => ({ ...apronArch, profiles: [{ id: 'p', face: 'max', kind: 'chamfer', size: 0.25, facing: 'face', run, runout } as ProfileCut] });
const shifted = (b: Board, start: number): Board => {
  const c = b.curves[0]! as CurveCut & { start: [number, number]; segments: { type: string; to: [number, number] }[] };
  const arch = { ...c, start: [start, 0] as [number, number], segments: [{ ...c.segments[0]!, to: [start + 24, 0] as [number, number] }, { ...c.segments[1]!, to: [start, 0] as [number, number] }] };
  return { ...b, curves: [arch as CurveCut] };
};

describe('swept ramps: the Curves row', () => {
  it('moving the arch with both stops still on straight chords is allowed', () => {
    for (const k of ['ramp', 'tongue'] as const) {
      const b = apron(k);
      expect(profileRefusal(b, shifted(b, 4))).toBeNull();
    }
  });
  it('moving the arch under a stop is refused, in the stop-on-a-curve words', () => {
    const b = apron('ramp');
    expect(profileRefusal(b, shifted(b, 0.5))).toBe('The chamfer has a ramp stop on a curve, which needs a straight edge — set its Stops to Routed first.');
    const t = apron('tongue');
    expect(profileRefusal(t, shifted(t, 0.5))).toBe("The chamfer has a lamb's tongue stop on a curve, which needs a straight edge — set its Stops to Routed first.");
  });
});
