import { describe, expect, it } from 'vitest';
import { slotFace, slotHull, slotPrism } from './miterSlots';
import { throughSlotPieces } from './miterSlotFaults';
import { miterRatio, type V3 } from './angleCuts';
import { dot, hullOf, hullsMeet, type Hull } from './hulls';
import { HOLE_EPS } from './holes';
import { boxParts, frameParts, rabbetedFrameParts, rail, scarf, stile } from './splineFixtures';
import type { Board, CutFrom, MiterSlot } from './types';

/*
 * Through splines Task 3 (spec §4, §4a): the through prism (the mouth over the whole face, the floor sheared along u onto the
 * width faces), the hull's wall-edge axis taken from the real floor, and `throughSlotPieces` (the prism minus rectangular cut
 * regions, as convex pieces).
 */

const DEPTH = 0.375;
const KERF = 0.125;
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const close = (a: V3, b: V3, tol = 1e-12) => a.every((x, i) => Math.abs(x - b[i]!) <= tol);

function through(b: Board, end: CutFrom, o: { depth?: number; kerf?: number } = {}): MiterSlot {
  const f = slotFace(b, end)!;
  const short = o.kerf ?? KERF;
  return { id: 's', end, through: true, insetFrom: 'min', inset: (f.V - short) / 2, short, depth: o.depth ?? DEPTH };
}
/** The stopped slot with the same mouth: station 0, long U. */
function stoppedTwin(b: Board, s: MiterSlot): MiterSlot {
  const { through: _t, ...rest } = s;
  return { ...rest, stationFrom: 'min', station: 0, long: slotFace(b, s.end)!.U };
}

const T30 = miterRatio(30);
const frame30 = () => [stile('L', 'Left', 0, -1, { ratio: T30 }), stile('R', 'Right', 10.5, 1, { ratio: T30 }),
  rail('T', 'Top', true, { ratio: T30 }), rail('B', 'Bottom', false, { ratio: T30 })];

/** Every mitered end of every fixture: [label, part, end]. */
function* mitered(): Generator<[string, Board, CutFrom]> {
  for (const [name, parts] of [['frame 45', frameParts()], ['frame 30', frame30()], ['box', boxParts(0.75)]] as const) {
    for (const b of parts) for (const end of ['min', 'max'] as const) yield [`${name} ${b.id}.${end}`, b, end];
  }
  for (const r of [1, Math.tan(Math.PI / 6)]) {
    const [A, B] = scarf(r);
    yield [`scarf ${r} A.max`, A!, 'max'];
    yield [`scarf ${r} B.min`, B!, 'min'];
  }
}
const SHEARED = () => [...mitered()].filter(([l]) => !l.startsWith('box'));

