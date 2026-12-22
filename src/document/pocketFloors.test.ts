import { describe, expect, it } from 'vitest';
import { createBoard, createDocument, CURRENT_VERSION, migrateDocument, partGeometry } from './document';
import type { Board, CurveCut, CutFrom } from './types';
import { arcChords, CURVE_SEGMENTS_MAX, CURVE_TOLERANCE, curveFaults, curveValues, cutoutCurve, handholdCurve, mirrorCurveCut, sameCurve, type CutoutFields, type HandholdFields, type LocalArc } from './curves';
import { curveLines } from './curveText';
import { partFeatures } from './featureKeys';
import { snapPointsFor } from './snapPoints';
import { geometryBoard, profileFaults } from './profiles';
import type { ProfileCut } from './types';
import { refusalFor } from '../panels/curveRefusal';
import { IMPERIAL } from '../units/length';
import { buildDiagrams } from './diagram';
import { drawView, FRONT, ISO, SIDE, TOP } from './drawing';
import { profileSilhouettes } from './curveDrawing';
import { bodyVolume } from './bodies';
import { unmatchedEdges } from './featuredJointFixtures';

// fu 1158 (a) (pocket floors spec): a recess's floor turned into the walls on a quarter round of radius r.
const T = 0.75;
const part = (c: Omit<CurveCut, 'id'>) => createBoard({ id: 'e', name: 'Panel', length: 16, width: 6, thickness: T, curves: [{ ...c, id: 'h' }] });
const volume = (b: Board) => partGeometry(b).bodies.reduce((s, x) => s + bodyVolume(x), 0);
const rec = (c: Omit<CurveCut, 'id'>, face: CutFrom, depth: number, floor?: number) => ({ ...c, recess: { face, depth, ...(floor !== undefined ? { floor } : {}) } });
const hold = (length: number, width: number): HandholdFields => ({ through: 'thickness', along: 'length', from: 'min', side: 'min', at: 8, inset: 3, length, width });
const cut = (length: number, width: number, radius: number): CutoutFields => ({ through: 'thickness', along: 'length', from: 'min', side: 'min', at: 8, inset: 3, length, width, radius });
/** The wood the chorded quarter round leaves in one corner of the section: the polygon (0,0), then the round's chord points from
 *  the wall's turn (0, r) to the floor (r, 0), as the code chords it. */
const leftover = (r: number) => {
  const n = arcChords({ radius: r, sweep: Math.PI / 2 } as LocalArc, CURVE_TOLERANCE, CURVE_SEGMENTS_MAX);
  const pts: [number, number][] = [[0, 0], ...Array.from({ length: n + 1 }, (_, j) => { const t = (j / n) * (Math.PI / 2); return (j === n ? [r, 0] : [r * (1 - Math.cos(t)), r * (1 - Math.sin(t))]) as [number, number]; })];
  let a = 0;
  for (let i = 0; i < pts.length; i += 1) { const p = pts[i]!, q = pts[(i + 1) % pts.length]!; a += p[0] * q[1] - q[0] * p[1]; }
  return Math.abs(a) / 2;
};

describe('the wood (spec oracle): the straight part of the slot removes its section exactly', () => {
  const cases: [string, (L: number) => Omit<CurveCut, 'id'>, number, number, number][] = [
    ['handhold 1" wide, r 1/4"', (L) => handholdCurve(hold(L, 1))!, 1, 0.375, 0.25],
    ['handhold 1" wide, r = depth 3/8"', (L) => handholdCurve(hold(L, 1))!, 1, 0.375, 0.375],
    ['finger pull: handhold 1" wide, r 1/2" = depth', (L) => handholdCurve(hold(L, 1))!, 1, 0.5, 0.5],
    ['cut-out 2" wide, 1/4" corners, r 1/4"', (L) => cutoutCurve(cut(L, 2, 0.25))!, 2, 0.375, 0.25],
    ['cut-out 2" wide, 1/2" corners, r 3/16"', (L) => cutoutCurve(cut(L, 2, 0.5))!, 2, 0.375, 0.1875],
  ];
  for (const [name, form, w, d, r] of cases) {
    for (const face of ['max', 'min'] as const) {
      it(`${name}, face ${face}`, () => {
        const removed = (L: number) => volume(part(form(3))) - volume(part(rec(form(L), face, d, r)));
        const section = w * d - 2 * leftover(r);
        expect(removed(4) - removed(3)).toBeCloseTo(section, 9);
        expect(unmatchedEdges(part(rec(form(4), face, d, r))).unmatched).toBe(0);
      });
    }
  }
});

