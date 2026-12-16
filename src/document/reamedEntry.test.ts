import { describe, expect, it } from 'vitest';
import { createBoard } from './document';
import { partGeometry } from './bodies';
import { cutEntry, cutHoleRims, holeVoid, slideToCut, type CutEntry } from './holeFaults';
import { DRAWING_HOLE_SEGMENTS, holeDrawingSegments } from './holeDrawing';
import { holeRing, type Hole } from './holes';
import { fromWorld, toWorld } from './snapPoints';
import { buildDiagrams } from './diagram';
import { IMPERIAL } from '../units/length';
import { DIMENSION_ORDER } from './geometry';
import type { AngleCut, Board, HoleRow } from './types';

/**
 * Fu 1099 (e) (reamed-entry spec 2026-12-16): a REAMED bore entering through an end miter is drawn as its cone, as the mesh
 * cuts it. Every point a drawing reader places lies on the cone (`R − k·σ` from the axis, σ along the unit bit) and on the kept
 * side of the miter, the mouth on the cut plane itself. A straight bore's would sit at R: these fail on the straight path.
 */
const T12 = Math.tan((12 * Math.PI) / 180);
const MITER: AngleCut = { id: 'm', kind: 'miter', face: 'length', from: 'max', along: 'width', alongFrom: 'min', points: [[0, 0], [3, 3 * T12]] };
const row = (over: Partial<HoleRow> = {}): HoleRow => ({
  id: 'h', face: 'length', from: 'max', diameter: 0.375, depth: 2, along: 'width', alongFrom: 'min',
  station: 1.5, count: 1, pitch: 0, acrossFrom: 'min', inset: 0.375, taper: 6, ...over,
});
const part = (r: HoleRow): Board => createBoard({ id: 'p', length: 20, width: 3, thickness: 0.75, posture: 'on-edge', angleCuts: [MITER], holes: [r] });

const CASES: [string, HoleRow][] = [
  ['square', row()],
  ['tilted along', row({ tiltAlong: 0.1 })],
];

type V = readonly number[];
const unitBit = (h: Hole): V => { const L = Math.hypot(...h.bit); return h.bit.map((x) => x / L); };
/** Signed distance off the cone: the point's distance from the axis less the cone's radius at its σ. */
function offCone(h: Hole, q: V): number {
  const b = unitBit(h);
  const w = [0, 1, 2].map((i) => q[i]! - h.centre[i]!);
  const s = w[0]! * b[0]! + w[1]! * b[1]! + w[2]! * b[2]!;
  const r = Math.hypot(...[0, 1, 2].map((i) => w[i]! - s * b[i]!));
  return r - (h.radius - h.taper! * s);
}
const plane = (e: CutEntry, q: V) => e.n[0] * q[0]! + e.n[1] * q[1]! + e.n[2] * q[2]! + e.d;
const local = (b: Board, p: V): V => { const q = fromWorld(b, [p[0]!, p[1]!, p[2]!]); return [q.length, q.width, q.thickness]; };

