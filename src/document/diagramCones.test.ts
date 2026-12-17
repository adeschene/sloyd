import { describe, expect, it } from 'vitest';
import { createBoard } from './document';
import { partGeometry } from './bodies';
import { buildDiagrams, type DiagramHole, type DiagramView } from './diagram';
import { cutEntry, slideToCut } from './holeFaults';
import { holeRing, type Hole } from './holes';
import { DIMENSION_ORDER } from './geometry';
import { IMPERIAL } from '../units/length';
import type { AngleCut, Board, HoleRow } from './types';

/**
 * Fu 1099 (f): a REAMED bore's mouth or exit seen down the face axis is drawn as the EXACT ellipse through its true ring (the
 * cone cut by the face, or by the entered cut), not the cylinder's ellipse round the axis crossing. Each test asks that every
 * point of the ring the mesh cuts lies on the drawn ellipse; the old drawing missed by up to 0.0195" (spec 2026-12-16).
 */
type P2 = readonly [number, number];
/** How far `p` is off the drawn ellipse, in inches along its normal (first order): |q − 1|·r/2, r the ellipse's mean radius. */
function off(c: DiagramHole, p: P2): number {
  const ch = c.eh ?? c.h, cv = c.ev ?? c.v;
  const phi = ((c.rot ?? 0) * Math.PI) / 180;
  const dx = p[0] - ch, dy = p[1] - cv;
  const u = dx * Math.cos(phi) + dy * Math.sin(phi);
  const w = -dx * Math.sin(phi) + dy * Math.cos(phi);
  const q = (u / c.rx!) ** 2 + (w / c.ry!) ** 2;
  return (Math.abs(q - 1) * (c.rx! + c.ry!)) / 4;
}
const proj = (v: DiagramView, p: readonly number[]): P2 => [p[DIMENSION_ORDER.indexOf(v.horizontal)]!, p[DIMENSION_ORDER.indexOf(v.vertical)]!];
const worst = (v: DiagramView, c: DiagramHole, ring: readonly (readonly number[])[]) => Math.max(...ring.map((p) => off(c, proj(v, p))));
const holeIn = (views: DiagramView[], key: string, row: string) => {
  const v = views.find((x) => x.key === key)!;
  return { v, c: v.holes.find((x) => x.row === row)! };
};