describe('slotPrism, a through slot (spec §4)', () => {
  it('the mouth is the stopped slot\'s at station 0, long U (to 1e-12), corners in SIGNS order', () => {
    for (const [l, b, end] of mitered()) {
      const s = through(b, end);
      const p = slotPrism(b, s)!;
      const q = slotPrism(b, stoppedTwin(b, s))!;
      p.mouth.forEach((m, i) => expect(close(m, q.mouth[i]!), `${l} corner ${i}`).toBe(true));
    }
  });

  it('every floor corner lies on its width face (−u corners width 0, +u corners b.width) within HOLE_EPS, at depth along n', () => {
    for (const [l, b, end] of mitered()) {
      const s = through(b, end);
      const f = slotFace(b, end)!;
      const p = slotPrism(b, s)!;
      p.floor.forEach((q, i) => {
        const w = i === 0 || i === 3 ? 0 : b.width;
        expect(Math.abs(q[1] - w), `${l} floor ${i} width`).toBeLessThanOrEqual(HOLE_EPS);
        // The floor is parallel to the face, `depth` into the wood.
        expect(Math.abs(dot(sub(q, p.mouth[i]!), f.n) - s.depth), `${l} floor ${i} depth`).toBeLessThanOrEqual(1e-12);
      });
    }
  });

  it('the frame and scarf floors are sheared (a floor at mouth + depth·n would leave the width faces)', () => {
    for (const [l, b, end] of SHEARED()) {
      const s = through(b, end);
      const f = slotFace(b, end)!;
      const p = slotPrism(b, s)!;
      const plain = p.mouth[0].map((x, k) => x + s.depth * f.n[k]!) as V3;
      expect(Math.abs(plain[1]), l).toBeGreaterThan(0.01);
      expect(close(p.floor[0], plain, 1e-6), l).toBe(false);
    }
  });

  it('on a case miter the floor is mouth + depth·n exactly (no shear)', () => {
    for (const b of boxParts(0.75)) for (const end of ['min', 'max'] as const) {
      const s = through(b, end);
      const f = slotFace(b, end)!;
      const p = slotPrism(b, s)!;
      p.floor.forEach((q, i) => expect(q).toEqual(p.mouth[i]!.map((x, k) => x + s.depth * f.n[k]! + 0)));
    }
  });

  it('the prism\'s volume is U · short · depth (to 1e-12): one piece on a part with no rectangular cut', () => {
    for (const [l, b, end] of mitered()) {
      const s = through(b, end);
      const f = slotFace(b, end)!;
      const pieces = throughSlotPieces(b, s);
      expect(pieces, l).toHaveLength(1);
      expect(Math.abs(pieces[0]!.volume - f.U * s.short * s.depth), l).toBeLessThanOrEqual(1e-12);
      // Its vertices are the prism's eight corners.
      const p = slotPrism(b, s)!;
      expect(pieces[0]!.verts, l).toHaveLength(8);
      for (const c of [...p.mouth, ...p.floor]) expect(pieces[0]!.verts.some((x) => close(x, c, 1e-9)), l).toBe(true);
    }
  });
});

describe('slotHull: the wall-edge axis is the real floor\'s (spec §4)', () => {
  /** A point just past the width face beside the end where the floor overhangs the mouth along u: clear of the true prism
   *  (its width coordinate is outside [0, W]), but inside the n, u and v ranges the old axes test. */
  function probe(b: Board, s: MiterSlot): { p: V3; hull: Hull } {
    const f = slotFace(b, s.end)!;
    const pr = slotPrism(b, s)!;
    const shear = dot(sub(pr.floor[0], pr.mouth[0]), f.u);
    const plus = shear > 0;                  // the floor overhangs at the +u end
    const [m, q] = plus ? [pr.mouth[1], pr.floor[1]] : [pr.mouth[0], pr.floor[0]];
    const mid: V3 = [0, 1, 2].map((k) => (m[k]! + q[k]!) / 2 + (KERF / 2) * f.v[k]!) as V3;
    const p: V3 = [mid[0], mid[1] + (plus ? 0.05 : -0.05), mid[2]];
    return { p, hull: { verts: [p], edges: [] } };
  }

  it('a point past the width face beside the sheared floor: the old axis (n) calls it meeting, the fixed hull clear', () => {
    let n = 0;
    for (const [l, b, end] of SHEARED()) {
      const s = through(b, end);
      const f = slotFace(b, end)!;
      const pr = slotPrism(b, s)!;
      const { p, hull } = probe(b, s);
      // Ground truth: the point is outside the part's width, so outside the prism.
      expect(p[1] < -HOLE_EPS || p[1] > b.width + HOLE_EPS, l).toBe(true);
      expect(hullsMeet(hullOf(pr.mouth, pr.floor, f.n), hull), `${l} old axis`).toBe(true);
      expect(hullsMeet(slotHull(b, s)!, hull), `${l} fixed`).toBe(false);
      n += 1;
    }
    expect(n).toBeGreaterThanOrEqual(16);
  });

  it('a stopped slot\'s hull axis is depth·n: the same direction, so the same verdicts', () => {
    const b = frameParts()[0]!;
    const s: MiterSlot = { id: 's', end: 'max', stationFrom: 'min', station: 0.4, long: 0.9, insetFrom: 'min', inset: 0.25, short: 0.125, depth: 0.3 };
    const f = slotFace(b, 'max')!;
    const h = slotHull(b, s)!;
    expect(close(h.edges[0]!, f.n.map((x) => x * s.depth) as V3)).toBe(true);
  });
});

