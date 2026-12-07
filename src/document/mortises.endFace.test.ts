import { createBoard } from './document';
import type { Board, Mortise } from './types';
import type { V3 } from './angleCuts';
import { lowerMortises, mirrorMortise, mirrorMortises, mortiseFaults, mortiseFrame, mortiseInStock, mortiseLines, mortiseShapes } from './mortises';
import { sectionCaps } from './section';
import type { Section } from './section';
import { boardSnapPoints, toWorld } from './snapPoints';

// fu 674 Task 1: a mortise cut into a part's END face (`face: 'length'`) is ground the loose-tenon joint stands on.
// A flat 30 x 3 x 3/4 rail: world x = length, y = thickness, z = width (the default board sits at the origin).
const rail = (over: Partial<Board> = {}): Board => createBoard({ id: 'rail', name: 'Rail', length: 30, width: 3, thickness: 0.75, position: [0, 0, 0], ...over });
const M: Mortise = { id: 'e', face: 'length', from: 'max', along: 'width', alongFrom: 'min', station: 1.5, acrossFrom: 'min', inset: 0.375, long: 2, short: 0.25, depth: 1.0625 };

type P = readonly number[];
const area = (poly: readonly P[]): number => {
  // A planar polygon's area from the cross-product sum (any orientation).
  let s: V3 = [0, 0, 0];
  for (let i = 0; i < poly.length; i += 1) {
    const a = poly[i]!, c = poly[(i + 1) % poly.length]!;
    s = [s[0] + a[1]! * c[2]! - a[2]! * c[1]!, s[1] + a[2]! * c[0]! - a[0]! * c[2]!, s[2] + a[0]! * c[1]! - a[1]! * c[0]!];
  }
  return Math.hypot(...s) / 2;
};
const totalArea = (pieces: readonly (readonly P[])[]) => pieces.reduce((t, p) => t + area(p), 0);

describe('end-face mortises: the frame', () => {
  it('centre, axis, and every mouth corner exactly on the end plane; the bottom one depth in', () => {
    const f = mortiseFrame(rail(), M);
    expect(f.centre).toEqual([30, 1.5, 0.375]);
    expect(f.axis).toEqual([-1, 0, 0]);
    f.mouth.forEach((p) => expect(Object.is(p[0], 30)).toBe(true));
    f.bottom.forEach((p) => expect(p[0]).toBe(30 - 1.0625));
    expect(30 - 1.0625).toBe(28.9375);
    // The section: long 2 across the width (y 0.5 .. 2.5), short 1/4 across the thickness (z 0.25 .. 0.5).
    const ys = f.mouth.map((p) => p[1]!), zs = f.mouth.map((p) => p[2]!);
    expect([Math.min(...ys), Math.max(...ys)]).toEqual([0.5, 2.5]);
    expect([Math.min(...zs), Math.max(...zs)]).toEqual([0.25, 0.5]);
  });
  it('from min lies on x = 0 and runs +x', () => {
    const f = mortiseFrame(rail(), { ...M, from: 'min' });
    expect(f.axis).toEqual([1, 0, 0]);
    f.mouth.forEach((p) => expect(Object.is(p[0], 0)).toBe(true));
    f.bottom.forEach((p) => expect(p[0]).toBe(1.0625));
  });
});

