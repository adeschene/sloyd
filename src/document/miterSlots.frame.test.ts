import { describe, expect, it } from 'vitest';
import { slotFace, slotHull, slotMiter, slotPrism } from './miterSlots';
import { keptHalfSpace, miterCut, miterRatio, taperCut, type MiterFields, type V3 } from './angleCuts';
import { cross, dot, hullOf, len } from './hulls';
import { createBoard } from './document';
import type { AngleCut, Board, CutFrom, MiterSlot } from './types';

/**
 * Splined miters Task 3 (spec §3, "The face frame"): the end miter's face as a rectangle (o, u, v, n, U, V), and the slot's
 * prism measured ON it. u is square to the thickness axis, signed toward +width; v is ±(n × u), signed toward +thickness; n is
 * the kept half-space's normal, into the wood.
 */
const ENDS: CutFrom[] = ['min', 'max'];
const SIDES: CutFrom[] = ['min', 'max'];
const ACROSS: MiterFields['across'][] = ['width', 'thickness'];

function mitered(dims: { length: number; width: number; thickness: number }, f: MiterFields, extra: AngleCut[] = []): Board {
  const b = createBoard({ name: 'P', ...dims });
  return { ...b, angleCuts: [{ id: 'm', ...miterCut(f, b) }, ...extra] };
}
const FRAME = { length: 20, width: 2, thickness: 0.75 };
const CASE = { length: 20, width: 10, thickness: 0.75 };
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const plane = (b: Board) => keptHalfSpace(b, b.angleCuts[0]!)!;
const onPlane = (b: Board, p: V3) => { const { n, d } = plane(b); return dot(n, p) + d; };
const close = (a: V3, b: V3, tol = 1e-12) => a.every((x, i) => Math.abs(x - b[i]!) <= tol);

/** Every flag combination of one miter shape, at 45° and 30°. */
function* cases(dims: typeof FRAME, across: MiterFields['across']) {
  for (const end of ENDS) for (const longSide of SIDES) for (const ratio of [1, miterRatio(30)]) {
    yield { b: mitered(dims, { end, across, longSide, ratio }), end, longSide, ratio };
  }
}