describe('throughSlotPieces: the prism minus rectangular cut regions (spec §4a)', () => {
  const RABBET = 0.375;

  it('on the rabbeted frame, a centred 1/8" kerf at 3/8 deep: the pieces sum to prism − (rabbet ∩ prism)', () => {
    for (const b of rabbetedFrameParts()) for (const end of ['min', 'max'] as const) {
      const l = `${b.id}.${end}`;
      const s = through(b, end);
      const f = slotFace(b, end)!;
      const pieces = throughSlotPieces(b, s);
      const prism = f.U * s.short * s.depth;
      // The overlap, integrated in the face frame: v is exactly the thickness (a frame miter's v = +e_T, o at thickness 0), so the
      // kerf's thickness range meets the rabbet's in a fixed run; for each (v, n) the prism's run along u covers the width
      // [0, W] linearly (both ends on the width faces), so the rabbet's width range takes the fraction RABBET / W of it, and the
      // rabbet runs the whole length.
      expect(close(f.v, [0, 0, 1])).toBe(true);
      expect(f.o[2]).toBe(0);
      const cut = b.cuts[0]!;
      const t: [number, number] = cut.from === 'min' ? [0, RABBET] : [b.thickness - RABBET, b.thickness];
      const vRun = Math.max(0, Math.min(t[1], s.inset + s.short) - Math.max(t[0], s.inset));
      expect(vRun).toBeCloseTo(0.0625, 12);
      const overlap = vRun * s.depth * f.U * (RABBET / b.width);
      const sum = pieces.reduce((a, p) => a + p.volume, 0);
      expect(pieces.length, l).toBeGreaterThan(1);
      expect(Math.abs(sum - (prism - overlap)), l).toBeLessThanOrEqual(1e-12);
      // No vertex in the rabbet's open interior.
      const w: [number, number] = [cut.offset, cut.offset + RABBET];
      for (const p of pieces) for (const x of p.verts) {
        const inside = x[1] > w[0] + 1e-9 && x[1] < w[1] - 1e-9 && x[2] > t[0] + 1e-9 && x[2] < t[1] - 1e-9 && x[0] > 1e-9 && x[0] < b.length - 1e-9;
        expect(inside, `${l} vertex ${x}`).toBe(false);
      }
      // Every piece is convex and non-empty: its vertices satisfy all its planes.
      for (const p of pieces) {
        expect(p.volume).toBeGreaterThan(0);
        for (const x of p.verts) for (const q of p.planes) expect(dot(q.n, x) + q.d).toBeGreaterThanOrEqual(-1e-9);
      }
    }
  });

  it('with no rabbet, one piece (the prism)', () => {
    for (const b of frameParts()) for (const end of ['min', 'max'] as const) {
      const s = through(b, end);
      const pieces = throughSlotPieces(b, s);
      expect(pieces).toHaveLength(1);
      expect(Math.abs(pieces[0]!.volume - slotFace(b, end)!.U * KERF * DEPTH)).toBeLessThanOrEqual(1e-12);
    }
  });

  it('a stopped slot is one piece, the prism, even where a region crosses it', () => {
    for (const b of rabbetedFrameParts()) {
      const s = stoppedTwin(b, through(b, 'max'));
      const pieces = throughSlotPieces(b, s);
      expect(pieces).toHaveLength(1);
      expect(Math.abs(pieces[0]!.volume - slotFace(b, 'max')!.U * KERF * DEPTH)).toBeLessThanOrEqual(1e-12);
    }
  });

  it('no usable miter: no pieces', () => {
    const b = { ...frameParts()[0]!, angleCuts: [] };
    expect(throughSlotPieces(b, { id: 's', end: 'max', through: true, insetFrom: 'min', inset: 0.3, short: KERF, depth: DEPTH })).toEqual([]);
  });
});