describe.each([['along', { tiltAlong: 0.2 }], ['compound', { tiltAlong: 0.2, tiltAcross: 0.15 }]] as const)('a tilted reamed bore on a face, %s (fu 1099 (f))', (name, tilt) => {
  // 18 x 12 x 1-1/2 seat, a 1" through socket reamed at 6°, tilted 0.2 along its length (and 0.15 across: a turned ellipse).
  const ROW: HoleRow = { id: 'r1', face: 'thickness', from: 'max', diameter: 1, depth: 'through', along: 'length', alongFrom: 'min', station: 9, count: 1, pitch: 0, acrossFrom: 'max', inset: 6, taper: 6, ...tilt };
  // A small blind hole in the underside opens that face's view (the exit's), as taperHole.drawn.test.ts' FAR row does.
  const FAR: HoleRow = { id: 'far', face: 'thickness', from: 'min', diameter: 0.25, depth: 0.25, along: 'length', alongFrom: 'min', station: 2, count: 1, pitch: 0, acrossFrom: 'min', inset: 2 };
  const seat = (r: HoleRow) => createBoard({ id: 'S', name: 'Seat', length: 18, width: 12, thickness: 1.5, posture: 'flat', holes: [r, FAR] });
  const b = seat(ROW);
  const h: Hole = partGeometry(b).holes[0]!;
  const views = buildDiagrams(b, IMPERIAL);
  it('the mouth: every point of the face ring on the drawn ellipse; the mark stays at the axis crossing', () => {
    const { v, c } = holeIn(views, 'thickness|max', 'r1');
    expect(worst(v, c, holeRing(h, 0))).toBeLessThan(1e-9);
    const [mh, mv] = proj(v, h.centre);
    expect([c.h, c.v]).toEqual([mh, mv]);
    // The cone's section sits off the axis crossing (the cylinder's would not): the ellipse is drawn about its own centre.
    expect(Math.hypot(c.eh! - c.h, c.ev! - c.v)).toBeGreaterThan(1e-3);
    // A compound tilt turns the ellipse and moves its centre on both axes.
    if (name === 'compound') {
      expect(Math.abs(c.ev! - c.v)).toBeGreaterThan(1e-4);
      expect(Math.abs(c.rot!) % 90).toBeGreaterThan(1);
    }
    expect(c.r).toBe(0.5);
  });
  it('the exit: every point of the far ring (`holeRims`\') on the drawn ellipse', () => {
    const { v, c } = holeIn(views, 'thickness|min', 'r1');
    expect(worst(v, c, holeRing(h, h.reach))).toBeLessThan(1e-9);
  });
  it('the old drawing (the cylinder\'s ellipse round the axis crossing) misses the mouth by more than 1/256"', () => {
    const { v, c } = holeIn(views, 'thickness|max', 'r1');
    const L = Math.hypot(...h.bit);
    const old: DiagramHole = { ...c, eh: undefined, ev: undefined, rx: h.radius, ry: h.radius * L };
    // tiltedEllipse's rot: the bit's in-view direction, less 90°.
    let rot = (Math.atan2(h.bit[DIMENSION_ORDER.indexOf(v.vertical)]!, h.bit[DIMENSION_ORDER.indexOf(v.horizontal)]!) * 180) / Math.PI - 90;
    if (rot <= -90) rot += 180;
    old.rot = rot;
    expect(worst(v, old, holeRing(h, 0))).toBeGreaterThan(1 / 256);
  });
  it('a straight tilted bore keeps the cylinder\'s ellipse (no centre offset)', () => {
    const { taper: _t, ...straight } = ROW;
    const { c } = holeIn(buildDiagrams(seat(straight as HoleRow), IMPERIAL), 'thickness|max', 'r1');
    expect(c.eh).toBeUndefined();
    expect(c.ev).toBeUndefined();
    expect(c.rx).toBe(0.5);
  });
  it('a square reamed bore on a face keeps its circles', () => {
    const { tiltAlong: _a, tiltAcross: _c, ...square } = ROW as HoleRow;
    const vs = buildDiagrams(seat(square as HoleRow), IMPERIAL);
    for (const key of ['thickness|max', 'thickness|min']) {
      const { c } = holeIn(vs, key, 'r1');
      expect(c.rx).toBeUndefined();
      expect(c.eh).toBeUndefined();
    }
  });
});

describe.each([['square', {}], ['tilted along', { tiltAlong: 0.1 }]] as const)('a reamed bore entering through its end miter, %s (fu 1099 (f))', (_name, over) => {
  // reamedEntry.test.ts's fixture: a 3/8" bore reamed at 6° entering a 12° end miter.
  const T12 = Math.tan((12 * Math.PI) / 180);
  const MITER: AngleCut = { id: 'm', kind: 'miter', face: 'length', from: 'max', along: 'width', alongFrom: 'min', points: [[0, 0], [3, 3 * T12]] };
  const row: HoleRow = { id: 'h', face: 'length', from: 'max', diameter: 0.375, depth: 2, along: 'width', alongFrom: 'min', station: 1.5, count: 1, pitch: 0, acrossFrom: 'min', inset: 0.375, taper: 6, ...over };
  const b: Board = createBoard({ id: 'p', length: 20, width: 3, thickness: 0.75, posture: 'on-edge', angleCuts: [MITER], holes: [row] });
  const h = partGeometry(b).holes[0]!;
  const e = cutEntry(b, h)!;
  it('the mouth: every point of the ring slid onto the cut on the drawn ellipse; the mark at the slid axis point', () => {
    const { v, c } = holeIn(buildDiagrams(b, IMPERIAL), 'length|max', 'h');
    expect(e).not.toBeNull();
    expect(worst(v, c, holeRing(h, 0).map((p) => slideToCut(e, h, p)))).toBeLessThan(1e-9);
    expect([c.h, c.v]).toEqual(proj(v, slideToCut(e, h, h.centre)));
    expect(c.r).toBe(h.radius);
  });
});
