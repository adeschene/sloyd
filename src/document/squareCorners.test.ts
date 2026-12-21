import { describe, expect, it } from 'vitest';
import { createBoard, createDocument, migrateDocument, partGeometry, holeFaults, CURRENT_VERSION } from './document';
import type { Board, CurveCut, Dimension, HoleRow, ProfileCut } from './types';
import { CURVE_EPS, curveFaults, curveKindWord, cutoutCurve, cutoutFields, cutoutFits, deriveCurveKind, handholdFields, mirrorCurveCut, uvDims, type CutoutFields } from './curves';
import { bodyVolume } from './bodies';
import { curveLines, profileFaultText } from './curveText';
import { holeFaultText } from './holeText';
import { partFeatures } from './featureKeys';
import { snapPointsFor } from './snapPoints';
import { stretchPlan } from './stretch';
import { profileFaults } from './profiles';
import { openingCurve, openingWord } from './profilePath';
import { IMPERIAL } from '../units/length';
import { unmatchedEdges } from './featuredJointFixtures';
import { PROFILE_REFUSAL, profileRefusal } from '../panels/curveRefusal';
import { curveDrawEdges } from './curveDrawing';
import { curvesCarried } from './curveWorld';
import { buildDiagrams } from './diagram';

// fu 1154 (a) (square corners spec): a 4" x 2" opening with SQUARE corners, centred on a 16 x 6 x 3/4 part.
const F: CutoutFields = { through: 'thickness', along: 'length', from: 'min', side: 'min', at: 8, inset: 3, length: 4, width: 2, radius: 0 };
const P: NonNullable<CurveCut['recess']> = { face: 'max', depth: 0.25 };
const pocket = (f: CutoutFields = F, r: NonNullable<CurveCut['recess']> = P): Omit<CurveCut, 'id'> => ({ ...cutoutCurve(f), recess: r });
const part = (c: Omit<CurveCut, 'id'> | null, more: Partial<Board> = {}) =>
  createBoard({ id: 'e', name: 'Panel', length: 16, width: 6, thickness: 0.75, ...more, curves: c ? [{ ...c, id: 'h' }] : [] });
const volume = (b: Board) => partGeometry(b).bodies.reduce((s, x) => s + bodyVolume(x), 0);
const load = (b: Board) => migrateDocument(JSON.parse(JSON.stringify({ ...createDocument('T'), boards: [b] }))).boards[0] as Board;
const row = (from: 'min' | 'max', depth: number, station = 8): HoleRow => ({ id: 'r', face: 'thickness', from, diameter: 0.25, depth, along: 'length', alongFrom: 'min', station, count: 1, pitch: 0, acrossFrom: 'min', inset: 3 } as HoleRow);
const prof = (over: Partial<ProfileCut> = {}): ProfileCut => ({ id: 'p', face: 'max', kind: 'roundover', size: 0.25, fillet: 0, facing: 'face', run: { around: 'h' }, ...over });

describe('the writer and the reader (spec S1, S2)', () => {
  const B = { id: 'e', name: 'B', length: 16, width: 10, thickness: 8 } as const;
  const full = volume(createBoard({ ...B }));
  const cases = (['thickness', 'width', 'length'] as Dimension[]).flatMap((through) => uvDims(through).flatMap((along) =>
    ([[4, 2], [2, 3]] as const).map(([length, width]) => {
      const other = uvDims(through).find((d) => d !== along)!;
      return { through, along, from: 'min', side: 'max', at: B[along] / 2 - 0.5, inset: B[other] / 2 + 0.3, length, width, radius: 0 } as CutoutFields;
    })));
  it.each(cases.map((f) => [`${f.through}/${f.along} ${f.length}x${f.width}`, f] as const))('%s: four lines, exactly its own wood, watertight, reads back', (_, f) => {
    const c = cutoutCurve(f);
    expect(c.segments.map((s) => s.type)).toEqual(['line', 'line', 'line', 'line']);
    const b = createBoard({ ...B, curves: [{ ...c, id: 'h' }] });
    expect(full - volume(b)).toBeCloseTo(f.length * f.width * B[f.through], 9);
    expect(unmatchedEdges(b).unmatched).toBe(0);
    expect(curveFaults(b, b.curves[0]!)).toEqual([]);
    expect(cutoutFields(c)).toEqual(f);
  });
  it('the bound: exactly 0 is square; a sliver above it is no corner; the sides still longer than CURVE_EPS', () => {
    expect(cutoutFits(F)).toBe(true);
    expect(cutoutFits({ ...F, radius: CURVE_EPS / 2 })).toBe(false);
    expect(cutoutFits({ ...F, radius: CURVE_EPS * 2 })).toBe(true);
    expect(cutoutFits({ ...F, width: CURVE_EPS / 2 })).toBe(false);
    expect(cutoutFits({ ...F, radius: -0.1 })).toBe(false);
  });
  it('only the writer\'s exact form reads: another start corner, a skewed side or an arc among the lines is no cut-out', () => {
    const c = cutoutCurve(F);
    const rolled = { ...c, start: c.segments[0]!.to, segments: [...c.segments.slice(1), { type: 'line', to: c.segments[0]!.to }] } as Omit<CurveCut, 'id'>;
    expect(cutoutFields(rolled)).toBeNull();
    const skew = { ...c, segments: c.segments.map((s, i) => (i === 1 ? { ...s, to: [s.to[0] + 0.1, s.to[1]] } : s)) } as Omit<CurveCut, 'id'>;
    expect(cutoutFields(skew)).toBeNull();
    expect(handholdFields(c)).toBeNull();
  });
  it('a mirror along each dimension still reads back, square, the same size', () => {
    for (const d of ['length', 'width', 'thickness'] as const) {
      expect(cutoutFields(mirrorCurveCut({ ...cutoutCurve(F), id: 'h' }, d))).toMatchObject({ length: 4, width: 2, radius: 0 });
    }
  });
});

