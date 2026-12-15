import { describe, expect, it } from 'vitest';
import { createBoard } from './document';
import { drawView, FRONT, ISO, SIDE, TOP, type Seg2 } from './drawing';
import { tenonTip } from './roundTenons';

// fu 449, tapered sockets spec §5: a tapered tenon on paper. An upright 2 x 2 x 20 leg (length on Y, width on X) with a 1" tenon
// 3" long, 6° taper, at its top: the shoulder at y = 17, the tip (diameter 1 − 6·tan 3°) at y = 20.
const k = Math.tan((6 * Math.PI) / 360);
const T = { id: 't', end: 'max' as const, diameter: 1, length: 3, taper: 6 };
const leg = createBoard({ id: 'L', name: 'Leg', length: 20, width: 2, thickness: 2, posture: 'upright', position: [0, 0, 0], tenons: [T] });
const all = (d: ReturnType<typeof drawView>) => [...d.visible, ...d.hidden];
const mid = (s: Seg2) => (s.a[1] + s.b[1]) / 2;
const len = (s: Seg2) => Math.hypot(s.a[0] - s.b[0], s.a[1] - s.b[1]);

describe('drawView: a tapered round tenon (fu 449)', () => {
  it.each([['front', FRONT], ['side', SIDE]] as const)('%s: two sloped sides from ±D/2 at the shoulder to ±tip/2 at the end, no facet lines', (_n, view) => {
    const d = drawView([leg], view);
    const zone = all(d).filter((s) => mid(s) > 17 + 1e-6 && mid(s) < 20 - 1e-6);
    // Every line in the zone is one of the two sides: from (1 ∓ 1/2, 17) to (1 ∓ tip/2, 20), visible.
    expect(zone).toHaveLength(2);
    for (const s of zone) expect(d.visible).toContain(s);
    const ends = zone.map((s) => (s.a[1] < s.b[1] ? [s.a, s.b] : [s.b, s.a])).sort((p, q) => p[0]![0] - q[0]![0]);
    // Across the view, about the axis (the side view's horizontal runs negative): ±1/2 at the shoulder, ±tip/2 at the end.
    const t = tenonTip(T) / 2;
    const c = (ends[0]![0]![0] + ends[1]![0]![0]) / 2;
    expect(ends[1]![0]![0] - c).toBeCloseTo(0.5, 5); expect(ends[1]![1]![0] - c).toBeCloseTo(t, 9);
    expect(c - ends[0]![0]![0]).toBeCloseTo(0.5, 5); expect(c - ends[0]![1]![0]).toBeCloseTo(t, 9);
    for (const e of ends) { expect(e[0]![1]).toBeCloseTo(17, 5); expect(e[1]![1]).toBeCloseTo(20, 9); }
    // The tip ring edge-on: the tip's diameter across, at y = 20.
    const tip = d.visible.filter((s) => Math.abs(s.a[1] - 20) < 1e-9 && Math.abs(s.b[1] - 20) < 1e-9);
    // (Within 1e-5: a back chord at either extreme, lifted sideways, shows a few millionths past its front twin.)
    expect(Math.abs(tip.reduce((n, s) => n + len(s), 0) - (1 - 6 * k))).toBeLessThan(1e-5);
  });
  it.each([['front', FRONT], ['side', SIDE], ['top', TOP], ['iso', ISO]] as const)('%s: every tenon line is tagged as the tenon', (_n, view) => {
    const d = drawView([leg], view);
    const zone = all(d).filter((s) => mid(s) > 17 + 1e-6);
    if (view === FRONT || view === SIDE) expect(zone.length).toBeGreaterThan(0);
    else expect(all(d).some((s) => s.feature === 'L:tenon:t')).toBe(true);
    for (const s of zone) expect(s.feature, `${s.a} → ${s.b}`).toBe('L:tenon:t');
  });
  it('a mitered tip: the sides stop at the miter plane', () => {
    const miter = { id: 'm', kind: 'miter' as const, face: 'length' as const, from: 'max' as const, along: 'width' as const,
      alongFrom: 'min' as const, points: [[0, 0.25], [2, 0.75]] as [[number, number], [number, number]] };
    const mitered = { ...leg, angleCuts: [miter] };
    // The plane seen edge-on from the front: y = 19.75 − x/4; the shoulder at 20 − 0.5 − 3 = 16.5.
    const sides = all(drawView([mitered], FRONT)).filter((s) => s.feature === 'L:tenon:t' && Math.abs(s.a[0] - s.b[0]) > 1e-3 && Math.abs(s.a[1] - s.b[1]) > 1e-3);
    expect(sides).toHaveLength(2);
    for (const s of sides) {
      const top = s.a[1] > s.b[1] ? s.a : s.b;
      expect(Math.abs(top[1] - (19.75 - top[0] / 4))).toBeLessThan(1e-6);
    }
  });
});
