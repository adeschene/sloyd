import { describe, expect, it } from 'vitest';
import { createBoard, partGeometry } from './document';
import type { Board, CurveCut, ProfileCut } from './types';
import { cutoutCurve, handholdCurve, type CutoutFields } from './curves';
import { profileFaults } from './profiles';
import { bodyVolume } from './bodies';
import { profileFaultNote, profileFaultText } from './curveText';
import { curveEditRefusal, profileAddRefusal, profileRefusal, PROFILE_REFUSAL } from '../panels/curveRefusal';

// fu 1156 (c), (d) (opening runs meet spec R1–R5): runs round openings judged against each other and the other openings.
const A: CutoutFields = { through: 'thickness', along: 'length', from: 'min', side: 'min', at: 5, inset: 3, length: 4, width: 2, radius: 0.5 };
const cut = (f: Partial<CutoutFields>, id: string, more: Partial<CurveCut> = {}): CurveCut => ({ ...cutoutCurve({ ...A, ...f }), id, ...more });
const run = (id: string, over: Partial<ProfileCut> = {}): ProfileCut => ({ id, face: 'max', kind: 'roundover', size: 0.25, fillet: 0, facing: 'face', run: { around: 'h' }, ...over } as ProfileCut);
const part = (curves: CurveCut[], profiles: ProfileCut[]): Board => createBoard({ id: 'e', name: 'Panel', length: 16, width: 6, thickness: 0.75, curves, profiles });
const kinds = (b: Board, id = 'p') => profileFaults(b, b.profiles.find((x) => x.id === id)!).map((f) => f.kind);
const volume = (b: Board) => partGeometry(b).bodies.reduce((s, x) => s + bodyVolume(x), 0);
/** A second cut-out `gap` past A's max end (A runs 3..7 along the length). */
const past = (gap: number, more: Partial<CurveCut> = {}) => cut({ at: 7 + gap + 2 }, 'k', more);

describe('two runs round one opening on one face overlap (R1)', () => {
  it('each names the other, and neither builds', () => {
    const b = part([cut({}, 'h')], [run('p'), run('q', { kind: 'chamfer', size: 0.375 } as Partial<ProfileCut>)]);
    expect(profileFaults(b, b.profiles[0]!)).toContainEqual({ kind: 'overlap', other: 'q' });
    expect(profileFaults(b, b.profiles[1]!)).toContainEqual({ kind: 'overlap', other: 'p' });
    expect(volume(b)).toBeCloseTo(volume(part([cut({}, 'h')], [])), 9);
  });
  it('two identical ones too', () => {
    const b = part([cut({}, 'h')], [run('p'), run('q')]);
    expect(kinds(b)).toEqual(['overlap']);
  });
  it('opposite faces do not', () => {
    const b = part([cut({}, 'h')], [run('p'), run('q', { face: 'min' })]);
    expect(kinds(b)).toEqual([]);
    expect(kinds(b, 'q')).toEqual([]);
  });
  it('runs round two different openings far apart do not', () => {
    const b = part([cut({}, 'h'), past(2)], [run('p'), run('q', { run: { around: 'k' } } as Partial<ProfileCut>)]);
    expect(kinds(b)).toEqual([]);
    expect(kinds(b, 'q')).toEqual([]);
  });
});

