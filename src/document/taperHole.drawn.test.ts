import { describe, expect, it } from 'vitest';
import { createBoard } from './document';
import { buildDiagrams } from './diagram';
import { holeDrawingTagged } from './holeDrawing';
import { IMPERIAL } from '../units/length';
import { partFeatures } from './featureKeys';
import { holeLengthText, holeLine, taperAngleText } from './holeText';
import { farRadius, holeInstances, type Hole } from './holes';
import { fromWorld } from './snapPoints';
import type { Board, HoleRow } from './types';

// fu 449, tapered sockets spec §4: Plans lines of a reamed bore, square and tilted.
const ROW: HoleRow = {
  id: 'r1', face: 'thickness', from: 'max', diameter: 1, depth: 'through', along: 'length', alongFrom: 'min', station: 9,
  count: 1, pitch: 0, acrossFrom: 'max', inset: 6, taper: 6,
};
const k = Math.tan((6 * Math.PI) / 360);
const seat = (r: HoleRow): Board => createBoard({ id: 'S', name: 'Seat', material: 'maple', length: 18, width: 12, thickness: 1.5, posture: 'flat', position: [0, 0, 0], holes: [r] });
const local = (b: Board, p: readonly number[]) => { const q = fromWorld(b, p as [number, number, number]); return [q.length, q.width, q.thickness]; };
function onBit(h: Hole, p: readonly number[]) {
  const L = Math.hypot(...h.bit);
  const u = h.bit.map((x) => x / L);
  const q = p.map((x, i) => x - h.centre[i]!);
  const s = q.reduce((t, x, i) => t + x * u[i]!, 0);
  return { s, perp: Math.hypot(...q.map((x, i) => x - s * u[i]!)) };
}
const VIEWS = [[0, 0, 1], [0, 1, 0], [1, 0, 0], [0.6, 0, 0.8], [0, 0.6, 0.8]];

describe('a reamed bore in Plans (spec §4)', () => {
  it.each([
    ['square through', ROW],
    ['tilted through', { ...ROW, tiltAlong: 0.2 }],
    ['tilted blind', { ...ROW, depth: 1, tiltAcross: -0.25 }],
    ['square blind', { ...ROW, depth: 1 }],
  ] as const)('%s: every wall end lies on the cone and on its end plane, in every view', (_n, row) => {
    const b = seat(row as HoleRow);
    const h = holeInstances(b, row as HoleRow)[0]!;
    let seen = 0;
    for (const toward of VIEWS) {
      // A wall starts on the mouth plane and ends off it (a rim chord lies on one plane); none looking down the bit.
      const walls = holeDrawingTagged(b, toward).filter((l) => Math.abs(local(b, l.A)[2]! - 1.5) < 1e-9 && Math.abs(local(b, l.E)[2]! - 1.5) > 1e-6);
      expect(walls.length === 2 || walls.length === 0).toBe(true);
      seen += walls.length;
      for (const w of walls) {
        for (const p of [w.A, w.E]) {
          const q = local(b, p);
          const { s, perp } = onBit(h, q);
          expect(perp).toBeCloseTo(0.5 - k * s, 9);
        }
        // A silhouette: the cone's outward normal there (ρ̂ + k·b̂) is square to the view, read in the part's own frame.
        const q = local(b, w.A);
        const L = Math.hypot(...h.bit);
        const u = h.bit.map((x) => x / L);
        const { s } = onBit(h, q);
        const rad = q.map((x, i) => x - h.centre[i]! - s * u[i]!);
        const rl = Math.hypot(...rad);
        const n = rad.map((x, i) => x / rl + k * u[i]!);
        const o = local(b, [0, 0, 0]);
        const view = local(b, toward).map((x, i) => x - o[i]!);
        expect(n.reduce((t, x, i) => t + x * view[i]!, 0)).toBeCloseTo(0, 9);
        expect(local(b, w.A)[2]).toBeCloseTo(1.5, 9);
        if (h.through) expect(local(b, w.E)[2]).toBeCloseTo(0, 9);
        else expect(onBit(h, local(b, w.E)).s).toBeCloseTo(h.depth, 9);
      }
    }
    // At most one view (down the bit) sees none.
    expect(seen).toBeGreaterThanOrEqual(2 * (VIEWS.length - 1));
  });
  it('square through, seen from the side: the walls run from ±R at the mouth to ±(far radius) at the far face', () => {
    const b = seat(ROW);
    const h = holeInstances(b, ROW)[0]!;
    const lines = holeDrawingTagged(b, [1, 0, 0]);
    const walls = lines.slice(-2).map((w) => [local(b, w.A), local(b, w.E)]);
    expect(walls.every(([a, e]) => a![2] === 1.5 || e![2] === 0 || Math.abs(a![2]! - e![2]!) > 1)).toBe(true);
    const mouthR = walls.map(([a]) => onBit(h, a!).perp).sort();
    const farR = walls.map(([, e]) => onBit(h, e!).perp).sort();
    expect(mouthR[0]).toBeCloseTo(0.5, 12);
    expect(farR[0]).toBeCloseTo(farRadius(h), 12);
    expect(farRadius(h)).toBeCloseTo(0.5 - 1.5 * k, 12);
  });
  it('a straight bore draws as it did (no taper path)', () => {
    const { taper: _t, ...straight } = ROW;
    const b = seat(straight);
    const walls = holeDrawingTagged(b, [1, 0, 0]).slice(-2).map((w) => [local(b, w.A), local(b, w.E)]);
    const h = holeInstances(b, straight)[0]!;
    for (const [a, e] of walls) { expect(onBit(h, a!).perp).toBeCloseTo(0.5, 12); expect(onBit(h, e!).perp).toBeCloseTo(0.5, 12); }
  });
});