describe('the loader (spec S8)', () => {
  it('the version is 85; a square cut-out and a square pocket are kept', () => {
    expect(CURRENT_VERSION).toBe(85);
    expect(cutoutFields(load(part(cutoutCurve(F))).curves[0]!)).toEqual(F);
    const p = load(part(pocket()));
    expect(p.curves[0]!.recess).toEqual(P);
    expect(cutoutFields(p.curves[0]!)).toEqual(F);
  });
  it('a pocket on a four-line loop that is not the writer\'s form still drops the curve', () => {
    const raw = JSON.parse(JSON.stringify({ ...createDocument('T'), boards: [part(pocket())] }));
    raw.boards[0].curves[0].segments[1].to[0] += 0.1;
    expect((migrateDocument(raw).boards[0] as Board).curves).toEqual([]);
  });
  it('a round floor on a square pocket is kept, faulted (spec S6: floorBound is the corner radius, 0)', () => {
    const b = load(part(pocket(F, { ...P, floor: 0.125 })));
    expect(b.curves[0]!.recess).toEqual({ ...P, floor: 0.125 });
    expect(curveFaults(b, b.curves[0]!)).toEqual([{ kind: 'floor-too-big' }]);
  });
});

describe('geometry, holes, snaps, stretch (spec S9)', () => {
  it('a square pocket takes exactly L x W x D, watertight', () => {
    const b = part(pocket());
    expect(16 * 6 * 0.75 - volume(b)).toBeCloseTo(4 * 2 * 0.25, 9);
    expect(unmatchedEdges(b).unmatched).toBe(0);
  });
  it('a hole into the opening runs into the cut-out; into the floor, the pocket; below the floor, clean', () => {
    const into = row('min', 0.5);
    expect(holeFaults(part(cutoutCurve(F), { holes: [into] }), into).map((f) => holeFaultText(f, into))).toEqual(['hole 1 runs into the cut-out']);
    const floor = row('max', 0.375);
    expect(holeFaults(part(pocket(), { holes: [floor] }), floor).map((f) => holeFaultText(f, floor))).toEqual(['hole 1 runs into the pocket']);
    const below = row('min', 0.375);
    expect(holeFaults(part(pocket(), { holes: [below] }), below)).toEqual([]);
  });
  it('snap points: a cut-out\'s four corners on both faces; a pocket\'s at its mouth and its floor, nothing on the far face', () => {
    const plain = new Set(snapPointsFor(part(null)).map((p) => JSON.stringify(p.at)));
    const added = (b: Board) => snapPointsFor(b).filter((p) => !plain.has(JSON.stringify(p.at)));
    const corners = (y: number) => [[6, y, 2], [10, y, 2], [10, y, 4], [6, y, 4]].map((p) => JSON.stringify(p)).sort();
    const cut = added(part(cutoutCurve(F)));
    expect(cut.every((p) => p.kind === 'corner')).toBe(true);
    expect(cut.map((p) => JSON.stringify(p.at)).sort()).toEqual([...corners(0), ...corners(0.75)].sort());
    const pk = added(part(pocket()));
    expect(pk.map((p) => JSON.stringify(p.at)).sort()).toEqual([...corners(0.5), ...corners(0.75)].sort());
    // A plain four-line loop that is not a cut-out's form offers nothing, as before.
    const c = cutoutCurve(F);
    const rolled = { ...c, start: c.segments[0]!.to, segments: [...c.segments.slice(1), { type: 'line', to: c.segments[0]!.to }] } as Omit<CurveCut, 'id'>;
    expect(added(part(rolled))).toEqual([]);
  });
  it('a stretch through it is refused; one past it moves it whole, still square', () => {
    const docOf = (b: Board) => ({ ...createDocument('T'), boards: [b] });
    const p = stretchPlan(docOf(part(cutoutCurve(F))), ['e'], 0, 20, 8);
    expect(p && 'refused' in p ? p.refused : p).toMatch(/curve crosses/);
    const q = stretchPlan(docOf(part(cutoutCurve(F))), ['e'], 0, 20, 12);
    if (!q || 'refused' in q) throw new Error(JSON.stringify(q));
    expect(cutoutFields((q.doc.boards[0] as Board).curves[0]!)).toEqual(F);
  });
});

