import { describe, expect, it } from 'vitest';
import { IMPERIAL } from '../units/length';
import { createBoard } from './document';
import { buildDiagrams } from './diagram';
import type { Board, HoleRow, RoundTenon } from './types';
import { builtTenons, kerfTheta } from './roundTenons';

// fu 1099 (i) (diagram kerf spec §4): a wedged round tenon's kerf on the cut-list part diagram. A 2 x 2 x 20 leg, a 1" tenon
// 3" long at its max end (shoulder 17), one 1/8" kerf 2" deep (bottom at 18).
const T: RoundTenon = { id: 't', end: 'max', diameter: 1, length: 3, wedges: 1, wedgeDepth: 2, wedgeKerf: 1 / 8, wedgeSpread: 'width' };
const bore: HoleRow = { id: 'h', face: 'width', from: 'min', diameter: 0.5, depth: 'through', along: 'length', alongFrom: 'min',
  station: 8, count: 1, pitch: 0, acrossFrom: 'min', inset: 1 };
const leg = (t: Partial<RoundTenon> = {}, extra: Partial<Board> = {}) =>
  createBoard({ id: 'leg', name: 'Leg', length: 20, width: 2, thickness: 2, tenons: [{ ...T, ...t }], ...extra });
const kerfIn = (b: Board, key: string) => {
  const v = buildDiagrams(b, IMPERIAL).find((x) => x.key === key);
  expect(v, key).toBeDefined();
  return v!.tenons![0]!.kerf;
};
const near = (got: [number, number][][] | undefined, want: number[][][], digits = 12) => {
  expect(got).toBeDefined();
  expect(got!.length).toBe(want.length);
  want.forEach((line, i) => {
    expect(got![i]!.length, `polyline ${i}`).toBe(line.length);
    line.forEach((p, j) => p.forEach((c, k) => {
      expect(Number.isNaN(got![i]![j]![k]!)).toBe(false);
      expect(got![i]![j]![k], `polyline ${i} point ${j} coord ${k}`).toBeCloseTo(c, digits);
    }));
  });
};
const w = 1 / 16;
const s0 = Math.sqrt(0.25 - w * w);
const c = Math.cos(Math.PI / 6), sn = Math.sin(Math.PI / 6);
const side = (xb: number, end: number, m: number) => [[[xb, 1 - m], [xb, 1 + m]], [[xb, 1 - m], [end, 1 - m]], [[xb, 1 + m], [end, 1 + m]]];

describe('a wedged round tenon\'s kerf on the part diagram (fu 1099 (i))', () => {
  it('the end view: two chords across the circle at the stored turn (straight, θ = 0)', () => {
    near(kerfIn(leg(), 'length|max'), [[[15 / 16, 1 - s0], [15 / 16, 1 + s0]], [[17 / 16, 1 - s0], [17 / 16, 1 + s0]]]);
  });

  it('a side view, the kerf edge-on: a slot 2w wide down the middle', () => {
    near(kerfIn(leg(), 'thickness|min'), side(18, 20, w));
  });

  it('a side view, the kerf facing it: a box the tenon\'s width', () => {
    near(kerfIn(leg({ wedgeSpread: 'thickness' }), 'thickness|min'), side(18, 20, 0.5));
  });

  it('a turned kerf (30°): the end view\'s chords turn; each side view reaches w·|n·l| + √(r² − w²)·|k·l|', () => {
    const b = leg({ wedgeAngle: 30 }, { holes: [bore] });
    const pt = (sg: number, tg: number) => [1 + sg * w * c + tg * s0 * -sn, 1 + sg * w * sn + tg * s0 * c];
    near(kerfIn(b, 'length|max'), [[pt(-1, -1), pt(-1, 1)], [pt(1, -1), pt(1, 1)]]);
    near(kerfIn(leg({ wedgeAngle: 30 }), 'thickness|min'), side(18, 20, w * c + s0 * sn));
    near(kerfIn(b, 'width|min'), side(18, 20, w * sn + s0 * c));
  });

  it('the m = ρ branch: a small but nonzero n·l reaches the full radius (no NaN, no slot)', () => {
    expect(0.5 * Math.abs(Math.cos((93 * Math.PI) / 180))).toBeLessThanOrEqual(w);
    near(kerfIn(leg({ wedgeSpread: 'thickness', wedgeAngle: 3 }), 'thickness|min'), side(18, 20, 0.5));
  });

  it('a min-end tenon: the kerf runs from its bottom toward 0', () => {
    const b = leg({ end: 'min' });
    near(kerfIn(b, 'thickness|min'), side(2, 0, w));
    near(kerfIn(b, 'length|min'), [[[15 / 16, 1 - s0], [15 / 16, 1 + s0]], [[17 / 16, 1 - s0], [17 / 16, 1 + s0]]]);
  });

  it('a tapered tenon (6°): the chords reach the radius at the kerf bottom; a side view\'s edges are sampled at 16 stations', () => {
    const k6 = Math.tan((3 * Math.PI) / 180);
    const rho = (x: number) => 0.5 - k6 * (x - 17);
    const R = rho(18), s = Math.sqrt(R * R - w * w);
    near(kerfIn(leg({ taper: 6 }), 'length|max'), [[[1 - w, 1 - s], [1 - w, 1 + s]], [[1 + w, 1 - s], [1 + w, 1 + s]]]);
    const m = (x: number) => w * c + Math.sqrt(rho(x) ** 2 - w * w) * sn;
    const xs = Array.from({ length: 16 }, (_, i) => 18 + (2 * i) / 15);
    near(kerfIn(leg({ taper: 6, wedgeAngle: 30 }), 'thickness|min'), [
      [[18, 1 - m(18)], [18, 1 + m(18)]],
      xs.map((x) => [x, 1 - m(x)]),
      xs.map((x) => [x, 1 + m(x)]),
    ]);
  });

  it('an unwedged tenon carries no kerf key', () => {
    const { wedges: _a, wedgeDepth: _b, wedgeKerf: _c, wedgeSpread: _d, ...plain } = T;
    const b = createBoard({ id: 'leg', name: 'Leg', length: 20, width: 2, thickness: 2, tenons: [plain] });
    for (const v of buildDiagrams(b, IMPERIAL)) expect(Object.keys(v.tenons![0]!), v.key).toEqual(['end', 'diameter', 'shoulder']);
  });
});

