import { describe, expect, it } from 'vitest';
import { createBoard } from './document';
import { holeDrawingSegments } from './holeDrawing';
import { boardSnapPoints, fromWorld } from './snapPoints';
import { buildDiagrams } from './diagram';
import { partFeatures } from './featureKeys';
import { holeLine } from './holeText';
import { IMPERIAL } from '../units/length';
import type { Board, HoleRow } from './types';

// fu 331, open holes spec §5, §7: Plans, the cut-list diagram, snaps and the words for an open notch.
const PULL: HoleRow = {
  id: 'r1', face: 'thickness', from: 'max', diameter: 1.5, depth: 0.375, along: 'length', alongFrom: 'min', station: 9,
  count: 1, pitch: 0, acrossFrom: 'max', inset: 0.25, open: true,
};
// A screw hole into the width max edge, so that side's view exists for another reason.
const EDGE_HOLE: HoleRow = {
  id: 'r2', face: 'width', from: 'max', diameter: 0.25, depth: 1, along: 'length', alongFrom: 'min', station: 3,
  count: 1, pitch: 0, acrossFrom: 'min', inset: 0.375,
};
const part = (holes: HoleRow[]): Board =>
  createBoard({ id: 'P', name: 'Front', material: 'maple', length: 18, width: 6, thickness: 0.75, posture: 'flat', position: [0, 0, 0], holes });
const EPS = 1e-6;
const local = (b: Board, p: readonly number[]) => { const q = fromWorld(b, p); return [q.length, q.width, q.thickness]; };
const inBox = (_b: Board, p: number[]) => p[0]! >= -EPS && p[0]! <= 18 + EPS && p[1]! >= -EPS && p[1]! <= 6 + EPS && p[2]! >= -EPS && p[2]! <= 0.75 + EPS;
const HALF = Math.sqrt(0.75 ** 2 - 0.25 ** 2);

describe('Plans (spec §5)', () => {
  it.each([[[0, 0, 1]], [[0, 1, 0]], [[1, 0, 0]]])('every line lies in the stock box, looking along %j', (toward) => {
    const b = part([PULL]);
    const segs = holeDrawingSegments(b, toward);
    expect(segs.length).toBeGreaterThan(0);
    expect(segs.flat().every((p) => inBox(b, local(b, p)))).toBe(true);
  });
  it('the side-face lines are drawn (points on the width max plane below the mouth)', () => {
    const b = part([PULL]);
    const segs = holeDrawingSegments(b, [0, 0, 1]).map(([a, e]) => [local(b, a), local(b, e)]);
    const axial = segs.filter(([a, e]) => Math.abs(a![1]! - 6) < EPS && Math.abs(e![1]! - 6) < EPS && Math.abs(Math.abs(a![2]! - e![2]!) - 0.375) < EPS);
    expect(axial).toHaveLength(2);
  });
});

describe('the cut-list diagram (spec §5)', () => {
  it('the entry view\'s circle is open; a closed row\'s is not', () => {
    const v = buildDiagrams(part([PULL]), IMPERIAL).find((x) => x.key === 'thickness|max')!;
    expect(v.holes[0]!.open).toBe(true);
    const { open: _o, ...closed } = PULL;
    expect('open' in buildDiagrams(part([closed]), IMPERIAL).find((x) => x.key === 'thickness|max')!.holes[0]!).toBe(false);
  });
  it('the notch opens no view of its own; in the crossed side\'s existing view its box is solid and chord wide', () => {
    expect(buildDiagrams(part([PULL]), IMPERIAL).map((v) => v.key)).toEqual(['thickness|max']);
    const views = buildDiagrams(part([PULL, EDGE_HOLE]), IMPERIAL);
    const side = views.find((v) => v.key === 'width|max')!.holeSides.find((s) => s.row === 'r1')!;
    expect(side.open).toBe(true);
    const lateral = side.axis === 'h' ? side.v : side.h;
    expect(lateral[0]).toBeCloseTo(9 - HALF, 9);
    expect(lateral[1]).toBeCloseTo(9 + HALF, 9);
  });
  it('a notch seen from any other side is dashed (no open flag)', () => {
    const other: HoleRow = { ...EDGE_HOLE, id: 'r3', from: 'min' };
    const views = buildDiagrams(part([PULL, other]), IMPERIAL);
    const side = views.find((v) => v.key === 'width|min')!.holeSides.find((s) => s.row === 'r1')!;
    expect('open' in side).toBe(false);
  });
});

describe('snaps (spec §5)', () => {
  const corners = (r: HoleRow) => {
    const b = part([r]);
    return boardSnapPoints(b).filter((p) => p.kind === 'corner').map((p) => local(b, p.at)).filter((p) => Math.abs(p[1]! - 6) < EPS && p[0]! > 7 && p[0]! < 11);
  };
  it('four corners on the edge, exactly on the circle: two at the mouth, two at the floor', () => {
    const c = corners(PULL);
    expect(c).toHaveLength(4);
    for (const p of c) expect(Math.abs(Math.abs(p[0]! - 9) - HALF)).toBeLessThan(1e-9);
    expect(c.map((p) => p[2]).sort()).toEqual([0.375, 0.375, 0.75, 0.75]);
  });
  it('a closed row offers none', () => {
    const { open: _o, ...closed } = PULL;
    expect(corners(closed)).toHaveLength(0);
  });
});

describe('the words (spec §7)', () => {
  it('the bench line names the edge, before any check', () => {
    expect(holeLine(part([PULL]), PULL, IMPERIAL)).toMatch(/, open at the width max side$/);
    expect(holeLine(part([PULL]), PULL, IMPERIAL)).toBe('Hole 1-1/2" dia × 3/8" deep in the thickness face (max side), 9" from the length min end, 1/4" in from the width max side, open at the width max side');
    // A sliver (centre past the edge) is no notch: no open words, its check as ever.
    const sliver = { ...PULL, inset: -0.1 };
    expect(holeLine(part([sliver]), sliver, IMPERIAL)).not.toMatch(/open at/);
    expect(holeLine(part([sliver]), sliver, IMPERIAL)).toMatch(/— check:/);
  });
  it('an open row crossing nothing, and a closed row, read as before', () => {
    const { open: _o, ...closed } = PULL;
    const far = { ...PULL, inset: 2 };
    const { open: _p, ...farClosed } = far;
    expect(holeLine(part([far]), far, IMPERIAL)).toBe(holeLine(part([farClosed]), farClosed, IMPERIAL));
    expect(holeLine(part([closed]), closed, IMPERIAL)).not.toMatch(/open at/);
  });
  it('the Plans key line says open at the edge', () => {
    const f = partFeatures(part([PULL]), IMPERIAL).find((x) => x.text.startsWith('Hole'))!;
    expect(f.text).toMatch(/, open at the edge$/);
  });
});
