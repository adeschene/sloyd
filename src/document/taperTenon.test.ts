import { describe, expect, it } from 'vitest';
import { createBoard } from './document';
import type { Board, RoundTenon } from './types';
import { HOLE_SEGMENTS } from './holes';
import { boardBodies, boardEdges, bodyVolume, geometryKey } from './bodies';
import { geometryBoard } from './profiles';
import { onTenonSurface, tenonFaults, tenonTip } from './roundTenons';
import { tenonFaultText, tenonLine } from './tenonText';
import { IMPERIAL } from '../units/length';
import type { Segment } from './cuts';
import { buildDiagrams } from './diagram';
import { partFeatures } from './featureKeys';

// fu 449, tapered sockets spec §5: a tapered round tenon is convex bodies (not view curves), a cone from the shoulder.
const leg = (tenons: RoundTenon[]): Board => createBoard({ name: 'Leg', length: 20, width: 2, thickness: 2, tenons });
const T: RoundTenon = { id: 't', end: 'max', diameter: 1, length: 3, taper: 6 };
const k = Math.tan((6 * Math.PI) / 360);
const n = HOLE_SEGMENTS;
const pts = (s: Segment) => [[s[0].length, s[0].width, s[0].thickness], [s[1].length, s[1].width, s[1].thickness]] as const;
const radial = (p: readonly number[]) => Math.hypot(p[1]! - 1, p[2]! - 1);

describe('the tapered tenon (spec §5)', () => {
  it('its tip: diameter − 2·length·tan(θ/2)', () => expect(tenonTip(T)).toBeCloseTo(1 - 6 * k, 15));
  it('builds no view curve; a straight one still does', () => {
    expect(geometryBoard(leg([T])).curves).toHaveLength(0);
    const { taper: _t, ...straight } = T;
    expect(geometryBoard(leg([straight])).curves.length).toBeGreaterThan(0);
  });
  it('every body is convex and inside the stock box', () => {
    for (const b of [leg([T]), leg([{ ...T, end: 'min' }]), leg([{ ...T, id: 'a', end: 'min', length: 2 }, T])]) {
      for (const body of boardBodies(b)) {
        const verts = body.faces.flatMap((f) => f.verts);
        for (const p of verts) { expect(p[0]).toBeGreaterThanOrEqual(-1e-9); expect(p[0]).toBeLessThanOrEqual(20 + 1e-9); }
        for (const f of body.faces) {
          const d = f.n[0] * f.verts[0]![0] + f.n[1] * f.verts[0]![1] + f.n[2] * f.verts[0]![2];
          for (const p of verts) expect(f.n[0] * p[0] + f.n[1] * p[1] + f.n[2] * p[2] - d).toBeLessThanOrEqual(1e-9);
        }
      }
    }
  });
  it('its volume: the stock to the shoulder plus the inscribed polygonal frustum', () => {
    const vol = boardBodies(leg([T])).reduce((s, x) => s + bodyVolume(x), 0);
    const frustum = (n / 2) * Math.sin((2 * Math.PI) / n) * (0.25 * 3 - 0.5 * k * 9 + (k * k * 27) / 3);
    expect(vol).toBeCloseTo(4 * 17 + frustum, 9);
  });
  it('edges: the shoulder ring at the diameter, the tip ring at the tip diameter, no facet line between', () => {
    const edges = boardEdges(leg([T]));
    const ring = (x: number, r: number) => edges.filter((s) => pts(s).every((p) => Math.abs(p[0] - x) <= 1e-9 && Math.abs(radial(p) - r * Math.cos(0) ) <= 1e-9 * 0 + 1e-6));
    // The inscribed polygon's vertices lie on the true circle.
    expect(ring(17, 0.5)).toHaveLength(n);
    expect(ring(20, tenonTip(T) / 2)).toHaveLength(n);
    const inZone = edges.filter((s) => { const m = (s[0].length + s[1].length) / 2; return m > 17 + 1e-9 && m < 20 - 1e-9; });
    expect(inZone).toEqual([]);
  });
  it('its surface reads at the station\'s radius', () => {
    const b = leg([T]);
    expect(onTenonSurface(b, { length: 18.5, width: 1 + (0.5 - 1.5 * k), thickness: 1 })).toBe(true);
    expect(onTenonSurface(b, { length: 18.5, width: 1.5, thickness: 1 })).toBe(false);
  });
  it('a tapered and a straight tenon, or two tapers, never share a geometry key', () => {
    const { taper: _t, ...straight } = T;
    const keys = [leg([T]), leg([{ ...T, taper: 8 }]), leg([straight])].map((b) => geometryKey(geometryBoard(b)));
    expect(new Set(keys).size).toBe(3);
  });
  it('a cone that closes before the tip is a fault, in its words', () => {
    const b = leg([{ ...T, taper: 20 }]);
    expect(tenonFaults(b, b.tenons![0]!).map((f) => f.kind)).toContain('taper-closes');
    expect(tenonFaultText({ kind: 'taper-closes' })).toBe('The taper closes before the tip — shorten the tenon or reduce the taper.');
    expect(tenonFaults(leg([T]), T)).toEqual([]);
    // The line is 1/16" of tip: 18.3° leaves ~0.034" (faulted, the cone still open), 17° ~0.103" (sound).
    const at = (taper: number) => { const t = { ...T, taper }; return tenonFaults(leg([t]), t).map((f) => f.kind); };
    expect(at(18.3)).toEqual(['taper-closes']);
    expect(at(17)).toEqual([]);
  });
  it('the Plans key line: the same taper words, without the place; a straight tenon\'s unchanged', () => {
    const key = (t: RoundTenon) => partFeatures(leg([t]), IMPERIAL).find((x) => x.text.startsWith('Round tenon'))!.text;
    expect(key(T)).toMatch(/^Round tenon 1" dia × 3" long, 6° taper \([^)]+ at the tip\)$/);
    const { taper: _t, ...straight } = T;
    expect(key(straight)).toBe('Round tenon 1" dia × 3" long');
  });
  it('the bench line: angle and tip diameter after the length', () => {
    expect(tenonLine(leg([T]), T, IMPERIAL)).toMatch(/^1" round tenon, 3" long, 6° taper \([^)]+ at the tip\) — at the length max end/);
  });
  it('a 1/64" shoulder prints as one on the bench line and in the Plans key, though the document is at 1/16 (Bore leg sockets fits to 1/64")', () => {
    const fit: RoundTenon = { ...T, diameter: 1 + 1 / 64 };
    expect(IMPERIAL.precision).toBe(16);
    expect(tenonLine(leg([fit]), fit, IMPERIAL)).toMatch(/^1-1\/64" round tenon, 3" long, 6° taper \([^)]+ at the tip\)/);
    expect(partFeatures(leg([fit]), IMPERIAL).find((x) => x.text.startsWith('Round tenon'))!.text).toMatch(/^Round tenon 1-1\/64" dia/);
    // The tip too: 1-1/64 − 2·3·tan 3° ≈ 0.7012, 45/64 at 1/64 (11/16 at 1/16).
    expect(tenonLine(leg([fit]), fit, IMPERIAL)).toContain('(45/64" at the tip)');
    // A straight tenon keeps a hole's precision.
    const { taper: _t, ...straight } = fit;
    expect(tenonLine(leg([straight]), straight, IMPERIAL)).toMatch(/^1" round tenon/);
    // Metric: mm to one decimal, as a hole's (the 0.5 mm fit reads exactly).
    const mm: RoundTenon = { ...T, diameter: 25.5 / 25.4 };
    expect(tenonLine(leg([mm]), mm, { display: 'metric-mm', precision: 16 })).toMatch(/^25\.5 mm round tenon/);
  });
});