describe.each(CASES)('a reamed bore entering through its end miter, %s (fu 1099 (e))', (_name, r) => {
  const b = part(r);
  const h = partGeometry(b).holes[0]!;
  const e = cutEntry(b, h)!;

  it('the fixture is what it claims: reamed, entering, a cone that narrows', () => {
    expect(h.taper).toBeGreaterThan(0);
    expect(e).not.toBeNull();
    expect(e.run).toBeGreaterThan(0.1);
  });

  it('slideToCut keeps a mouth-ring point on the cone, onto the cut plane', () => {
    for (const p of holeRing(h, 0)) {
      const q = slideToCut(e, h, p);
      expect(Math.abs(plane(e, q))).toBeLessThan(1e-9);
      expect(Math.abs(offCone(h, q))).toBeLessThan(1e-9);
    }
    // The mouth centre is on the axis: it slides along the bit and stays on it.
    const c = slideToCut(e, h, h.centre);
    expect(Math.abs(plane(e, c))).toBeLessThan(1e-9);
    const b1 = unitBit(h);
    const w = [0, 1, 2].map((i) => c[i]! - h.centre[i]!);
    const sc = w[0]! * b1[0]! + w[1]! * b1[1]! + w[2]! * b1[2]!;
    expect(Math.hypot(...[0, 1, 2].map((i) => w[i]! - sc * b1[i]!))).toBeLessThan(1e-9);
  });

  it('the viewport rims (cutHoleRims) are on the cone, the mouth on the cut plane', () => {
    const pts = cutHoleRims(b, h).flat();
    for (const q of pts) {
      expect(Math.abs(offCone(h, q))).toBeLessThan(1e-9);
      expect(plane(e, q)).toBeGreaterThan(-1e-9);
    }
    expect(pts.filter((q) => Math.abs(plane(e, q)) < 1e-9).length).toBeGreaterThan(0);
  });

  it('the X-ray void (holeVoid) mouth is on the cone and the cut plane', () => {
    const [piece] = holeVoid(b, h);
    for (const q of piece!.walls[0]) {
      expect(Math.abs(plane(e, q))).toBeLessThan(1e-9);
      expect(Math.abs(offCone(h, q))).toBeLessThan(1e-9);
    }
  });

  it('Plans: every line end is on the cone, none in the waste, the mouth and both silhouettes start on the cut plane', () => {
    const lines = holeDrawingSegments(b, [0, 0, 1]);
    expect(lines.length).toBeGreaterThan(2);
    const ends = lines.flat().map((p) => local(b, p));
    for (const q of ends) {
      expect(Math.abs(offCone(h, q))).toBeLessThan(1e-9);
      expect(plane(e, q)).toBeGreaterThan(-1e-9);
    }
    // The two silhouettes: lines running from the cut plane to the bottom (σ = depth).
    const b1 = unitBit(h);
    const sigma = (q: V) => [0, 1, 2].reduce((s, i) => s + (q[i]! - h.centre[i]!) * b1[i]!, 0);
    const walls = lines.map(([A, E]) => [local(b, A), local(b, E)]).filter(([A, E]) => Math.abs(plane(e, A!)) < 1e-9 && Math.abs(sigma(E!) - h.depth) < 1e-9);
    expect(walls).toHaveLength(2);
  });

  it('Plans: the mouth is edge-on only when the CUT plane is (a segment), never because the face is (the ring)', () => {
    const axis = (d: { length: number; width: number; thickness: number }) => {
      const o = toWorld(b, { length: 0, width: 0, thickness: 0 }); const q = toWorld(b, d);
      return [q[0] - o[0], q[1] - o[1], q[2] - o[2]];
    };
    const onCut = (toward: number[]) => holeDrawingSegments(b, toward).map(([A, E]) => [local(b, A), local(b, E)])
      .filter(([A, E]) => Math.abs(plane(e, A!)) < 1e-9 && Math.abs(plane(e, E!)) < 1e-9).length;
    // Along the thickness both the face and the miter are edge-on: the mouth is one segment.
    expect(onCut(axis({ length: 0, width: 0, thickness: 1 }))).toBe(1);
    // Along the width the face is edge-on but the miter is not: the mouth is its ring.
    expect(onCut(axis({ length: 0, width: 1, thickness: 0 }))).toBe(DRAWING_HOLE_SEGMENTS);
  });

  it('the cut-list diagram side view: the band corners on the cone, the mouth corners on the cut plane', () => {
    const view = buildDiagrams(b, IMPERIAL).find((v) => v.holeSides.some((s) => s.quad))!;
    expect(view).toBeDefined();
    const side = view.holeSides.find((s) => s.quad)!;
    const hi = DIMENSION_ORDER.indexOf(view.horizontal);
    const vi = DIMENSION_ORDER.indexOf(view.vertical);
    const to3 = ([x, y]: readonly [number, number]): V => { const q = [h.centre[0], h.centre[1], h.centre[2]]; q[hi] = x; q[vi] = y; return q; };
    const corners = side.quad!.map(to3);
    for (const q of corners) {
      expect(Math.abs(offCone(h, q))).toBeLessThan(1e-9);
      expect(plane(e, q)).toBeGreaterThan(-1e-9);
    }
    expect(corners.filter((q) => Math.abs(plane(e, q)) < 1e-9)).toHaveLength(2);
  });
});
