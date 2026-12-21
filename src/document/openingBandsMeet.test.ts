import { describe, expect, it } from 'vitest';
import { createBoard, partGeometry } from './document';
import type { Board, CurveCut, ProfileCut } from './types';
import { archCurve, cutoutCurve, type CutoutFields } from './curves';
import { fallbackCause, geometryBoard, profileFaults, stopFallsBack } from './profiles';
import { bodyVolume } from './bodies';
import { profileFaultNote, profileFaultText, runsStraightNote } from './curveText';
import { curveEditRefusal, profileAddRefusal, profileRefusal, PROFILE_REFUSAL } from '../panels/curveRefusal';

// fu 1166 (a), (b): a run's band round an opening against the bands of the OTHER profiles on its face.
const A: CutoutFields = { through: 'thickness', along: 'length', from: 'min', side: 'min', at: 5, inset: 3, length: 4, width: 2, radius: 0.5 };
const cut = (f: Partial<CutoutFields>, id: string, more: Partial<CurveCut> = {}): CurveCut => ({ ...cutoutCurve({ ...A, ...f }), id, ...more });
const run = (id: string, over: Partial<ProfileCut> = {}): ProfileCut => ({ id, face: 'max', kind: 'roundover', size: 0.25, fillet: 0, facing: 'face', run: { around: 'h' }, ...over } as ProfileCut);
const k = (over: Partial<ProfileCut> = {}) => run('q', { run: { around: 'k' }, ...over } as Partial<ProfileCut>);
const part = (curves: CurveCut[], profiles: ProfileCut[]): Board => createBoard({ id: 'e', name: 'Panel', length: 16, width: 6, thickness: 0.75, curves, profiles });
const faults = (b: Board, id = 'p') => profileFaults(b, b.profiles.find((x) => x.id === id)!);
const kinds = (b: Board, id = 'p') => faults(b, id).map((f) => f.kind);
const volume = (b: Board) => partGeometry(b).bodies.reduce((s, x) => s + bodyVolume(x), 0);
/** A second cut-out `gap` past A's max end (A runs 3..7 along the length, 2..4 across the width). */
const past = (gap: number, more: Partial<CurveCut> = {}) => cut({ at: 7 + gap + 2 }, 'k', more);
/** A roundover on the width's min edge, stopped between two stations of the length (End to end without them). */
const edge = (over: Partial<ProfileCut> = {}, from?: number, to?: number): ProfileCut => {
  const side = { across: 'width', from: 'min' } as const;
  const end = (e: 'min' | 'max', at?: number) => (at === undefined ? { side, through: e } : { side, at, from: 'min' });
  return run('q', { run: { start: end('min', from), end: end('max', to) }, ...over } as Partial<ProfileCut>);
};

