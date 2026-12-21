import { describe, expect, it } from 'vitest';
import { createBoard, partGeometry } from './document';
import type { Board, CurveCut, ProfileCut } from './types';
import { cutoutCurve, handholdCurve, type CutoutFields, type HandholdFields } from './curves';
import { bodyVolume } from './bodies';
import { mirrorProfile, profileFaults } from './profiles';
import { unmatchedEdges } from './featuredJointFixtures';
import { createDocument, migrateDocument } from './document';
import { sweptLine } from './curveText';
import { geometryBoard } from './document';
import { IMPERIAL } from '../units/length';
import { mirrorPart } from './frames';
import { alignedTo } from './roleLinks';
import { profileRefusal, PROFILE_REFUSAL } from '../panels/curveRefusal';
import { snapPointsFor } from './snapPoints';
import { buildDiagrams } from './diagram';
import { partFeatures } from './featureKeys';
import { sweptInnerLine } from './sweep';
import { holeFaults } from './document';
import type { HoleRow } from './types';

const load = (b: Board) => migrateDocument(JSON.parse(JSON.stringify({ ...createDocument('T'), boards: [b] }))).boards[0] as Board;
const line = (b: Board) => { const v = geometryBoard(b); return sweptLine(v, v.profiles.find((x) => x.id === 'p')!, IMPERIAL); };


// fu 1150 (b) (opening profiles spec): a profile run round a through handhold or cut-out's mouth.
const CUT: CutoutFields = { through: 'thickness', along: 'length', from: 'min', side: 'min', at: 8, inset: 3, length: 4, width: 2, radius: 0.5 };
const HH: HandholdFields = { through: 'thickness', along: 'length', from: 'min', side: 'min', at: 8, inset: 3, length: 4, width: 1 };
const prof = (over: Partial<ProfileCut> = {}): ProfileCut => ({ id: 'p', face: 'max', kind: 'roundover', size: 0.25, fillet: 0, facing: 'face', run: { around: 'h' }, ...over });
const part = (c: Omit<CurveCut, 'id'>, profiles: ProfileCut[] = [], more: Partial<Board> = {}) =>
  createBoard({ id: 'e', name: 'Panel', length: 16, width: 6, thickness: 0.75, ...more, curves: [{ ...c, id: 'h' }], profiles });
const volume = (b: Board) => partGeometry(b).bodies.reduce((s, x) => s + bodyVolume(x), 0);
// Pappus: the waste section's area times the path its centroid travels (the centroid x̄ out from the wall), scaled by what
// the BUILT section takes over the exact one on a straight End to end run of the same profile (its arc is chords: +9.3% for
// a 1/4" roundover, measured), so only the sweep round the opening is judged here.
const straightRun = { start: { side: { across: 'width', from: 'min' }, through: 'min' }, end: { side: { across: 'width', from: 'min' }, through: 'max' } } as ProfileCut['run'];
const chordFactor = (r: number) => {
  const plain = createBoard({ id: 'e', name: 'Panel', length: 16, width: 6, thickness: 0.75 });
  const run = createBoard({ ...plain, profiles: [prof({ size: r, run: straightRun })] });
  return (volume(plain) - volume(run)) / (r * r * (1 - Math.PI / 4) * 16);
};
const roundoverWaste = (r: number, straight: number, R: number) => {
  const A = r * r * (1 - Math.PI / 4);
  const xbar = (r * (10 - 3 * Math.PI)) / (3 * (4 - Math.PI));
  return chordFactor(r) * A * (straight + 2 * Math.PI * (R + xbar));
};
const chamferWaste = (s: number, straight: number, R: number) => (s * s / 2) * (straight + 2 * Math.PI * (R + s / 3));

