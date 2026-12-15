import { describe, expect, it } from 'vitest';
import { createBoard } from './document';
import { HOLE_SEGMENTS, closingRadius, farRadius, holeBottom, holeEnvelope, holeInstances, holePrism, holeRegion, holeRing, insideHole, radiusAlong, type Hole } from './holes';
import type { Board, HoleRow } from './types';

// fu 449, tapered sockets spec §4 (plan Task 2): a tapered row's holes carry `taper` (the slope along the unit bit), every
// reader through `radiusAlong`.
const seat: Board = createBoard({ id: 'S', name: 'Seat', material: 'maple', length: 18, width: 12, thickness: 1.5, posture: 'flat', position: [0, 0, 0], holes: [] });
const ROW: HoleRow = {
  id: 'r1', face: 'thickness', from: 'max', diameter: 1, depth: 1.5, along: 'length', alongFrom: 'min', station: 9,
  count: 1, pitch: 0, acrossFrom: 'max', inset: 6, taper: 6,
};
const k = Math.tan((6 * Math.PI) / 360);
const one = (r: HoleRow): Hole => holeInstances(seat, r)[0]!;
const sub = (a: readonly number[], b: readonly number[]) => [a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!];
const dot = (a: readonly number[], b: readonly number[]) => a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!;
/** A point's station along the unit bit from the mouth centre, and its distance from the bit's line. */
function onBit(h: Hole, p: readonly number[]) {
  const L = Math.hypot(...h.bit);
  const b = h.bit.map((x) => x / L);
  const q = sub(p, h.centre);
  const s = dot(q, b);
  return { s, perp: Math.hypot(...sub(q, b.map((x) => x * s))) };
}
const onCone = (h: Hole, p: readonly number[]) => { const { s, perp } = onBit(h, p); return perp - (0.5 - k * s); };

