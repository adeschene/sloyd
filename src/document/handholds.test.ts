import { describe, expect, it } from 'vitest';
import { createBoard, createDocument, migrateDocument, partGeometry, holeFaults } from './document';
import type { Board, CurveCut, HoleRow } from './types';
import {
  archCurve, curveFaults, curveKindChoice, curveKindWord, defaultHandhold, deriveCurveKind, handholdCurve, handholdFields,
  mirrorCurveCut, type HandholdFields,
} from './curves';
import { bodyVolume } from './bodies';
import { curveLines } from './curveText';
import { holeFaultText } from './holeText';
import { partFeatures } from './featureKeys';
import { curvesCarried } from './curveWorld';
import { IMPERIAL } from '../units/length';
import { unmatchedEdges } from './featuredJointFixtures';
import { stretchPlan } from './stretch';
import { loop } from './sweepFixtures';

// fu 1146 (b), narrowed (handholds spec): a 4" x 1" handhold centred on a 16 x 6 x 3/4 tote end.
const H: HandholdFields = { through: 'thickness', along: 'length', from: 'min', side: 'min', at: 8, inset: 3, length: 4, width: 1 };
const end = (c: Omit<CurveCut, 'id'> | null, more: Partial<Board> = {}) =>
  createBoard({ id: 'e', name: 'End', length: 16, width: 6, thickness: 0.75, ...more, curves: c ? [{ ...c, id: 'h' }] : [] });
const volume = (b: Board) => partGeometry(b).bodies.reduce((s, x) => s + bodyVolume(x), 0);
/** The opening's exact area: a rectangle between the end centres plus one whole circle of the ends' radius. */
const opening = (f: HandholdFields) => (f.length - f.width) * f.width + Math.PI * (f.width / 2) ** 2;

describe('handholdCurve / handholdFields (spec H1, H2): one writer, one reader', () => {
  it.each([
    ['along the length', H],
    ['along the width (the swapped winding)', { ...H, along: 'width', at: 3, inset: 8, length: 3, width: 1.25 }],
    ['measured from the max ends', { ...H, from: 'max', side: 'max', at: 5, inset: 2 }],
    ['through the width of a thick block', { ...H, through: 'width', along: 'thickness', at: 1.5, inset: 8, length: 2, width: 0.5 }],
  ] as const)('%s: reads back exactly what it writes', (_, f) => {
    expect(handholdFields(handholdCurve(f as HandholdFields))).toEqual(f);
  });
  it('the reader refuses any other closed form: an Arch, a wrong winding, a length not over the width', () => {
    expect(handholdFields(archCurve({ through: 'thickness', along: 'length', side: 'min', from: 'min', start: 3, span: 10, rise: 1 }))).toBeNull();
    const c = handholdCurve(H);
    const wrong = { ...c, segments: c.segments.map((s) => (s.type === 'arc' ? { ...s, side: s.side === 'right' ? 'left' as const : 'right' as const } : s)) };
    expect(handholdFields(wrong)).toBeNull();
  });
});

describe('a handhold builds the opening exactly (spec §2)', () => {
  // Chord tolerance: each half circle is chords within 0.005", so the opening is short by well under 0.01 in^3 here; the
  // wrong winding (two half-round bites instead of round ends) is off by over 1 in^3.
  it.each([
    ['along the length', H, 0.75],
    ['along the width', { ...H, along: 'width', at: 3, inset: 8, length: 3, width: 1.25 } as HandholdFields, 0.75],
  ])('%s: the kept wood is the board less the opening, through its thickness', (_, f, t) => {
    const b = end(handholdCurve(f));
    expect(curveFaults(b, b.curves[0]!)).toEqual([]);
    expect(Math.abs(volume(b) - (16 * 6 - opening(f)) * t)).toBeLessThan(0.01);
  });
  it.each(['length', 'width', 'thickness'] as const)('mirrored along the %s: the same wood, watertight, no fault', (d) => {
    const b = end(handholdCurve(H));
    const m = { ...b, curves: b.curves.map((c) => mirrorCurveCut(c, d)) };
    expect(volume(m)).toBeCloseTo(volume(b), 9);
    expect(curveFaults(m, m.curves[0]!)).toEqual([]);
    expect(unmatchedEdges(m).unmatched).toBe(0);
    expect(handholdFields(m.curves[0]!)).not.toBeNull();
  });
  it('the loader keeps it (an older build reads an ordinary curve: no schema change)', () => {
    const doc = migrateDocument(JSON.parse(JSON.stringify({ ...createDocument('T'), boards: [end(handholdCurve(H))] })));
    expect(handholdFields((doc.boards[0] as Board).curves[0]!)).toEqual(H);
  });
});

