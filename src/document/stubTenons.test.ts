import { describe, expect, it } from 'vitest';
import { createBoard } from './document';
import type { Board, Cut, RectTenon } from './types';
import { stubTenonsOf } from './stubTenons';
import { partGeometry } from './bodies';
import { rectTenonFaults } from './rectTenons';
import { bodyMesh } from '../viewport/grainTiling';

/** Stub tenons (fu 1226 (b)): docs/superpowers/specs/2026-12-22-sloyd-stub-frames-design.md. */
const groove = (o: Partial<Cut> = {}): Cut => ({ id: 'g', face: 'width', from: 'max', across: 'length', offset: 0.25, width: 0.25, depth: 0.375, stopMin: 0, stopMax: 0, ...o });
const tongue = (o: Partial<RectTenon> = {}): RectTenon => ({ id: 't', end: 'min', length: 0.375, width: 2.125, widthFrom: 'min', widthInset: 0, thickness: 0.25, thicknessFrom: 'min', thicknessInset: 0.25, ...o });
const stile = (cuts: Cut[] = [groove()], o: Partial<Board> = {}) => createBoard({ id: 'l', name: 'L', width: 2.5, thickness: 0.75, length: 24, posture: 'upright', cuts, ...o });
/** A rail on the stile's inner edge, at height `y`; the part's end is the tongue's tip. */
const rail = (t: RectTenon = tongue(), o: Partial<Board> = {}) => createBoard({ id: 'r', name: 'R', width: 2.5, thickness: 0.75, length: 12, posture: 'on-edge', position: [2.5 - t.length, 5, 0], rectTenons: [t], ...o });

describe('stubTenonsOf', () => {
  it('a tongue filling a groove, by both parts and the cut', () => {
    expect(stubTenonsOf([stile(), rail()])).toEqual([{ tenonPart: 1, tenon: 't', groovePart: 0, cut: 'g' }]);
    expect(stubTenonsOf([rail(), stile()])).toEqual([{ tenonPart: 0, tenon: 't', groovePart: 1, cut: 'g' }]);
  });
  it('short of the floor still holds; past it, or short of the face, does not', () => {
    expect(stubTenonsOf([stile(), rail(tongue({ length: 0.25 }))])).toHaveLength(1);
    expect(stubTenonsOf([stile(), rail(tongue({ length: 0.5 }))])).toEqual([]);
    expect(stubTenonsOf([stile(), rail(tongue(), { position: [2.1875, 5, 0] })])).toEqual([]);
  });
  it('a loose one, one beside the groove, and one past a stopped groove\'s end are not held', () => {
    // On one wall and loose off the other, each way round.
    expect(stubTenonsOf([stile(), rail(tongue({ thickness: 0.1875, thicknessInset: 0.25 }))])).toEqual([]);
    expect(stubTenonsOf([stile(), rail(tongue({ thickness: 0.1875, thicknessInset: 0.3125 }))])).toEqual([]);
    expect(stubTenonsOf([stile(), rail(tongue(), { position: [2.125, 5, 0.0625] })])).toEqual([]);
    expect(stubTenonsOf([stile([groove({ stopMin: 6 })]), rail()])).toEqual([]);
    expect(stubTenonsOf([stile([groove({ stopMin: 5, stopMax: 24 - 7.125 })]), rail()])).toHaveLength(1);
  });
  it('a shoulder that does not stand past the groove\'s wall, on either side, has nothing to close on', () => {
    // A 1/2" rail with a hair (0.01") of shoulder on one cheek; 0.02" is past the wall.
    // On edge, the thickness runs against z: this lays the tongue in the groove whatever the inset.
    const thin = (inset: number) => rail(tongue({ thicknessInset: inset }), { thickness: 0.5, position: [2.125, 5, inset] });
    expect(stubTenonsOf([stile(), thin(0.01)])).toEqual([]);
    expect(stubTenonsOf([stile(), thin(0.24)])).toEqual([]);
    expect(stubTenonsOf([stile(), thin(0.02)])).toHaveLength(1);
    expect(stubTenonsOf([stile(), thin(0.23)])).toHaveLength(1);
  });
  it('never a tail or an undercut groove, a haunched tenon or a faulted one', () => {
    const haunched = tongue({ width: 1.5, widthInset: 0.25, haunchFrom: 'max', haunchInset: 0, haunchLength: 0.25 });
    // As thick as the undercut groove is at its floor: it could not go in at the mouth.
    const wide = 0.25 + 2 * 0.1 * 0.375;
    expect(stubTenonsOf([stile([groove({ undercut: 0.1 })]), rail(tongue({ thickness: wide, thicknessInset: 0.375 - wide / 2 }))])).toEqual([]);
    expect(stubTenonsOf([stile(), rail(tongue({ flare: 0.05 }))])).toEqual([]);
    expect(stubTenonsOf([stile(), rail(haunched)])).toEqual([]);
    expect(rectTenonFaults(rail(haunched), haunched)).toEqual([]);
    expect(stubTenonsOf([stile(), rail(tongue({ width: 2.75 }))])).toEqual([]);
  });
});

describe('a tongue flush with its part\'s edge is drawn clean (ST0)', () => {
  const mm = (v: number) => v / 25.4;
  const cases: [string, Board][] = [
    ['one edge', rail()], ['both edges', rail(tongue({ width: 2.5 }))], ['over its own groove', rail(tongue(), { cuts: [groove()] })],
    ...[45, 63, 70, 89].map((w): [string, Board] => [`${w} mm, over its own groove`, rail(tongue({ length: mm(10), width: mm(w) - mm(10), thickness: mm(6), thicknessInset: mm(6.5) }),
      { width: mm(w), thickness: mm(19), cuts: [groove({ offset: mm(6.5), width: mm(6), depth: mm(10) })] })]),
  ];
  it.each(cases)('%s: watertight, no sliver, no line across the flush edge', (_, b) => {
    const { bodies, holes, edges } = partGeometry(b);
    const count = new Map<string, number>();
    for (const p of bodies.map((x) => bodyMesh(b, x, holes, bodies).positions)) {
      const key = (i: number) => `${p[3 * i]},${p[3 * i + 1]},${p[3 * i + 2]}`;
      for (let t = 0; t < p.length / 9; t += 1) {
        const k = [key(3 * t), key(3 * t + 1), key(3 * t + 2)];
        expect(new Set(k).size).toBe(3);
        for (let e = 0; e < 3; e += 1) count.set(`${k[e]}|${k[(e + 1) % 3]}`, (count.get(`${k[e]}|${k[(e + 1) % 3]}`) ?? 0) + 1);
      }
    }
    expect([...count].filter(([edge, n]) => { const [a, c] = edge.split('|'); return (count.get(`${c}|${a}`) ?? 0) !== n; })).toEqual([]);
    const t = b.rectTenons![0]!;
    const mid = t.thicknessInset + t.thickness / 2;
    const at = (v: number, x: number) => Math.abs(v - x) < 1e-6;
    expect(edges.filter(([p, q]) => at(p.length, t.length) && at(q.length, t.length) && at(p.width, 0) && at(q.width, 0)
      && Math.min(p.thickness, q.thickness) < mid && Math.max(p.thickness, q.thickness) > mid)).toEqual([]);
    for (const [p, q] of edges) expect(Math.hypot(p.length - q.length, p.width - q.width, p.thickness - q.thickness)).toBeGreaterThan(1e-6);
  });
});