describe('the geometry (spec O5): a roundover or chamfer round the opening takes its own wood, watertight', () => {
  const cases: [string, Omit<CurveCut, 'id'>, number, number][] = [
    ['cut-out 4 x 2 r 1/2', cutoutCurve(CUT), 2 * (4 - 1) + 2 * (2 - 1), 0.5],
    ['handhold 4 x 1', handholdCurve(HH), 2 * (4 - 1), 0.5],
  ];
  for (const [name, c, straight, R] of cases) {
    for (const face of ['max', 'min'] as const) {
      it(`${name}, roundover 1/4 on face ${face}`, () => {
        const bare = part(c);
        const b = part(c, [prof({ face })]);
        expect(profileFaults(b, b.profiles[0]!)).toEqual([]);
        const exact = roundoverWaste(0.25, straight, R);
        const got = volume(bare) - volume(b);
        expect(Math.abs(got - exact) / exact).toBeLessThan(0.003);
        expect(unmatchedEdges(b).unmatched).toBe(0);
      });
      it(`${name}, chamfer 3/16 on face ${face}`, () => {
        const b = part(c, [prof({ face, kind: 'chamfer', size: 0.1875, fillet: undefined })]);
        expect(profileFaults(b, b.profiles[0]!)).toEqual([]);
        const exact = chamferWaste(0.1875, straight, R);
        const got = volume(part(c)) - volume(b);
        expect(Math.abs(got - exact) / exact).toBeLessThan(0.003);
        expect(unmatchedEdges(b).unmatched).toBe(0);
      });
    }
  }
  it('both faces (two rows) take twice the wood', () => {
    const c = cutoutCurve(CUT);
    const one = volume(part(c)) - volume(part(c, [prof()]));
    const two = volume(part(c)) - volume(part(c, [prof(), prof({ id: 'q', face: 'min' })]));
    expect(two / one).toBeCloseTo(2, 6);
  });
  it('beside an outer All round roundover on the same face, each takes its own wood', () => {
    const c = cutoutCurve(CUT);
    const outer = prof({ id: 'o', run: { loop: true } });
    const both = part(c, [outer, prof()]);
    const sum = (volume(part(c)) - volume(part(c, [outer]))) + (volume(part(c)) - volume(part(c, [prof()])));
    expect(volume(part(c)) - volume(both)).toBeCloseTo(sum, 9);
    expect(unmatchedEdges(both).unmatched).toBe(0);
  });
});

describe('the loader (spec O3): kept, dropped, refused', () => {
  it('a run round a stored curve loads as stored', () => {
    expect(load(part(cutoutCurve(CUT), [prof()])).profiles).toEqual([prof()]);
  });
  it('a run naming no curve on the part is dropped (malformed)', () => {
    expect(load(part(cutoutCurve(CUT), [prof({ run: { around: 'nope' } })])).profiles).toEqual([]);
  });
  it('a run naming a curve that is no opening on its face is kept, faulted no-opening', () => {
    // fu 1156 (a): a pocket is an opening on its own face only (pocketMouthProfiles.test.ts has the rest).
    const b = load(part({ ...cutoutCurve(CUT), recess: { face: 'min', depth: 0.25 } }, [prof()]));
    expect(b.profiles).toHaveLength(1);
    expect(profileFaults(b, b.profiles[0]!)).toEqual([{ kind: 'no-opening' }]);
  });
  it('around beside another key, or not a string, refuses the document (a later build\'s form)', () => {
    expect(() => load(part(cutoutCurve(CUT), [prof({ run: { around: 'h', loop: true } as never })]))).toThrow();
    expect(() => load(part(cutoutCurve(CUT), [prof({ run: { around: 3 } as never })]))).toThrow();
  });
  it('a ramp on a run round an opening is dropped with the profile (no station)', () => {
    expect(load(part(cutoutCurve(CUT), [prof({ kind: 'chamfer', fillet: undefined, runout: 'ramp' })])).profiles).toEqual([]);
  });
});

describe('the faults (spec O6)', () => {
  it('a band that would reach the part\'s edge runs off', () => {
    // The cut-out's long side sits 2" in from the width min side; a 1/2" roundover band stays inside, 2" would not.
    const near = { ...CUT, inset: 1.6 };
    const b = part(cutoutCurve(near), [prof({ size: 0.75 })], { thickness: 1 });
    expect(profileFaults(b, b.profiles[0]!).map((f) => f.kind)).toContain('runs-off');
  });
  it('a corner radius under the bearing (1/4") is too tight; at the bearing it fits', () => {
    const tight = part(cutoutCurve({ ...CUT, radius: 0.125 }), [prof()]);
    expect(profileFaults(tight, tight.profiles[0]!).map((f) => f.kind)).toContain('too-tight');
    const ok = part(cutoutCurve({ ...CUT, radius: 0.25 }), [prof()]);
    expect(profileFaults(ok, ok.profiles[0]!)).toEqual([]);
  });
  it('a faulted run builds nothing', () => {
    const c = cutoutCurve({ ...CUT, radius: 0.125 });
    expect(volume(part(c, [prof()]))).toBeCloseTo(volume(part(c)), 12);
  });
  it('removing the opening, or recessing it from the other face or too shallow, under the profile is refused in the Curves row\'s words', () => {
    const b = part(cutoutCurve(CUT), [prof()]);
    expect(profileRefusal(b, { ...b, curves: [] })).toBe('The roundover runs round this opening — remove the roundover first.');
    expect(profileRefusal(b, { ...b, curves: [{ ...b.curves[0]!, recess: { face: 'min', depth: 0.375 } }] })).toBe('The roundover runs round this opening — remove the roundover first.');
    // fu 1156 (a): a pocket on the profile's face is an opening; one no deeper than the roundover is past-floor.
    expect(profileRefusal(b, { ...b, curves: [{ ...b.curves[0]!, recess: { face: 'max', depth: 0.25 } }] })).toBe('The roundover would reach the floor — reduce the roundover first.');
    expect(profileRefusal(b, { ...b, curves: [{ ...b.curves[0]!, recess: { face: 'max', depth: 0.375 } }] })).toBeNull();
    expect(PROFILE_REFUSAL['no-opening']).toMatch(/^Runs round an opening/);
  });
  it('a hole bored into the band is refused as into the roundover (the swept waste)', () => {
    const row = { id: 'r', face: 'thickness', from: 'max', diameter: 0.125, depth: 0.25, along: 'length', alongFrom: 'min', station: 8, count: 1, pitch: 0, acrossFrom: 'min', inset: 1.9 } as HoleRow;
    const b = part(cutoutCurve(CUT), [prof()], { holes: [row] });
    expect(holeFaults(b, row).length).toBeGreaterThan(0);
    const clear = part(cutoutCurve(CUT), [prof()], { holes: [{ ...row, inset: 1 }] });
    expect(holeFaults(clear, clear.holes[0]!)).toEqual([]);
  });
});

