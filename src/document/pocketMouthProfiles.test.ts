import { describe, expect, it } from 'vitest';
import { createBoard, createDocument, geometryBoard, holeFaults, migrateDocument, partGeometry } from './document';
import type { Board, CurveCut, CutFrom, HoleRow, ProfileCut } from './types';
import { cutoutCurve, handholdCurve, mirrorCurveCut, type CutoutFields, type HandholdFields } from './curves';
import { bodyVolume } from './bodies';
import { mirrorProfile, profileFaults } from './profiles';
import { unmatchedEdges } from './featuredJointFixtures';
import { sweptLine } from './curveText';
import { IMPERIAL } from '../units/length';
import { profileRefusal, PROFILE_REFUSAL } from '../panels/curveRefusal';
import { partFeatures } from './featureKeys';
import { buildDiagrams } from './diagram';
import { snapPointsFor } from './snapPoints';

// fu 1156 (a) (pocket-mouth spec): a profile run round a RECESS's or POCKET's mouth, on the face it is open on.
const CUT: CutoutFields = { through: 'thickness', along: 'length', from: 'min', side: 'min', at: 8, inset: 3, length: 4, width: 2, radius: 0.5 };
const HH: HandholdFields = { through: 'thickness', along: 'length', from: 'min', side: 'min', at: 8, inset: 3, length: 4, width: 1 };
const prof = (over: Partial<ProfileCut> = {}): ProfileCut => ({ id: 'p', face: 'max', kind: 'roundover', size: 0.25, fillet: 0, facing: 'face', run: { around: 'h' }, ...over });
const part = (c: Omit<CurveCut, 'id'>, profiles: ProfileCut[] = [], more: Partial<Board> = {}) =>
  createBoard({ id: 'e', name: 'Panel', length: 16, width: 6, thickness: 0.75, ...more, curves: [{ ...c, id: 'h' }], profiles });
const pocket = (c: Omit<CurveCut, 'id'>, face: CutFrom, depth: number) => ({ ...c, recess: { face, depth } });
const volume = (b: Board) => partGeometry(b).bodies.reduce((s, x) => s + bodyVolume(x), 0);
const faults = (b: Board) => { const v = geometryBoard(b); return profileFaults(v, v.profiles[0]!); };
const load = (b: Board) => migrateDocument(JSON.parse(JSON.stringify({ ...createDocument('T'), boards: [b] }))).boards[0] as Board;
const line = (b: Board) => { const v = geometryBoard(b); return sweptLine(v, v.profiles[0]!, IMPERIAL); };

describe('the wood (spec M3): the run takes the same wood round a pocket as round the same opening cut through', () => {
  // The oracle needs no Pappus: the band is the same wood either way, and the floor is the pocket's own (recessView).
  for (const [name, c] of [['cut-out', cutoutCurve(CUT)], ['handhold', handholdCurve(HH)]] as const) {
    for (const face of ['max', 'min'] as const) {
      for (const [kind, size] of [['roundover', 0.25], ['chamfer', 0.1875]] as const) {
        it(`${name}, ${kind} on face ${face}, a 3/8" pocket`, () => {
          const run = prof({ face, kind, size });
          const through = volume(part(c)) - volume(part(c, [run]));
          const deep = volume(part(pocket(c, face, 0.375))) - volume(part(pocket(c, face, 0.375), [run]));
          expect(through).toBeGreaterThan(0.01);
          expect(deep).toBeCloseTo(through, 9);
          // The floor is wood: the pocketed part is the through part plus the opening's area times the floor's thickness.
          const floor = volume(part(pocket(c, face, 0.375), [run])) - volume(part(c, [run]));
          expect(floor).toBeCloseTo(volume(part(pocket(c, face, 0.375))) - volume(part(c)), 9);
          expect(floor).toBeGreaterThan(0.1);
          expect(unmatchedEdges(part(pocket(c, face, 0.375), [run])).unmatched).toBe(0);
        });
      }
    }
  }
});