describe('edges (spec F5, inv 16): a round-floored recess draws its mouth only', () => {
  // The slot's plan: 1" wide, centred 8" along the length and 3" in; 4" long. A point in its footprint, off the broad face.
  const below = (b: Board, face: CutFrom) => partGeometry(b).edges.filter(([p, q]) => [p, q].some((x) =>
    x.length > 5.9 && x.length < 10.1 && x.width > 1.9 && x.width < 4.1 && (face === 'max' ? x.thickness < T - 1e-9 : x.thickness > 1e-9)));
  const mouth = (b: Board, face: CutFrom) => partGeometry(b).edges.filter(([p, q]) => [p, q].every((x) =>
    x.length > 5.9 && x.length < 10.1 && x.width > 1.9 && x.width < 4.1 && Math.abs(x.thickness - (face === 'max' ? T : 0)) < 1e-9));
  const forms: [string, Omit<CurveCut, 'id'>, number][] = [
    ['handhold, r 1/4"', handholdCurve(hold(4, 1))!, 0.25],
    ['finger pull, r 1/2"', handholdCurve(hold(4, 1))!, 0.5],
    ['cut-out, r = corner 1/2"', cutoutCurve(cut(4, 2, 0.5))!, 0.5],
    ['cut-out, r 1/4" under 1/2" corners', cutoutCurve(cut(4, 2, 0.5))!, 0.25],
  ];
  for (const [name, c, r] of forms) {
    for (const face of ['max', 'min'] as const) {
      it(`${name}, face ${face}`, () => {
        const flat = part(rec(c, face, 0.5));
        const round = part(rec(c, face, 0.5, r));
        expect(below(flat, face).length).toBeGreaterThan(0);   // the control: a flat floor draws its floor and its walls' foot
        expect(below(round, face)).toEqual([]);
        expect(mouth(round, face).length).toBe(mouth(flat, face).length);
      });
    }
  }
});

const H1 = () => handholdCurve(hold(4, 1))!;
const C2 = () => cutoutCurve(cut(4, 2, 0.5))!;
const load = (b: Board) => migrateDocument(JSON.parse(JSON.stringify({ ...createDocument('T'), boards: [b] }))).boards[0] as Board;

describe('the bound (spec F2): no deeper than the recess, no tighter than its corners or ends', () => {
  it.each([
    ['handhold r = width/2 = depth', H1(), 0.5, 0.5, []],
    ['handhold r past width/2', H1(), 0.6, 0.5 + 1 / 64, ['floor-too-big']],
    ['handhold r past the depth', H1(), 0.375, 0.375 + 1 / 64, ['floor-too-big']],
    ['cut-out r = corner radius', C2(), 0.5, 0.5, []],
    ['cut-out r past the corner radius', C2(), 0.625, 0.5 + 1 / 64, ['floor-too-big']],
  ] as const)('%s', (_n, c, depth, floor, kinds) => {
    expect(curveFaults(part(c), rec(c, 'max', depth, floor)).map((f) => f.kind)).toEqual(kinds);
  });
  it('a faulted floor still builds watertight (as stored) and its bench line names it', () => {
    const b = part(rec(C2(), 'max', 0.625, 0.5 + 1 / 64));
    expect(unmatchedEdges(b).unmatched).toBe(0);
    expect(curveLines(b, IMPERIAL)[0]).toMatch(/check: its round floor is deeper than the recess or tighter than its corners$/);
  });
  it('the Curves row refuses it in the field\'s words, naming ends or corners', () => {
    const b = part(rec(C2(), 'max', 0.5));
    expect(refusalFor(b, b.curves[0]!, rec(C2(), 'max', 0.5, 0.75), 'Floor radius')).toBe('The round floor would be deeper than the recess or tighter than its corners — reduce the Floor radius first.');
    const h = part(rec(H1(), 'max', 0.5));
    expect(refusalFor(h, h.curves[0]!, rec(H1(), 'max', 0.5, 0.75), 'Floor radius')).toBe('The round floor would be deeper than the recess or tighter than its ends — reduce the Floor radius first.');
    // A shallower Depth under the floor is the same refusal (the stored state has none).
    const f = part(rec(C2(), 'max', 0.5, 0.375));
    expect(refusalFor(f, f.curves[0]!, rec(C2(), 'max', 0.25, 0.375), 'Depth')).toMatch(/^The round floor would be deeper/);
    expect(refusalFor(f, f.curves[0]!, rec(C2(), 'max', 0.5, 0.25), 'Floor radius')).toBeNull();
  });
});

