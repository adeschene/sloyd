import { describe, expect, it } from 'vitest';
import { createBoard, cutHoleRims, holeVoid, partGeometry } from './document';
import type { VoidPiece } from './holeFaults';
import { camFloorRun, camGroove, camLoop, mateHole, defaultCounterboredScrew, defaultCountersunkScrew, holePieces, holeRing, mm, type Hole } from './holes';
import { camPart, hafele } from './camBoltFixtures';
import type { AngleCut, Board, HoleRow } from './types';
import type { V3 } from './angleCuts';

/*
 * fu 830: a hole's void as convex pieces, from the SAME ring helpers the rims (and the real bore walls) use, so the X-ray
 * ghost cannot drift from what is drawn.
 */
const ROW: HoleRow = {
  id: 'r', face: 'thickness', from: 'max', diameter: 0.5, depth: 0.5, along: 'length', alongFrom: 'min',
  station: 4, count: 1, pitch: 0, acrossFrom: 'min', inset: 2,
};
const withRows = (rows: HoleRow[], over: Partial<Board> = {}): Board =>
  ({ ...createBoard({ id: 'p', length: 12, width: 4, thickness: 1.75 }), ...over, holes: rows });
const T12 = Math.tan((12 * Math.PI) / 180);
const MITER: AngleCut = { id: 'm', kind: 'miter', face: 'length', from: 'max', along: 'width', alongFrom: 'min', points: [[0, 0], [3, 3 * T12]] };
const entering = (): Board => ({
  ...createBoard({ id: 'e', length: 20, width: 3, thickness: 0.75, posture: 'on-edge', angleCuts: [MITER] }),
  holes: [{ id: 'h', face: 'length', from: 'max', diameter: 0.375, depth: 1.5, along: 'width', alongFrom: 'min', station: 1.5, count: 1, pitch: 0, acrossFrom: 'min', inset: 0.375 }],
});
const headed = (head: 'counterbore' | 'countersink'): Board => {
  const b = withRows([]);
  // fu 1085: the preset's `plug` (fu 573) would draw it plugged; these tests pin the OPEN counterbore.
  const { plug: _p, ...r } = head === 'counterbore' ? defaultCounterboredScrew(b, false) : defaultCountersunkScrew(b, false);
  return withRows([{ ...r, id: 'r', depth: 1.25 }]);
};
/** Fu 572: a through headed row with a far-side counterbore 3/4" across, 1/2" deep. */
const exitRow = (head: 'counterbore' | 'countersink'): Board => {
  const b = withRows([]);
  // fu 1085: the preset's `plug` (fu 573) would draw it plugged; these tests pin the OPEN counterbore.
  const { plug: _p, ...r } = head === 'counterbore' ? defaultCounterboredScrew(b, false) : defaultCountersunkScrew(b, false);
  return withRows([{ ...r, id: 'r', depth: 'through', exitHead: 'counterbore', exitHeadDiameter: 0.75, exitHeadDepth: 0.5 }]);
};

const CASES: [string, () => Board][] = [
  ['blind square', () => withRows([ROW])],
  ['through', () => withRows([{ ...ROW, depth: 'through' }])],
  ['tilted blind', () => withRows([{ ...ROW, tiltAlong: 0.2 }])],
  ['counterbore', () => headed('counterbore')],
  ['countersink', () => headed('countersink')],
  ['counterbore with a far-side counterbore (fu 572)', () => exitRow('counterbore')],
  ['countersink with a far-side counterbore (fu 572)', () => exitRow('countersink')],
  ['entering', entering],
  ['cam pair', () => camPart()],
  ['touching cam pair', () => hafele(mm(19))],
];

