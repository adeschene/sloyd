import { describe, expect, it } from 'vitest';
import { createBoard } from './document';
import { boardBodies, bodyVolume, partGeometry, roundKerf } from './bodies';
import { bodyTenons, builtTenons, tenonFaults, tenonTip } from './roundTenons';
import type { Board, RoundTenon } from './types';

// fu 1099 (b), wedged round tenons spec §4, §5: the kerf's faults and its geometry.
const T: RoundTenon = { id: 't', end: 'max', diameter: 1, length: 1.5 };
const W = { wedges: 1 as const, wedgeDepth: 1, wedgeKerf: 1 / 16, wedgeSpread: 'width' as const };
const leg = (t: RoundTenon): Board => createBoard({ id: 'L', name: 'Leg', material: 'maple', posture: 'upright', length: 18, width: 1.5, thickness: 1.5, position: [0, 0, 0], tenons: [t] });
const vol = (b: Board) => boardBodies(b).reduce((s, x) => s + bodyVolume(x), 0);
const kinds = (t: RoundTenon) => tenonFaults(leg(t), t).map((f) => f.kind);

/** Every body's vertices on or inside every face plane (convex), to 1e-9. */
function convex(b: Board): boolean {
  return boardBodies(b).every((body) => {
    const pts = body.faces.flatMap((f) => f.verts);
    return body.faces.every((f) => {
      const p0 = f.verts[0]!;
      const d = -(f.n[0] * p0[0] + f.n[1] * p0[1] + f.n[2] * p0[2]);
      return pts.every((p) => f.n[0] * p[0] + f.n[1] * p[1] + f.n[2] * p[2] + d <= 1e-9);
    });
  });
}

describe('the wedges fault (spec §4)', () => {
  it('a wedge that fits is no fault; a tenon without one has none', () => {
    expect(kinds({ ...T, ...W })).toEqual([]);
    expect(kinds(T)).toEqual([]);
  });
  it('depth: just under the length fits, at it does not', () => {
    expect(kinds({ ...T, ...W, wedgeDepth: 1.5 - 1e-6 })).toEqual([]);
    expect(kinds({ ...T, ...W, wedgeDepth: 1.5 })).toEqual(['wedges']);
    expect(kinds({ ...T, ...W, wedgeDepth: 0 })).toEqual(['wedges']);
  });
  it('kerf: under the TIP fits, at it does not (a tapered tip is narrower than the shoulder)', () => {
    expect(kinds({ ...T, ...W, wedgeKerf: 1 - 1e-6 })).toEqual([]);
    expect(kinds({ ...T, ...W, wedgeKerf: 1 })).toEqual(['wedges']);
    const tapered: RoundTenon = { ...T, taper: 6 };
    const tip = tenonTip(tapered);
    expect(kinds({ ...tapered, ...W, wedgeKerf: tip - 1e-6 })).toEqual([]);
    expect(kinds({ ...tapered, ...W, wedgeKerf: (tip + 1) / 2 })).toEqual(['wedges']);
  });
  it('a partial group is the fault', () => {
    const { wedgeSpread: _s, ...noSpread } = W;
    expect(kinds({ ...T, ...noSpread })).toEqual(['wedges']);
    expect(kinds({ ...T, wedgeSpread: 'width' })).toEqual(['wedges']);
  });
  it('the fat end must be thicker than the kerf, judged only on a kerf that fits', () => {
    expect(kinds({ ...T, ...W, wedgeFat: 1 / 16 })).toEqual(['wedge-fat']);
    expect(kinds({ ...T, ...W, wedgeFat: 1 / 16 + 1e-6 })).toEqual([]);
    expect(kinds({ ...T, ...W, wedgeDepth: 2, wedgeFat: 1 / 32 })).toEqual(['wedges']);
  });
  it('a faulted wedge builds nothing (the tenon with it)', () => {
    expect(builtTenons(leg({ ...T, ...W, wedgeDepth: 2 }))).toEqual([]);
  });
});

describe('the kerf as geometry (spec §5)', () => {
  it.each([['straight', T], ['tapered', { ...T, taper: 6 }]] as const)('%s: a wedged tenon builds as bodies, the kerf\'s volume taken out, every piece convex', (_n, base) => {
    const wedged = leg({ ...base, ...W });
    const wider = leg({ ...base, ...W, wedgeKerf: 1 / 8 });
    expect(bodyTenons(wedged)).toHaveLength(1);
    // Widening the kerf by 1/16" takes 1/16" × (the diameter along the kerf, the 48-gon's vertices on the circle at ±90° from
    // the spread, narrowing on a cone) × the depth (from the shoulder 0.5" to 1.5": the kerf's last inch).
    const dAt = (s: number) => base.diameter - 2 * s * (base.taper === undefined ? 0 : Math.tan((base.taper * Math.PI) / 360));
    const removed = (1 / 16) * ((dAt(0.5) + dAt(1.5)) / 2) * 1;
    expect(Math.abs(vol(wedged) - vol(wider) - removed)).toBeLessThan(removed * 0.01);
    expect(convex(wedged)).toBe(true);
  });
  it('spread along the thickness puts the kerf the other way (the same volume, a different plane)', () => {
    const a = leg({ ...T, ...W });
    const b = leg({ ...T, ...W, wedgeSpread: 'thickness' });
    expect(Math.abs(vol(a) - vol(b))).toBeLessThan(1e-9);
    const k = roundKerf(b, b.tenons![0]!)!;
    expect(k.sides.map((s) => s.n)).toEqual([[0, 0, -1], [0, 0, 1]]);
    // No vertex of b strictly inside its kerf past the bottom.
    const tipX = 18 - 1;
    const inside = boardBodies(b).some((body) => body.faces.some((f) => f.verts.some((p) => p[0] > tipX + 1e-6 && Math.abs(p[2] - 0.75) < 1 / 32 - 1e-6)));
    expect(inside).toBe(false);
  });
  it('a min-end tenon kerfs toward its own tip', () => {
    const t: RoundTenon = { ...T, end: 'min', ...W };
    const b = leg(t);
    const k = roundKerf(b, t)!;
    // the bottom plane keeps the root (x ≥ 1) side: 1.5 tenon, 1 deep → the bottom at x = 1 from... the tip at x = 0
    expect(k.bottom.n[0] * 2 + k.bottom.d).toBeGreaterThan(0);
    expect(k.bottom.n[0] * 0.5 + k.bottom.d).toBeLessThan(0);
    expect(Math.abs(vol(b) - vol(leg({ ...t, wedgeKerf: 1 / 8 })) - (1 / 16) * 1 * 1)).toBeLessThan(0.001);
  });
  it('the part\'s edges and geometry change with the wedge (the memo keys it)', () => {
    const a = leg({ ...T, ...W });
    const b = leg({ ...T, ...W, wedgeKerf: 1 / 8 });
    expect(JSON.stringify(partGeometry(a).edges)).not.toBe(JSON.stringify(partGeometry(b).edges));
    // The kerf mouth's lines on the tip face: an edge at x = 18 along the thickness at y = 0.75 ± 1/32.
    const tipLines = partGeometry(a).edges.filter(([p, q]) => Math.abs(p.length - 18) < 1e-9 && Math.abs(q.length - 18) < 1e-9
      && Math.abs(p.width - q.width) < 1e-9 && Math.abs(Math.abs(p.width - 0.75) - 1 / 32) < 1e-9);
    expect(tipLines.length).toBeGreaterThanOrEqual(2);
    expect(vol(a)).not.toBeCloseTo(vol(b), 4);
  });
});
