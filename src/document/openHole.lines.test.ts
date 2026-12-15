import { describe, expect, it } from 'vitest';
import { createBoard } from './document';
import { cutHoleRims, notchLines, openNotch } from './holeFaults';
import { boardEdges, partGeometry } from './bodies';
import { holeInstances, holeRims } from './holes';
import type { Board, HoleRow } from './types';

// fu 331, open holes spec §5: an open notch's rims stay in the stock, the edges across its mouth go, its side-face lines appear.
const PULL: HoleRow = {
  id: 'r1', face: 'thickness', from: 'max', diameter: 1.5, depth: 0.375, along: 'length', alongFrom: 'min', station: 9,
  count: 1, pitch: 0, acrossFrom: 'max', inset: 0.25, open: true,
};
const part = (holes: HoleRow[]): Board =>
  createBoard({ id: 'P', name: 'Front', material: 'maple', length: 18, width: 6, thickness: 0.75, posture: 'flat', position: [0, 0, 0], holes });
const EPS = 1e-9;
const inBox = (b: Board, p: readonly number[]) => p[0]! >= -EPS && p[0]! <= b.length + EPS && p[1]! >= -EPS && p[1]! <= b.width + EPS && p[2]! >= -EPS && p[2]! <= b.thickness + EPS;
const one = (r: HoleRow) => { const b = part([r]); return { b, h: holeInstances(b, r)[0]! }; };
// The pull's chord on the width max side (centre 1/4" in): |x − 9| < √(0.75² − 0.25²).
const HALF = Math.sqrt(0.75 ** 2 - 0.25 ** 2);

describe('an open notch\'s lines (spec §5)', () => {
  it('every rim point lies in the stock box, and some rim reaches the edge plane', () => {
    const { b, h } = one(PULL);
    const rims = cutHoleRims(b, h);
    expect(rims.flat().every((p) => inBox(b, p))).toBe(true);
    expect(rims.flat().some((p) => Math.abs(p[1]! - 6) < EPS)).toBe(true);
  });
  it('stopped: two axial lines on the side face and the floor chord, on the edge plane, within the chord', () => {
    const { b, h } = one(PULL);
    const l = notchLines(b, h, openNotch(b, h)!);
    expect(l).toHaveLength(3);
    for (const p of l.flat()) {
      expect(p[1]).toBe(6);
      expect(Math.abs(p[0]! - 9)).toBeLessThanOrEqual(HALF + EPS);
    }
    // The axial lines run from the mouth (z = 3/4) to the floor (z = 3/8); the chord sits at the floor.
    expect(l.slice(0, 2).map(([a, e]) => [a[2], e[2]])).toEqual([[0.75, 0.375], [0.75, 0.375]]);
    expect([l[2]![0][2], l[2]![1][2]]).toEqual([0.375, 0.375]);
  });
  it('through: the two axial lines only, face to face', () => {
    const { b, h } = one({ ...PULL, depth: 'through' });
    const l = notchLines(b, h, openNotch(b, h)!);
    expect(l.map(([a, e]) => [a[2], e[2]])).toEqual([[0.75, 0], [0.75, 0]]);
  });
  it('a half-hole: the crossings are the chord ends, a full diameter apart', () => {
    const { b, h } = one({ ...PULL, inset: 0 });
    const [[a], [c]] = notchLines(b, h, openNotch(b, h)!) as [[number[], number[]], [number[], number[]]];
    expect(Math.abs(a![0]! - c![0]!)).toBeCloseTo(1.5, 2);
  });
  it('no body edge runs through the notch\'s mouth; the edge either side of it stays', () => {
    const b = part([PULL]);
    const onEdge = partGeometry(b).edges.filter(([p, q]) => p.width === 6 && q.width === 6 && p.thickness === 0.75 && q.thickness === 0.75);
    const xs = onEdge.flatMap(([p, q]) => [[Math.min(p.length, q.length), Math.max(p.length, q.length)]]);
    expect(xs.every(([lo, hi]) => hi! <= 9 - HALF + 5e-3 && hi! >= 9 - HALF - 5e-3 || lo! >= 9 + HALF - 5e-3 && lo! <= 9 + HALF + 5e-3 || hi === 18 && lo! > 9 || lo === 0 && hi! < 9)).toBe(true);
    expect(xs.some(([lo]) => lo === 0)).toBe(true);
    expect(xs.some(([, hi]) => hi === 18)).toBe(true);
    expect(boardEdges(b)).toEqual(partGeometry(b).edges);
  });
  it('a closed row\'s rims and edges are as before', () => {
    const { open: _o, ...closed } = PULL;
    const { b, h } = one(closed);
    expect(cutHoleRims(b, h)).toEqual(holeRims(h));
    expect(partGeometry(b).edges).toEqual(partGeometry(part([])).edges);
  });
  it('a row of three where only the last crosses: only it is clipped and lined', () => {
    const r: HoleRow = { ...PULL, along: 'width', alongFrom: 'min', station: 2, count: 3, pitch: 2, acrossFrom: 'min', inset: 9 };
    const b = part([r]);
    const hs = holeInstances(b, r);
    expect(cutHoleRims(b, hs[0]!)).toEqual(holeRims(hs[0]!));
    expect(cutHoleRims(b, hs[2]!).length).toBeGreaterThan(0);
    expect(cutHoleRims(b, hs[2]!).flat().every((p) => inBox(b, p))).toBe(true);
  });
});
