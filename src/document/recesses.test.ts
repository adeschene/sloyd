import { describe, expect, it } from 'vitest';
import { createBoard, createDocument, migrateDocument, partGeometry, holeFaults, CURRENT_VERSION } from './document';
import type { Board, CurveCut, HoleRow } from './types';
import {
  curveFaults, curveKindChoice, curveKindWord, curveValues, defaultRecess, deriveCurveKind, handholdCurve, handholdFields,
  mirrorCurveCut, recessView, sameCurve, spanOf, type HandholdFields,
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

// fu 365 (recesses spec): a 4" x 1" slot, 1/4" deep in the thickness max face of a 16 x 6 x 3/4 lid.
const H: HandholdFields = { through: 'thickness', along: 'length', from: 'min', side: 'min', at: 8, inset: 3, length: 4, width: 1 };
const R: NonNullable<CurveCut['recess']> = { face: 'max', depth: 0.25 };
const rec = (f: HandholdFields = H, r: NonNullable<CurveCut['recess']> = R): Omit<CurveCut, 'id'> => ({ ...handholdCurve(f), recess: r });
const lid = (c: Omit<CurveCut, 'id'> | null, more: Partial<Board> = {}) =>
  createBoard({ id: 'e', name: 'Lid', length: 16, width: 6, thickness: 0.75, ...more, curves: c ? [{ ...c, id: 'h' }] : [] });
const volume = (b: Board) => partGeometry(b).bodies.reduce((s, x) => s + bodyVolume(x), 0);
const opening = (f: HandholdFields) => (f.length - f.width) * f.width + Math.PI * (f.width / 2) ** 2;
const row = (from: 'min' | 'max', depth: number): HoleRow => ({ id: 'r', face: 'thickness', from, diameter: 0.25, depth, along: 'length', alongFrom: 'min', station: 8, count: 1, pitch: 0, acrossFrom: 'min', inset: 3 } as HoleRow);

describe('the stored form (spec R1, R2)', () => {
  it('a through curve keeps its value byte for byte; a recess is part of "same curve"', () => {
    const through = handholdCurve(H);
    expect(curveValues(through).includes('recess')).toBe(false);
    // Byte for byte as before: the five stored fields, no sixth (empty) one.
    expect(curveValues(through).split('|')).toHaveLength(5);
    expect(curveValues(rec()).split('|')).toHaveLength(6);
    expect(sameCurve(through, rec())).toBe(false);
    expect(sameCurve(rec(), rec(H, { face: 'min', depth: 0.25 }))).toBe(false);
    expect(sameCurve(rec(), rec())).toBe(true);
  });
  it('the version is 82 and the loader keeps a recess', () => {
    expect(CURRENT_VERSION).toBe(92);
    const doc = migrateDocument(JSON.parse(JSON.stringify({ ...createDocument('T'), boards: [lid(rec())] })));
    expect((doc.boards[0] as Board).curves[0]!.recess).toEqual(R);
  });
  it.each([
    ['a face not min/max', { face: 'top', depth: 0.25 }],
    ['a depth of zero', { face: 'max', depth: 0 }],
    ['a non-finite depth', { face: 'max', depth: null }],
    ['not an object', 'max'],
  ])('a malformed recess drops the WHOLE curve (dropping the field would cut it through): %s', (_, r) => {
    const raw = JSON.parse(JSON.stringify({ ...createDocument('T'), boards: [lid(handholdCurve(H))] }));
    raw.boards[0].curves[0].recess = r;
    expect((migrateDocument(raw).boards[0] as Board).curves).toEqual([]);
  });
  it('a recess on any form but a handhold drops the curve', () => {
    const raw = JSON.parse(JSON.stringify({ ...createDocument('T'), boards: [lid(handholdCurve(H))] }));
    raw.boards[0].curves[0].segments[1].side = 'left';
    raw.boards[0].curves[0].recess = R;
    expect((migrateDocument(raw).boards[0] as Board).curves).toEqual([]);
  });
  it('a recess as deep as the part is kept, faulted too-deep', () => {
    const doc = migrateDocument(JSON.parse(JSON.stringify({ ...createDocument('T'), boards: [lid(rec(H, { face: 'max', depth: 0.75 }))] })));
    const b = doc.boards[0] as Board;
    expect(curveFaults(b, b.curves[0]!)).toEqual([{ kind: 'too-deep' }]);
    expect(curveFaults(lid(rec()), rec())).toEqual([]);
  });
});

describe('the geometry (spec R3)', () => {
  it.each([['max', 0.25], ['min', 0.25], ['max', 0.5]] as const)('a recess %s %d deep takes exactly its own wood, watertight', (face, depth) => {
    const b = lid(rec(H, { face, depth }));
    expect(Math.abs(volume(b) - (16 * 6 * 0.75 - opening(H) * depth))).toBeLessThan(0.005);
    expect(unmatchedEdges(b).unmatched).toBe(0);
  });
  it('recessView: a square span from its face, marked a recess; a through curve has none', () => {
    const b = lid(rec());
    expect(spanOf(recessView(b, b.curves[0]!))).toEqual({ lo: 0.5, hi: 0.75, stopLo: true, stopHi: false, square: true, recess: true });
    const m = lid(rec(H, { face: 'min', depth: 0.25 }));
    expect(spanOf(recessView(m, m.curves[0]!))).toEqual({ lo: 0, hi: 0.25, stopLo: false, stopHi: true, square: true, recess: true });
    const t = lid(handholdCurve(H));
    expect(recessView(t, t.curves[0]!)).toBe(t.curves[0]);
  });
  it('mirrored along the thickness, the face flips and the wood is the same; along the length, it stays', () => {
    const b = lid(rec());
    const m = { ...b, curves: b.curves.map((c) => mirrorCurveCut(c, 'thickness')) };
    expect(m.curves[0]!.recess).toEqual({ face: 'min', depth: 0.25 });
    expect(volume(m)).toBeCloseTo(volume(b), 9);
    expect(mirrorCurveCut(b.curves[0]!, 'length').recess).toEqual(R);
  });
  it('a thicker part keeps a max-face recess on that face, the same depth', () => {
    const b = lid(rec(), { thickness: 1 });
    expect(spanOf(recessView(b, b.curves[0]!))).toMatchObject({ lo: 0.75, hi: 1 });
  });
});

describe('an eased outer edge', () => {
  it('a roundover all round and a recess: watertight, the recess takes exactly its own wood from the eased part', () => {
    const eased = lid(null, { profiles: [loop('p1')] });
    const both = lid(rec(), { profiles: [loop('p1')] });
    expect(unmatchedEdges(both).unmatched).toBe(0);
    expect(Math.abs(volume(both) - (volume(eased) - opening(H) * 0.25))).toBeLessThan(0.005);
  });
});

describe('a mirrored part whose mirror crosses the recess\'s through dimension (spec R12; the fu 366 lesson: test mirrored copies)', () => {
  // No posture puts a part's thickness across the mirror (mirrorDim is length or width), so the case is a recess cut through the
  // WIDTH, in an edge of a 16 x 3 x 2 block.
  it('mirrorPart flips the recess to the other face; the wood is the same', () => {
    const block = (posture: Board['posture']) => createBoard({ id: 'e', length: 16, width: 3, thickness: 2, posture,
      curves: [{ id: 'h', ...rec({ ...H, through: 'width', inset: 1 }, { face: 'max', depth: 0.5 }) }] });
    expect((['flat', 'on-edge', 'upright'] as const).map((p) => mirrorDim(block(p)))).not.toContain('thickness');
    const b = (['flat', 'on-edge', 'upright'] as const).map(block).find((x) => mirrorDim(x) === 'width');
    expect(b).toBeDefined();
    const m = mirrorPart(b!);
    expect(m.curves[0]!.recess).toEqual({ face: 'min', depth: 0.5 });
    expect(spanOf(recessView(m, m.curves[0]!))).toMatchObject({ lo: 0, hi: 0.5 });
    expect(volume(m)).toBeCloseTo(volume(b!), 9);
  });
});

describe('holes and snap points (spec R6, R7)', () => {
  it('a hole into the floor runs into the recess; one from the far face short of the floor is clean', () => {
    const into = row('max', 0.375);
    const b = lid(rec(), { holes: [into] });
    expect(holeFaults(b, into).map((f) => holeFaultText(f, into))).toEqual(['hole 1 runs into the recess']);
    const below = row('min', 0.375);
    expect(holeFaults(lid(rec(), { holes: [below] }), below)).toEqual([]);
    const touches = row('min', 0.5);
    expect(holeFaults(lid(rec(), { holes: [touches] }), touches).map((f) => f.kind)).toEqual(['breaks-out']);
  });
  it('snap points: the arcs at the open face, their ends at the floor too; none on the far face', () => {
    const plain = new Set(snapPointsFor(lid(null)).map((p) => JSON.stringify(p.at)));
    const added = snapPointsFor(lid(rec())).filter((p) => !plain.has(JSON.stringify(p.at)));
    // Two arcs: four ends, two crowns, two centres at the open face (y = 3/4), the four ends again at the floor (y = 1/2).
    expect(added.filter((p) => p.at[1] === 0.75).length).toBe(8);
    expect(added.filter((p) => p.at[1] === 0.5).map((p) => p.kind)).toEqual(['corner', 'corner', 'corner', 'corner']);
    expect(added.length).toBe(12);
    // Through, the same eight marks on both faces.
    const through = snapPointsFor(lid(handholdCurve(H))).filter((p) => !plain.has(JSON.stringify(p.at)));
    expect(through.length).toBe(16);
  });
});

describe('the kind and words (spec R8, R11)', () => {
  it('a recess: its own kind, no Kind select, carried by Refine', () => {
    const b = lid(rec());
    expect(deriveCurveKind(b.curves[0]!, b)).toBe('recess');
    expect(curveKindChoice(b.curves[0]!, b)).toBeNull();
    expect(curveKindWord('recess')).toBe('the recess');
    expect(curvesCarried(b)).toBe(true);
    expect(handholdFields(b.curves[0]!)).toEqual(H);
  });
  it('the bench line and the Plans key', () => {
    expect(curveLines(lid(rec()), IMPERIAL)).toEqual([
      'Recess 4" × 1", 1/4" deep in the thickness max face, centred 8" from the length min end and 3" in from the width min side: rout with a 1" straight bit between stops',
    ]);
    expect(JSON.stringify(partFeatures(lid(rec()), IMPERIAL))).toContain('Recess, 4\\" × 1\\", 1/4\\" deep');
  });
});

describe('the part diagram (spec R13)', () => {
  it.each(['max', 'min'] as const)('a recess in the %s face is drawn in that face\'s view only, with its line', (face) => {
    const views = buildDiagrams(lid(rec(H, { face, depth: 0.25 })), IMPERIAL);
    const drawn = views.filter((v) => v.curves.length > 0);
    expect(drawn.map((v) => `${v.face}|${v.from}`)).toEqual([`thickness|${face}`]);
    expect(views.some((v) => v.face === 'thickness' && v.from !== face && v.curves.length > 0)).toBe(false);
  });
  it('a through handhold is drawn in the min view, as before', () => {
    const views = buildDiagrams(lid(handholdCurve(H)), IMPERIAL);
    expect(views.filter((v) => v.curves.length > 0).map((v) => `${v.face}|${v.from}`)).toEqual(['thickness|min']);
  });
});

describe('stretch (spec R12)', () => {
  // A thickness never stretches (any part); a recess cut through the WIDTH, in an edge of a 16 x 3 x 2 block, can be reached.
  const docOf = (b: Board) => ({ ...createDocument('T'), boards: [b] });
  const block = () => createBoard({ id: 'e', name: 'Block', length: 16, width: 3, thickness: 2,
    curves: [{ id: 'h', ...rec({ ...H, through: 'width', inset: 1 }, { face: 'max', depth: 0.5 }) }] });
  it('along the width with the line through the recess: refused', () => {
    const p = stretchPlan(docOf(block()), ['e'], 2, 4, 2.75);
    expect(p && 'refused' in p ? p.refused : p).toMatch(/curve crosses/);
  });
  it('along the width with the line below the floor: the stored recess is unchanged and rides its face', () => {
    const p = stretchPlan(docOf(block()), ['e'], 2, 4, 1);
    if (!p || 'refused' in p) throw new Error(JSON.stringify(p));
    const after = p.doc.boards[0] as Board;
    expect(after.width).toBe(4);
    expect(after.curves[0]!.recess).toEqual({ face: 'max', depth: 0.5 });
    expect(spanOf(recessView(after, after.curves[0]!))).toMatchObject({ lo: 3.5, hi: 4 });
  });
});

describe('the preset (spec R10)', () => {
  it('4" x 1", 1/4" deep in the thickness max face, centred', () => {
    const c = defaultRecess(createBoard({ id: 'e', length: 16, width: 6, thickness: 0.75 }))!;
    expect(handholdFields(c)).toEqual(H);
    expect(c.recess).toEqual(R);
  });
  it('a third of a thin part\'s thickness', () => {
    expect(defaultRecess(createBoard({ id: 'e', length: 16, width: 6, thickness: 0.5 }))!.recess).toEqual({ face: 'max', depth: 0.5 / 3 });
  });
});
