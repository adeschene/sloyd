import { describe, expect, it } from 'vitest';
import { createBoard } from './document';
import { glueSeams } from './glueSeams';
import { newBandType } from './banding';
import type { Board, Dimension, HoleRow, ProfileSide } from './types';
import type { Point, Segment } from './cuts';

// fu 562 (glue seams spec §5): a stored glue-up's seams, cut from the part. Every value is hand-derived.
const top = (over: Partial<Board> = {}, strips = 4): Board =>
  ({ ...createBoard({ id: 't', name: 'Top', material: 'pine', length: 40, width: 22, thickness: 0.75, ...over }), glueUp: { strips } });
const EPS = 1e-6;
const len = ([a, b]: Segment) => Math.hypot(a.length - b.length, a.width - b.width, a.thickness - b.thickness);
const at = (segs: readonly Segment[], dim: Dimension, v: number) =>
  segs.filter(([a, b]) => Math.abs(a[dim] - v) < EPS && Math.abs(b[dim] - v) < EPS);
const total = (segs: readonly Segment[]) => segs.reduce((s, g) => s + len(g), 0);
const planes = (segs: readonly Segment[], dim: Dimension) =>
  [...new Set(segs.map(([a]) => Math.round(a[dim] * 1e6) / 1e6))].sort((x, y) => x - y);
const key = (p: Point) => `${p.length.toFixed(6)},${p.width.toFixed(6)},${p.thickness.toFixed(6)}`;