describe('a tapered hole (spec §4)', () => {
  it('carries taper = tan(θ/2); a straight row\'s hole has no key and is as before', () => {
    expect(one(ROW).taper).toBeCloseTo(k, 15);
    const { taper: _t, ...straight } = ROW;
    expect('taper' in one(straight)).toBe(false);
    expect(one(straight)).toEqual({ row: 'r1', index: 0, axis: 'thickness', dir: -1, centre: [9, 6, 1.5], radius: 0.5, depth: 1.5, through: false, bit: [0, 0, -1], reach: 1.5 });
    expect('taper' in one({ ...ROW, point: true })).toBe(false);
  });
  it('radiusAlong: R − k·s, the mouth radius before the mouth', () => {
    const h = one(ROW);
    expect(radiusAlong(h, 0)).toBe(0.5);
    // Not clamped: behind the mouth centre (a tilted bore's uphill mouth) the cone is wider.
    expect(radiusAlong(h, -1)).toBeCloseTo(0.5 + k, 15);
    expect(radiusAlong(h, 1)).toBeCloseTo(0.5 - k, 15);
  });
  it('(a) square blind: each ring on the cone, the bottom at the far radius', () => {
    const h = one(ROW);
    for (const t of [0, 0.5, 1.5]) for (const p of holeRing(h, t)) expect(Math.abs(onCone(h, p))).toBeLessThan(1e-12);
    expect(farRadius(h)).toBeCloseTo(0.5 - 1.5 * k, 15);
    for (const p of holeBottom(h)) expect(onBit(h, p).perp).toBeCloseTo(farRadius(h), 12);
    expect(closingRadius(h)).toBeCloseTo(farRadius(h), 15);
  });
  const TILT: HoleRow = { ...ROW, depth: 'through', tiltAlong: 0.2 };
  it('(b) tilted through: every slid mouth and far vertex on the cone at its own station, on its face plane', () => {
    const h = one(TILT);
    for (const p of holeRing(h, 0)) { expect(Math.abs(onCone(h, p))).toBeLessThan(1e-9); expect(p[2]).toBeCloseTo(1.5, 12); }
    for (const p of holeRing(h, h.reach)) { expect(Math.abs(onCone(h, p))).toBeLessThan(1e-9); expect(p[2]).toBeCloseTo(0, 12); }
    // The stations differ round the ring (a slid ring), so a constant radius would miss the cone.
    const ss = holeRing(h, 0).map((p) => onBit(h, p).s);
    expect(Math.max(...ss) - Math.min(...ss)).toBeGreaterThan(0.05);
  });
  it('(b) far radius at the axis crossing; closing radius on the downhill side, smaller', () => {
    const h = one(TILT);
    const L = Math.hypot(...h.bit);
    expect(farRadius(h)).toBeCloseTo(0.5 - k * 1.5 * L, 12);
    const radii = holeRing(h, h.reach).map((p) => onBit(h, p).perp);
    expect(closingRadius(h)).toBeLessThan(farRadius(h) - 1e-3);
    // The exact farthest point lies past every drawn vertex (or on one): no drawn vertex is narrower.
    expect(Math.min(...radii)).toBeGreaterThanOrEqual(closingRadius(h) - 1e-12);
    expect(Math.min(...radii)).toBeLessThan(closingRadius(h) + 1e-3);
  });
  it('(c) tilted blind: the bottom disc at R − k·depth', () => {
    const h = one({ ...ROW, depth: 1, tiltAlong: 0.2 });
    for (const p of holeBottom(h)) { expect(onBit(h, p).perp).toBeCloseTo(0.5 - k, 12); expect(onBit(h, p).s).toBeCloseTo(1, 12); }
    for (const p of holeRing(h, 0)) expect(Math.abs(onCone(h, p))).toBeLessThan(1e-9);
  });
  it.each([['square blind', ROW], ['tilted through', TILT], ['tilted blind', { ...ROW, depth: 1, tiltAcross: -0.15 }]] as const)(
    '(d) %s: the prism holds every ring vertex and not a point outside the cone', (_n, r) => {
      const h = one(r as HoleRow);
      const P = holePrism(h);
      const far = h.through ? holeRing(h, h.reach) : holeBottom(h);
      for (const p of [...holeRing(h, 0), ...far]) for (const pl of P) expect(dot(pl.n, p) + pl.d).toBeGreaterThan(-1e-9);
      // Mid-bore, 1e-3 outside the cone along a facet's centre direction: some plane refuses it.
      const L = Math.hypot(...h.bit);
      const s = 0.5;
      const axis = h.centre.map((c, i) => c + (h.bit[i]! / L) * s);
      const side = holeRing(h, 0)[0]!;
      const out = sub(side, h.centre).map((x) => x - 0);
      const rad = sub(out, h.bit.map((x) => (x / L) * dot(out, h.bit.map((y) => y / L))));
      const len = Math.hypot(...rad);
      const p = axis.map((c, i) => c + (rad[i]! / len) * (0.5 - k * s + 1e-3));
      expect(P.some((pl) => dot(pl.n, p) + pl.d < 0)).toBe(true);
      expect(P.every((pl) => dot(pl.n, axis) + pl.d > 0)).toBe(true);
    });
  it.each([['square', ROW], ['tilted through', TILT]] as const)('(e) %s: inside just within the cone, not just outside', (_n, r) => {
    const h = one(r as HoleRow);
    const L = Math.hypot(...h.bit);
    const b = h.bit.map((x) => x / L);
    // Across the tilt (the width): square to the bit and in the face plane, so every probe lies between the faces.
    const ref = [0, 1, 0];
    const raw = sub(ref, b.map((x) => x * dot(ref, b)));
    const w = raw.map((x) => x / Math.hypot(...raw));
    for (const s of [0.05, 0.75, 1.4]) {
      const at = (d: number) => h.centre.map((c, i) => c + b[i]! * s + w[i]! * d) as unknown as [number, number, number];
      expect(insideHole(h, at(0.5 - k * s - 1e-4))).toBe(true);
      expect(insideHole(h, at(0.5 - k * s + 1e-4))).toBe(false);
    }
  });
  it('(f) the envelope is one cylinder, no taper, holding the whole cone: R square, wider at a tilted mouth', () => {
    expect(holeEnvelope(one(ROW))[0]!.radius).toBe(0.5);
    const h = one(TILT);
    const env = holeEnvelope(h);
    expect(env).toHaveLength(1);
    expect('taper' in env[0]!).toBe(false);
    const widestVertex = Math.max(...holeRing(h, 0).map((p) => onBit(h, p).perp));
    expect(env[0]!.radius).toBeGreaterThan(0.5);
    expect(env[0]!.radius).toBeGreaterThanOrEqual(widestVertex - 1e-12);
    expect(env[0]!.radius).toBeLessThan(widestVertex + 1e-4);
    const { taper: _t, ...straight } = ROW;
    const plain = one(straight);
    expect(holeEnvelope(plain)[0]).toBe(plain);
  });
  it('the region (the box) holds every ring vertex of a tilted reamed bore', () => {
    for (const r of [TILT, { ...ROW, depth: 1, tiltAcross: -0.3 }]) {
      const h = one(r as HoleRow);
      const reg = holeRegion(h);
      const far = h.through ? holeRing(h, h.reach) : holeBottom(h);
      for (const p of [...holeRing(h, 0), ...far]) {
        (['length', 'width', 'thickness'] as const).forEach((d, i) => {
          expect(p[i]!).toBeGreaterThanOrEqual(reg[d][0] - 1e-12);
          expect(p[i]!).toBeLessThanOrEqual(reg[d][1] + 1e-12);
        });
      }
    }
  });
  it('a straight tilted ring is unchanged (no taper path taken)', () => {
    const { taper: _t, ...r } = TILT;
    const h = one(r);
    for (const p of holeRing(h, 0)) expect(onBit(h, p).perp).toBeCloseTo(0.5, 12);
    expect(holeRing(h, 0)).toHaveLength(HOLE_SEGMENTS);
  });
});
