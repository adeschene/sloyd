import { describe, expect, it } from 'vitest';
import { createBoard, partGeometry } from './document';
import type { AngleCut, Board, RectTenon } from './types';
import { onRectTenonSurface, rectTenonFaults, tenonSectionRing } from './rectTenons';
import { defaultProfile, profileOf } from './profiles';
import { drawView, FRONT, ISO, SIDE, TOP } from './drawing';
import { rectTenonSilhouettes } from './rectTenonDrawing';
import { smoothJoins as joinsOfPart } from './bodies';

/* Round-edged cut tenons (fu 926, spec §7): no facet lines (inv 16), the Plans silhouettes from the tenon's own stadium. */
const T: RectTenon = { id: 't1', end: 'max', length: 1, width: 2, widthFrom: 'min', widthInset: 0.25, thickness: 0.25, thicknessFrom: 'min', thicknessInset: 0.25 };
const R: RectTenon = { ...T, ends: 'round' };
const rail = (t: RectTenon, o: Partial<Board> = {}): Board => ({ ...createBoard({ id: 'r', name: 'Rail', length: 10, width: 2.5, thickness: 0.75 }), ...o, rectTenons: [t] });
const P = (p: { length: number; width: number; thickness: number }) => [p.length, p.width, p.thickness] as const;
const hash = (s: string) => { let h = 5381; for (let i = 0; i < s.length; i += 1) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0; return h; };
/** The tenon's lines: both ends on its surface. */
const tenonLines = (b: Board, t: RectTenon) => partGeometry(b).edges.filter(([p, q]) => onRectTenonSurface(b, t, P(p), 1e-9) && onRectTenonSurface(b, t, P(q), 1e-9));
const alongAxis = ([p, q]: (typeof partGeometry extends (...a: never[]) => infer G ? G : never)['edges'][number]) =>
  Math.abs(p.width - q.width) < 1e-9 && Math.abs(p.thickness - q.thickness) < 1e-9 && Math.abs(p.length - q.length) > 1e-9;

/** A rail with a STOPPED roundover (the curved edge path) ending at length 6, clear of the tenon's zone (a full-length one faults it). */
const profiled = (t: RectTenon) => {
  const p = profileOf(defaultProfile(createBoard({ length: 10, width: 2.5, thickness: 0.75 }), 'roundover'))!;
  const side = { across: 'width' as const, from: 'max' as const };
  return rail(t, { profiles: [{ id: 'pr', ...p, run: { start: { side, through: 'min' }, end: { side, from: 'min', at: 6 } } }] });
};

describe('the square tenon is byte for byte (fu 926, G7)', () => {
  it('edges and drawings as before this round (hashes taken before the edge rule existed)', () => {
    const b = rail(T);
    expect(partGeometry(b).edges).toHaveLength(24);
    expect(hash(JSON.stringify(partGeometry(b).edges))).toBe(2419696431);
    expect(hash(JSON.stringify([FRONT, SIDE, TOP, ISO].map((v) => drawView([b], v))))).toBe(3707414587);
    const pr = profiled(T);
    expect(hash(JSON.stringify(partGeometry(pr).edges))).toBe(4183059266);
    expect(hash(JSON.stringify(drawView([pr], ISO)))).toBe(4222494663);
    expect(rectTenonSilhouettes(b, ISO.toward)).toEqual([]);
  });
});

