import { afterEach, describe, expect, it, vi } from 'vitest';

/**
 * Joints on featured parts, final review item 6: a judgement inside `notClear` that THROWS counts as meeting (a refusal, never
 * a silent admit) and logs its cause; nothing escapes into a store action. Its own file: the two judges are mocked to throw,
 * on demand, which must not reach `jointClear.test.ts`.
 */
const boom = vi.hoisted(() => ({ view: false, swept: false }));
vi.mock('./featureRegions', async (orig) => {
  const m = await orig<typeof import('./featureRegions')>();
  return { ...m, featureMeetsBox: (...a: Parameters<typeof m.featureMeetsBox>) => { if (boom.view) throw new Error('view boom'); return m.featureMeetsBox(...a); } };
});
vi.mock('./sweep', async (orig) => {
  const m = await orig<typeof import('./sweep')>();
  return { ...m, sweptWasteMeetsBox: (...a: Parameters<typeof m.sweptWasteMeetsBox>) => { if (boom.swept) throw new Error('swept boom'); return m.sweptWasteMeetsBox(...a); } };
});

import { notClear } from './jointClear';
import { dovetailJointZones } from './dovetails';
import { profileView } from './profiles';
import { featuredCases } from './featuredJointFixtures';

afterEach(() => { boom.view = false; boom.swept = false; vi.restoreAllMocks(); });

// Case 3: tails at length max, an arch (a view curve) and a stopped swept roundover, both CLEAR of the zone.
const case3 = () => featuredCases()[2]!.both;

describe('notClear: a judgement that throws counts as meeting, and is logged', () => {
  it('premise: case 3 is clear, its profile swept', () => {
    const b = case3();
    expect(profileView(b).profiles).toHaveLength(1);
    expect(notClear(b, dovetailJointZones(b), [])).toEqual([]);
  });

  it('featureMeetsBox throws: the arch meets the zone; console.error names the cause', () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    boom.view = true;
    const b = case3();
    const z = dovetailJointZones(b);
    expect(notClear(b, z, []).map((n) => [n.kind, n.id])).toEqual([['curve', b.curves[0]!.id]]);
    expect(err).toHaveBeenCalledWith('notClear: featureMeetsBox threw', expect.any(Error));
  });

  it('sweptWasteMeetsBox throws: the swept profile meets the zone; console.error names the cause', () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    boom.swept = true;
    const b = case3();
    expect(notClear(b, dovetailJointZones(b), []).map((n) => [n.kind, n.id])).toEqual([['edge profile', b.profiles[0]!.id]]);
    expect(err).toHaveBeenCalledWith('notClear: sweptWasteMeetsBox threw', expect.any(Error));
  });
});