/** The rim segments as closed loops: consecutive segments, each loop ending where it started. */
function loops(segs: [V3, V3][]): V3[][] {
  const out: V3[][] = [];
  let cur: V3[] = [];
  for (const [a, b] of segs) {
    cur.push(a);
    if (b === cur[0] || (b[0] === cur[0]![0] && b[1] === cur[0]![1] && b[2] === cur[0]![2])) { out.push(cur); cur = []; }
  }
  expect(cur).toEqual([]);
  return out;
}
const ringsOf = (b: Board, h: Hole): (readonly V3[])[] => holeVoid(b, h).flatMap((p) => [
  p.walls[0], p.walls[1], ...p.caps.flatMap((c) => ('polygon' in c && c.polygon ? [c.polygon] : c.inner ? [c.outer!, c.inner] : [c.outer!])),
]);

describe('holeVoid (fu 830)', () => {
  it.each(CASES)('every rim loop of a hole is a ring of its void: %s', (_, make) => {
    const b = make();
    const holes = partGeometry(b).holes;
    expect(holes.length).toBeGreaterThan(0);
    for (const h of holes) {
      const rings = ringsOf(b, h);
      for (const loop of loops(cutHoleRims(b, h))) {
        expect(rings.some((r) => r.length === loop.length && r.every((p, i) => p[0] === loop[i]![0] && p[1] === loop[i]![1] && p[2] === loop[i]![2]))).toBe(true);
      }
    }
  });

  it("the void's rings are the helpers' own arrays", () => {
    const b = withRows([ROW]);
    const h = partGeometry(b).holes[0]!;
    const [piece] = holeVoid(b, h);
    expect(piece!.walls[0]).toBe(holeRing(h, 0));
    expect(piece!.walls[1]).toBe(holeRing(h, h.depth));
  });

  it("a counterbore's step is an annulus", () => {
    const b = headed('counterbore');
    const h = partGeometry(b).holes[0]!;
    const [, bore] = holePieces(h) as [Hole, Hole];
    const pieces = holeVoid(b, h);
    expect(pieces.length).toBe(2);
    const annuli = pieces[0]!.caps.filter((c) => c.inner);
    expect(annuli.length).toBe(1);
    expect(annuli[0]!.inner).toBe(holeRing(bore, 0));
    // no disc across the bore at the step: no cap's outer ring is the bore's mouth ring
    expect(pieces.flatMap((p) => p.caps).some((c) => c.outer === holeRing(bore, 0))).toBe(false);
    // the bore piece is open at its mouth: one cap, the far one
    expect(pieces[1]!.caps.length).toBe(1);
  });

  it("a cam bolt's far end is open", () => {
    const b = camPart();
    const bolts = partGeometry(b).holes.filter((h) => h.mate?.role === 'cam');
    expect(bolts.length).toBe(2);
    for (const h of bolts) {
      const pieces = holeVoid(b, h);
      expect(pieces.length).toBe(1);
      expect(pieces[0]!.caps.length).toBe(1);
      expect(pieces[0]!.caps[0]!.outer).toBe(pieces[0]!.walls[0]);
    }
  });

  it('a countersink draws no cap where the cone meets the bore', () => {
    const b = headed('countersink');
    const h = partGeometry(b).holes[0]!;
    expect(holeVoid(b, h).flatMap((p) => p.caps).length).toBe(2);
  });
});

/*
 * fu 599 (spec §5.5): a bolt touching or dipping into its cam's floor. The pieces stay convex, closed but where they open
 * into another void; no region is covered twice. "Inside a piece" is inside the convex HULL of its vertices (each piece is
 * convex), decided by brute-force supporting planes: a bound from outside the code under test.
 */
const pairOf = (b: Board) => {
  const holes = partGeometry(b).holes;
  const bolt = holes.find((h) => h.mate?.role === 'cam')!;
  const cam = holes.find((h) => h.mate?.role === 'bolt' && h.index === bolt.index)!;
  return { cam, bolt };
};
const piecePoints = (p: VoidPiece): V3[] => [...p.walls[0], ...p.walls[1], ...p.caps.flatMap((c) => ('polygon' in c && c.polygon ? c.polygon : [...c.outer!, ...(c.inner ?? [])]))];
/** Whether `x` lies inside the convex hull of `pts` (closed, tolerance `tol`): every plane through three of them that has
 *  all of them on one side has `x` on that side too. */