describe('slotFace — the face frame (spec §3)', () => {
  it('a frame miter (2 × 3/4, across the width, 45°): U = 2√2, V = 3/4, exactly orthogonal, n into the kept wood', () => {
    for (const end of ENDS) for (const longSide of SIDES) {
      const b = mitered(FRAME, { end, across: 'width', longSide, ratio: 1 });
      const f = slotFace(b, end)!;
      expect(f).not.toBeNull();
      expect(Math.abs(f.U - 2 * Math.SQRT2)).toBeLessThanOrEqual(1e-12);
      expect(Math.abs(f.V - 0.75)).toBeLessThanOrEqual(1e-12);
      expect(Math.abs(dot(f.u, f.v))).toBe(0);
      expect(Math.abs(dot(f.u, f.n))).toBe(0);
      expect(Math.abs(dot(f.v, f.n))).toBe(0);
      expect(onPlane(b, f.o)).toBeCloseTo(0, 12);
      expect(onPlane(b, [f.o[0] + 0.01 * f.n[0], f.o[1] + 0.01 * f.n[1], f.o[2] + 0.01 * f.n[2]])).toBeGreaterThan(0);
    }
  });

  it('a case miter (10 × 3/4, across the thickness, 45°): U = 10, V = 3/4·√2', () => {
    for (const end of ENDS) for (const longSide of SIDES) {
      const b = mitered(CASE, { end, across: 'thickness', longSide, ratio: 1 });
      const f = slotFace(b, end)!;
      expect(Math.abs(f.U - 10)).toBeLessThanOrEqual(1e-12);
      expect(Math.abs(f.V - 0.75 * Math.SQRT2)).toBeLessThanOrEqual(1e-12);
      expect(Math.abs(dot(f.u, f.v))).toBe(0);
      expect(Math.abs(dot(f.u, f.n))).toBe(0);
      expect(Math.abs(dot(f.v, f.n))).toBe(0);
      expect(onPlane(b, [f.o[0] + 0.01 * f.n[0], f.o[1] + 0.01 * f.n[1], f.o[2] + 0.01 * f.n[2]])).toBeGreaterThan(0);
    }
  });

  it('at 30°: U = 2/cos 30° on the frame miter, V = 0.75/cos 30° on the case miter', () => {
    const c30 = Math.cos(Math.PI / 6);
    for (const end of ENDS) for (const longSide of SIDES) {
      const fr = slotFace(mitered(FRAME, { end, across: 'width', longSide, ratio: miterRatio(30) }), end)!;
      expect(Math.abs(fr.U - 2 / c30)).toBeLessThanOrEqual(1e-12);
      expect(Math.abs(fr.V - 0.75)).toBeLessThanOrEqual(1e-12);
      const cs = slotFace(mitered(CASE, { end, across: 'thickness', longSide, ratio: miterRatio(30) }), end)!;
      expect(Math.abs(cs.U - 10)).toBeLessThanOrEqual(1e-12);
      expect(Math.abs(cs.V - 0.75 / c30)).toBeLessThanOrEqual(1e-12);
    }
  });

  it('the controller ruling: u toward +width and square to thickness, v = ±(n × u) toward +thickness, all unit, every flag combination', () => {
    for (const across of ACROSS) for (const { b, end } of cases(across === 'width' ? FRAME : CASE, across)) {
      const f = slotFace(b, end)!;
      expect(f.u[1]).toBeGreaterThan(0);
      expect(f.u[2]).toBe(0);
      expect(f.v[2]).toBeGreaterThan(0);
      for (const w of [f.u, f.v, f.n]) expect(Math.abs(len(w) - 1)).toBeLessThanOrEqual(1e-12);
      const nu = cross(f.n, f.u);
      const s = Math.sign(nu[2]);
      expect(close(f.v, [s * nu[0], s * nu[1], s * nu[2]])).toBe(true);
      expect(close(f.n, plane(b).n, 0)).toBe(true);
    }
  });

  it('u·v, u·n and v·n are EXACTLY 0 at every angle (a normalised u or v leaves a rounding off 0 at some: measured 52 and 40 of 964)', () => {
    for (let deg = 1; deg < 90; deg += 0.37) for (const end of ENDS) for (const longSide of SIDES) for (const across of ACROSS) {
      const b = mitered({ length: 20, width: across === 'width' ? 2.3 : 10, thickness: 0.75 }, { end, across, longSide, ratio: miterRatio(deg) });
      const f = slotFace(b, end)!;
      expect([dot(f.u, f.v), dot(f.u, f.n), dot(f.v, f.n)].map(Math.abs), `${deg}° ${across} ${end} ${longSide}`).toEqual([0, 0, 0]);
      for (const w of [f.u, f.v, f.n]) expect(Math.abs(len(w) - 1)).toBeLessThanOrEqual(1e-12);
    }
  });

  it('o is the face corner at width 0, thickness 0; the four corners o + {0,U}·u + {0,V}·v are on the plane, inside the stock', () => {
    for (const across of ACROSS) for (const { b, end } of cases(across === 'width' ? FRAME : CASE, across)) {
      const f = slotFace(b, end)!;
      expect(f.o[1]).toBe(0);
      expect(f.o[2]).toBe(0);
      for (const [a, c] of [[0, 0], [1, 0], [1, 1], [0, 1]] as const) {
        const p: V3 = [0, 1, 2].map((i) => f.o[i]! + a * f.U * f.u[i]! + c * f.V * f.v[i]!) as V3;
        expect(Math.abs(onPlane(b, p))).toBeLessThanOrEqual(1e-12);
        expect(p[0]).toBeGreaterThanOrEqual(-1e-12);
        expect(p[0]).toBeLessThanOrEqual(b.length + 1e-12);
      }
      // The far corner is the face's (width, thickness) = (W, T) corner.
      const far: V3 = [0, 1, 2].map((i) => f.o[i]! + f.U * f.u[i]! + f.V * f.v[i]!) as V3;
      expect(Math.abs(far[1] - b.width)).toBeLessThanOrEqual(1e-12);
      expect(Math.abs(far[2] - b.thickness)).toBeLessThanOrEqual(1e-12);
    }
  });

  it('null for a compound miter, an offset miter, a square end and a taper', () => {
    const b = createBoard({ name: 'P', ...FRAME });
    const plain = miterCut({ end: 'max', across: 'width', longSide: 'min', ratio: 1 }, b);
    const compound: Board = { ...b, angleCuts: [{ id: 'c', ...plain, across: { rise: 0.2, from: 'min' } }] };
    const offset: Board = { ...b, angleCuts: [{ id: 'o', ...plain, points: [[0, 0.5], [2, 2.5]] }] };
    const taper: Board = { ...b, angleCuts: [{ id: 't', ...taperCut({ face: 'width', from: 'max', end: 'max', amount: 0.5, start: 8 }) }] };
    for (const x of [compound, offset, b, taper]) {
      expect(slotFace(x, 'max')).toBeNull();
      expect(slotMiter(x, 'max')).toBeNull();
    }
    // A usable miter at the OTHER end is not this end's face.
    expect(slotFace({ ...b, angleCuts: [{ id: 'p', ...plain }] }, 'min')).toBeNull();
    expect(slotMiter({ ...b, angleCuts: [{ id: 'p', ...plain }] }, 'max')).toEqual({ id: 'p', ...plain });
  });

  it('null when the end carries a second cut (endCutOf: `other`)', () => {
    const b = mitered(FRAME, { end: 'max', across: 'width', longSide: 'min', ratio: 1 });
    const second: AngleCut = { id: 'm2', ...miterCut({ end: 'max', across: 'width', longSide: 'max', ratio: 1 }, b) };
    expect(slotFace({ ...b, angleCuts: [...b.angleCuts, second] }, 'max')).toBeNull();
  });
});

