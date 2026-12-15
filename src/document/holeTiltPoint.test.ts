import { describe, expect, it } from 'vitest';
import { IMPERIAL } from '../units/length';
import { createBoard } from './document';
import { holeLine } from './holeText';
import { DIMENSION_ORDER as DIMS } from './geometry';
import { holeBottom, holeEnvelope, holeInstances, holePieces, holePrism, holeRegion, holeRims, holeRing, insideHole, pieceRole, pointCandidate, pointReach } from './holes';
import { holeFaults, pointRefusal } from './holeFaults';
import type { HoleRow } from './types';

// fu 1079, tilted-point spec §2–§4. A 20 × 1½ × 1½ leg; a ¾" socket from the top (thickness max), tilted along the length.
const leg = createBoard({ id: 'leg', length: 20, width: 1.5, thickness: 1.5 });
const sock = (over: Partial<HoleRow> = {}): HoleRow => ({ id: 's', face: 'thickness', from: 'max', diameter: 0.75, depth: 1.375, along: 'length', alongFrom: 'min', station: 5, count: 1, pitch: 0, acrossFrom: 'min', inset: 0.75, tiltAlong: 0.2, ...over });
const on = (r: HoleRow) => ({ ...leg, holes: [r] });
const one = (r: HoleRow) => holeInstances(leg, r)[0]!;
const len = (v: readonly number[]) => Math.hypot(v[0]!, v[1]!, v[2]!);
const near = (p: readonly number[], q: readonly number[], e = 1e-12) => p.every((x, i) => Math.abs(x - q[i]!) < e);

describe('the rule (spec §2)', () => {
  it('a tilted BLIND row takes a point; a tilted through row does not', () => {
    expect(pointCandidate(sock({ point: true }))).toBe(true);
    expect(pointRefusal(on(sock({ point: true })), sock({ point: true }))).toBeNull();
    expect(pointRefusal(on(sock({ point: true, depth: 'through' })), sock({ point: true, depth: 'through' }))).toBe('shape');
  });
});

describe('the pieces (spec §3)', () => {
  for (const point of [true, 'brad'] as const) {
    it(`${point === true ? 'twist' : 'brad'}: the point runs along the bit from the bottom disc's centre`, () => {
      const h = one(sock({ point }));
      const ps = holePieces(h);
      expect(ps.map(pieceRole)).toEqual(['bore', 'point']);
      const [bore, pt] = ps as [typeof h, typeof h];
      const L = len(h.bit);
      const reach = pointReach({ point, diameter: 0.75 });
      expect(pt.depth).toBeCloseTo(reach, 12);
      expect(pt.reach).toBeCloseTo(reach / L, 12);
      expect(pt.bit).toEqual(h.bit);
      expect(near(pt.centre, [0, 1, 2].map((i) => h.centre[i]! + h.reach * h.bit[i]!))).toBe(true);
      expect(pt.radius).toBe(point === true ? 0.375 : 0.09375);
      // Its base ring is square to the bit; a twist cone's IS the bore's bottom ring.
      const base = holeRing(pt, 0);
      const b = h.bit.map((x) => x / L);
      for (const p of base) expect(Math.abs((p[0] - pt.centre[0]) * b[0]! + (p[1] - pt.centre[1]) * b[1]! + (p[2] - pt.centre[2]) * b[2]!)).toBeLessThan(1e-12);
      if (point === true) base.forEach((p, k) => expect(near(p, holeBottom(bore)[k]!)).toBe(true));
      // Its far ring is the apex, `depth` along the bit.
      const apex = [0, 1, 2].map((i) => pt.centre[i]! + reach * b[i]!);
      for (const p of holeRing(pt, pt.depth)) expect(near(p, apex)).toBe(true);
    });
  }
  it('the rims: the mouth and the bottom crease, as the flat tilted hole\'s; no ring at the apex', () => {
    expect(holeRims(one(sock({ point: true })))).toEqual(holeRims(one(sock())));
  });
});

