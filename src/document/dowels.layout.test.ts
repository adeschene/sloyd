import { describe, expect, it } from 'vitest';
import type { Board, FlatDocument } from './types';
import { chamferCut, type V3 } from './angleCuts';
import { createDocument } from './document';
import { boxParts, frameParts, rail, sleeveParts, stile } from './splineFixtures';
import { flatDocument } from './tree';
import { slotFace } from './miterSlots';
import { fromWorld, toWorld } from './snapPoints';
import { IMPERIAL, type Units } from '../units/length';
import { dowelCorners, dowelLayout, type DowelCorner, type DowelFields, type DowelLayout } from './dowelledMiters';
import { DOWEL_COUNT, DOWEL_SIZE_POSITIVE, dowelTooMany, dowelTooThin } from './dowelText';

// Dowelled miters spec §7.2, §7.3 (Task 5): the layout and the Auto rules, the packed row (the user's ruling, "Shift dowels
// inward"). Every expected number is computed BY HAND in the comment beside it from the corner's geometry (inv 23), never by
// the code under test. Lengths in inches; s2 = √2.

const S2 = Math.SQRT2;
const MM = 1 / 25.4;
const METRIC: Units = { display: 'metric-mm', precision: 16 };
const AUTO: DowelFields = { count: null, diameter: null, depth: null };

const flatOf = (boards: Board[]): FlatDocument => flatDocument({ ...createDocument('Corner'), boards });
function cornerOf(boards: Board[], ids: string[]): { flat: FlatDocument; c: DowelCorner } {
  const flat = flatOf(boards);
  const cs = dowelCorners(flat, ids);
  if (typeof cs === 'string') throw new Error(cs);
  return { flat, c: cs[0]! };
}
const layoutOf = (boards: Board[], ids: string[], f: Partial<DowelFields> = {}, units: Units = IMPERIAL) => {
  const { flat, c } = cornerOf(boards, ids);
  return dowelLayout(flat, c, { ...AUTO, ...f }, units);
};
const ok = (x: DowelLayout | string): DowelLayout => {
  if (typeof x === 'string') throw new Error(x);
  return x;
};

/** A frame corner of `w`-wide, 3/4" stock: the left stile's top end against the top rail's left end (splineFixtures'). */
const frame = (w: number): Board[] => [stile('L', 'Left', 0, -1, { width: w }), rail('T', 'Top', true, { width: w })];
const FRAME_IDS = ['L', 'T'];
/** A box corner of `t`-thick case miters, `h` tall: Front's min end against Side left's max end. */
const box = (t: number, h = 4): Board[] => boxParts(t, h).filter((b) => b.id === 'f' || b.id === 'l');
const BOX_IDS = ['f', 'l'];

/**
 * The INDEPENDENT oracle for spec §7.2's skin rule (Review Focus 4): every crossing curve `E` (the circle of radius d/2 on the
 * miter face, the bit square to it) clears every stock face of BOTH parts, the entered end's (removed by the miter) aside, by
 * at least `skin`. `E`'s reach along a face's normal m is r·hypot(m·u, m·v), u and v the face's in-plane unit axes
 * (`slotFace`, not the layout's code).
 */
function eClearances(boards: Board[], ids: string[], l: DowelLayout): number[] {
  const { flat, c } = cornerOf(boards, ids);
  const A = flat.boards.find((b) => b.id === c.a)!;
  const B = flat.boards.find((b) => b.id === c.b)!;
  const fa = slotFace(A, c.endA)!;
  const fb = slotFace(B, c.endB)!;
  const out: number[] = [];
  for (const { u, v } of l.at) {
    const pa = [0, 1, 2].map((i) => fa.o[i]! + u * fa.u[i]! + v * fa.v[i]!) as V3;
    const w = toWorld(A, { length: pa[0], width: pa[1], thickness: pa[2] });
    const qb = fromWorld(B, w);
    for (const [b, p, f, end] of [[A, pa, fa, c.endA], [B, [qb.length, qb.width, qb.thickness], fb, c.endB]] as const) {
      const size = [b.length, b.width, b.thickness];
      for (let i = 0; i < 3; i += 1) {
        for (const side of [0, 1]) {
          if (i === 0 && side === (end === 'min' ? 0 : 1)) continue;
          const dist = side === 0 ? p[i]! : size[i]! - p[i]!;
          out.push(dist - (l.d / 2) * Math.hypot(f.u[i]!, f.v[i]!));
        }
      }
    }
  }
  return out;
}