describe("a run's band meeting another opening (R2)", () => {
  it('a cut-out 1/8" past the end, under a 1/4" roundover, is met', () => {
    expect(kinds(part([cut({}, 'h'), past(0.125)], [run('p')]))).toEqual(['meets-opening']);
  });
  it('one 3/8" past is not', () => {
    expect(kinds(part([cut({}, 'h'), past(0.375)], [run('p')]))).toEqual([]);
  });
  it('touching is meeting (no wall): the band\'s front exactly on the other opening', () => {
    expect(kinds(part([cut({}, 'h'), past(0.25)], [run('p')]))).toEqual(['meets-opening']);
    expect(kinds(part([cut({}, 'h'), past(0.26)], [run('p')]))).toEqual([]);
  });
  it('before the min end, and across the width, alike', () => {
    expect(kinds(part([cut({}, 'h'), cut({ at: 3 - 0.125 - 1, length: 2 }, 'k')], [run('p')]))).toEqual(['meets-opening']);
    expect(kinds(part([cut({}, 'h'), cut({ at: 3 - 0.375 - 1, length: 2 }, 'k')], [run('p')]))).toEqual([]);
    expect(kinds(part([cut({}, 'h'), cut({ inset: 4 + 0.125 + 0.5, width: 1, radius: 0.25 }, 'k')], [run('p')]))).toEqual(['meets-opening']);
    expect(kinds(part([cut({}, 'h'), cut({ inset: 4 + 0.375 + 0.5, width: 1, radius: 0.25 }, 'k')], [run('p')]))).toEqual([]);
  });
  it('measured from the max ends alike (mirrored fields)', () => {
    // A mirrored: centre 11 from the max end is 5 from the min end; the same 1/8" gap.
    const Am = cut({ from: 'max', at: 11, side: 'max', inset: 3 }, 'h');
    expect(kinds(part([Am, cut({ from: 'max', at: 16 - (7 + 0.125 + 2), side: 'max', inset: 3 }, 'k')], [run('p')]))).toEqual(['meets-opening']);
  });
  it('a handhold is an opening too, and a run round it meets a cut-out', () => {
    const hh: CurveCut = { ...handholdCurve({ through: 'thickness', along: 'length', from: 'min', side: 'min', at: 9.125 + 0.5, inset: 3, length: 5, width: 1.5 }), id: 'k' };
    expect(kinds(part([cut({}, 'h'), hh], [run('p')]))).toEqual(['meets-opening']);
    expect(kinds(part([cut({}, 'h'), hh], [run('q', { run: { around: 'k' } } as Partial<ProfileCut>)]), 'q')).toEqual(['meets-opening']);
  });
  it('a pocket open on the run\'s face is met; one on the far face is not', () => {
    expect(kinds(part([cut({}, 'h'), past(0.125, { recess: { face: 'max', depth: 0.25 } })], [run('p')]))).toEqual(['meets-opening']);
    expect(kinds(part([cut({}, 'h'), past(0.125, { recess: { face: 'min', depth: 0.25 } })], [run('p')]))).toEqual([]);
  });
  it('an opening wider than the band, whose corners all lie outside it, is met (the front\'s own points in it)', () => {
    const wide = cut({ at: 7 + 0.125 + 1, length: 2, inset: 3, width: 5, radius: 0.25 }, 'k');
    expect(kinds(part([cut({}, 'h'), wide], [run('p')]))).toEqual(['meets-opening']);
  });
  it('a met run builds nothing', () => {
    expect(volume(part([cut({}, 'h'), past(0.125)], [run('p')]))).toBeCloseTo(volume(part([cut({}, 'h'), past(0.125)], [])), 9);
  });
});

describe('words and refusals (R3, R4)', () => {
  it('the fault, the note, the Add refusal, a curve edit\'s refusal', () => {
    expect(profileFaultText({ kind: 'meets-opening' })).toBe('its band runs into another opening');
    expect(profileFaultNote({ kind: 'meets-opening' })).toBe('Its band runs into another opening.');
    expect(PROFILE_REFUSAL['meets-opening']).toBe('Runs into another opening — reduce the size first.');
    expect(curveEditRefusal({ kind: 'meets-opening' }, run('p'))).toBe('The roundover would run into another opening — reduce the roundover first.');
  });
  it('adding a run that meets, or a second round one opening, is refused', () => {
    const near = part([cut({}, 'h'), past(0.125)], []);
    expect(profileAddRefusal(near, run('p'))).toBe('Runs into another opening — reduce the size first.');
    const one = part([cut({}, 'h')], [run('p')]);
    expect(profileAddRefusal(one, run('q'))).toBe('Overlaps another profile on this edge — move it first.');
  });
  it('moving the other opening into the band is refused, naming the profile', () => {
    const before = part([cut({}, 'h'), past(0.5)], [run('p')]);
    const after = part([cut({}, 'h'), past(0.125)], [run('p')]);
    expect(profileRefusal(before, after)).toBe('The roundover would run into another opening — reduce the roundover first.');
    expect(profileRefusal(before, part([cut({}, 'h'), past(0.4)], [run('p')]))).toBeNull();
  });
});