describe('too-deep (spec §4)', () => {
  it('11° tilt: the apex is the deepest point; it breaks through where the flat bottom does not', () => {
    expect(holeFaults(on(sock()), sock())).toEqual([]);
    expect(holeFaults(on(sock({ point: true })), sock({ point: true }))).toEqual([{ index: 0, kind: 'too-deep', point: true }]);
    // A brad spur, 3/16" along the bit: 1.348 + 0.184 = 1.532 in the 1½" leg, also through; ⅛" shallower it clears.
    expect(holeFaults(on(sock({ point: 'brad' })), sock({ point: 'brad' }))).toEqual([{ index: 0, kind: 'too-deep', point: true }]);
    expect(holeFaults(on(sock({ point: 'brad', depth: 1.25 })), sock({ point: 'brad', depth: 1.25 }))).toEqual([]);
  });
  it('45° tilt: the downhill rim is deeper than a twist apex, so the point changes nothing', () => {
    const r = sock({ tiltAlong: 1, depth: 1.7 });
    expect(holeFaults(on(r), r)).toEqual([]);
    expect(holeFaults(on({ ...r, point: true }), { ...r, point: true })).toEqual([]);
    const deep = sock({ tiltAlong: 1, depth: 1.75 });   // (1.75 + 0.375)/√2 = 1.503: the rim breaks through, flat or not
    expect(holeFaults(on(deep), deep).map((f) => f.kind)).toEqual(['too-deep']);
  });
});

describe('the envelope (spec §4)', () => {
  for (const point of [true, 'brad'] as const) {
    it(`${point === true ? 'twist' : 'brad'}: four square-capped slices along the bit contain the cone`, () => {
      const h = one(sock({ point }));
      const pt = holePieces(h)[1]!;
      const slices = holeEnvelope(h).filter((p) => pieceRole(p) === 'point');
      expect(slices).toHaveLength(4);
      const L = len(h.bit);
      const b = h.bit.map((x) => x / L);
      // A frame square to the bit, then sample the cone's surface just inside (0.999 of its radius).
      const t0 = Math.abs(b[0]!) < 0.9 ? [1, 0, 0] : [0, 1, 0];
      const d0 = t0[0]! * b[0]! + t0[1]! * b[1]! + t0[2]! * b[2]!;
      const w1u = t0.map((x, i) => x - d0 * b[i]!); const w1l = len(w1u); const w1 = w1u.map((x) => x / w1l);
      const w2 = [b[1]! * w1[2]! - b[2]! * w1[1]!, b[2]! * w1[0]! - b[0]! * w1[2]!, b[0]! * w1[1]! - b[1]! * w1[0]!];
      for (let i = 1; i < 40; i += 1) for (let k = 0; k < 16; k += 1) {
        const t = (pt.depth * i) / 40;
        const rho = 0.999 * pt.radius * (1 - t / pt.depth);
        const th = (2 * Math.PI * k) / 16;
        const p = [0, 1, 2].map((j) => pt.centre[j]! + t * b[j]! + rho * (Math.cos(th) * w1[j]! + Math.sin(th) * w2[j]!)) as [number, number, number];
        expect(slices.some((s) => insideHole(s, p)), `t ${t.toFixed(3)} θ ${k}`).toBe(true);
      }
      // …and none reaches back past the bottom disc's plane (square caps, never a face-parallel start).
      const behind = [0, 1, 2].map((j) => pt.centre[j]! - 0.01 * b[j]! + 0.9 * pt.radius * w1[j]!) as [number, number, number];
      expect(slices.some((s) => insideHole(s, behind))).toBe(false);
    });
  }
});