describe('the tapered tenon in the cut-list diagram (fu 449)', () => {
  const miter = { id: 'm', kind: 'miter' as const, face: 'length' as const, from: 'max' as const, along: 'width' as const,
    alongFrom: 'min' as const, points: [[0, 0.25], [2, 0.75]] as [[number, number], [number, number]] };
  it('square end: the slope and the tip diameter ride the tenon', () => {
    const vs = buildDiagrams(leg([T]), IMPERIAL);
    for (const v of vs) expect(v.tenons, v.key).toEqual([{ end: 'max', diameter: 1, shoulder: 17, taper: { slope: k, tip: tenonTip(T) } }]);
  });
  it('mitered end: each side stops where its NARROWING generator meets the miter', () => {
    const b = { ...leg([T]), angleCuts: [miter] };
    const side = buildDiagrams(b, IMPERIAL).find((v) => v.key === 'thickness|min')!;
    const t = side.tenons![0]!;
    // The miter line in this view: x = 20 − (0.25 + w/4) at width w; a side at w = 1 ∓ ρ(x), ρ(x) = 1/2 − k(x − 16.5).
    for (const [i, sg] of [[0, -1], [1, 1]] as const) {
      const x = t.tip![i]!;
      const w = 1 + sg * (0.5 - k * (x - 16.5));
      expect(x).toBeCloseTo(20 - (0.25 + w / 4), 12);
    }
  });
});
