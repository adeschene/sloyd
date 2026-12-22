import { describe, expect, it } from 'vitest';
import { createBoard, createDocument, migrateDocument, partGeometry, holeFaults, CURRENT_VERSION } from './document';
import type { Board, CurveCut, Dimension, HoleRow } from './types';
import {
  CURVE_EPS, curveFaults, curveKindChoice, curveKindWord, cutoutCurve, cutoutFields, cutoutFits, defaultCutout, defaultPocket,
  deriveCurveKind, handholdFields, mirrorCurveCut, recessView, spanOf, uvDims, type CutoutFields,
} from './curves';
import { bodyVolume } from './bodies';
import { curveLines } from './curveText';
import { holeFaultText } from './holeText';
import { partFeatures } from './featureKeys';
import { curvesCarried } from './curveWorld';
import { snapPointsFor } from './snapPoints';
import { stretchPlan } from './stretch';
import { IMPERIAL } from '../units/length';
import { buildDiagrams } from './diagram';
import { mirrorDim, mirrorPart } from './frames';
import { unmatchedEdges } from './featuredJointFixtures';
import { loop } from './sweepFixtures';

// fu 1150 (c) (cut-outs spec): a 4" x 2" opening with 1/2" corners, centred on a 16 x 6 x 3/4 part.
const F: CutoutFields = { through: 'thickness', along: 'length', from: 'min', side: 'min', at: 8, inset: 3, length: 4, width: 2, radius: 0.5 };
const P: NonNullable<CurveCut['recess']> = { face: 'max', depth: 0.25 };
const pocket = (f: CutoutFields = F, r: NonNullable<CurveCut['recess']> = P): Omit<CurveCut, 'id'> => ({ ...cutoutCurve(f), recess: r });
const part = (c: Omit<CurveCut, 'id'> | null, more: Partial<Board> = {}) =>
  createBoard({ id: 'e', name: 'Panel', length: 16, width: 6, thickness: 0.75, ...more, curves: c ? [{ ...c, id: 'h' }] : [] });
const volume = (b: Board) => partGeometry(b).bodies.reduce((s, x) => s + bodyVolume(x), 0);
const area = (f: Pick<CutoutFields, 'length' | 'width' | 'radius'>) => f.length * f.width - (4 - Math.PI) * f.radius ** 2;
const load = (b: Board) => migrateDocument(JSON.parse(JSON.stringify({ ...createDocument('T'), boards: [b] }))).boards[0] as Board;
const row = (from: 'min' | 'max', depth: number, station = 8): HoleRow => ({ id: 'r', face: 'thickness', from, diameter: 0.25, depth, along: 'length', alongFrom: 'min', station, count: 1, pitch: 0, acrossFrom: 'min', inset: 3 } as HoleRow);

describe('the writer, on every through and along (spec C1; the winding fails silently, measured)', () => {
  const B = { id: 'e', name: 'B', length: 16, width: 10, thickness: 8 } as const;
  const full = volume(createBoard({ ...B }));
  const cases = (['thickness', 'width', 'length'] as Dimension[]).flatMap((through) => uvDims(through).flatMap((along) =>
    ([[4, 2, 0.5], [2, 3, 0.25], [3, 3, 1]] as const).map(([length, width, radius]) => {
      const other = uvDims(through).find((d) => d !== along)!;
      return { through, along, from: 'min', side: 'max', at: B[along] / 2 - 0.5, inset: B[other] / 2 + 0.3, length, width, radius } as CutoutFields;
    })));
  it.each(cases.map((f) => [`${f.through}/${f.along} ${f.length}x${f.width} r${f.radius}`, f] as const))('%s takes exactly its own wood, watertight, and reads back', (_, f) => {
    const b = createBoard({ ...B, curves: [{ ...cutoutCurve(f), id: 'h' }] });
    const exact = area(f) * B[f.through];
    // The arcs are built as chords (CURVE_TOLERANCE): a little under the exact area, never over.
    expect((full - volume(b) - exact) / exact).toBeLessThan(0);
    expect((full - volume(b) - exact) / exact).toBeGreaterThan(-0.003);
    expect(unmatchedEdges(b).unmatched).toBe(0);
    expect(curveFaults(b, b.curves[0]!)).toEqual([]);
    expect(cutoutFields(cutoutCurve(f))).toEqual(f);
  });
});

