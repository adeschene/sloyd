import { describe, expect, it } from 'vitest';
import { IMPERIAL } from '../units/length';
import { createBoard } from './document';
import { buildDiagrams } from './diagram';
import type { Board, HoleRow, RoundTenon } from './types';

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