describe('a kerf edge stops at a mitered end (fu 1099 (i), spec §4)', () => {
  // The round tenons spec's mitered tip: depth 0.25 → 0.75 across the width at the max end, so the miter meets the axis 0.5 in,
  // the shoulder at 16.5 and the kerf bottom at 17.5.
  const miter = { id: 'm', kind: 'miter' as const, face: 'length' as const, from: 'max' as const, along: 'width' as const,
    alongFrom: 'min' as const, points: [[0, 0.25], [2, 0.75]] as [[number, number], [number, number]] };
  const depth = (wd: number) => 0.25 + 0.25 * wd;

  it('a mitered end, the kerf edge-on (θ = 0): each edge stops at the miter', () => {
    near(kerfIn(leg({}, { angleCuts: [miter] }), 'thickness|min'),
      [[[17.5, 15 / 16], [17.5, 17 / 16]], [[17.5, 15 / 16], [20 - depth(15 / 16), 15 / 16]], [[17.5, 17 / 16], [20 - depth(17 / 16), 17 / 16]]]);
  });

  it('a mitered end, the kerf facing the width view: both edges stop where the miter meets width 1', () => {
    near(kerfIn(leg({}, { angleCuts: [miter], holes: [bore] }), 'width|min'), side(17.5, 19.5, 0.5));
  });

  it('the extreme point\'s depth: a turned kerf\'s edge stops where ITS point (off the centre in depth) meets the miter', () => {
    const m = w * sn + s0 * c;
    const off = w * c - s0 * sn;   // the high edge's point's width offset (its depth in this view)
    near(kerfIn(leg({ wedgeAngle: 30 }, { angleCuts: [miter], holes: [bore] }), 'width|min'),
      [[[17.5, 1 - m], [17.5, 1 + m]], [[17.5, 1 - m], [20 - depth(1 - off), 1 - m]], [[17.5, 1 + m], [20 - depth(1 + off), 1 + m]]], 9);
  });

  it('a tapered tenon on a mitered end: 16 stations from the bottom to the miter', () => {
    const got = kerfIn(leg({ taper: 6 }, { angleCuts: [miter] }), 'thickness|min')!;
    [[1 - w, -1], [1 + w, 1]].forEach(([v, sg], i) => {
      const stop = 20 - depth(v!);
      const xs = Array.from({ length: 16 }, (_, j) => 17.5 + ((stop - 17.5) * j) / 15);
      near([got[i + 1]!], [xs.map((x) => [x, 1 + sg! * w])], 9);
    });
  });

  it('an edge that does not reach past the kerf bottom is left out', () => {
    const steep = { ...miter, points: [[0, 0], [2, 2]] as [[number, number], [number, number]] };
    const b = leg({ wedgeDepth: 0.25, wedgeSpread: 'thickness' }, { angleCuts: [steep] });
    expect(builtTenons(b)).toHaveLength(1);
    // Shoulder 20 − 1 − 3 = 16, bottom 18.75; the high edge (width 1.5) would stop at 18.5, the low one (width 0.5) at 19.5.
    // The bottom line stops where the miter crosses the floor, width 1.25 (fu 1099 (i) residue: it ran on to 1.5, past the miter).
    near(kerfIn(b, 'thickness|min'), [[[18.75, 0.5], [18.75, 1.25]], [[18.75, 0.5], [19.5, 0.5]]]);
  });

  it('the end view on that steep end: each wall stops where the miter crosses it at the bottom (fu 1099 (i) residue)', () => {
    const steep = { ...miter, points: [[0, 0], [2, 2]] as [[number, number], [number, number]] };
    const b = leg({ wedgeDepth: 0.25, wedgeSpread: 'thickness' }, { angleCuts: [steep] });
    // The walls lie along the width at thickness 1 ∓ w; wood at the bottom (18.75) only to width 1.25.
    near(kerfIn(b, 'length|max'), [[[1.25, 1 - w], [1 - s0, 1 - w]], [[1.25, 1 + w], [1 - s0, 1 + w]]]);
  });

  it('the miter crossing the floor\'s round end: the bottom line stops where it meets the circle\'s arc', () => {
    // At wedge depth d the wood at the bottom (19 − d) reaches width offset d. At d = 0.498 that is past the floor's corners
    // (√(1/4 − w²) ≈ 0.4961) but short of its tip (1/2): the line's end is the plane's crossing of the arc, width 1.498.
    const steep = { ...miter, points: [[0, 0], [2, 2]] as [[number, number], [number, number]] };
    const b = leg({ wedgeDepth: 0.498, wedgeSpread: 'thickness' }, { angleCuts: [steep] });
    expect(builtTenons(b)).toHaveLength(1);
    near([kerfIn(b, 'thickness|min')![0]!], [[[18.502, 0.5], [18.502, 1.498]]]);
  });

  it('a wall wholly past the miter at the bottom is dropped from the end view', () => {
    // A 45° miter across the THICKNESS (wood x ≤ 20 − thickness), the walls at thickness 1 ∓ w, a 1/32" kerf depth: bottom
    // 18.96875; wood there to thickness 1.03125, so the 1 + w wall (1.0625) is all air and the 1 − w wall all wood.
    const across = { ...miter, along: 'thickness' as const, points: [[0, 0], [2, 2]] as [[number, number], [number, number]] };
    const b = leg({ wedgeDepth: 1 / 32, wedgeSpread: 'thickness' }, { angleCuts: [across] });
    expect(builtTenons(b)).toHaveLength(1);
    near(kerfIn(b, 'length|max'), [[[1 + s0, 1 - w], [1 - s0, 1 - w]]]);
  });

  it('a turned kerf on the steep end: the bottom line\'s wood extent matches a brute-force sweep of the floor', () => {
    const steep = { ...miter, points: [[0, 0], [2, 2]] as [[number, number], [number, number]] };
    let clipped = 0;
    for (const [spread, angle] of [['width', 20], ['width', 60], ['thickness', 0], ['thickness', 30], ['thickness', 75]] as const) {
      const t = { ...T, wedgeDepth: 0.25, wedgeSpread: spread, ...(angle ? { wedgeAngle: angle } : {}) };
      const b = leg(t, { angleCuts: [steep], holes: [bore] });
      expect(builtTenons(b)).toHaveLength(1);
      const th = kerfTheta(builtTenons(b)[0]!);
      const nn = [Math.cos(th), Math.sin(th)];
      for (const [key, vi] of [['thickness|min', 0], ['width|min', 1]] as const) {
        // The oracle: floor points q (offsets in width, thickness) at the bottom 18.75, |n·q| ≤ w, |q| ≤ 1/2, wood where the
        // 45° miter keeps x ≤ 20 − width (width = 1 + q₀); a 1500² grid, the extent along the view's vertical.
        let lo = Infinity, hi = -Infinity, full = 0;
        const N = 1500;
        for (let a = 0; a <= N; a += 1) for (let c2 = 0; c2 <= N; c2 += 1) {
          const q = [-0.5 + a / N, -0.5 + c2 / N];
          if (q[0]! * q[0]! + q[1]! * q[1]! > 0.25 || Math.abs(nn[0]! * q[0]! + nn[1]! * q[1]!) > w) continue;
          full = Math.max(full, Math.abs(q[vi]!));
          if (18.75 > 20 - (1 + q[0]!)) continue;
          lo = Math.min(lo, q[vi]!); hi = Math.max(hi, q[vi]!);
        }
        const [a0, a1] = kerfIn(b, key)![0]!;
        expect(a0![0]).toBeCloseTo(18.75, 12);
        expect(Math.abs(a0![1]! - (1 + lo)), `${angle}° ${key} lo`).toBeLessThan(2e-3);
        expect(Math.abs(a1![1]! - (1 + hi)), `${angle}° ${key} hi`).toBeLessThan(2e-3);
        if (Math.min(-lo, hi) < full - 0.01) clipped += 1;   // the miter cut this floor's extent
      }
    }
    expect(clipped, 'cases the miter clips').toBeGreaterThan(0);
  });

  it('an edge-on wall seen along the miter\'s slope stops where its LAST point leaves the wood (final review 1)', () => {
    // Spread thickness, unturned, the width view: each wall runs across the view's depth (the width), so it is a segment, not a
    // point. The miter is shallowest at the narrow width end, where the wall reaches 1 − √(0.25 − w²): both edges stop there.
    const stop = 20 - depth(1 - s0);
    near(kerfIn(leg({ wedgeSpread: 'thickness' }, { angleCuts: [miter], holes: [bore] }), 'width|min'), side(17.5, stop, w), 9);
  });

  it('a square end is unchanged', () => {
    near(kerfIn(leg(), 'thickness|min'), side(18, 20, w));
  });
});