describe('the point piece as a solid (spec §3): insideHole and the prism follow the taper', () => {
  for (const point of [true, 'brad'] as const) {
    it(`${point === true ? 'twist' : 'brad'}: halfway down, inside at ½ρ, outside at 1½ρ (still inside the base radius)`, () => {
      const h = one(sock({ point }));
      const pt = holePieces(h)[1]!;
      const L = len(h.bit);
      const b = h.bit.map((x) => x / L);
      const w = [b[1]!, -b[0]!, 0].map((x) => x / Math.hypot(b[0]!, b[1]!));   // square to the bit
      const at = (t: number, s: number) => [0, 1, 2].map((i) => pt.centre[i]! + t * b[i]! + s * w[i]!) as [number, number, number];
      const rho = pt.radius / 2;   // the radius halfway to the apex
      for (const solid of [(p: [number, number, number]) => insideHole(h, p), (p: [number, number, number]) => holePrism(pt).every((q) => q.n[0] * p[0] + q.n[1] * p[1] + q.n[2] * p[2] + q.d >= 0)]) {
        expect(solid(at(pt.depth / 2, 0.5 * rho))).toBe(true);
        expect(solid(at(pt.depth / 2, 1.5 * rho))).toBe(false);
        expect(solid(at(pt.depth * 1.05, 0))).toBe(false);   // past the apex
      }
      // The prism's box holds the base ring and the apex.
      const reg = holeRegion(pt);
      for (const p of [...holeRing(pt, 0), at(pt.depth, 0)]) DIMS.forEach((d, i) => { expect(p[i]!).toBeGreaterThanOrEqual(reg[d][0] - 1e-9); expect(p[i]!).toBeLessThanOrEqual(reg[d][1] + 1e-9); });
    });
  }
});

describe('the point\'s slices start square to the bit, never slid to a face plane (spec §4)', () => {
  // 45° toward the +length end, 1.4" along the bit: the bottom disc's centre at length 18.6, its rim (and the cone's base)
  // r·cos 45° = 0.265 further on. A slice slid to the face plane would reach r·√2 = 0.530: past the end at 18.6 + 0.4.
  const r = sock({ tiltAlong: 1, depth: 1.4, station: 18.6 - 1.4 / Math.SQRT2, point: true });
  it('the leg\'s end 0.4 past the bottom\'s centre: no breaks-out', () => {
    const b = { ...createBoard({ id: 'leg', length: 19, width: 1.5, thickness: 1.5 }), holes: [r] };
    expect(holeFaults(b, r)).toEqual([]);
  });
  it('an end miter 0.4 past it: not off-flat', () => {
    const miter = { id: 'm', kind: 'miter' as const, face: 'length' as const, from: 'max' as const, along: 'thickness' as const, alongFrom: 'min' as const, points: [[0, 1], [1.5, 1.01]] as [[number, number], [number, number]] };
    const b = { ...leg, angleCuts: [miter], holes: [r] };
    expect(holeFaults(b, r)).toEqual([]);
    // …and the case is live: the same miter ¼" nearer faults it.
    const near2 = { ...miter, points: [[0, 1.25], [1.5, 1.26]] as [[number, number], [number, number]] };
    expect(holeFaults({ ...b, angleCuts: [near2] }, r).map((f) => f.kind)).toEqual(['off-flat']);
  });
  it('the prism ends at the base: just behind it, where the cone carried back would widen past r, is outside', () => {
    const pt = holePieces(one(r))[1]!;
    const L = len(pt.bit);
    const b = pt.bit.map((x) => x / L);
    // In the tilt plane, on the side below the base centre's face-parallel plane (a face-plane cap would keep it).
    const w = [b[2]!, 0, -b[0]!].map((x) => x / Math.hypot(b[0]!, b[2]!));
    // 0.02 behind the base the carried-back cone is r + 0.02·r/h ≈ 0.408 across; 0.385 is outside the bore (0.375) and inside that.
    const p = [0, 1, 2].map((i) => pt.centre[i]! - 0.02 * b[i]! + 0.385 * w[i]!) as [number, number, number];
    expect(holePrism(pt).every((q) => q.n[0] * p[0] + q.n[1] * p[1] + q.n[2] * p[2] + q.d >= 0)).toBe(false);
  });
});

describe('the bench line on a tilted row (spec §5): tip = depth + reach along the bit, rounded up', () => {
  it('twist: 1" + 0.2253 → 1 1/4"; brad: 1" + 3/16 → 1 3/16" (exact, kept)', () => {
    const t = sock({ point: true, depth: 1 });
    const b = sock({ point: 'brad', depth: 1 });
    expect(holeLine(on(t), t, IMPERIAL)).toMatch(/3\/4" dia × 1" deep, pointed \(tip 1-1\/4"\).*depth measured along the bit$/);
    expect(holeLine(on(b), b, IMPERIAL)).toMatch(/3\/4" dia × 1" deep, brad point \(tip 1-3\/16"\)/);
  });
});