describe('a reamed bore in the cut-list diagram (spec §4)', () => {
  // The diagram opens a view per row's entry face: two small straight rows open the far face (for the exit) and an edge (for
  // the side).
  const FAR: HoleRow = { ...ROW, id: 'far', from: 'min', diameter: 0.25, depth: 0.25, station: 2, inset: 2, taper: undefined };
  const EDGE: HoleRow = { id: 'edge', face: 'width', from: 'min', diameter: 0.25, depth: 0.25, along: 'length', alongFrom: 'min', station: 2, count: 1, pitch: 0, acrossFrom: 'min', inset: 0.75 };
  const tidy = (r: HoleRow) => { const { taper, ...x } = r; return (taper === undefined ? x : r) as HoleRow; };
  const seatWith = (r: HoleRow) => createBoard({ id: 'S', name: 'Seat', material: 'maple', length: 18, width: 12, thickness: 1.5, posture: 'flat', position: [0, 0, 0], holes: [r, tidy(FAR), EDGE] });
  const sidesOf = (views: ReturnType<typeof buildDiagrams>) => views.flatMap((v) => v.holeSides).filter((x) => x.row === 'r1');
  it('square through: the entry circle at R, the exit at the far radius, the side a trapezoid', () => {
    const b = seatWith(ROW);
    const h = holeInstances(b, ROW)[0]!;
    const views = buildDiagrams(b, IMPERIAL);
    const at = (key: string) => views.find((v) => v.key === key)!.holes.find((x) => x.row === 'r1')!;
    expect(at('thickness|max').r).toBe(0.5);
    expect(at('thickness|min').r).toBeCloseTo(farRadius(h), 12);
    const side = sidesOf(views)[0]!;
    const [m1, f1, f2, m2] = side.quad!;
    const width = (p: readonly number[], q: readonly number[]) => Math.hypot(p[0]! - q[0]!, p[1]! - q[1]!);
    expect(width(m1, m2)).toBeCloseTo(1, 12);
    expect(width(f1, f2)).toBeCloseTo(2 * farRadius(h), 12);
    expect(side.bottomAt).toBeNull();
  });
  it('tilted blind: the band from the cone, its bottom drawn', () => {
    const r: HoleRow = { ...ROW, depth: 1, tiltAlong: 0.2 };
    const sides = sidesOf(buildDiagrams(seatWith(r), IMPERIAL));
    expect(sides.length).toBeGreaterThan(0);
    for (const s of sides) { expect(s.quad).toBeDefined(); expect(s.bottomAt).not.toBeNull(); }
    // In the view across the tilt the far corners are narrower apart than the mouth's.
    const widths = sides.map((s) => { const [m1, f1, f2, m2] = s.quad!; return [Math.hypot(m1[0] - m2[0], m1[1] - m2[1]), Math.hypot(f1[0] - f2[0], f1[1] - f2[1])]; });
    for (const [m, f] of widths) expect(f!).toBeLessThan(m!);
  });
  it('a straight bore\'s diagram is unchanged', () => {
    const { taper: _t, ...straight } = ROW;
    const views = buildDiagrams(seatWith(straight), IMPERIAL);
    expect(views.find((v) => v.key === 'thickness|min')!.holes.find((x) => x.row === 'r1')!.r).toBe(0.5);
    expect(sidesOf(views).length).toBeGreaterThan(0);
    expect(sidesOf(views).every((x) => x.quad === undefined)).toBe(true);
  });
});

describe('a reamed bore in words (spec §8)', () => {
  it('the angle: whole degrees bare, else one decimal', () => {
    expect(taperAngleText(6)).toBe('6°');
    expect(taperAngleText(12.8)).toBe('12.8°');
    expect(taperAngleText(7.04)).toBe('7°');
  });
  it('the bench line: the taper and the far size on the axis, after the place', () => {
    const b = seat(ROW);
    const far = holeLengthText(2 * farRadius(holeInstances(b, ROW)[0]!), IMPERIAL, 'diameter');
    const line = holeLine(b, ROW, IMPERIAL);
    expect(line.endsWith(`, reamed 6° taper (${far} at the far face)`)).toBe(true);
    const { taper: _t, ...straight } = ROW;
    expect(line).toBe(holeLine(seat(straight), straight, IMPERIAL) + `, reamed 6° taper (${far} at the far face)`);
  });
  it('blind: at the bottom; 12.8°', () => {
    const r: HoleRow = { ...ROW, depth: 1, taper: 12.8 };
    expect(holeLine(seat(r), r, IMPERIAL)).toMatch(/, reamed 12\.8° taper \([^)]+ at the bottom\)$/);
  });
  it('the Plans key line carries the same words', () => {
    const f = partFeatures(seat(ROW), IMPERIAL).find((x) => x.text.startsWith('Hole'))!;
    expect(f.text).toMatch(/, reamed 6° taper \([^)]+ at the far face\)$/);
  });
  it('a straight row has no taper words', () => {
    const { taper: _t, ...straight } = ROW;
    expect(holeLine(seat(straight), straight, IMPERIAL)).not.toMatch(/taper/);
  });
});