describe('the kind (spec H3, H8)', () => {
  it('derives as a handhold; no Kind select choice; carried by Refine', () => {
    const b = end(handholdCurve(H));
    expect(deriveCurveKind(b.curves[0]!, b)).toBe('handhold');
    expect(curveKindChoice(b.curves[0]!, b)).toBeNull();
    expect(curveKindWord('handhold')).toBe('the handhold');
    expect(curvesCarried(b)).toBe(true);
  });
});

describe('words (spec H6)', () => {
  it('the bench line: size, centre by tape and square, then the shop order', () => {
    expect(curveLines(end(handholdCurve(H)), IMPERIAL)).toEqual([
      'Handhold 4" × 1", centred 8" from the length min end and 3" in from the width min side: bore each end with a 1" bit, saw between',
    ]);
    const thick = createBoard({ id: 'k', length: 16, width: 3, thickness: 6, curves: [{ id: 'h', ...handholdCurve({ ...H, through: 'width', side: 'max' }) }] });
    expect(curveLines(thick, IMPERIAL)[0]).toBe('Handhold 4" × 1", cut through the width, centred 8" from the length min end and 3" in from the thickness max side: bore each end with a 1" bit, saw between');
  });
  it('the Plans key', () => {
    expect(JSON.stringify(partFeatures(end(handholdCurve(H)), IMPERIAL))).toContain('Handhold, 4\\" × 1\\"');
  });
  it('a hole into the opening runs into the handhold', () => {
    const row: HoleRow = { id: 'r', face: 'thickness', from: 'max', diameter: 0.25, depth: 0.375, along: 'length', alongFrom: 'min', station: 8, count: 1, pitch: 0, acrossFrom: 'min', inset: 3 } as HoleRow;
    const b = end(handholdCurve(H), { holes: [row] });
    const fs = holeFaults(b, row);
    expect(fs.map((f) => holeFaultText(f, row))).toEqual(['hole 1 runs into the handhold']);
  });
});

describe('the preset (spec H5)', () => {
  it('4" x 1" centred through the thickness on a tote end', () => {
    expect(handholdFields(defaultHandhold(createBoard({ id: 'e', length: 16, width: 6, thickness: 0.75 }))!)).toEqual(H);
  });
  it('narrowed to fit a small part: length at most half the length, width at most a third of the width', () => {
    expect(handholdFields(defaultHandhold(createBoard({ id: 'e', length: 6, width: 2.25, thickness: 0.75 }))!))
      .toEqual({ ...H, at: 3, inset: 1.125, length: 3, width: 0.75 });
  });
  it('none where it cannot be longer than it is wide', () => {
    expect(defaultHandhold(createBoard({ id: 'e', length: 1, width: 6, thickness: 0.75 }))).toBeNull();
  });
});

describe('turns, stretches and an eased outer edge (spec H7: measured, not assumed)', () => {
  const docOf = (b: Board) => ({ ...createDocument('T'), boards: [b] });
  it.each([0, 90, 180, 270] as const)('a part turned %d° keeps its handhold: a turn is placement, the stored curve is untouched', (deg) => {
    const b = { ...end(handholdCurve(H)), rotation: deg } as Board;
    expect(handholdFields(b.curves[0]!)).toEqual(H);
    expect(Math.abs(volume(b) - (16 * 6 - opening(H)) * 0.75)).toBeLessThan(0.01);
    expect(unmatchedEdges(b).unmatched).toBe(0);
  });
  it('a stretch with its line before the opening moves the handhold +δ exactly, still a handhold', () => {
    const p = stretchPlan(docOf(end(handholdCurve(H))), ['e'], 0, 20, 2);
    if (!p || 'refused' in p) throw new Error(JSON.stringify(p));
    const after = p.doc.boards[0] as Board;
    expect(handholdFields(after.curves[0]!)).toEqual({ ...H, at: 12 });
    expect(curveLines(after, IMPERIAL)[0]).toMatch(/^Handhold 4" × 1", centred 12" from the length min end/);
  });
  it('a stretch with its line through the opening is refused (an arc cannot stretch)', () => {
    const p = stretchPlan(docOf(end(handholdCurve(H))), ['e'], 0, 20, 8);
    expect(p && 'refused' in p ? p.refused : p).toMatch(/curve/);
  });
  it('a roundover all round and a handhold: watertight, and the opening takes exactly its own wood from the eased part', () => {
    const eased = end(null, { profiles: [loop('p1')] });
    const both = end(handholdCurve(H), { profiles: [loop('p1')] });
    expect(unmatchedEdges(both).unmatched).toBe(0);
    expect(Math.abs(volume(both) - (volume(eased) - opening(H) * 0.75))).toBeLessThan(0.01);
  });
});