function inHull(pts: readonly V3[], x: V3, tol = 1e-9): boolean {
  const ps = pts.filter((p, i) => pts.findIndex((q) => q[0] === p[0] && q[1] === p[1] && q[2] === p[2]) === i);
  const sub = (p: V3, q: V3): V3 => [p[0] - q[0], p[1] - q[1], p[2] - q[2]];
  const dot = (p: V3, q: V3) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
  for (let i = 0; i < ps.length; i += 1) {
    for (let j = i + 1; j < ps.length; j += 1) {
      const u = sub(ps[j]!, ps[i]!);
      for (let k = j + 1; k < ps.length; k += 1) {
        const v = sub(ps[k]!, ps[i]!);
        const n: V3 = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
        const l = Math.hypot(...n);
        if (l < 1e-12) continue;
        const d = dot(n, ps[i]!) / l;
        let lo = 0; let hi = 0;
        for (const p of ps) { const s = dot(n, p) / l - d; if (s < lo) lo = s; if (s > hi) hi = s; }
        if (lo < -tol && hi > tol) continue;                  // not a supporting plane
        const s = dot(n, x) / l - d;
        if (hi <= tol ? s > tol : s < -tol) return false;
      }
    }
  }
  return true;
}
/** The pair's frame: `a` the cam's axis, `b` the bolt's, `c` the third. */
const frameOfPair = (cam: Hole, bolt: Hole) => {
  const a = ['length', 'width', 'thickness'].indexOf(cam.axis);
  const b = ['length', 'width', 'thickness'].indexOf(bolt.axis);
  return { a, b, c: 3 - a - b };
};
/** The groove's centre (c at the bolt's axis; a midway between the floor and the bolt's lowest point; b midway between the
 *  cam's wall there and the bolt's bottom), and a point in the cam above the floor on the bolt's axis, midway between the
 *  cam's wall and the bolt's bottom (inside both bores' cylinders, so a bolt piece run on into the cam would hold it too). */
function probes(cam: Hole, bolt: Hole): { groove: V3; inCam: V3 } {
  const { a, b, c } = frameOfPair(cam, bolt);
  const floor = cam.centre[a]! + cam.dir * cam.depth;
  const lowest = bolt.centre[a]! + cam.dir * bolt.radius;
  const wallB = cam.centre[b]! - bolt.dir * cam.radius;              // the cam's true wall at the bolt's axis
  const bottomB = bolt.centre[b]! + bolt.dir * bolt.depth;
  const groove: V3 = [0, 0, 0];
  groove[a] = (floor + lowest) / 2; groove[b] = (wallB + bottomB) / 2; groove[c] = bolt.centre[c]!;
  const inCam: V3 = [0, 0, 0];
  inCam[a] = bolt.centre[a]!; inCam[b] = (wallB + bottomB) / 2; inCam[c] = bolt.centre[c]!;
  return { groove, inCam };
}
const DIPS: [string, () => Board][] = [['Häfele 13.5 mm on 3/4"', () => hafele(0.75)], ['deep (10.5 mm)', () => hafele(0.75, mm(10.5))]];