describe('no facet lines on a round tenon (fu 926, inv 16)', () => {
  const check = (b: Board) => {
    const lines = tenonLines(b, R);
    expect(lines.filter(alongAxis)).toEqual([]);
    return lines;
  };
  it('a plain rail: none along the axis; the shoulder and tip outlines drawn', () => {
    const b = rail(R);
    const lines = check(b);
    const n = tenonSectionRing(b, R).length;
    const at = (x: number) => lines.filter(([p, q]) => Math.abs(p.length - x) < 1e-9 && Math.abs(q.length - x) < 1e-9);
    expect(at(9)).toHaveLength(n);
    expect(at(10)).toHaveLength(n);
  });
  it('a profiled rail (the curved path): none along the axis; no tenon join reaches the profile silhouettes', () => {
    const b = profiled(R);
    expect(rectTenonFaults(b, R)).toEqual([]);
    expect(check(b).length).toBeGreaterThanOrEqual(2 * tenonSectionRing(b, R).length);
    expect(joinsOfPart(b).some((j) => j.f1.rtenon !== undefined || j.f2.rtenon !== undefined)).toBe(false);
    expect(() => drawView([b], ISO)).not.toThrow();
  });
  it('a square tenon on the same part keeps its four corner lines', () => {
    const sq: RectTenon = { ...T, id: 't0', end: 'min' };
    const b: Board = { ...rail(R), rectTenons: [sq, R] };
    const lines = partGeometry(b).edges.filter(([p, q]) => onRectTenonSurface(b, sq, P(p), 1e-9) && onRectTenonSurface(b, sq, P(q), 1e-9));
    expect(lines.filter(alongAxis)).toHaveLength(4);
    expect(tenonLines(b, R).filter(alongAxis)).toEqual([]);
  });
  it('a mitred end: none along the axis', () => {
    const miter: AngleCut = { id: 'm', kind: 'miter', face: 'length', from: 'max', along: 'width', alongFrom: 'min', points: [[0, 0], [2.5, 0.5]] } as AngleCut;
    check(rail(R, { angleCuts: [miter] }));
  });
});

describe('Plans silhouettes from the stadium (fu 926, spec §7)', () => {
  const b = rail(R);
  it('looking along the thickness (the flats face the view): two, at the apexes', () => {
    expect(rectTenonSilhouettes(b, [0, 1, 0])).toHaveLength(2);
  });
  it('looking along the width (the flats edge-on): two', () => {
    expect(rectTenonSilhouettes(b, [0, 0, 1])).toHaveLength(2);
  });
  it('oblique: two; down the axis: none', () => {
    expect(rectTenonSilhouettes(b, ISO.toward)).toHaveLength(2);
    expect(rectTenonSilhouettes(b, [1, 0, 0])).toEqual([]);
  });
  it('each runs from the shoulder to the tip, along the axis', () => {
    for (const l of rectTenonSilhouettes(b, ISO.toward)) {
      expect(Math.abs(l.E[0] - l.A[0])).toBeCloseTo(1, 9);
      expect([l.A[1] - l.E[1], l.A[2] - l.E[2]].map((v) => Math.abs(v) < 1e-9)).toEqual([true, true]);
    }
  });
  it('the generators are VISIBLE in Front, Top and Iso, stadium and circle (final review C1: unlifted, they grazed hidden)', () => {
    const near = (p: readonly number[], q: readonly number[]) => Math.hypot(p[0]! - q[0]!, p[1]! - q[1]!) < 1e-6;
    for (const t of [R, { ...R, width: 0.25, thickness: 0.25 }]) {
      const rb = rail(t);
      for (const v of [FRONT, TOP, ISO]) {
        const pr = (p: readonly number[]) => [p[0]! * v.right[0] + p[1]! * v.right[1] + p[2]! * v.right[2], p[0]! * v.up[0] + p[1]! * v.up[1] + p[2]! * v.up[2]];
        const vis = drawView([rb], v).visible.filter((l) => l.feature === 'r:tenon:t1');
        const gens = rectTenonSilhouettes(rb, v.toward);
        expect(gens.length).toBeGreaterThan(0);
        // At least one generator per view is a drawn VISIBLE line (the near outline side; the far one may be behind the tenon).
        const shown = gens.filter((g) => vis.some((l) => (near(l.a, pr(g.A)) && near(l.b, pr(g.E))) || (near(l.b, pr(g.A)) && near(l.a, pr(g.E)))));
        expect(shown.length, `${v.title} ${t.width}`).toBeGreaterThanOrEqual(1);
      }
    }
  });
  it('drawView carries them, tagged as the tenon', () => {
    const d = drawView([b], ISO);
    const tagged = [...d.visible, ...d.hidden].filter((l) => l.feature === 'r:tenon:t1');
    expect(tagged.length).toBeGreaterThanOrEqual(tenonLines(b, R).length + 2);
  });
});
