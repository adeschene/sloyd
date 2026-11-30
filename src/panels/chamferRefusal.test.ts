import { describe, expect, it } from 'vitest';
import { profileFaults } from '../document/profiles';
import { apronArch } from '../document/sweepFixtures';
import type { Board, ProfileCut } from '../document/types';
import { PROFILE_REFUSAL, curveEditRefusal, profileRefusal } from './curveRefusal';

const WORDS = 'A chamfer the whole length of a straight edge is an Angles chamfer — stop it short of an end, or add it under Angles.';
const CURVE_WORDS = 'The chamfer would run the whole length of a straight edge — stop it short of an end first.';
const FRONT = { across: 'width', from: 'min' } as const;
const full: ProfileCut = { id: 'p1', face: 'max', kind: 'chamfer', size: 0.25, facing: 'face', run: { start: { side: FRONT, through: 'min' }, end: { side: { ...FRONT }, through: 'max' } } };

describe('chamfer-full in the panel words (fu 275, task 2; spec C4)', () => {
  it('the Profiles row refusal', () => {
    expect(PROFILE_REFUSAL['chamfer-full']).toBe(WORDS);
  });
  it('a curve edit (here: deleting the arch) that straightens the side under a following End to end chamfer ADDS chamfer-full: refused (inv 53)', () => {
    const arch: Board = { ...apronArch, profiles: [full] };
    const noArch: Board = { ...arch, curves: [] };
    expect(profileFaults(arch, full)).toEqual([]);
    expect(profileFaults(noArch, full)).toEqual([{ kind: 'chamfer-full' }]);
    // Copy review fu 897 (I-1): in Curves the remedy is aimed at the chamfer, never the row's "add it under Angles".
    expect(profileRefusal(arch, noArch)).toBe(CURVE_WORDS);
    expect(curveEditRefusal({ kind: 'chamfer-full' }, full)).toBe(CURVE_WORDS);
  });
});