describe('end-face mortises: faults, each clause reached by one mutation', () => {
  it('a sound one has none', () => {
    expect(mortiseFaults(rail({ mortises: [M] }), M)).toEqual([]);
    expect(mortiseInStock(rail({ mortises: [M] }), 'e')).toBe(true);
  });
  it('long: 4 runs past the width: off-flat', () => {
    expect(mortiseFaults(rail(), { ...M, long: 4 })).toContain('off-flat');
  });
  it('inset: 0.1 leaves a negative wall across the thickness: off-flat', () => {
    expect(mortiseFaults(rail(), { ...M, inset: 0.1 })).toContain('off-flat');
    expect(mortiseFaults(rail(), { ...M, inset: 0.125 })).toEqual([]); // tangent, as the face mortises'
  });
  it('depth: 31 passes the far end: breaks-out; the bounded depth 29.9 does not', () => {
    expect(mortiseFaults(rail(), { ...M, depth: 31 })).toContain('breaks-out');
    expect(mortiseFaults(rail(), { ...M, depth: 29.9 })).toEqual([]);
  });
  it('a second mortise overlapping meets; one clear of it does not', () => {
    const b = { ...M, id: 'b', station: 1.75 };
    expect(mortiseFaults(rail({ mortises: [M, b] }), M)).toContain('meets');
    expect(mortiseFaults(rail({ mortises: [M, b] }), b)).toContain('meets');
    // From the far side: y 2.625 .. 2.875, a 1/8" gap beyond M's y 2.5.
    const apart = { ...M, id: 'c', alongFrom: 'max' as const, station: 0.25, long: 0.25 };
    expect(mortiseFaults(rail({ mortises: [M, apart] }), M)).toEqual([]);
    expect(mortiseFaults(rail({ mortises: [M, apart] }), apart)).toEqual([]);
  });
  it('an end miter on the mouth\'s end makes the mouth off-flat', () => {
    const mitred = rail({ angleCuts: [{ id: 'a', kind: 'miter', face: 'length', from: 'max', along: 'thickness', alongFrom: 'min', points: [[0, 1.5], [0.75, 0]] }] });
    expect(mortiseFaults(mitred, M)).toContain('off-flat');
    // The same miter on the OTHER end leaves this mouth alone.
    const other = rail({ angleCuts: [{ id: 'a', kind: 'miter', face: 'length', from: 'min', along: 'thickness', alongFrom: 'min', points: [[0, 1.5], [0.75, 0]] }] });
    expect(mortiseFaults(other, M)).toEqual([]);
  });
});

describe('end-face mortises: a compound tilt in the world (fu 728: `tiltAcross` as well as `tiltAlong`)', () => {
  // By hand: from the max end the axis runs -length; `tiltAlong` leans it toward +width (alongFrom min), `tiltAcross` toward
  // +thickness (acrossFrom min), per unit of depth: the axis is (-1, a, c) normalised, in (length, width, thickness).
  const tilt = (a: number, c: number, over: Partial<Mortise> = {}) => mortiseFrame(rail(), { ...M, tiltAlong: a, tiltAcross: c, ...over });
  const unitOf = (v: readonly number[]) => { const n = Math.hypot(...v); return v.map((x) => x / n); };
  it.each([[0.125, -0.0625], [0, 0.1], [-0.05, 0.2]])('tiltAlong %s, tiltAcross %s: the axis is (-1, a, c) normalised; every wall runs along it', (a, c) => {
    const f = tilt(a, c);
    unitOf([-1, a, c]).forEach((x, i) => expect(f.axis[i]!).toBeCloseTo(x, 12));
    for (let k = 0; k < 4; k += 1) {
      const d = [0, 1, 2].map((i) => f.bottom[k]![i]! - f.mouth[k]![i]!);
      const n = Math.hypot(...d);
      d.forEach((x, i) => expect(x / n).toBeCloseTo(f.axis[i]!, 12));
    }
    // The mouth stays ON the end plane whatever the tilt.
    f.mouth.forEach((p) => expect(p[0]).toBeCloseTo(30, 12));
  });
  it('acrossFrom max reverses `tiltAcross`\'s side', () => {
    const f = tilt(0, 0.1, { acrossFrom: 'max', inset: 0.375 });
    unitOf([-1, 0, -0.1]).forEach((x, i) => expect(f.axis[i]!).toBeCloseTo(x, 12));
  });
});