describe('the words (spec O7)', () => {
  it('the Plans key and the inner line', () => {
    const b = part(cutoutCurve(CUT), [prof()]);
    const keys = partFeatures(b, IMPERIAL).map((x) => x.text);
    expect(keys).toContain('Roundover 1/4", round the cut-out');
    const inner = sweptInnerLine(geometryBoard(b), geometryBoard(b).profiles[0]!);
    expect(inner?.closed).toBe(true);
    // Every point of the inner line lies 1/4" out from the opening: outside the 4 x 2 box round the centre (8, 3).
    expect(inner!.pts.every(([u, v]) => Math.abs(u - 8) >= 2 + 0.25 - 1e-6 || Math.abs(v - 3) >= 1 + 0.25 - 1e-6 || Math.hypot(Math.abs(u - 8) - 1.5, Math.abs(v - 3) - 0.5) >= 0.75 - 1e-3)).toBe(true);
  });
  it('the bench line names the opening and the face', () => {
    expect(line(part(cutoutCurve(CUT), [prof()]))).toBe('Roundover 1/4" round the cut-out on the thickness face (max side)');
    expect(line(part(handholdCurve(HH), [prof({ face: 'min' })]))).toBe('Roundover 1/4" round the handhold on the thickness face (min side)');
  });
});

describe('edits that carry the opening (spec O9)', () => {
  it('a thickness mirror flips the face; any other keeps it; the run still names the curve', () => {
    expect(mirrorProfile(prof(), 'thickness')).toEqual(prof({ face: 'min' }));
    expect(mirrorProfile(prof(), 'length')).toEqual(prof());
  });
  it('a mirrored part (its curves flipped) keeps the wood and the run', () => {
    const b = part(cutoutCurve({ ...CUT, at: 6 }), [prof()]);
    const m = mirrorPart(b);
    expect(m.profiles[0]!.run).toEqual({ around: 'h' });
    expect(profileFaults(m, m.profiles[0]!)).toEqual([]);
    expect(volume(m)).toBeCloseTo(volume(b), 9);
  });
  it('alignedTo re-keys the run with its curve', () => {
    const rep = part(cutoutCurve(CUT), [prof()]);
    const b = { ...rep, id: 'f', curves: [{ ...rep.curves[0]!, id: 'k' }], profiles: [prof({ id: 'z', run: { around: 'k' } })] };
    const a = alignedTo(rep, b);
    expect(a?.profiles[0]).toEqual(prof());
  });
});

describe('the readers build without throwing (spec O8)', () => {
  it('the edge lines (found by the browser check: the smooth rule read the outline cover)', () => {
    for (const face of ['max', 'min'] as const) {
      const b = part(cutoutCurve(CUT), [prof({ face })]);
      expect(() => partGeometry(b).edges).not.toThrow();
      expect(partGeometry(b).edges.length).toBeGreaterThan(0);
    }
  });
  it('snap points and the part diagram', () => {
    const b = part(cutoutCurve(CUT), [prof()]);
    expect(snapPointsFor(b).length).toBeGreaterThan(0);
    expect(() => buildDiagrams(b, IMPERIAL)).not.toThrow();
  });
});
