import { describe, expect, it } from 'vitest';
import { createBoard } from './document';
import { holeFaults, openNotch } from './holeFaults';
import { holeInstances, holeRegion, insideHole, type Hole } from './holes';
import type { Board, HoleRow } from './types';

// fu 1098 (a), closed by measurement 2026-12-16: an open notch's `meets-hole` never over-reports. `openNotch` keeps a notch's
// centre on its face and lets it cross ONE edge, so wherever two holes meet past that edge they also meet inside the stock (the
// overlap, read along the edge's dimension, reaches back to the nearer centre, which is in the stock). This pins it: every
// meeting the decider reports has a point in the stock that both holes contain.
const L = 18, W = 6, T = 0.75;
const part = (holes: HoleRow[]): Board =>
  createBoard({ id: 'P', name: 'Front', material: 'maple', length: L, width: W, thickness: T, posture: 'flat', position: [0, 0, 0], holes });
// The tightest legal pair: two half-holes (centres ON the width max edge) on the top face, their circles overlapping.
const half = (id: string, station: number, inset = 0): HoleRow => ({
  id, face: 'thickness', from: 'max', diameter: 1.5, depth: 0.375, along: 'length', alongFrom: 'min', station,
  count: 1, pitch: 0, acrossFrom: 'max', inset, open: true,
});
const DIMS = ['length', 'width', 'thickness'] as const;
// A point in the stock inside both holes, searched on a grid over their boxes clipped to the stock; null when none.
function sharedInStock(a: Hole, b: Hole): [number, number, number] | null {
  const ra = holeRegion(a), rb = holeRegion(b), lim = [L, W, T];
  const lo = DIMS.map((d) => Math.max(ra[d][0], rb[d][0], 0));
  const hi = DIMS.map((d, i) => Math.min(ra[d][1], rb[d][1], lim[i]!));
  if (lo.some((v, i) => v > hi[i]!)) return null;
  const N = 24;
  for (let i = 0; i <= N; i++) for (let j = 0; j <= N; j++) for (let k = 0; k <= N; k++) {
    const p: [number, number, number] = [lo[0]! + (hi[0]! - lo[0]!) * i / N, lo[1]! + (hi[1]! - lo[1]!) * j / N, lo[2]! + (hi[2]! - lo[2]!) * k / N];
    if (insideHole(a, p) && insideHole(b, p)) return p;
  }
  return null;
}

describe('fu 1098 (a): an open notch meets another hole only where the stock is', () => {
  it('two overlapping half-holes on one edge: both notches, they meet, and the meeting is in the stock', () => {
    const a = half('a', 9), b = half('b', 10);
    const board = part([a, b]);
    const [ha] = holeInstances(board, a), [hb] = holeInstances(board, b);
    expect(openNotch(board, ha!)).toEqual({ dim: 'width', side: 'max' });
    expect(openNotch(board, hb!)).toEqual({ dim: 'width', side: 'max' });
    expect(holeFaults(board, a).map((f) => f.kind)).toEqual(['meets-hole']);
    const p = sharedInStock(ha!, hb!);
    expect(p).not.toBeNull();
    expect(p![1]).toBeLessThan(W);
  });

  it('a bounded search: every reported meeting of an open notch has a point in the stock', () => {
    let seed = 1098;
    const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
    let notched = 0, met = 0;
    const misses: unknown[] = [];
    for (let n = 0; n < 600; n++) {
      const d1 = 0.25 + rnd() * 1.5, d2 = 0.25 + rnd() * 1.5;
      const depth = () => (rnd() < 0.3 ? 'through' as const : 0.1 + rnd() * 0.6);
      const a: HoleRow = { ...half('a', 2 + rnd() * 14, d1 * (rnd() * 0.9 - 0.4)), diameter: d1, depth: depth() };
      const kind = n % 3;
      // b: an open hole on the top or bottom face at the same edge, on the length max end opening at the width max edge, or
      // on the width max face itself (the face the notch opens through).
      const b: HoleRow = kind === 0
        ? { ...half('b', a.station + (rnd() - 0.5) * 3, d2 * (rnd() * 0.9 - 0.4)), from: rnd() < 0.5 ? 'max' : 'min', diameter: d2, depth: depth() }
        : kind === 1
          ? { id: 'b', face: 'length', from: 'max', diameter: Math.min(d2, 0.7), depth: 0.2 + rnd() * 17, along: 'width', alongFrom: 'max',
            station: rnd() * 0.35, count: 1, pitch: 0, acrossFrom: 'max', inset: T / 2, open: true }
          : { id: 'b', face: 'width', from: 'max', diameter: Math.min(d2, 0.7), depth: 0.2 + rnd() * 3, along: 'length', alongFrom: 'min',
            station: a.station + (rnd() - 0.5) * 2, count: 1, pitch: 0, acrossFrom: 'max', inset: rnd() * 0.35, open: true };
      const board = part([a, b]);
      const [ha] = holeInstances(board, a), [hb] = holeInstances(board, b);
      if (!ha || !hb || !openNotch(board, ha)) continue;
      // A hole that itself breaks out (a sliver: centre past the edge) is the one thing a notch can meet only in air; it is
      // already faulted, so that case is pinned on its own below, not here.
      if (!openNotch(board, hb) && holeFaults(board, b).some((f) => f.kind === 'breaks-out')) continue;
      notched++;
      if (!holeFaults(board, a).some((f) => f.kind === 'meets-hole')) continue;
      met++;
      if (sharedInStock(ha, hb) === null) misses.push({ a, b });
    }
    // The search is not vacuous: most draws are notches, and many of them meet.
    expect(notched).toBeGreaterThan(200);
    expect(met).toBeGreaterThan(100);
    expect(misses).toEqual([]);
  });

  it('the one meeting only in air: a notch beside a hole that already breaks out (recorded, not changed)', () => {
    // b's centre is 0.6 past the width max edge (1.3 along from a's): a sliver, so no notch, and `breaks-out`. Its circle overlaps a's only past the
    // edge, so a's `meets-hole` is in air; the part already shows b's fault, and moving b back onto the face clears both.
    const a = half('a', 9, 0), b = half('b', 10.3, -0.6);
    const board = part([a, b]);
    const [ha] = holeInstances(board, a), [hb] = holeInstances(board, b);
    expect(openNotch(board, hb!)).toBeNull();
    expect(holeFaults(board, b).map((f) => f.kind)).toContain('breaks-out');
    expect(holeFaults(board, a).map((f) => f.kind)).toEqual(['meets-hole']);
    expect(sharedInStock(ha!, hb!)).toBeNull();
  });
});