describe('end-face mortises: mirrors (inv 44)', () => {
  const T: Mortise = { ...M, tiltAlong: 0.125, tiltAcross: -0.0625, twist: 0.25, station: 1.1875, inset: 0.4375 };
  it('mirror along length flips `from` only, and lower is the exact inverse', () => {
    expect(mirrorMortise(T, 'length')).toEqual({ ...T, from: 'min' });
    expect(mirrorMortise(mirrorMortise(T, 'length'), 'length')).toEqual(T);
    const draft = { mortises: mirrorMortises([T], 'length') };
    expect(lowerMortises([T], draft, 'length').mortises).toEqual([T]);
    const edited = { mortises: mirrorMortises([{ ...T, long: 1.5 }], 'length') };
    expect(lowerMortises([T], edited, 'length').mortises).toEqual([{ ...T, long: 1.5 }]);
  });
  it('the mirrored prism is the reflection across the mid-length plane', () => {
    const b = rail();
    const got = mortiseFrame(b, mirrorMortise(T, 'length'));
    const want = mortiseFrame(b, T);
    // A reflection reverses the corner ORDER (short = axis x long), so the corners are matched as sets, not by index.
    const left = [...want.mouth, ...want.bottom].map((p): V3 => [30 - p[0]!, p[1]!, p[2]!]);
    const right = [...got.mouth, ...got.bottom];
    expect(right).toHaveLength(8);
    const used = new Set<number>();
    for (const p of left) {
      const j = right.findIndex((q, k) => !used.has(k) && Math.hypot(q[0]! - p[0]!, q[1]! - p[1]!, q[2]! - p[2]!) < 1e-12);
      expect(j).toBeGreaterThanOrEqual(0);
      used.add(j);
    }
  });
});

describe('end-face mortises: lines, section caps, snap points', () => {
  const b = rail({ mortises: [M] });
  it('mouth lines lie on x = 30; walls run to x = 28.9375; the bottom outline sits there', () => {
    const l = mortiseLines(b, mortiseShapes(b)[0]!, true);
    expect(l.mouth).toHaveLength(4);
    l.mouth.flat().forEach((p) => expect(Object.is(p[0], 30)).toBe(true));
    expect(l.walls).toHaveLength(4);
    l.walls.forEach(([a, c]) => { expect(a[0]).toBe(30); expect(c[0]).toBe(28.9375); });
    l.bottom.flat().forEach((p) => expect(p[0]).toBe(28.9375));
    // Unclean, in-stock: the clipped lines equal the clean ones on the end plane.
    mortiseLines(b, mortiseShapes(b)[0]!, false).mouth.flat().forEach((p) => expect(p[0]).toBeCloseTo(30, 12));
  });
  it('a section through x = 29.5 subtracts the prism (2 x 1/4 gone from 3 x 3/4); below the bottom it does not', () => {
    const at = (x: number) => sectionCaps(b, { axis: 'side', at: x, flip: false } as Section)!;
    expect(totalArea(at(29.5).pieces)).toBeCloseTo(3 * 0.75 - 2 * 0.25, 6);
    expect(totalArea(at(28.5).pieces)).toBeCloseTo(3 * 0.75, 6);
    expect(totalArea(sectionCaps(rail(), { axis: 'side', at: 29.5, flip: false })!.pieces)).toBeCloseTo(3 * 0.75, 6);
  });
  it('the mouth corners and centre are snap points on the end plane', () => {
    const pts = boardSnapPoints(b);
    const has = (at: readonly number[], kind: string) => pts.some((p) => p.kind === kind && p.at.every((v, i) => Math.abs(v - at[i]!) < 1e-9));
    const f = mortiseFrame(b, M);
    for (const c of f.mouth) {
      const at = toWorld(b, { length: c[0], width: c[1], thickness: c[2] });
      expect(at[0]).toBeCloseTo(30, 12);
      expect(has(at, 'corner')).toBe(true);
    }
    expect(has(toWorld(b, { length: 30, width: 1.5, thickness: 0.375 }), 'face-center')).toBe(true);
    // And nothing is offered on the floor (inside the wood).
    expect(pts.some((p) => Math.abs(p.at[0]! - 28.9375) < 1e-9 && p.kind === 'corner')).toBe(false);
  });
});