describe('slotPrism — the mouth on the face, the floor `depth` along n', () => {
  const slot = (over: Partial<MiterSlot> = {}): MiterSlot => ({
    id: 's', end: 'max', stationFrom: 'min', station: 0.4, long: 0.9, insetFrom: 'min', inset: 0.25, short: 0.125, depth: 0.3, ...over,
  });

  it('each mouth corner lies on the miter plane; each floor corner is mouth + depth·n; corners in −u−v, +u−v, +u+v, −u+v order', () => {
    for (const across of ACROSS) for (const { b, end } of cases(across === 'width' ? FRAME : CASE, across)) {
      const s = slot({ end });
      const f = slotFace(b, end)!;
      const p = slotPrism(b, s)!;
      for (const m of p.mouth) expect(Math.abs(onPlane(b, m))).toBeLessThanOrEqual(1e-12);
      p.floor.forEach((q, i) => {
        const m = p.mouth[i]!;
        expect(close(q, [m[0] + s.depth * f.n[0], m[1] + s.depth * f.n[1], m[2] + s.depth * f.n[2]])).toBe(true);
      });
      const e1 = sub(p.mouth[1], p.mouth[0]);
      const e3 = sub(p.mouth[3], p.mouth[0]);
      expect(close(e1, f.u.map((x) => x * s.long!) as V3)).toBe(true);
      expect(close(e3, f.v.map((x) => x * s.short) as V3)).toBe(true);
      expect(close(sub(p.mouth[0], f.o), [0, 1, 2].map((i) => s.station! * f.u[i]! + s.inset * f.v[i]!) as V3)).toBe(true);
    }
  });

  it('all four (stationFrom, insetFrom) encodings of one slot give the same mouth as a set (far edge: U − station − long, V − inset − short)', () => {
    for (const across of ACROSS) for (const { b, end } of cases(across === 'width' ? FRAME : CASE, across)) {
      const f = slotFace(b, end)!;
      const base = slot({ end });
      const ref = slotPrism(b, base)!.mouth;
      for (const stationFrom of SIDES) for (const insetFrom of SIDES) {
        const enc = slot({
          end, stationFrom, insetFrom,
          station: stationFrom === 'min' ? base.station : f.U - base.station! - base.long!,
          inset: insetFrom === 'min' ? base.inset : f.V - base.inset - base.short,
        });
        const got = slotPrism(b, enc)!.mouth;
        for (const p of ref) expect(got.some((q) => close(p, q))).toBe(true);
        for (const q of got) expect(ref.some((p) => close(p, q))).toBe(true);
      }
    }
  });

  it('a max-side encoding is measured from the FAR edge, not mirrored about the min one (a slot off-centre moves)', () => {
    const b = mitered(FRAME, { end: 'max', across: 'width', longSide: 'min', ratio: 1 });
    const a = slotPrism(b, slot())!.mouth;
    const m = slotPrism(b, slot({ stationFrom: 'max' }))!.mouth;
    expect(a.every((p) => m.some((q) => close(p, q)))).toBe(false);
  });

  it('null when the end has no usable miter; slotHull is the prism as a hull', () => {
    const b = createBoard({ name: 'P', ...FRAME });
    expect(slotPrism(b, slot())).toBeNull();
    expect(slotHull(b, slot())).toBeNull();
    const m = mitered(FRAME, { end: 'max', across: 'width', longSide: 'min', ratio: 1 });
    const p = slotPrism(m, slot())!;
    // The wall-edge axis is the real floor's (through splines Task 3): floor[0] − mouth[0], for a stopped slot depth·n.
    expect(slotHull(m, slot())).toEqual(hullOf(p.mouth, p.floor, sub(p.floor[0], p.mouth[0])));
  });
});