describe('bands round two different openings (fu 1166 (a))', () => {
  it('two 1/4" bands over a 3/8" wall run into each other: each names the other, neither builds', () => {
    const b = part([cut({}, 'h'), past(0.375)], [run('p'), k()]);
    expect(faults(b)).toEqual([{ kind: 'meets-profile', other: 'q' }]);
    expect(faults(b, 'q')).toEqual([{ kind: 'meets-profile', other: 'p' }]);
    expect(volume(b)).toBeCloseTo(volume(part([cut({}, 'h'), past(0.375)], [])), 9);
  });
  it('touching is allowed: a 1/2" wall takes both, a hair less does not', () => {
    expect(kinds(part([cut({}, 'h'), past(0.5)], [run('p'), k()]))).toEqual([]);
    expect(kinds(part([cut({}, 'h'), past(0.49)], [run('p'), k()]))).toEqual(['meets-profile']);
  });
  it('the reaches add: 1/8" beside 1/4" over the 3/8" wall is clean', () => {
    const b = part([cut({}, 'h'), past(0.375)], [run('p'), k({ size: 0.125 })]);
    expect(kinds(b)).toEqual([]);
    expect(kinds(b, 'q')).toEqual([]);
  });
  it('across the width alike', () => {
    const above = (gap: number) => cut({ inset: 4 + gap + 0.5, width: 1, radius: 0.25 }, 'k');
    expect(kinds(part([cut({}, 'h'), above(0.375)], [run('p'), k()]))).toEqual(['meets-profile']);
    expect(kinds(part([cut({}, 'h'), above(0.5)], [run('p'), k()]))).toEqual([]);
  });
  it('corner to corner is judged on the rounded fronts, not their boxes', () => {
    // The boxes grown by 1/4" overlap by 0.1" each way; the fronts' rounded corners are well apart.
    const diag = cut({ at: 7 + 0.4 + 1, inset: 4 + 0.4 + 0.5, length: 2, width: 1, radius: 0.45 }, 'k');
    const b = part([cut({}, 'h'), diag], [run('p'), k()]);
    expect(kinds(b)).toEqual([]);
    expect(kinds(b, 'q')).toEqual([]);
    const nearer = part([cut({}, 'h'), cut({ at: 7 + 0.05 + 1, inset: 4 + 0.05 + 0.5, length: 2, width: 1, radius: 0.45 }, 'k')], [run('p'), k()]);
    expect(kinds(nearer)).toEqual(['meets-profile']);
  });
  it('near a corner both ways round agree, at every gap (either one alone may hold the separating line)', () => {
    let met = 0;
    // Round each pair's own touching gap: (0.5 + r + g)·√2 = 0.5 + 0.25 + r + size.
    for (let i = -40; i <= 40; i++) for (const [r, size] of [[0.45, 0.25], [0.25, 0.125], [0.25, 0.25]] as const) {
      const g = (0.75 + r + size) / Math.SQRT2 - 0.5 - r + i / 5000;
      const b = part([cut({}, 'h'), cut({ at: 7 + g + 1, inset: 4 + g + 0.5, length: 2, width: 1, radius: r }, 'k')], [run('p'), k({ size })]);
      const [one, two] = [kinds(b), kinds(b, 'q')];
      expect(two, `gap ${g}, radius ${r}`).toEqual(one);
      if (one.length) met++;
    }
    expect(met).toBeGreaterThan(0);
    expect(met).toBeLessThan(81 * 3);
  });
  it('opposite faces never meet', () => {
    const b = part([cut({}, 'h'), past(0.375)], [run('p'), k({ face: 'min' })]);
    expect(kinds(b)).toEqual([]);
    expect(kinds(b, 'q')).toEqual([]);
  });
  it("a pocket's mouth is an opening too", () => {
    expect(kinds(part([cut({}, 'h'), past(0.375, { recess: { face: 'max', depth: 0.5 } })], [run('p'), k()]))).toEqual(['meets-profile']);
  });
});