describe('the reader and its bound (spec C2, C5)', () => {
  it('cutoutFits: a radius above zero, every straight side longer than CURVE_EPS', () => {
    expect(cutoutFits(F)).toBe(true);
    // fu 1154 (a) (square corners spec S2): exactly 0 is square corners; a sliver above it is refused.
    expect(cutoutFits({ ...F, radius: 0 })).toBe(true);
    expect(cutoutFits({ ...F, radius: CURVE_EPS / 2 })).toBe(false);
    expect(cutoutFits({ ...F, radius: 1 })).toBe(false);
    expect(cutoutFits({ ...F, radius: 1 - CURVE_EPS / 4 })).toBe(false);
    expect(cutoutFits({ ...F, radius: 1 - 2 * CURVE_EPS })).toBe(true);
    expect(cutoutFits({ ...F, length: 1.5, radius: 0.75 })).toBe(false);
  });
  it('a corner past the bound is no cut-out; a handhold is not one, nor one with an arc stored by rise', () => {
    expect(cutoutFields(cutoutCurve({ ...F, radius: 1 }))).toBeNull();
    expect(handholdFields(cutoutCurve(F))).toBeNull();
    const byRise = { ...cutoutCurve(F), segments: cutoutCurve(F).segments.map((s) => (s.type === 'arc' ? { type: 'arc', to: s.to, side: s.side, rise: 0.5 * (1 - Math.SQRT1_2) } : s)) } as Omit<CurveCut, 'id'>;
    expect(cutoutFields(byRise)).toBeNull();
  });
  it('a mirror along each dimension still reads back as a cut-out, the same size', () => {
    for (const d of ['length', 'width', 'thickness'] as const) {
      const m = cutoutFields(mirrorCurveCut({ ...cutoutCurve(F), id: 'h' }, d));
      expect(m).toMatchObject({ length: 4, width: 2, radius: 0.5 });
    }
  });
});

describe('the loader (spec C9)', () => {
  it('the version is 83; a cut-out and a pocket are kept', () => {
    expect(CURRENT_VERSION).toBe(91);   // fu 1158 (a): 84 (a round floor)
    expect(cutoutFields(load(part(cutoutCurve(F))).curves[0]!)).toEqual(F);
    expect(load(part(pocket())).curves[0]!.recess).toEqual(P);
  });
  it('a recess on an 8-segment loop that is not a cut-out drops the curve', () => {
    const raw = JSON.parse(JSON.stringify({ ...createDocument('T'), boards: [part(pocket())] }));
    raw.boards[0].curves[0].segments[3].radius = 0.6;
    expect((migrateDocument(raw).boards[0] as Board).curves).toEqual([]);
  });
});

describe('the geometry of a pocket (spec C8)', () => {
  it.each([['max', 0.25], ['min', 0.25], ['max', 0.5]] as const)('a pocket %s %d deep takes exactly its own wood, watertight', (face, depth) => {
    const b = part(pocket(F, { face, depth }));
    const took = 16 * 6 * 0.75 - volume(b);
    expect(took).toBeLessThan(area(F) * depth);
    expect(took).toBeGreaterThan(area(F) * depth * 0.997);
    expect(unmatchedEdges(b).unmatched).toBe(0);
  });
  it('recessView: a square span from its face, marked a recess', () => {
    const b = part(pocket());
    expect(spanOf(recessView(b, b.curves[0]!))).toEqual({ lo: 0.5, hi: 0.75, stopLo: true, stopHi: false, square: true, recess: true });
  });
  it('a pocket as deep as the part is kept, faulted too-deep', () => {
    const b = load(part(pocket(F, { face: 'max', depth: 0.75 })));
    expect(curveFaults(b, b.curves[0]!)).toEqual([{ kind: 'too-deep' }]);
  });
  it('a roundover all round and a cut-out: watertight, the opening takes exactly its own wood from the eased part', () => {
    const eased = part(null, { profiles: [loop('p1')] });
    const both = part(cutoutCurve(F), { profiles: [loop('p1')] });
    expect(unmatchedEdges(both).unmatched).toBe(0);
    const took = volume(eased) - volume(both);
    expect(took).toBeLessThan(area(F) * 0.75);
    expect(took).toBeGreaterThan(area(F) * 0.75 * 0.997);
  });
  it('mirrorPart across a width pocket flips it to the other face (no posture puts the thickness across a mirror)', () => {
    const block = (posture: Board['posture']) => createBoard({ id: 'e', length: 16, width: 3, thickness: 3, posture,
      curves: [{ id: 'h', ...pocket({ ...F, through: 'width', inset: 1.5 }, { face: 'max', depth: 0.5 }) }] });
    const b = (['flat', 'on-edge', 'upright'] as const).map(block).find((x) => mirrorDim(x) === 'width')!;
    const m = mirrorPart(b);
    expect(m.curves[0]!.recess).toEqual({ face: 'min', depth: 0.5 });
    expect(volume(m)).toBeCloseTo(volume(b), 9);
  });
});