describe('the stored form and the loader (spec F1, F12)', () => {
  it('this build writes 84; the loader keeps a floor and stores no key for a flat one', () => {
    expect(CURRENT_VERSION).toBe(91);
    expect(load(part(rec(C2(), 'min', 0.5, 0.25))).curves[0]!.recess).toEqual({ face: 'min', depth: 0.5, floor: 0.25 });
    expect(load(part(rec(C2(), 'min', 0.5))).curves[0]!.recess).toEqual({ face: 'min', depth: 0.5 });
    // Kept past its bound (well-formed), faulted.
    expect(load(part(rec(C2(), 'max', 0.5, 0.75))).curves[0]!.recess!.floor).toBe(0.75);
  });
  it.each([['zero', 0], ['negative', -0.25], ['a string', '1/4'], ['null', null]])('a malformed floor (%s) drops the whole curve', (_n, floor) => {
    const raw = JSON.parse(JSON.stringify({ ...createDocument('T'), boards: [part(rec(C2(), 'max', 0.5))] }));
    raw.boards[0].curves[0].recess.floor = floor;
    expect((migrateDocument(raw).boards[0] as Board).curves).toEqual([]);
  });
  it('a flat recess keeps its value byte for byte; the floor is part of "same curve" (the cut list never merges them)', () => {
    expect(curveValues(rec(C2(), 'max', 0.5)).split('|').pop()).toBe('recess:max,0.5');
    expect(sameCurve(rec(C2(), 'max', 0.5), rec(C2(), 'max', 0.5, 0.25))).toBe(false);
    expect(sameCurve(rec(C2(), 'max', 0.5, 0.25), rec(C2(), 'max', 0.5, 0.25))).toBe(true);
  });
  it('a mirror through the thickness keeps the floor and flips the face', () => {
    expect(mirrorCurveCut({ ...rec(C2(), 'max', 0.5, 0.25), id: 'h' }, 'thickness').recess).toEqual({ face: 'min', depth: 0.5, floor: 0.25 });
  });
});

describe('a mouth profile (spec F9): it stops above where the wall turns', () => {
  const prof = (depth: number): ProfileCut => ({ id: 'p', face: 'max', kind: 'chamfer', size: 0.125, depth, fillet: 0, facing: 'face', run: { around: 'h' } });
  const faults = (b: Board) => { const v = geometryBoard(b); return profileFaults(v, v.profiles[0]!).map((f) => f.kind); };
  it('a 1/2" pocket with a 1/4" round floor: the wall turns 1/4" down', () => {
    const at = (d: number, floor?: number) => faults(createBoard({ id: 'e', name: 'P', length: 16, width: 6, thickness: T, curves: [{ ...rec(C2(), 'max', 0.5, floor), id: 'h' }], profiles: [prof(d)] }));
    expect(at(0.25 - 1 / 64, 0.25)).toEqual([]);
    expect(at(0.25, 0.25)).toEqual(['past-floor']);
    expect(at(0.25)).toEqual([]);   // the flat pocket: its wall runs to the floor
  });
});