describe('dowelLayout (spec §7.2, §7.3)', () => {
  it('a 2 1/2" × 3/4" frame, Auto: even, 2 dowels of 1/4" at L/4 and 3L/4 to the nearest 1/16", v mid-thickness, depth 9/16"', () => {
    // Fixture geometry (not the code under test): the stile's face starts at its long point (o on the end plane, length 12).
    const { flat, c } = cornerOf(frame(2.5), FRAME_IDS);
    const A = flat.boards.find((b) => b.id === c.a)!;
    expect(slotFace(A, c.endA)!.o[0]).toBeCloseTo(12, 12);
    // L = 2.5·s2 = 3.53553 (the face diagonal; both parts 2 1/2" wide, so the shared run is the whole face).
    expect(c.run[0]).toBe(0);
    expect(c.run[1]).toBeCloseTo(2.5 * S2, 12);
    // Count floor(3.536 / 2) = 1, clamped to 2. Diameter: 3/4 / 3 = 1/4, the largest size that fits.
    // u: L/4 = 0.88388 → 14.14/16 → 14/16 = 0.875; 3L/4 = 2.65165 → 42.43/16 → 42/16 = 2.625.
    // v: the bit has no thickness component, so depth is flat in v: the middle of the skin range [r + 1/8, 3/4 − r − 1/8] =
    //    [0.25, 0.5], 0.375 (on the grid).
    // Depth: the bit runs toward the stile's width-0 face (the outside edge) at 45°. Bottom disc at depth t of a dowel at u:
    //    its width is (u − t)/s2, its reach along width r/s2; skin 1/8 ⇒ t ≤ u − r − s2/8. First dowel: 0.875 − 0.125 −
    //    0.17678 = 0.57322 → ×16 = 9.17 → 9/16 (the second, 2.625, allows more; the rail's side is the mirror image).
    const l = ok(dowelLayout(flat, c, AUTO, IMPERIAL));
    expect(l.packed).toBe(false);
    expect(l.d).toBe(1 / 4);
    expect(l.at).toEqual([{ u: 14 / 16, v: 3 / 8 }, { u: 42 / 16, v: 3 / 8 }]);
    expect(l.depth).toBe(9 / 16);
  });

  it('a chamfer the bit runs toward bends the depth bound in v: each plane is its own linear function, and the row stays mid', () => {
    // The stile chamfered 1/8" × 1/8" at its front OUTSIDE edge (width 0, thickness 3/4), full length: kept w − t + 0.625 ≥
    // 0, m = (0, 1, −1)/s2, c = 0.625/s2. The bit n = (−1, −1, 0)/s2 runs toward it (m·n = −1/2). The disc's reach along m:
    // r·‖m − (m·n)n‖ = 0.125·√0.75 = 0.10825. A dowel at (u, v), width u/s2: t ≤ 2·((u/s2 − v + 0.625)/s2 − 0.10825 − 1/8).
    // First dowel, u = 14/16 (width 0.61872): the chamfer's bound 2·((1.24372 − v)/s2 − 0.23325) is 0.58528 at v = 0.5 (the
    // range's top) and equals the width face's flat 0.57322 only at v = 0.50852, outside [0.25, 0.5]. So over the range the
    // width face binds, flat in v: a tie, the middle 3/8, depth 9/16 as unchamfered. (Joining the minimum at v = 0 and v = 1,
    // where the chamfer gives −0.12, would slope it and push the row to 0.25.)
    const [L, T] = frame(2.5);
    const ch = { id: 'c', ...chamferCut({ face: 'thickness', from: 'max', along: 'width', alongFrom: 'min', legFace: 0.125, legAlong: 0.125 }, L!) };
    const l = ok(layoutOf([{ ...L!, angleCuts: [...L!.angleCuts, ch] }, T!], FRAME_IDS));
    expect(l.at).toEqual([{ u: 14 / 16, v: 3 / 8 }, { u: 42 / 16, v: 3 / 8 }]);
    expect(l.depth).toBe(9 / 16);
  });

  it('a 1 1/2" × 3/4" frame (the taperChecks frame): PACKED, pitch 1/2", the last E 1/8" from the short end, depth 1" (the cap)', () => {
    // L = 1.5·s2 = 2.12132. Even: 2 dowels at L/4 = 0.53033 → 8/16 and 3L/4 = 1.59099 → 25/16. The first's depth bound:
    //    0.5 − 0.125 − 0.17678 = 0.19822 → 3/16 < 1/4: too shallow, so the row packs (frame miter: depth grows along u).
    // Packed: pitch 2d = 1/2". Depth grows toward u = L (the short point, the inside corner). The last dowel's E keeps 1/8"
    //    from the stile's width-1.5 face: its centre's distance (L − u)/s2 less its reach r/s2 is ≥ 1/8 ⇒ u ≤ L − r − s2/8 =
    //    2.12132 − 0.125 − 0.17678 = 1.81954 → toward the long point → 29/16 = 1.8125; the first 1.8125 − 0.5 = 21/16.
    // Depth: the first's bound 1.3125 − 0.30178 = 1.01072 > 1: the 1" cap.
    const l = ok(layoutOf(frameParts(), FRAME_IDS));
    expect(l.packed).toBe(true);
    expect(l.at).toEqual([{ u: 21 / 16, v: 3 / 8 }, { u: 29 / 16, v: 3 / 8 }]);
    expect(l.at[1]!.u - l.at[0]!.u).toBe(1 / 2);
    expect(l.depth).toBe(1);
    // The last E's clearance from the short end's face: 1.5 − (1.8125 + 0.125)/s2 = 0.12998, in [1/8, 1/8 + (1/16)/s2).
    const gap = 1.5 - (l.at[1]!.u + l.d / 2) / S2;
    expect(gap).toBeGreaterThanOrEqual(1 / 8 - 1e-9);
    expect(gap).toBeLessThan(1 / 8 + 1 / 16 / S2);
    expect(Math.min(...eClearances(frameParts(), FRAME_IDS, l))).toBeGreaterThanOrEqual(1 / 8 - 1e-9);
  });

  it('a 3/4" box at 45°, 1/4": never packed; v on the skin range\'s edge, rounded inward; depth 7/16"', () => {
    // Front's face: u the width (0..4), v the diagonal across the thickness, V = 0.75·s2 = 1.06066; its long point at v = V
    // (fixture geometry: the face's far v corner lies on the end plane, length 0).
    const { flat, c } = cornerOf(box(0.75), BOX_IDS);
    const A = flat.boards.find((b) => b.id === c.a)!;
    const f = slotFace(A, c.endA)!;
    expect(f.o[0] + f.V * f.v[0]).toBeCloseTo(0, 12);
    // Count floor(4/2) = 2: u at 4/4 = 1 and 3. v is measured from the LONG POINT (x = V − v, the physical edge, fix round 1):
    // the bit runs toward the long point's (outside) face. E keeps 1/8 from both broad faces (reach r/s2): x ∈
    // [r + s2/8, V − r − s2/8] = [0.30178, 0.75888]. Depth bound x − r − s2/8 grows with x: best at x = 0.75888, rounded
    // INWARD (down) to 12/16 (nearest, 12/16, is the same here), so v = V − 3/4 = 0.31066. Depth 0.75 − 0.30178 = 0.44822 →
    // ×16 = 7.17 → 7/16.
    const l = ok(dowelLayout(flat, c, AUTO, IMPERIAL));
    expect(l.packed).toBe(false);
    expect(l.at.map((p) => p.u)).toEqual([1, 3]);
    for (const p of l.at) expect(f.V - p.v).toBeCloseTo(3 / 4, 12);
    expect(l.depth).toBe(7 / 16);
    expect(Math.min(...eClearances(box(0.75), BOX_IDS, l))).toBeGreaterThanOrEqual(1 / 8 - 1e-9);
  });

  it('a 19 mm metric box, Auto 6 mm: every E keeps 3 mm from each face (Review Focus 4)', () => {
    // r = 3, skin 3 mm, from the long point: x ∈ [3 + 3·s2, 19·s2 − 3 − 3·s2] = [7.2426, 19.6274] mm. Best at the far edge
    // (as the 3/4" box); rounded INWARD to 19 mm (nearest, 20 mm, leaves E (26.8701 − 20)/s2 − 3/s2 = 2.74 mm from the
    // inside face: under the skin). v = 19·s2 − 19 = 7.8701 mm. Depth 19 − 7.2426 = 11.757 → 11 mm.
    const l = ok(layoutOf(box(19 * MM), BOX_IDS, {}, METRIC));
    expect(l.d).toBeCloseTo(6 * MM, 15);
    expect(l.at.map((p) => p.v * 25.4)).toEqual([expect.closeTo(19 * S2 - 19, 9), expect.closeTo(19 * S2 - 19, 9)]);
    expect(l.depth * 25.4).toBeCloseTo(11, 9);
    expect(Math.min(...eClearances(box(19 * MM), BOX_IDS, l))).toBeGreaterThanOrEqual(3 * MM - 1e-9);
  });

  it('5/16" dowels on a 3/4" box keep 1/8" the same way', () => {
    // r = 5/32, from the long point: x ∈ [0.15625 + 0.17678, 1.06066 − 0.33303] = [0.33303, 0.72763]: inward (down) to
    // 11/16 (nearest, 12/16, is out). Depth 0.6875 − 0.33303 = 0.35447 → 5/16 = d: not below the diameter.
    const l = ok(layoutOf(box(0.75), BOX_IDS, { diameter: 5 / 16 }));
    expect(l.at.map((p) => 0.75 * S2 - p.v)).toEqual([expect.closeTo(11 / 16, 12), expect.closeTo(11 / 16, 12)]);
    expect(l.depth).toBe(5 / 16);
    expect(Math.min(...eClearances(box(0.75), BOX_IDS, l))).toBeGreaterThanOrEqual(1 / 8 - 1e-9);
  });

  it('an Auto depth below the diameter refuses (dowelTooThin); packing does not rescue a frame that is still too thin', () => {
    // Box, 1/2": from the long point x ∈ [0.25 + 0.17678, 1.06066 − 0.42678] = [0.42678, 0.63388] → 10/16; depth 0.625 −
    // 0.42678 = 0.19822 < 1/2.
    expect(layoutOf(box(0.75), BOX_IDS, { diameter: 1 / 2 })).toBe(dowelTooThin('Front', 'Side left', '1/2"'));
    // 1/2" box stock, Auto: 1/2 / 3 < 1/4, so the smallest, 1/4". x ∈ [0.30178, 0.70711 − 0.30178 = 0.40533] → 6/16; depth
    // 0.375 − 0.30178 = 0.07322 < 1/4.
    expect(layoutOf(box(0.5), BOX_IDS)).toBe(dowelTooThin('Front', 'Side left', '1/4"'));
    // A 0.55"-wide frame, 1/8" typed: L = 0.55·s2 = 0.77782. Even: L/4 = 0.19445 → 3/16, 3L/4 = 0.58336 → 9/16; edges
    // 0.125 and 0.15282 from the ends: it fits. The first's bound 0.1875 − 0.0625 − 0.17678 < 0, so it packs: pitch 1/4, the
    // last at L − 0.0625 − 0.17678 = 0.53854 → 8/16, the first 4/16, its bound 0.25 − 0.23928 = 0.01072 → 0 < 1/8.
    expect(layoutOf(frame(0.55), FRAME_IDS, { diameter: 1 / 8 })).toBe(dowelTooThin('Left', 'Top', '1/8"'));
  });

  it('a TYPED depth below the diameter is accepted (C11: judged by the decider only), and does not move the row', () => {
    const l = ok(layoutOf(box(0.75), BOX_IDS, { depth: 3 / 16 }));
    expect(l.depth).toBe(3 / 16);
    expect(l.at.map((p) => p.u)).toEqual([1, 3]);
    for (const p of l.at) expect(0.75 * S2 - p.v).toBeCloseTo(3 / 4, 12);
    // A case miter never packs, even when its Auto depth is too shallow: the 1/2" dowels above, depth typed.
    const thin = ok(layoutOf(box(0.75), BOX_IDS, { diameter: 1 / 2, depth: 1 / 4 }));
    expect(thin.packed).toBe(false);
    expect(thin.at.map((p) => p.u)).toEqual([1, 3]);
  });

  it('a typed Count outside 2..8 refuses (DOWEL_COUNT); a size not more than zero refuses (DOWEL_SIZE_POSITIVE)', () => {
    for (const count of [1, 9, 2.5, 0, Number.NaN]) expect(layoutOf(frame(2.5), FRAME_IDS, { count })).toBe(DOWEL_COUNT);
    for (const count of [2, 8]) expect(layoutOf(box(0.75, 16), BOX_IDS, { count })).not.toBe(DOWEL_COUNT);
    for (const x of [0, -1 / 4, Number.NaN, Infinity]) {
      expect(layoutOf(frame(2.5), FRAME_IDS, { diameter: x })).toBe(DOWEL_SIZE_POSITIVE);
      expect(layoutOf(frame(2.5), FRAME_IDS, { depth: x })).toBe(DOWEL_SIZE_POSITIVE);
    }
  });

  it('a count whose dowels come closer than one diameter refuses (dowelTooMany); one that fits keeps even spacing, then packs', () => {
    // 2 1/2" frame, L = 3.53553, 1/4". N = 5: centres L(2i+1)/10, the last 3.18198 → 50.9/16 → 51/16 = 3.1875; its edge to
    // the run's end 3.53553 − 3.1875 − 0.125 = 0.22303 < 1/4.
    expect(layoutOf(frame(2.5), FRAME_IDS, { count: 5 })).toBe(dowelTooMany('Left', 'Top'));
    // The 1 1/2" frame, N = 8: L/16 = 0.13258 → 2/16; its edge 0.125 − 0.125 = 0 from the run's start.
    expect(layoutOf(frameParts(), FRAME_IDS, { count: 8 })).toBe(dowelTooMany('Left', 'Top'));
    // N = 4: centres 0.44194, 1.32583, 2.20971, 3.09359 → 7, 21, 35, 49 (/16); edges 0.3125 and 0.34803 from the ends, gaps
    // 0.625: it fits. The first's depth bound 0.4375 − 0.30178 = 0.13572 < 1/4, so it packs: the last at L − 0.30178 =
    // 3.23375 → 51/16, pitch 1/2: 27, 35, 43, 51 (/16); the first's bound 1.6875 − 0.30178 = 1.38572: the 1" cap.
    const l = ok(layoutOf(frame(2.5), FRAME_IDS, { count: 4 }));
    expect(l.packed).toBe(true);
    expect(l.at.map((p) => p.u * 16)).toEqual([27, 35, 43, 51]);
    expect(l.depth).toBe(1);
  });

  it('Auto diameter reads the THINNER part; Auto count floor(L / 2"), clamped to 2..6', () => {
    // A 1.2"-thick stile against a 3/4" rail: 1.2/3 = 0.4 would take 3/8", 3/4 / 3 takes 1/4".
    const mixed = [stile('L', 'Left', 0, -1, { width: 2.5, thickness: 1.2 }), rail('T', 'Top', true, { width: 2.5 })];
    // v: the SHARED skin range, the rail's [0.25, 0.5] inside the stile's [0.25, 0.95]: its middle, 3/8 (not 0.6).
    expect(ok(layoutOf(mixed, FRAME_IDS)).d).toBe(1 / 4);
    expect(ok(layoutOf(mixed, FRAME_IDS)).at.map((p) => p.v)).toEqual([3 / 8, 3 / 8]);
    // 1 1/4" box stock: 1.25/3 = 0.41667: 3/8".
    expect(ok(layoutOf(box(1.25), BOX_IDS)).d).toBe(3 / 8);
    // Count: a 6" box, floor(6/2) = 3; a 16" one, floor(8) → 6; the 2 1/2" frame, floor(1.77) → 2.
    expect(ok(layoutOf(box(0.75, 6), BOX_IDS)).at.map((p) => p.u)).toEqual([1, 3, 5]);
    expect(ok(layoutOf(box(0.75, 16), BOX_IDS)).at).toHaveLength(6);
    // Metric: a 150 mm box, floor(150 / 50) = 3; 149 mm, 2.
    expect(ok(layoutOf(box(19 * MM, 150 * MM), BOX_IDS, {}, METRIC)).at).toHaveLength(3);
    expect(ok(layoutOf(box(19 * MM, 149 * MM), BOX_IDS, {}, METRIC)).at).toHaveLength(2);
  });

  describe('positions are measured from the PHYSICAL first end, so equal corners write equal rows (fix round 1)', () => {
    /** The dowels' distances from the end of `run` at a's long point (fixture geometry: the face end that lies on the end
     *  plane), ascending. */
    function fromLongPoint(boards: Board[], ids: string[]): { x: number[]; l: DowelLayout } {
      const { flat, c } = cornerOf(boards, ids);
      const A = flat.boards.find((b) => b.id === c.a)!;
      const f = slotFace(A, c.endA)!;
      const plane = c.endA === 'min' ? 0 : A.length;
      const atStart = Math.abs(f.o[0] + c.run[0] * f.u[0] - plane) < 1e-9;
      const atEnd = Math.abs(f.o[0] + c.run[1] * f.u[0] - plane) < 1e-9;
      expect(atStart !== atEnd).toBe(true);
      const l = ok(dowelLayout(flat, c, AUTO, IMPERIAL));
      return { x: l.at.map((p) => (atStart ? p.u - c.run[0] : c.run[1] - p.u)).sort((p, q) => p - q), l };
    }
    const rightFrame = (w: number): Board[] => [stile('R', 'Right', 12 - w, 1, { width: w }), rail('T', 'Top', true, { width: w })];

    it('the right stile\'s corner (u from the SHORT point) matches the left\'s: 2 1/2" even, 1 1/2" packed', () => {
      // 2 1/2": as the left corner, 14/16 and 42/16 from the long point, depth 9/16. (In the right stile's own u, which runs
      // from its short point, rounding there would give L − 42/16 = 0.91053 and L − 14/16 = 2.66053.)
      const right = fromLongPoint(rightFrame(2.5), ['R', 'T']);
      expect(right.l.packed).toBe(false);
      expect(right.x).toEqual([14 / 16, 42 / 16]);
      expect(right.l.depth).toBe(9 / 16);
      expect(fromLongPoint(frame(2.5), FRAME_IDS).x).toEqual([14 / 16, 42 / 16]);
      // 1 1/2": packed as the left corner, 21/16 and 29/16 from the long point, the 1" cap. (Rounded in the right stile's u,
      // the even row 8/16 from its start is 1.62132 from the long point and the 25/16 one 0.55882: depth 0.25704 → 4/16, NOT
      // below 1/4, so it would stay even at 1/4".)
      const packed = fromLongPoint(rightFrame(1.5), ['R', 'T']);
      expect(packed.l.packed).toBe(true);
      expect(packed.x).toEqual([21 / 16, 29 / 16]);
      expect(packed.l.depth).toBe(1);
      const all = fromLongPoint(frameParts(), ['R', 'T']);
      expect(all.x).toEqual([21 / 16, 29 / 16]);
      expect(all.l.depth).toBe(1);
    });

    it('a case corner whose u runs DOWN its world axis plans as one whose u runs up: each dowel inset from its NEARER end (D8)', () => {
      // The sleeve (4.1 deep, so L/4 is off the grid): the top and the left side's u run opposite ways along world Z. A case run
      // has no long point, so each centre's distance from its NEARER end is rounded (code review D8, narrowed; it used to round
      // from the lower WORLD end, 1 and 49/16, which a placement turned over planned differently): L/4 = 1.025 → 1 from the
      // bottom, 4.1 − 3L/4 = 1.025 → 1 from the top, so 3.1 from the bottom.
      const deep = sleeveParts().map((b) => ({ ...b, width: 4.1 }));
      const centres = (order: Board[], a: string) => {
        const { flat, c } = cornerOf(order, ['t', 'l']);
        expect(c.a).toBe(a);
        const A = flat.boards.find((b) => b.id === c.a)!;
        const f = slotFace(A, c.endA)!;
        const l = ok(dowelLayout(flat, c, AUTO, IMPERIAL));
        return l.at.map(({ u, v }) => toWorld(A, { length: f.o[0] + u * f.u[0] + v * f.v[0], width: f.o[1] + u * f.u[1] + v * f.v[1], thickness: f.o[2] + u * f.u[2] + v * f.v[2] }))
          .sort((p, q) => p[2] - q[2]);
      };
      const up = centres(deep, 't');
      const down = centres([...deep.filter((b) => b.id === 'l'), ...deep.filter((b) => b.id !== 'l')], 'l');
      expect(up.map((p) => p[2])).toEqual([expect.closeTo(1, 12), expect.closeTo(3.1, 12)]);
      down.forEach((p, i) => p.forEach((x, k) => expect(x).toBeCloseTo(up[i]![k]!, 9)));
    });

    it('a box\'s Back corner (long point at v = 0) rounds v from the long point as the Front\'s (long point at v = V)', () => {
      // Both 3/4 from the long point (the 3/4" box test's x). Back's o IS at its long point; Front's is at its short point,
      // where rounding from o would give 5/16 (V − 5/16 = 0.74816 from the long point), so Front's and Back's rows would differ.
      const parts = boxParts(0.75);
      for (const [ids, longAtV] of [[['f', 'l'], true], [['k', 'l'], false]] as const) {
        const { flat, c } = cornerOf(parts, [...ids]);
        const A = flat.boards.find((b) => b.id === c.a)!;
        const f = slotFace(A, c.endA)!;
        const plane = c.endA === 'min' ? 0 : A.length;
        expect(Math.abs(f.o[0] + f.V * f.v[0] - plane) < 1e-9).toBe(longAtV);
        const l = ok(dowelLayout(flat, c, AUTO, IMPERIAL));
        for (const p of l.at) expect(longAtV ? f.V - p.v : p.v).toBeCloseTo(3 / 4, 12);
        expect(l.depth).toBe(7 / 16);
      }
    });
  });
});