describe('drawings (spec S9; found in the browser check: Plans listed a square one as not shown)', () => {
  it('a square cut-out\'s four sides carry its tag on both faces; a pocket\'s at its mouth and its floor; no fine path', () => {
    const tagged = (b: Board) => curveDrawEdges(b).filter((e) => e.curve === 'h');
    const cut = tagged(part(cutoutCurve(F)));
    expect(cut.length).toBe(8);
    expect(cut.every((e) => e.path === undefined)).toBe(true);
    expect([...new Set(cut.map((e) => e.p[2]))].sort()).toEqual([0, 0.75]);
    expect([...new Set(tagged(part(pocket())).map((e) => e.p[2]))].sort()).toEqual([0.5, 0.75]);
    // A plain four-line loop not in the writer's form is untagged, as every other curve's lines.
    const c = cutoutCurve(F);
    const rolled = { ...c, start: c.segments[0]!.to, segments: [...c.segments.slice(1), { type: 'line', to: c.segments[0]!.to }] } as Omit<CurveCut, 'id'>;
    expect(tagged(part(rolled))).toEqual([]);
  });
  it('the part diagram draws a square cut-out in the min view and a pocket in its own face\'s', () => {
    expect(buildDiagrams(part(cutoutCurve(F)), IMPERIAL).filter((v) => v.curves.length > 0).map((v) => `${v.face}|${v.from}`)).toEqual(['thickness|min']);
    expect(buildDiagrams(part(pocket()), IMPERIAL).filter((v) => v.curves.length > 0).map((v) => `${v.face}|${v.from}`)).toEqual(['thickness|max']);
  });
});

describe('the kinds and words (spec S5)', () => {
  it('a square cut-out and pocket keep the cut-out\'s kinds', () => {
    const c = part(cutoutCurve(F)), p = part(pocket());
    expect(deriveCurveKind(c.curves[0]!, c)).toBe('cutout');
    expect(deriveCurveKind(p.curves[0]!, p)).toBe('pocket');
    expect(curveKindWord('cutout')).toBe('the cut-out');
    // Refine carries a part holding one (no design form, fu 322), as the rounded one.
    expect(curvesCarried(c)).toBe(true);
    expect(curvesCarried(p)).toBe(true);
  });
  it('the bench lines and the Plans keys say square corners and the shop order', () => {
    expect(curveLines(part(cutoutCurve(F)), IMPERIAL)).toEqual([
      'Cut-out 4" × 2", square corners, centred 8" from the length min end and 3" in from the width min side: bore inside the waste, saw to the lines, pare the corners square',
    ]);
    expect(curveLines(part(pocket()), IMPERIAL)).toEqual([
      'Pocket 4" × 2", 1/4" deep in the thickness max face, square corners, centred 8" from the length min end and 3" in from the width min side: rout with a straight bit, then chop the corners square',
    ]);
    expect(JSON.stringify(partFeatures(part(cutoutCurve(F)), IMPERIAL))).toContain('Cut-out, 4\\" × 2\\", square corners');
    expect(JSON.stringify(partFeatures(part(pocket()), IMPERIAL))).toContain('Pocket, 4\\" × 2\\", 1/4\\" deep, square corners');
    // A rounded one's key is unchanged.
    expect(JSON.stringify(partFeatures(part(cutoutCurve({ ...F, radius: 0.5 })), IMPERIAL))).not.toContain('square');
  });
});

describe('no profile round a square opening (spec S7)', () => {
  it('a run round a square cut-out or pocket faults square-opening, builds nothing, and says why', () => {
    for (const c of [cutoutCurve(F), pocket()]) {
      const b = part(c, { profiles: [prof()] });
      expect(openingCurve(b, 'h', 'max')).toBeNull();
      expect(openingWord(b, 'h')).toBe(c.recess ? 'pocket' : 'cut-out');
      expect(profileFaults(b, b.profiles[0]!)).toEqual([{ kind: 'square-opening' }]);
      expect(volume(b)).toBeCloseTo(volume(part(c)), 9);
    }
    expect(profileFaultText({ kind: 'square-opening' })).toBe('the opening it runs round has square corners, which a bearing cannot follow');
  });
  it('the same run round the rounded one is clean; a pocket recessed from the other face is still no-opening', () => {
    const b = part(cutoutCurve({ ...F, radius: 0.5 }), { profiles: [prof()] });
    expect(profileFaults(b, b.profiles[0]!)).toEqual([]);
    const other = part(pocket(F, { face: 'min', depth: 0.25 }), { profiles: [prof()] });
    expect(profileFaults(other, other.profiles[0]!)).toEqual([{ kind: 'no-opening' }]);
  });
  it('squaring the corners under a run is refused in the profile\'s words', () => {
    const before = part(cutoutCurve({ ...F, radius: 0.5 }), { profiles: [prof()] });
    const after = { ...before, curves: [{ ...cutoutCurve(F), id: 'h' }] };
    expect(profileRefusal(before, after)).toBe('The roundover runs round this opening, and a bearing cannot follow square corners — remove the roundover first.');
    expect(PROFILE_REFUSAL['square-opening']).toMatch(/square corners/);
  });
});
