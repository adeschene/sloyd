import { describe, expect, it } from 'vitest';
import { createBoard } from './document';
import { boardBodies, bodyVolume, roundKerfWood } from './bodies';
import { kerfTheta, shoulderAt } from './roundTenons';
import { HOLE_SEGMENTS } from './holes';
import type { AngleCut, Board, RoundTenon } from './types';

// fu 1099 (h), spec §5, §8: the kerf turned about the tenon's axis, and its wood.
const T: RoundTenon = { id: 't', end: 'max', diameter: 1, length: 1.5 };
const W = { wedges: 1 as const, wedgeDepth: 1, wedgeKerf: 1 / 16, wedgeSpread: 'width' as const };
const leg = (t: RoundTenon, extra: Partial<Board> = {}): Board => createBoard({ id: 'L', name: 'Leg', material: 'maple', posture: 'upright', length: 18, width: 1.5, thickness: 1.5, position: [0, 0, 0], tenons: [t], ...extra });
const vol = (b: Board) => boardBodies(b).reduce((s, x) => s + bodyVolume(x), 0);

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
/** Is the board-local point inside any body (every face plane, to 1e-9)? */
function inside(b: Board, q: [number, number, number]): boolean {
  return boardBodies(b).some((body) => body.faces.every((f) => {
    const p0 = f.verts[0]!;
    const d = -(f.n[0] * p0[0] + f.n[1] * p0[1] + f.n[2] * p0[2]);
    return f.n[0] * q[0] + f.n[1] * q[1] + f.n[2] * q[2] + d <= 1e-9;
  }));
}
/** A body vertex multiset, sorted, to compare two builds. */
const verts = (b: Board) => boardBodies(b).map((x) => x.faces.flatMap((f) => f.verts.map((v) => v.map((n) => Math.round(n * 1e9) / 1e9).join(','))).sort().join('|')).sort();
const sig = (b: Board) => boardBodies(b).map((x) => x.faces.map((f) => `${f.n.map((n) => n.toFixed(12)).join(',')}`).join(';'));

// A top cut sloping 2:1 across the width (depth from the max end grows with y). A steep tilt with a SHALLOW kerf (depth 0.3) clips
// the kerf's wood to nothing across part of the section: a linear tilt over a centrally symmetric slab integrates the same at
// every kerf angle (measured: 0 and 30 degrees equal to 1e-13 with a 10 degree cut and a 1 inch kerf, and still with a 45 degree
// cut and a 0.4 kerf, which never reached the clip).
const SLOPE = 2;
const KD = 0.3;
const CUTLEG: RoundTenon = { ...T, length: 4, ...W, wedgeDepth: KD };
const STEEP: AngleCut = { id: 'c', kind: 'miter', face: 'length', from: 'max', along: 'width', alongFrom: 'min', points: [[0, 0], [1.5, 1.5 * SLOPE]] };

/**
 * Independent measure of the kerf wood of STEEP's leg (tenon d1 x l4, kerf depth KD, width 1/16, turned `deg` from width): a
 * grid over the section of the 48-facet polygon (vertex radius R, so apothem R cos(pi/48)) in the kerf slab, times each cell's
 * length from the kerf bottom up to the cut's kept side (x <= 18 - SLOPE*y). No bodies, no clip.
 */
function slabWood(deg: number, n = 1200): number {
  const R = 0.5, th = deg * Math.PI / 180, h = 1 / 32;
  const ap = R * Math.cos(Math.PI / HOLE_SEGMENTS);
  const centreTip = 18 - SLOPE * 0.75, bottom = centreTip - KD;
  const cell = 1 / n;
  let v = 0;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const dy = -0.5 + (i + 0.5) * cell, dz = -0.5 + (j + 0.5) * cell;
    if (Math.abs(Math.cos(th) * dy + Math.sin(th) * dz) >= h) continue;
    let ok = true;
    for (let k = 0; k < HOLE_SEGMENTS && ok; k++) {
      const phi = 2 * Math.PI * (k + 0.5) / HOLE_SEGMENTS;
      if (Math.cos(phi) * dy + Math.sin(phi) * dz > ap) ok = false;
    }
    if (!ok) continue;
    v += cell * cell * Math.max(0, 18 - SLOPE * (0.75 + dy) - bottom);
  }
  return v;
}

describe('kerfTheta (Task 1 direct tests)', () => {
  it('width 0 is 0; thickness with no angle is pi/2; width 90 is thickness 0 modulo pi', () => {
    expect(kerfTheta({ wedgeSpread: 'width' })).toBe(0);
    expect(kerfTheta({ wedgeSpread: 'thickness' })).toBeCloseTo(Math.PI / 2, 15);
    const d = kerfTheta({ wedgeSpread: 'width', wedgeAngle: 90 }) - kerfTheta({ wedgeSpread: 'thickness', wedgeAngle: 0 });
    expect(Math.abs(Math.sin(d))).toBeLessThan(1e-12);
  });
});