describe('the faults (spec M1, M2)', () => {
  it('the depth down the wall must stop short of the floor: under it builds, at it or past it is past-floor', () => {
    expect(faults(part(pocket(cutoutCurve(CUT), 'max', 0.25 + 1 / 64), [prof()]))).toEqual([]);
    expect(faults(part(pocket(cutoutCurve(CUT), 'max', 0.25), [prof()]))).toEqual([{ kind: 'past-floor' }]);
    expect(faults(part(pocket(cutoutCurve(CUT), 'max', 0.1875), [prof()]))).toEqual([{ kind: 'past-floor' }]);
  });
  it('the rule reads the depth DOWN the wall, not the reach across the face (an asymmetric chamfer)', () => {
    const c = pocket(cutoutCurve(CUT), 'max', 0.375);
    const wide = prof({ kind: 'chamfer', size: 0.5, depth: 0.125 });
    expect(faults(part(c, [wide]))).toEqual([]);
    expect(volume(part(c)) - volume(part(c, [wide]))).toBeCloseTo(volume(part(cutoutCurve(CUT))) - volume(part(cutoutCurve(CUT), [wide])), 9);
    expect(faults(part(c, [prof({ kind: 'chamfer', size: 0.125, depth: 0.4375 })]))).toEqual([{ kind: 'past-floor' }]);
  });
  it('a past-floor run builds nothing (the plain pocket\'s wood)', () => {
    const c = pocket(cutoutCurve(CUT), 'max', 0.25);
    expect(volume(part(c, [prof()]))).toBeCloseTo(volume(part(c)), 9);
  });
  it('a pocket is open on its own face only: a run on the other face is no-opening and builds nothing', () => {
    const c = pocket(cutoutCurve(CUT), 'max', 0.375);
    expect(faults(part(c, [prof({ face: 'min' })]))).toEqual([{ kind: 'no-opening' }]);
    expect(volume(part(c, [prof({ face: 'min' })]))).toBeCloseTo(volume(part(c)), 9);
    expect(faults(part(pocket(cutoutCurve(CUT), 'min', 0.375), [prof({ face: 'min' })]))).toEqual([]);
  });
  it('the Curves row: a shallower pocket under it, or one turned to the other face, is refused; a deeper one or cutting it through is not', () => {
    const b = part(pocket(cutoutCurve(CUT), 'max', 0.375), [prof()]);
    const withRecess = (r: CurveCut['recess']) => ({ ...b, curves: [{ ...b.curves[0]!, recess: r }] });
    expect(profileRefusal(b, withRecess({ face: 'max', depth: 0.25 }))).toBe('The roundover would reach the floor — reduce the roundover first.');
    expect(profileRefusal(b, withRecess({ face: 'min', depth: 0.375 }))).toBe('The roundover runs round this opening — remove the roundover first.');
    expect(profileRefusal(b, withRecess({ face: 'max', depth: 0.5 }))).toBeNull();
    const through = { ...b, curves: [{ ...b.curves[0]!, recess: undefined }] };
    delete (through.curves[0] as { recess?: unknown }).recess;
    expect(profileRefusal(b, through)).toBeNull();
    expect(PROFILE_REFUSAL['past-floor']).toBe('Reaches the floor, leaving no wall below it — make it shallower first.');
  });
  it('a hole bored into the floor clear of the band is clean; one into the band is refused', () => {
    const row = { id: 'r', face: 'thickness', from: 'max', diameter: 0.125, depth: 0.5, along: 'length', alongFrom: 'min', station: 8, count: 1, pitch: 0, acrossFrom: 'min', inset: 3 } as HoleRow;
    const plain = part(pocket(cutoutCurve(CUT), 'max', 0.375), [], { holes: [row] });
    const b = part(pocket(cutoutCurve(CUT), 'max', 0.375), [prof()], { holes: [row] });
    expect(holeFaults(b, row)).toEqual(holeFaults(plain, row));
    const band = { ...row, inset: 1.9, depth: 0.25 };
    const into = part(pocket(cutoutCurve(CUT), 'max', 0.375), [prof()], { holes: [band] });
    expect(holeFaults(into, band).length).toBeGreaterThan(0);
  });
});

describe('the loader and the words (spec M4, M6)', () => {
  it('a run round a pocket loads as stored', () => {
    const b = part(pocket(cutoutCurve(CUT), 'max', 0.375), [prof()]);
    const back = load(b);
    expect(back.profiles).toEqual([prof()]);
    expect(back.curves[0]!.recess).toEqual({ face: 'max', depth: 0.375 });
  });
  it('the bench line and the Plans key name a pocket and a recess', () => {
    expect(line(part(pocket(cutoutCurve(CUT), 'max', 0.375), [prof()]))).toBe('Roundover 1/4" round the pocket on the thickness face (max side)');
    expect(line(part(pocket(handholdCurve(HH), 'min', 0.375), [prof({ face: 'min' })]))).toBe('Roundover 1/4" round the recess on the thickness face (min side)');
    const keys = partFeatures(part(pocket(cutoutCurve(CUT), 'max', 0.375), [prof()]), IMPERIAL).map((x) => x.text);
    expect(keys).toContain('Roundover 1/4", round the pocket');
  });
  it('the readers build without throwing: edges, snap points, the part diagram', () => {
    for (const face of ['max', 'min'] as const) {
      const b = part(pocket(cutoutCurve(CUT), face, 0.375), [prof({ face })]);
      expect(partGeometry(b).edges.length).toBeGreaterThan(0);
      expect(() => snapPointsFor(b)).not.toThrow();
      expect(() => buildDiagrams(b, IMPERIAL)).not.toThrow();
    }
  });
});

describe('a mirror (inv 44): the run and its recess flip together, so a mirrored part keeps the rounding', () => {
  // frames.ts mirrorFeaturesAlong and treeEdit.ts lower both through these two flag flips; M1 needs the faces to stay equal.
  for (const d of ['length', 'width', 'thickness'] as const) {
    it(`along ${d}`, () => {
      const b = part(pocket(cutoutCurve(CUT), 'max', 0.375), [prof()]);
      const m = { ...b, curves: b.curves.map((c) => mirrorCurveCut(c, d)), profiles: b.profiles.map((p) => mirrorProfile(p, d)) };
      expect(m.profiles[0]!.face).toBe(m.curves[0]!.recess!.face);
      expect(m.profiles[0]!.face).toBe(d === 'thickness' ? 'min' : 'max');
      expect(faults(m)).toEqual([]);
      expect(volume(m)).toBeCloseTo(volume(b), 9);
      expect(unmatchedEdges(m).unmatched).toBe(0);
    });
  }
});