describe('holes, snaps, the part diagram, stretch (spec C8)', () => {
  it('a hole into the opening runs into the cut-out; into the floor, the pocket; below the floor, clean', () => {
    const into = row('min', 0.5);
    expect(holeFaults(part(cutoutCurve(F), { holes: [into] }), into).map((f) => holeFaultText(f, into))).toEqual(['hole 1 runs into the cut-out']);
    const floor = row('max', 0.375);
    expect(holeFaults(part(pocket(), { holes: [floor] }), floor).map((f) => holeFaultText(f, floor))).toEqual(['hole 1 runs into the pocket']);
    const below = row('min', 0.375);
    expect(holeFaults(part(pocket(), { holes: [below] }), below)).toEqual([]);
  });
  it('snap points: a pocket marks its mouth and its floor, nothing on the far face', () => {
    const plain = new Set(snapPointsFor(part(null)).map((p) => JSON.stringify(p.at)));
    const added = snapPointsFor(part(pocket())).filter((p) => !plain.has(JSON.stringify(p.at)));
    expect(added.some((p) => p.at[1] === 0.75)).toBe(true);
    expect(added.filter((p) => p.at[1] === 0.5).length).toBe(8);
    expect(added.every((p) => p.at[1] === 0.75 || p.at[1] === 0.5)).toBe(true);
  });
  it.each(['max', 'min'] as const)('the part diagram draws a %s pocket in its own face\'s view only; a cut-out in the min view', (face) => {
    const views = buildDiagrams(part(pocket(F, { face, depth: 0.25 })), IMPERIAL);
    expect(views.filter((v) => v.curves.length > 0).map((v) => `${v.face}|${v.from}`)).toEqual([`thickness|${face}`]);
    const t = buildDiagrams(part(cutoutCurve(F)), IMPERIAL);
    expect(t.filter((v) => v.curves.length > 0).map((v) => `${v.face}|${v.from}`)).toEqual(['thickness|min']);
  });
  it('a stretch whose line crosses the opening is refused; one past it moves it whole', () => {
    const docOf = (b: Board) => ({ ...createDocument('T'), boards: [b] });
    const p = stretchPlan(docOf(part(cutoutCurve(F))), ['e'], 0, 20, 8);
    expect(p && 'refused' in p ? p.refused : p).toMatch(/curve crosses/);
    const q = stretchPlan(docOf(part(cutoutCurve(F))), ['e'], 0, 20, 12);
    if (!q || 'refused' in q) throw new Error(JSON.stringify(q));
    expect(cutoutFields((q.doc.boards[0] as Board).curves[0]!)).toEqual(F);
  });
});

describe('the kinds and words (spec C3, C7)', () => {
  it('a cut-out and a pocket: their own kinds, no Kind select, carried by Refine', () => {
    const c = part(cutoutCurve(F)), p = part(pocket());
    expect(deriveCurveKind(c.curves[0]!, c)).toBe('cutout');
    expect(deriveCurveKind(p.curves[0]!, p)).toBe('pocket');
    expect(curveKindChoice(c.curves[0]!, c)).toBeNull();
    expect(curveKindWord('cutout')).toBe('the cut-out');
    expect(curveKindWord('pocket')).toBe('the pocket');
    expect(curvesCarried(c)).toBe(true);
    expect(curvesCarried(p)).toBe(true);
  });
  it('the bench lines and the Plans keys', () => {
    expect(curveLines(part(cutoutCurve(F)), IMPERIAL)).toEqual([
      'Cut-out 4" × 2", 1/2" corners, centred 8" from the length min end and 3" in from the width min side: bore each corner with a 1" bit, saw between',
    ]);
    expect(curveLines(part(pocket()), IMPERIAL)).toEqual([
      'Pocket 4" × 2", 1/4" deep in the thickness max face, 1/2" corners, centred 8" from the length min end and 3" in from the width min side: rout with a straight bit no wider than 1"',
    ]);
    expect(JSON.stringify(partFeatures(part(cutoutCurve(F)), IMPERIAL))).toContain('Cut-out, 4\\" × 2\\"');
    expect(JSON.stringify(partFeatures(part(pocket()), IMPERIAL))).toContain('Pocket, 4\\" × 2\\", 1/4\\" deep');
  });
});

describe('the presets (spec C6)', () => {
  it('4" x 2", 1/4" corners, centred; the pocket 1/4" deep in the max face', () => {
    const b = createBoard({ id: 'e', length: 16, width: 6, thickness: 0.75 });
    expect(cutoutFields(defaultCutout(b)!)).toEqual({ ...F, radius: 0.25 });
    expect(defaultPocket(b)!.recess).toEqual(P);
  });
  it('a narrow part narrows it, the corners a quarter of the shorter side', () => {
    const b = createBoard({ id: 'e', length: 16, width: 1.5, thickness: 0.75 });
    expect(cutoutFields(defaultCutout(b)!)).toMatchObject({ length: 4, width: 0.5, radius: 0.125 });
  });
});