describe('the turned kerf (spec §5)', () => {
  const tapered = { ...T, taper: 6 };
  for (const [name, base] of [['straight', T], ['tapered', tapered]] as const) {
    it(`${name}: absent angle is exactly today's axis-aligned planes`, () => {
      // Today's formula reproduced: a width kerf cuts planes y = c -+ h; every body vertex avoids the open slab (c-h, c+h) past the bottom.
      const b = leg({ ...base, ...W });
      const c = 0.75, h = 1 / 32;
      const tipSide = shoulderAt(b, base) + (base.length - W.wedgeDepth);
      for (const body of boardBodies(b)) for (const f of body.faces) for (const v of f.verts) {
        if (v[0] > tipSide + 1e-9) expect(v[1] > c - h + 1e-9 && v[1] < c + h - 1e-9).toBe(false);
      }
      // Every side plane normal is exactly (0, +-1, 0): no rounding noise from the turned branch.
      expect(sig(b).some((s) => s.includes('0.000000000000,1.000000000000,0.000000000000'))).toBe(true);
      // The thickness spread too: walls (0, 0, +-1) at z = c -+ h exactly (cos(pi/2) is not 0, so a turned branch would show here).
      const bt = leg({ ...base, ...W, wedgeSpread: 'thickness' });
      const wz = boardBodies(bt).flatMap((x) => x.faces).filter((f) => f.n[0] === 0 && f.n[1] === 0 && Math.abs(f.n[2]) === 1 && f.verts.every((v) => v[0] >= tipSide - 1e-9));
      expect(wz.length).toBeGreaterThan(0);
      for (const f of wz) for (const v of f.verts) expect([c - h, c + h]).toContain(v[2]);
      // Bit-identical: the kerf walls are the faces with normal EXACTLY (0, +-1, 0) lying at y = c -+ h exactly (no turned-branch rounding).
      const walls = boardBodies(b).flatMap((x) => x.faces).filter((f) => f.n[0] === 0 && f.n[2] === 0 && Math.abs(f.n[1]) === 1 && f.verts.every((v) => v[0] >= tipSide - 1e-9));
      expect(walls.length).toBeGreaterThan(0);
      for (const f of walls) for (const v of f.verts) expect([c - h, c + h]).toContain(v[1]);
    });
    it(`${name}: 90 from width is the thickness kerf`, () => {
      const a = verts(leg({ ...base, ...W, wedgeAngle: undefined, wedgeSpread: 'thickness' }));
      const b = verts(leg({ ...base, ...W, wedgeSpread: 'width', wedgeAngle: 90 }));
      expect(b).toEqual(a);
      expect(Math.abs(vol(leg({ ...base, ...W, wedgeSpread: 'width', wedgeAngle: 90 })) - vol(leg({ ...base, ...W, wedgeSpread: 'thickness' })))).toBeLessThan(1e-12);
    });
    it(`${name}: a 30 degree kerf is empty along its normal's perpendicular... and wood along the spread direction`, () => {
      const b = leg({ ...base, ...W, wedgeAngle: 30 });
      const th = 30 * Math.PI / 180;
      const x = shoulderAt(b, base) + (base.length - 0.5); // inside the kerf depth
      // The kerf is the slab |n·p| < h with n = (cos th, sin th): the point ON the axis (n·p = 0) is in the kerf, not wood.
      expect(inside(b, [x, 0.75, 0.75])).toBe(false);
      // Along the kerf's own line (perpendicular to n) at 0.4 off axis the slab still holds: no wood.
      expect(inside(b, [x, 0.75 - 0.4 * Math.sin(th), 0.75 + 0.4 * Math.cos(th)])).toBe(false);
      // Across the kerf (along n), 0.4 off axis: wood (outside the 1/32 half-width).
      expect(inside(b, [x, 0.75 + 0.4 * Math.cos(th), 0.75 + 0.4 * Math.sin(th)])).toBe(true);
      // Near the 0-degree kerf's plane but off the turned one: wood at (y=0.75, z=0.75+0.4) is inside the turned slab? n·p = 0.4 sin30 = 0.2 > h: wood.
      expect(inside(b, [x, 0.75, 0.75 + 0.4])).toBe(true);
    });
    it(`${name}: stays convex at 30 and -17.3`, () => {
      expect(convex(leg({ ...base, ...W, wedgeAngle: 30 }))).toBe(true);
      expect(convex(leg({ ...base, ...W, wedgeSpread: 'thickness', wedgeAngle: -17.3 }))).toBe(true);
    });
  }
});

describe('the turned kerf wood (spec §8)', () => {
  it('square tip: 0 and 17 degrees agree within the measured facet tolerance', () => {
    const a = roundKerfWood(leg({ ...T, ...W }));
    const b = roundKerfWood(leg({ ...T, ...W, wedgeAngle: 17 }));
    // Measured 2.7e-5 relative at 17 degrees (the 48-facet section is not rotation symmetric: facet phase only; 30 is a multiple of
    // its 7.5 degree period and agrees to 1e-13, so 17 is the angle that tests anything). Bound 1e-4.
    expect(a).toBeGreaterThan(0);
    expect(Math.abs(a - b) / a).toBeLessThan(1e-4);
  });
  it('angle-cut tip: 30 degrees matches an independent slab integral and differs from 0', () => {
    const cut = STEEP;
    const b = leg({ ...CUTLEG, wedgeAngle: 30 }, { angleCuts: [cut] });
    const w = roundKerfWood(b);
    const w0 = roundKerfWood(leg(CUTLEG, { angleCuts: [cut] }));
    expect(Math.abs(w - w0) / w0).toBeGreaterThan(0.05); // measured 6.8%
    const mc = slabWood(30); // measured agreement 3.5e-5
    expect(Math.abs(w - mc) / mc).toBeLessThan(0.01);
  });
});