describe('holeVoid of a cam pair touching or dipping into the floor (fu 599)', () => {
  it.each(DIPS)("a dipping pair's voids cover the groove, each point once: %s", (_, make) => {
    const b = make();
    const { cam, bolt } = pairOf(b);
    expect(camGroove(bolt)!.case).toBe('dipping');
    const pieces = [...holeVoid(b, cam), ...holeVoid(b, bolt)];
    const { groove, inCam } = probes(cam, bolt);
    expect(pieces.filter((p) => inHull(piecePoints(p), groove)).length).toBe(1);
    expect(pieces.filter((p) => inHull(piecePoints(p), inCam)).length).toBe(1);
  });

  it.each(DIPS)("the cam's floor cap is notched: P₁ Q₁ Q₂ P₂ in order: %s", (_, make) => {
    const b = make();
    const { cam } = pairOf(b);
    const g = camGroove(cam)!;
    const caps = holeVoid(b, cam).flatMap((p) => p.caps).filter((c) => 'polygon' in c && c.polygon);
    expect(caps.length).toBe(1);
    const poly = (caps[0] as { polygon: readonly V3[] }).polygon;
    const want = [g.P[0], g.Q![0], g.Q![1], g.P[1]];
    const i = poly.indexOf(want[0]!);
    expect(i).toBeGreaterThanOrEqual(0);
    const m = poly.length;
    const fwd = want.every((p, k) => poly[(i + k) % m] === p);
    const back = want.every((p, k) => poly[(i - k + m) % m] === p);
    expect(fwd || back).toBe(true);
    // the rest is the rims' run, the window's far-ring vertices left out
    expect(poly.length).toBe(camFloorRun(cam, g).length + 2);
  });

  it.each(DIPS)('a dipping bolt: an above-floor piece to the loop and the groove under the floor, both open on the floor: %s', (_, make) => {
    const b = make();
    const { bolt } = pairOf(b);
    const g = camGroove(bolt)!;
    const [above, under] = holeVoid(b, bolt) as [VoidPiece, VoidPiece];
    expect(holeVoid(b, bolt).length).toBe(2);
    expect(above.open).toBe(true);
    expect(under.open).toBe(true);
    // the above piece runs from the split mouth to the groove's own open loop (its very arrays' points)
    expect(above.walls[1]).toEqual(g.loop);
    above.walls[1].forEach((p, i) => expect(p).toBe(g.loop[i]));
    expect(above.walls[0][0]).toBe(g.M![0]);
    expect(above.walls[0][above.walls[0].length - 1]).toBe(g.M![1]);
    // the groove: below generators, mouth (from M₁ to M₂) to bottom (from Q₁ to Q₂)
    const top = holeRing(bolt, 0); const bottom = holeRing(bolt, bolt.depth);
    expect(under.walls[0]).toEqual([g.M![0], ...g.below.map((k) => top[k]!), g.M![1]]);
    expect(under.walls[1]).toEqual([g.Q![0], ...g.below.map((k) => bottom[k]!), g.Q![1]]);
    expect(under.walls[1][0]).toBe(g.Q![0]);
    // the groove's bottom is capped; its mouth is capped; the above piece's mouth is capped; the far end opens into the cam
    expect(under.caps.map((c) => c.outer)).toEqual([under.walls[0], under.walls[1]]);
    expect(above.caps.map((c) => c.outer)).toEqual([above.walls[0]]);
  });

  it.each(DIPS)('every rim of a dipping pair is an edge of its void (but the bolt mouth chords split at M): %s', (_, make) => {
    const b = make();
    const { cam, bolt } = pairOf(b);
    const g = camGroove(bolt)!;
    const key = (p: V3, q: V3) => [p, q].map((x) => x.join(',')).sort().join('|');
    for (const h of [cam, bolt]) {
      const edges = new Set<string>();
      for (const r of ringsOf(b, h)) r.forEach((p, i) => edges.add(key(p, r[(i + 1) % r.length]!)));
      for (const p of holeVoid(b, h)) for (let i = 0; i < p.walls[0].length; i += 1) edges.add(key(p.walls[0][i]!, p.walls[1][i]!));
      const missing = cutHoleRims(b, h).filter(([p, q]) => !edges.has(key(p, q)));
      if (h === cam) { expect(missing).toEqual([]); continue; }
      // the two mouth chords the floor crosses: each is split at its M (both halves are void edges); and the two slot lines
      // P→Q: each lies on the groove piece's floor-plane edge M→Q (P between them, collinear), which is a void edge
      expect(missing.length).toBe(4);
      const chords = missing.filter(([p, q]) => !g.P.includes(p) && !g.P.includes(q) && g.M!.some((m) => edges.has(key(p, m)) && edges.has(key(m, q))));
      expect(chords.length).toBe(2);
      for (const i of [0, 1]) {
        const [M, P, Q] = [g.M![i]!, g.P[i]!, g.Q![i]!];
        expect(missing.some(([p, q]) => (p === P && q === Q) || (p === Q && q === P))).toBe(true);
        expect(edges.has(key(M, Q))).toBe(true);
        const f = (P[1] - M[1]) / (Q[1] - M[1]) || (P[0] - M[0]) / (Q[0] - M[0]);
        expect(f).toBeGreaterThan(0); expect(f).toBeLessThan(1);
        for (const x of [0, 1, 2]) expect(Math.abs(M[x]! + f * (Q[x]! - M[x]!) - P[x]!)).toBeLessThan(1e-12);
      }
    }
  });

  it('a touching pair: the bolt runs to the groove\'s closed loop, the cam\'s floor takes P', () => {
    const b = hafele(mm(19));
    const { cam, bolt } = pairOf(b);
    const g = camGroove(bolt)!;
    expect(g.case).toBe('touching');
    const [bp] = holeVoid(b, bolt) as [VoidPiece];
    expect(holeVoid(b, bolt).length).toBe(1);
    expect(bp.walls[0]).toBe(holeRing(bolt, 0));
    expect(bp.walls[1]).toBe(g.loop);
    expect(bp.open).toBeUndefined();
    const [cp] = holeVoid(b, cam) as [VoidPiece];
    expect(cp.walls).toEqual([holeRing(cam, 0), holeRing(cam, cam.depth)]);
    expect(cp.caps[1]!.outer).toEqual(camFloorRun(cam, g));
  });

  it('a touching pair with P strictly between two far-ring vertices (a cam centred off the bolt in c): the floor cap takes P', () => {
    const b = hafele(mm(19));
    const { bolt: b0 } = pairOf(b);
    const { c } = frameOfPair(mateHole(b0), b0);
    const centre = [...b0.mate!.centre] as V3;
    centre[c] = centre[c] + 0.01;
    const bolt: Hole = { ...b0, mate: { ...b0.mate!, centre } };
    const cam = mateHole(bolt);
    const g = camGroove(cam)!;
    expect(g.case).toBe('touching');
    const far = holeRing(cam, cam.depth);
    const [cp] = holeVoid(b, cam) as [VoidPiece];
    const cap = cp.caps[1]!.outer!;
    expect(cap.length).toBe(far.length + 1);
    // (a mate hole is not frozen, so camGroove is recomputed per call: compare numbers)
    expect(cap.filter((p) => p[0] === g.P[0][0] && p[1] === g.P[0][1] && p[2] === g.P[0][2]).length).toBe(1);
    for (const v of far) expect(cap.filter((p) => p[0] === v[0] && p[1] === v[1] && p[2] === v[2]).length).toBe(1);
    // the cap is the cam's own far rim, closed: its loop is a ring of the void
    expect(cap).toEqual(camFloorRun(cam, g));
    expect(holeVoid(b, bolt)[0]!.walls[1]).toEqual(g.loop);
  });

  it('a clear pair is as before: the bolt to camLoop, the cam a closed cylinder', () => {
    const b = hafele(0.75, mm(14.5));
    const { cam, bolt } = pairOf(b);
    expect(camGroove(bolt)).toBeNull();
    const bv = holeVoid(b, bolt);
    expect(bv).toStrictEqual([{ walls: [holeRing(bolt, 0), camLoop(bolt)], caps: [{ outer: holeRing(bolt, 0) }] }]);
    expect(bv[0]!.walls[0]).toBe(holeRing(bolt, 0));
    expect(bv[0]!.walls[1]).toBe(camLoop(bolt));
    const cv = holeVoid(b, cam);
    expect(cv).toStrictEqual([{ walls: [holeRing(cam, 0), holeRing(cam, cam.depth)], caps: [{ outer: holeRing(cam, 0) }, { outer: holeRing(cam, cam.depth) }] }]);
    expect(cv[0]!.walls[1]).toBe(holeRing(cam, cam.depth));
  });
});
