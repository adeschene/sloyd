import { describe, expect, it } from 'vitest';
import { createBoard } from './document';
import { drawView, FRONT, SIDE, TOP, type Seg2 } from './drawing';
import { mirrorPart } from './frames';
import { newBandType } from './banding';
import type { Board } from './types';
import type { Vec3 } from './frames';

// fu 562 (glue seams spec §6): drawView's `seams`, the visible spans only. Hand-derived on a 40 × 22 × 3/4 top lying flat
// (length along x, thickness along y, width along z), 4 strips: seams at width 5.5, 11, 16.5.
const plain = (over: Partial<Board> = {}): Board =>
  createBoard({ id: 't', name: 'Top', material: 'pine', length: 40, width: 22, thickness: 0.75, position: [0, 0, 0], ...over });
const glued = (over: Partial<Board> = {}, strips = 4): Board => ({ ...plain(over), glueUp: { strips } });
const len = (s: Seg2) => Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]);
const lengths = (segs: readonly Seg2[] | undefined) => (segs ?? []).map(len).sort((x, y) => x - y);

describe('drawView seams (fu 562)', () => {
  it('the view onto its top face draws three seams, each 40 long', () => {
    const d = drawView([glued()], TOP, undefined, { bandTypes: [] });
    expect(d.seams).toBeDefined();
    const ls = lengths(d.seams);
    expect(ls.reduce((a, b) => a + b, 0)).toBeCloseTo(3 * 40, 6);
    expect(new Set(d.seams!.map((s) => Math.round(s.a[1] * 1e6) / 1e6)).size).toBe(3);
    for (const s of d.seams!) { expect(s.part).toBe('t'); expect(s.feature).toBeUndefined(); }
  });

  it('the view onto its end draws three seams, each 3/4 long', () => {
    const d = drawView([glued()], SIDE, undefined, { bandTypes: [] });
    expect(lengths(d.seams).reduce((a, b) => a + b, 0)).toBeCloseTo(3 * 0.75, 6);
    expect(new Set(d.seams!.map((s) => Math.round(s.a[0] * 1e6) / 1e6)).size).toBe(3);
  });

  it('the view onto its long edge draws none', () => {
    expect(drawView([glued()], FRONT, undefined, { bandTypes: [] }).seams).toBeUndefined();
  });

  it('hidden seams are not drawn: not the bottom face\'s, and none in hidden', () => {
    const d = drawView([glued()], TOP, undefined, { bandTypes: [] });
    const ref = drawView([plain()], TOP, undefined, { bandTypes: [] });
    expect(lengths(d.seams).reduce((a, b) => a + b, 0)).toBeCloseTo(120, 6);
    expect(d.hidden).toEqual(ref.hidden);
  });

  it('a section keeps only the kept side\'s seams; the caps are unchanged', () => {
    const section = { axis: 'side' as const, at: 20, flip: false };
    const d = drawView([glued()], TOP, undefined, { bandTypes: [], section });
    const ref = drawView([plain()], TOP, undefined, { bandTypes: [], section });
    expect(lengths(d.seams).reduce((a, b) => a + b, 0)).toBeCloseTo(3 * 20, 6);
    expect(d.caps).toEqual(ref.caps);
  });

  it('exploded offsets move the seams with the part', () => {
    const off = new Map<string, Vec3>([['t', [5, 0, 0]]]);
    const a = drawView([glued()], TOP, undefined, { bandTypes: [] }).seams!;
    const b = drawView([glued()], TOP, off, { bandTypes: [] }).seams!;
    expect(b.map((s) => [s.a[0] - 5, s.a[1], s.b[0] - 5, s.b[1]])).toEqual(a.map((s) => [s.a[0], s.a[1], s.b[0], s.b[1]]));
  });

  it('a quarter-turned part: the seams run along its world long axis', () => {
    const d = drawView([glued({ rotation: 90 })], TOP, undefined, { bandTypes: [] });
    // Turned 90°, the length runs along z: on the plan (up = −z) each seam is vertical, 40 long.
    for (const s of d.seams!) expect(Math.abs(s.b[0] - s.a[0])).toBeLessThan(1e-9);
    expect(lengths(d.seams).reduce((a, b) => a + b, 0)).toBeCloseTo(120, 6);
  });

  it('a mirrored copy\'s seams mirror the original\'s', () => {
    // Grain across the width, one end band: the seams sit off-centre along x, so the mirror is a real test.
    const band = { ...newBandType('solid', []), id: 's', thickness: 0.25 };
    const part = glued({ grain: 'width', bands: [{ side: { across: 'length', from: 'min' }, type: 's' }] });
    // Each seam's x measured from its own part's low end (read off its visible edges).
    const xs = (b: Board) => {
      const d = drawView([b], TOP, undefined, { bandTypes: [band] });
      const lo = Math.min(...d.visible.flatMap((s) => [s.a[0], s.b[0]]));
      return [...new Set(d.seams!.map((s) => Math.round((s.a[0] - lo) * 1e6) / 1e6))].sort((p, q) => p - q);
    };
    const orig = xs(part);
    // Core 0.25 … 40, 4 strips: 0.25 + k · 39.75 / 4.
    expect(orig).toEqual([10.1875, 20.125, 30.0625]);
    expect(xs(mirrorPart(part))).toEqual(orig.map((x) => Math.round((40 - x) * 1e6) / 1e6).sort((p, q) => p - q));
  });

  it('two square tops, one grain each way, in one drawing: each seam runs with its own grain', () => {
    const sq = (id: string, x: number, grain: 'length' | 'width') =>
      ({ ...plain({ id, length: 24, width: 24, grain, position: [x, 0, 0] }), glueUp: { strips: 4 } });
    const d = drawView([sq('a', 0, 'length'), sq('b', 30, 'width')], TOP, undefined, { bandTypes: [] });
    // On the plan (right = x, up = −z): grain length → seams along x (horizontal), grain width → along z (vertical).
    for (const s of d.seams!.filter((g) => g.part === 'a')) expect(Math.abs(s.b[1] - s.a[1])).toBeLessThan(1e-9);
    for (const s of d.seams!.filter((g) => g.part === 'b')) expect(Math.abs(s.b[0] - s.a[0])).toBeLessThan(1e-9);
  });

  it('no glue-up, and end grain with one: no seams key, visible and hidden as today', () => {
    for (const view of [TOP, FRONT, SIDE]) {
      const ref = drawView([plain()], view, undefined, { bandTypes: [] });
      expect('seams' in ref).toBe(false);
      const endGrain = drawView([{ ...plain({ grain: 'thickness' }), glueUp: { strips: 4 } }], view, undefined, { bandTypes: [] });
      const endRef = drawView([plain({ grain: 'thickness' })], view, undefined, { bandTypes: [] });
      expect(endGrain).toEqual(endRef);
      // The glued part's own edges are unchanged by its seams.
      const g = drawView([glued()], view, undefined, { bandTypes: [] });
      expect(g.visible).toEqual(ref.visible);
      expect(g.hidden).toEqual(ref.hidden);
    }
  });
});