describe('a band round an opening against an edge profile (fu 1166 (b))', () => {
  const near = (gap: number) => cut({ inset: gap + 1 }, 'h');   // the opening's edge `gap` from the width's min edge
  it('a 1/4" roundover each over 3/8" of wood: the run round the opening is faulted, the edge profile is not', () => {
    const b = part([near(0.375)], [run('p'), edge()]);
    expect(faults(b)).toEqual([{ kind: 'meets-profile', other: 'q' }]);
    expect(faults(b, 'q')).toEqual([]);
    expect(volume(b)).toBeCloseTo(volume(part([near(0.375)], [edge()])), 9);
  });
  it('touching is allowed at 1/2"', () => {
    expect(kinds(part([near(0.5)], [run('p'), edge()]))).toEqual([]);
    expect(kinds(part([near(0.49)], [run('p'), edge()]))).toEqual(['meets-profile']);
  });
  it('an edge profile stopped short of the opening does not reach it', () => {
    expect(kinds(part([near(0.375)], [run('p'), edge({}, 8, 14)]))).toEqual([]);
    expect(kinds(part([near(0.375)], [run('p'), edge({}, 6, 14)]))).toEqual(['meets-profile']);
  });
  it('a short stopped one opposite the middle of the opening\'s straight side is met', () => {
    expect(kinds(part([near(0.375)], [run('p'), edge({}, 4.5, 5.5)]))).toEqual(['meets-profile']);
  });
  it("the edge profile's own reach is the one measured from the edge", () => {
    expect(kinds(part([near(0.4)], [run('p'), edge({ size: 0.125 })]))).toEqual([]);
    expect(kinds(part([near(0.35)], [run('p'), edge({ size: 0.125 })]))).toEqual(['meets-profile']);
  });
  const bite = (r: number): CurveCut => ({ ...archCurve({ through: 'thickness', along: 'length', side: 'min', from: 'min', start: 5 - r, span: 2 * r, rise: r }), id: 'n' });
  it('a stop too tight for a notch runs straight past it, and is judged where it is cut', () => {
    const b = part([near(0.6), bite(0.2)], [run('p'), edge({}, 1, 14)]);
    expect(stopFallsBack(b, b.profiles[1]!)).toBe(true);
    expect(kinds(b)).toEqual([]);          // following, it would pass 0.15" from the band at the notch's crown
  });
  it('a stop that would meet the band only by following its notch runs straight, and says why', () => {
    const b = part([near(0.9), bite(0.5)], [run('p'), edge({}, 1, 14)]);
    expect(kinds(b)).toEqual([]);
    expect(stopFallsBack(b, b.profiles[1]!)).toBe(true);
    expect(fallbackCause(geometryBoard(b).curves.find((c) => c.id === 'q')!)).toBe('meets-profile');
    const far = part([near(1.2), bite(0.5)], [run('p'), edge({}, 1, 14)]);
    expect(stopFallsBack(far, far.profiles[1]!)).toBe(false);
  });
  it('an All round profile is judged on every edge', () => {
    const loop = run('q', { run: { loop: true } } as unknown as Partial<ProfileCut>);
    expect(kinds(part([near(0.375)], [run('p'), loop]))).toEqual(['meets-profile']);
    expect(kinds(part([near(0.625)], [run('p'), loop]))).toEqual([]);
  });
  it('the other face alike clean', () => {
    expect(kinds(part([near(0.375)], [run('p'), edge({ face: 'min' })]))).toEqual([]);
  });
});

describe('words and refusals', () => {
  const f = { kind: 'meets-profile', other: 'q' } as const;
  it('the fault, the note, the refusals', () => {
    expect(profileFaultText(f)).toBe('its band runs into another profile');
    expect(profileFaultNote(f)).toBe('Its band runs into another profile.');
    expect(runsStraightNote('meets-profile')).toBe('Runs straight: it would run into another profile if it followed the curve.');
    expect(PROFILE_REFUSAL['meets-profile']).toBe('Runs into another profile — reduce the size first.');
    expect(curveEditRefusal(f, run('p'))).toBe('The roundover would run into another profile — reduce the roundover first.');
  });
  it('adding either one is refused, in the words of the one it would fault', () => {
    expect(profileAddRefusal(part([cut({}, 'h'), past(0.375)], [run('p')]), k())).toBe('Runs into another profile — reduce the size first.');
    expect(profileAddRefusal(part([cut({ inset: 1.375 }, 'h')], [run('p')]), edge())).toBe('The roundover would run into another profile — reduce the roundover first.');
    expect(profileAddRefusal(part([cut({}, 'h'), past(0.625)], [run('p')]), k())).toBeNull();
  });
  it('moving an opening until the bands meet is refused', () => {
    const before = part([cut({}, 'h'), past(1)], [run('p'), k()]);
    expect(profileRefusal(before, part([cut({}, 'h'), past(0.375)], before.profiles))).toBe('The roundover would run into another profile — reduce the roundover first.');
    expect(profileRefusal(before, part([cut({}, 'h'), past(0.5)], before.profiles))).toBeNull();
  });
});