describe('the words (spec F11)', () => {
  it('a pocket\'s bench line names the round floor and a bowl-and-tray bit; its Plans key the radius', () => {
    const b = part(rec(C2(), 'max', 0.5, 0.25));
    expect(curveLines(b, IMPERIAL)[0]).toBe('Pocket 4" × 2", 1/2" deep in the thickness max face, 1/4" round floor, 1/2" corners, centred 8" from the length min end and 3" in from the width min side: rout with a bowl-and-tray bit with a 1/4" corner radius');
    expect(partFeatures(b, IMPERIAL).map((k) => k.text)).toEqual(['Pocket, 4" × 2", 1/2" deep, 1/4" round floor']);
  });
  it('a finger pull (round right across) is a core-box bit as wide as the slot', () => {
    const b = part(rec(H1(), 'min', 0.5, 0.5));
    expect(curveLines(b, IMPERIAL)[0]).toBe('Recess 4" × 1", 1/2" deep in the thickness min face, 1/2" round floor, centred 8" from the length min end and 3" in from the width min side: rout with a 1" core-box bit between stops');
  });
});

describe('snap points (spec F8): no marks on the floor of a round-floored recess', () => {
  it('the floor\'s arc ends are offered flat, not round', () => {
    const atFloor = (b: Board) => snapPointsFor(b).filter((p) => Math.abs(p.at[1]! - (T - 0.5)) < 1e-9 && p.kind === 'corner');
    expect(atFloor(part(rec(C2(), 'max', 0.5))).length).toBeGreaterThan(0);
    expect(atFloor(part(rec(C2(), 'max', 0.5, 0.25)))).toEqual([]);
  });
});

describe('every reader takes a round floor', () => {
  it('the part diagram and Plans build; the bodies are watertight with a mouth profile too', () => {
    const b = createBoard({ id: 'e', name: 'P', length: 16, width: 6, thickness: T, curves: [{ ...rec(C2(), 'max', 0.5, 0.25), id: 'h' }],
      profiles: [{ id: 'p', face: 'max', kind: 'roundover', size: 0.125, fillet: 0, facing: 'face', run: { around: 'h' } }] });
    expect(() => buildDiagrams(b, IMPERIAL)).not.toThrow();
    expect(unmatchedEdges(b).unmatched).toBe(0);
  });
});

describe('the drawings take a round floor (dev check 2026-12-21: Plans threw)', () => {
  // A cove's suppressed seams are not a profile's joins: profileSilhouettes read one and found no profile (a null .curve).
  const floored = (profiles: Board['profiles'] = []) => createBoard({ id: 'e', name: 'P', length: 16, width: 6, thickness: T,
    curves: [{ ...rec(cutoutCurve({ ...cut(4, 2, 0.25), at: 11 })!, 'max', 0.5, 0.25), id: 'h' }, { ...rec(handholdCurve({ ...hold(4, 1), at: 4 })!, 'max', 0.5, 0.5), id: 'g' }], profiles });
  it('every view draws, plain, with hidden lines and sectioned through the pocket both ways, with no profile and with a mouth profile', () => {
    for (const b of [floored(), floored([{ id: 'p', face: 'max', kind: 'roundover', size: 0.125, fillet: 0, facing: 'face', run: { around: 'h' } }])]) {
      for (const v of [FRONT, SIDE, TOP, ISO]) {
        expect(() => drawView([b], v)).not.toThrow();
        expect(() => drawView([b], v, undefined, { hiddenLines: true })).not.toThrow();
        expect(() => drawView([b], v, undefined, { section: { axis: 'front', at: 3.9, flip: false } })).not.toThrow();
        expect(() => drawView([b], v, undefined, { section: { axis: 'side', at: 11, flip: false } })).not.toThrow();
      }
    }
  });
  it('profileSilhouettes reads only the profile', () => {
    expect(profileSilhouettes(floored(), [0.3, 0.5, 0.8])).toEqual([]);
  });
});