describe('glueSeams (fu 562)', () => {
  it('a plain 40 × 22 × 3/4 top, 4 strips: three seams at width 5.5, 11, 16.5, each a rectangle loop', () => {
    const s = glueSeams(top(), []);
    expect(planes(s, 'width')).toEqual([5.5, 11, 16.5]);
    for (const w of [5.5, 11, 16.5]) expect(total(at(s, 'width', w))).toBeCloseTo(2 * 40 + 2 * 0.75, 9);
    expect(at(s, 'width', 5.5).length + at(s, 'width', 11).length + at(s, 'width', 16.5).length).toBe(s.length);
  });

  it('grain width swaps the axis', () => {
    const s = glueSeams(top({ grain: 'width' }), []);
    expect(planes(s, 'length')).toEqual([10, 20, 30]);
    for (const l of [10, 20, 30]) expect(total(at(s, 'length', l))).toBeCloseTo(2 * 22 + 2 * 0.75, 9);
  });

  it('a face hole on a seam breaks the face lines at its chord and runs down its walls', () => {
    const hole: HoleRow = { id: 'h', face: 'thickness', from: 'max', diameter: 1, depth: 'through', along: 'length', alongFrom: 'min',
      station: 20, count: 1, pitch: 0, acrossFrom: 'min', inset: 11 };
    const s = at(glueSeams(top({ holes: [hole] }), []), 'width', 11);
    // Face lines 2 × (40 − 1), ends 2 × 3/4, the hole's two walls 2 × 3/4 (the 48-gon has vertices on the length axis).
    expect(total(s)).toBeCloseTo(2 * 39 + 1.5 + 1.5, 6);
    // Nothing across the opening.
    for (const [a, b] of s) {
      const lo = Math.min(a.length, b.length), hi = Math.max(a.length, b.length);
      expect(hi <= 19.5 + EPS || lo >= 20.5 - EPS || hi - lo < EPS).toBe(true);
    }
  });

  it('an edge hole along the width axis, on a seam: its ring, no line across the opening', () => {
    const r = 0.25;
    const hole: HoleRow = { id: 'h', face: 'width', from: 'min', diameter: 2 * r, depth: 12, along: 'length', alongFrom: 'min',
      station: 20, count: 1, pitch: 0, acrossFrom: 'min', inset: 0.375 };
    const s = at(glueSeams(top({ holes: [hole] }), []), 'width', 11);
    const ring = s.filter(([a, b]) => [a, b].every((p) => Math.abs(Math.hypot(p.length - 20, p.thickness - 0.375) - r) < 1e-6));
    expect(total(ring)).toBeCloseTo(48 * 2 * r * Math.sin(Math.PI / 48), 6);
    expect(total(s)).toBeCloseTo(2 * 40 + 1.5 + total(ring), 6);
  });

  it('an angle cut end stops each seam at the cut', () => {
    // A plan miter across the max end: at width w the part ends at length 40 − w.
    const miter = { id: 'm', kind: 'miter' as const, face: 'length' as const, from: 'max' as const, along: 'width' as const,
      alongFrom: 'min' as const, points: [[0, 0], [22, 22]] as [[number, number], [number, number]] };
    const s = glueSeams(top({ angleCuts: [miter] }), []);
    for (const w of [5.5, 11, 16.5]) {
      const seam = at(s, 'width', w);
      expect(Math.max(...seam.flatMap(([a, b]) => [a.length, b.length]))).toBeCloseTo(40 - w, 6);
      expect(total(seam)).toBeCloseTo(2 * (40 - w) + 1.5, 6);
    }
  });

  it('a banded part: seams divide the core and stop short of the end bands', () => {
    const band = { ...newBandType('solid', []), id: 's', thickness: 0.25 };
    const sides: ProfileSide[] = [{ across: 'width', from: 'min' }, { across: 'width', from: 'max' }, { across: 'length', from: 'min' }, { across: 'length', from: 'max' }];
    const s = glueSeams(top({ bands: sides.map((side) => ({ side, type: 's' })) }), [band]);
    // Core 39.5 × 21.5 from 0.25: seams at 0.25 + k · 21.5 / 4.
    expect(planes(s, 'width')).toEqual([5.625, 11, 16.375]);
    for (const [a, b] of s) for (const p of [a, b]) {
      expect(p.length).toBeGreaterThanOrEqual(0.25 - EPS);
      expect(p.length).toBeLessThanOrEqual(39.75 + EPS);
    }
    // Only the two face lines remain: the end lines lie on the end bands' outer faces.
    for (const w of [5.625, 11, 16.375]) expect(total(at(s, 'width', w))).toBeCloseTo(2 * 39.5, 6);
  });

  it('a rabbet wall exactly on a seam draws that seam once', () => {
    // A 5-1/2" wide, 3/8" deep rabbet along the max long edge: its wall lies on the seam at 16.5.
    const rabbet = { id: 'r', face: 'thickness' as const, from: 'max' as const, across: 'length' as const, offset: 16.5, width: 5.5,
      depth: 0.375, stopMin: 0, stopMax: 0 };
    const s = at(glueSeams(top({ cuts: [rabbet] }), []), 'width', 16.5);
    const keys = s.map(([a, b]) => [key(a), key(b)].sort().join('|'));
    expect(new Set(keys).size).toBe(keys.length);
    expect(total(s)).toBeCloseTo(2 * 40 + 2 * 0.75, 6);
  });

  it('a notch removing the wood at a seam over part of its run leaves a gap', () => {
    // A notch 12 deep into the min long edge, length 18 to 22, through the thickness: seams 5.5 and 11 break there.
    const notch = { id: 'n', face: 'width' as const, from: 'min' as const, across: 'thickness' as const, offset: 18, width: 4,
      depth: 12, stopMin: 0, stopMax: 0 };
    const s = glueSeams(top({ cuts: [notch] }), []);
    for (const w of [5.5, 11]) {
      const seam = at(s, 'width', w);
      for (const [a, b] of seam) for (const p of [a, b]) expect(p.length > 18 + EPS && p.length < 22 - EPS).toBe(false);
      expect(total(seam)).toBeCloseTo(2 * 36 + 1.5 + 1.5, 6);
    }
    expect(total(at(s, 'width', 16.5))).toBeCloseTo(81.5, 6);
  });

  // Final review I1: a square part's geometry key does not hold its grain, so the cache must.
  it('a square part follows its grain, through the cache', () => {
    const sq = (grain: 'length' | 'width') => top({ length: 24, width: 24, grain });
    expect(planes(glueSeams(sq('length'), []), 'width')).toEqual([6, 12, 18]);
    const w = glueSeams(sq('width'), []);
    expect(planes(w, 'length')).toEqual([6, 12, 18]);
    expect(at(w, 'width', 6)).toEqual([]);
  });

  it('the result follows N', () => {
    const p = top();
    expect(planes(glueSeams(p, []), 'width')).toEqual([5.5, 11, 16.5]);
    expect(planes(glueSeams({ ...p, glueUp: { strips: 2 } }, []), 'width')).toEqual([11]);
  });

  it('end grain, a sheet good and no glue-up: empty', () => {
    expect(glueSeams(top({ grain: 'thickness' }), [])).toEqual([]);
    expect(glueSeams(top({ material: 'plywood' }), [])).toEqual([]);
    const { glueUp: _, ...plain } = top();
    expect(glueSeams(plain as Board, [])).toEqual([]);
  });
});
