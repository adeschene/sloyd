// fu 599 (cam floor window), Task 3: camGroove, the ONE home of a touching or dipping cam pair's exact points.
import { describe, expect, it } from 'vitest';
import { FLOOR_SNAP, HOLE_SEGMENTS, camFloorCase, camGroove, camLoop, holeRims, holeRing, mateHole, mm } from './holes';
import type { CamGroove, Hole } from './holes';
import { partGeometry } from './bodies';
import { DIMENSION_ORDER } from './geometry';
import { CAM, camPart, hafele } from './camBoltFixtures';
import type { Board } from './types';
import clearRimsSnapshot from './camClearRims.snapshot.json';

const holes = (b: Board): readonly Hole[] => partGeometry(b).holes;
/** The first pair's bolt and cam (index 0), both from partGeometry (frozen, with `mate`). */
function pairOf(b: Board): { bolt: Hole; cam: Hole } {
  const hs = holes(b);
  const bolt = hs.find((h) => h.row === 'bolt' && h.index === 0)!;
  const cam = hs.find((h) => h.row === 'cam' && h.index === 0)!;
  expect(bolt.mate?.role).toBe('cam');
  expect(cam.mate?.role).toBe('bolt');
  return { bolt, cam };
}
const axes = (bolt: Hole) => {
  const a = DIMENSION_ORDER.indexOf(bolt.mate!.axis);
  const b = DIMENSION_ORDER.indexOf(bolt.axis);
  return { a, b, c: 3 - a - b };
};
const floorOf = (cam: Pick<Hole, 'axis' | 'dir' | 'centre' | 'depth'>) => {
  const a = DIMENSION_ORDER.indexOf(cam.axis);
  return cam.centre[a]! + cam.dir * cam.depth;
};
/** Height of a point past the cam's mouth, along the cam's axis. */
const heightOf = (cam: Pick<Hole, 'axis' | 'dir' | 'centre'>, p: readonly number[]) => {
  const a = DIMENSION_ORDER.indexOf(cam.axis);
  return cam.dir * (p[a]! - cam.centre[a]!);
};
const same = (p: readonly number[], q: readonly number[]) => p.every((v, i) => Object.is(v, q[i]));
/** P lies on the BOLT's side of the cam (its `b` from the cam's centre opposite the bolt's dir) and within r of its loop
 *  neighbour(s): a sign flip of P's `b` lands it ~2R away on the far side. */
function onBoltSide(bolt: Hole, P: readonly number[], neighbours: readonly (readonly number[])[]) {
  const { b } = axes(bolt);
  const cam = bolt.mate!;
  expect(Math.sign(P[b]! - cam.centre[b]!)).toBe(-bolt.dir);
  for (const q of neighbours) expect(Math.hypot(P[0]! - q[0]!, P[1]! - q[1]!, P[2]! - q[2]!)).toBeLessThan(bolt.radius);
}

describe('camGroove (fu 599)', () => {
  it('null for a clear pair and for an unpaired hole', () => {
    const { bolt, cam } = pairOf(camPart());
    expect(camFloorCase(bolt.mate!, bolt)).toBe('clear');
    expect(camGroove(bolt)).toBeNull();
    expect(camGroove(cam)).toBeNull();
    const lone = holes(camPart({ holes: [{ ...CAM }] }));
    expect(lone.length).toBeGreaterThan(0);
    for (const h of lone) expect(camGroove(h)).toBeNull();
  });

  it('Häfele 3/4": dipping, one generator below, P on the cam cylinder at the floor, Q on the bolt\'s bottom plane', () => {
    const { bolt, cam } = pairOf(hafele(0.75));
    const g = camGroove(bolt)!;
    expect(g.case).toBe('dipping');
    expect(g.below).toHaveLength(1);
    const { a, b, c } = axes(bolt);
    const floor = floorOf(cam);
    const bottom = bolt.centre[b]! + bolt.dir * bolt.depth;
    expect(g.Q).not.toBeNull();
    expect(g.M).not.toBeNull();
    for (let i = 0; i < 2; i += 1) {
      const P = g.P[i]!; const Q = g.Q![i]!; const M = g.M![i]!;
      expect(Math.abs(Math.hypot(P[b]! - cam.centre[b]!, P[c]! - cam.centre[c]!) - cam.radius)).toBeLessThan(1e-12);
      expect(Object.is(P[a], floor)).toBe(true);
      expect(Object.is(Q[b], bottom)).toBe(true);
      expect(Object.is(Q[a], floor)).toBe(true);
      expect(Object.is(M[a], floor)).toBe(true);
      expect(Object.is(M[b], bolt.centre[b])).toBe(true);
      expect(Object.is(P[c], Q[c])).toBe(true);
      expect(Object.is(P[c], M[c])).toBe(true);
    }
    expect(g.loop).toHaveLength(HOLE_SEGMENTS - 1 + 2);
    expect(g.loop[0]).toBe(g.P[0]);
    expect(g.loop[g.loop.length - 1]).toBe(g.P[1]);
    onBoltSide(bolt, g.P[0], [g.loop[1]!]);
    onBoltSide(bolt, g.P[1], [g.loop[g.loop.length - 2]!]);
  });

  it('the loop runs P₁, the above-floor generators from P₁\'s side (descending ring order), P₂', () => {
    for (const b of [hafele(0.75), hafele(0.75, mm(10.5))]) {
      const { bolt } = pairOf(b);
      const g = camGroove(bolt)!;
      const L = camLoop(bolt);
      const n = HOLE_SEGMENTS;
      const first = g.below[0]!; const last = g.below[g.below.length - 1]!;
      const mid = g.loop.slice(1, -1);
      expect(mid).toHaveLength(n - g.below.length);
      mid.forEach((p, j) => expect(same(p, L[(first - 1 - j + 2 * n) % n]!)).toBe(true));
      expect(same(g.loop[1]!, L[(first - 1 + n) % n]!)).toBe(true);
      expect(same(g.loop[g.loop.length - 2]!, L[(last + 1) % n]!)).toBe(true);
      // P₁ lies on the facet entering `below` (between generators first−1 and first), P₂ on the one leaving it.
      const { c } = axes(bolt);
      const ring = holeRing(bolt, 0);
      const between = (x: number, k: number, j: number) => x >= Math.min(ring[k]![c]!, ring[j]![c]!) && x <= Math.max(ring[k]![c]!, ring[j]![c]!);
      expect(between(g.P[0][c]!, (first - 1 + n) % n, first)).toBe(true);
      expect(between(g.P[1][c]!, last, (last + 1) % n)).toBe(true);
    }
  });

  it('a deep dip (cam mm(10.5)) puts several generators below, contiguous in ring order', () => {
    const { bolt, cam } = pairOf(hafele(0.75, mm(10.5)));
    const g = camGroove(bolt)!;
    expect(g.case).toBe('dipping');
    expect(g.below.length).toBeGreaterThan(1);
    const n = HOLE_SEGMENTS;
    g.below.forEach((k, i) => { if (i > 0) expect(k).toBe((g.below[i - 1]! + 1) % n); });
    const ring = holeRing(bolt, 0);
    const D = cam.depth;
    for (let k = 0; k < n; k += 1) expect(g.below.includes(k)).toBe(heightOf(cam, ring[k]!) - D > FLOOR_SNAP);
    expect(heightOf(cam, ring[(g.below[0]! - 1 + n) % n]!)).toBeLessThan(D);
    expect(g.loop).toHaveLength(n - g.below.length + 2);
  });

  it('Häfele 19 mm: touching, P is the extreme generator on the floor, loop closed with n points', () => {
    const { bolt, cam } = pairOf(hafele(mm(19)));
    expect(camFloorCase(cam, bolt)).toBe('touching');
    const g = camGroove(bolt)!;
    expect(g.case).toBe('touching');
    expect(g.below).toEqual([]);
    expect(g.Q).toBeNull();
    expect(g.M).toBeNull();
    expect(g.P[0]).toBe(g.P[1]);
    const P = g.P[0];
    const { a } = axes(bolt);
    expect(Object.is(P[a], floorOf(cam))).toBe(true);
    expect(g.loop).toHaveLength(HOLE_SEGMENTS);
    // The extreme generator (deepest along the cam's axis) is replaced by P; every other is camLoop's.
    const ring = holeRing(bolt, 0);
    let ext = 0;
    ring.forEach((p, k) => { if (heightOf(cam, p) > heightOf(cam, ring[ext]!)) ext = k; });
    const L = camLoop(bolt);
    g.loop.forEach((p, k) => expect(k === ext ? p === P : same(p, L[k]!)).toBe(true));
    const n = HOLE_SEGMENTS;
    onBoltSide(bolt, P, [g.loop[(ext - 1 + n) % n]!, g.loop[(ext + 1) % n]!]);
  });

  it('a touching P that falls on a cam far-ring vertex IS that vertex (R2)', () => {
    const { bolt, cam } = pairOf(hafele(mm(19)));
    const P = camGroove(bolt)!.P[0];
    const far = holeRing(cam, cam.depth);
    expect(far.some((v) => same(v, P))).toBe(true);
  });

  it('R2 snaps a touching P set 5e-10 off the far-ring vertex (the bolt\'s axis 5e-10 off the cam\'s) onto it', () => {
    const b = hafele(mm(19));
    const off = { ...b, holes: b.holes.map((r) => (r.id === 'bolt' ? { ...r, station: r.station + 5e-10 } : r)) };
    const { bolt, cam } = pairOf(off);
    const { c } = axes(bolt);
    expect(Math.abs(bolt.centre[c]! - cam.centre[c]! - 5e-10)).toBeLessThan(1e-12);
    const g = camGroove(bolt)!;
    expect(g.case).toBe('touching');
    const P = g.P[0];
    const far = holeRing(cam, cam.depth);
    expect(far.some((v) => same(v, P))).toBe(true);
    expect(g.loop.filter((p) => p === P)).toHaveLength(1);
  });

  it('the cam\'s camGroove is the bolt\'s, bit for bit', () => {
    for (const b of [hafele(0.75), hafele(0.75, mm(10.5)), hafele(mm(19))]) {
      const { bolt, cam } = pairOf(b);
      const x = camGroove(cam)!; const y = camGroove(bolt)!;
      expect(x.case).toBe(y.case);
      expect(x.below).toEqual(y.below);
      const pts = (g: CamGroove): readonly (readonly number[])[] => [...g.P, ...(g.Q ?? []), ...(g.M ?? []), ...g.loop];
      const px = pts(x); const py = pts(y);
      expect(px).toHaveLength(py.length);
      px.forEach((p, i) => expect(same(p, py[i]!)).toBe(true));
      // And through mateHole: an unfrozen rebuild of the bolt answers the same numbers.
      const z = camGroove(mateHole(cam))!;
      pts(z).forEach((p, i) => expect(same(p, py[i]!)).toBe(true));
    }
  });

  it('from min mirrors the groove', () => {
    const maxSide = pairOf(hafele(0.75));
    const b = hafele(0.75);
    const minSide = pairOf({ ...b, holes: b.holes.map((r) => (r.id === 'cam' ? { ...r, from: 'min' as const } : { ...r, acrossFrom: 'max' as const })) });
    const g = camGroove(minSide.bolt)!;
    const h = camGroove(maxSide.bolt)!;
    expect(g.case).toBe('dipping');
    const { a } = axes(minSide.bolt);
    const floor = floorOf(minSide.cam);
    expect(minSide.cam.dir).toBe(1);
    expect(Math.abs(floor - mm(13.5))).toBeLessThan(1e-12);
    expect(Math.abs(floor - floorOf(maxSide.cam))).toBeGreaterThan(0.1);
    for (const P of g.P) expect(Object.is(P[a], floor)).toBe(true);
    expect(g.below.length).toBe(h.below.length);
    expect(g.loop.length).toBe(h.loop.length);
    onBoltSide(minSide.bolt, g.P[0], [g.loop[1]!]);
    onBoltSide(minSide.bolt, g.P[1], [g.loop[g.loop.length - 2]!]);
    // The groove mirrors: thickness reflects ring index k to n − k (θ → −θ), so `below` is the reflected set, and the
    // crossings swap ends (entering ↔ leaving) with the same `b` and `c`; `a` reflects about mid-thickness.
    const n = HOLE_SEGMENTS;
    expect([...g.below].sort((x, y) => x - y)).toEqual(h.below.map((k) => (n - k) % n).sort((x, y) => x - y));
    const { b: bb, c } = axes(minSide.bolt);
    for (let i = 0; i < 2; i += 1) {
      const p = g.P[i]!; const q = h.P[1 - i]!;
      expect(Math.abs(p[bb]! - q[bb]!)).toBeLessThan(1e-12);
      expect(Math.abs(p[c]! - q[c]!)).toBeLessThan(1e-12);
      expect(Math.abs(p[a]! - (0.75 - q[a]!))).toBeLessThan(1e-12);
    }
  });

  describe('a generator within FLOOR_SNAP of the floor counts as on it', () => {
    for (const off of [1e-10, -1e-10]) {
      it(`cam depth = a ring vertex's height ${off > 0 ? '+' : '−'} 1e-10`, () => {
        const base = pairOf(hafele(0.75));
        const ring = holeRing(base.bolt, 0);
        const n = HOLE_SEGMENTS;
        let ext = 0;
        ring.forEach((p, k) => { if (heightOf(base.cam, p) > heightOf(base.cam, ring[ext]!)) ext = k; });
        const k = (ext + 1) % n;                             // beside the extreme: δ ≈ r(1 − cos 7.5°), dipping
        const D = heightOf(base.cam, ring[k]!) + off;
        const b = hafele(0.75, D);
        const { bolt, cam } = pairOf(b);                     // asserts the pair formed
        expect(camFloorCase(cam, bolt)).toBe('dipping');
        const r2 = holeRing(bolt, 0);
        expect(Math.abs(heightOf(cam, r2[k]!) - cam.depth)).toBeLessThanOrEqual(FLOOR_SNAP);
        const g = camGroove(bolt)!;
        expect(g.below).not.toContain(k);
        expect(g.below).toEqual([ext]);
        // The crossing leaving `below` (facet ext → k) IS generator k: its own mouth, bottom and loop vertices.
        expect(same(g.M![1], r2[k]!)).toBe(true);
        expect(same(g.Q![1], holeRing(bolt, bolt.depth)[k]!)).toBe(true);
        expect(same(g.P[1], camLoop(bolt)[k]!)).toBe(true);
        expect(g.loop.filter((p) => same(p, g.P[1]))).toHaveLength(1);
        // No point of the groove duplicates a ring, loop or far-ring vertex by less than 1e-9 unless bit-equal.
        const refs: (readonly number[])[] = [...r2, ...holeRing(bolt, bolt.depth), ...camLoop(bolt), ...holeRing(cam, cam.depth), ...holeRing(cam, 0)];
        const pts: (readonly number[])[] = [...g.P, ...g.Q!, ...g.M!, ...g.loop];
        for (const p of pts) {
          for (const q of [...refs, ...pts]) {
            if (p === q || same(p, q)) continue;
            expect(Math.hypot(p[0]! - q[0]!, p[1]! - q[1]!, p[2]! - q[2]!)).toBeGreaterThanOrEqual(1e-9);
          }
        }
      });
    }
  });

  it('memoised: two calls on the same frozen bolt (or cam) return the same object; another n computes fresh', () => {
    const { bolt, cam } = pairOf(hafele(0.75));
    expect(camGroove(bolt)).toBe(camGroove(bolt));
    expect(camGroove(cam)).toBe(camGroove(cam));
    expect(Object.isFrozen(camGroove(bolt))).toBe(true);
    expect(Object.isFrozen(camGroove(bolt)!.P[0])).toBe(true);
    expect(camGroove(bolt, 96)).not.toBe(camGroove(bolt, 96));
    expect(camGroove(bolt, 96)!.loop).toHaveLength(96 - camGroove(bolt, 96)!.below.length + 2);
  });

  it('a touching groove leaves camLoop\'s memo untouched (never written into)', () => {
    const { bolt } = pairOf(hafele(mm(19)));
    const before = camLoop(bolt).map((p) => [...p]);
    camGroove(bolt);
    camLoop(bolt).forEach((p, i) => expect(same(p, before[i]!)).toBe(true));
  });
});

describe('rims of a touching or dipping pair (fu 599, spec 5.2)', () => {
  type Seg = readonly [readonly number[], readonly number[]];
  const n = HOLE_SEGMENTS;
  const pts = (segs: readonly Seg[]) => segs.flatMap((s) => [s[0], s[1]]);
  const isOneOf = (p: readonly number[], set: readonly (readonly number[])[]) => set.some((q) => same(p, q));
  const has = (segs: readonly Seg[], a: readonly number[], b: readonly number[]) =>
    segs.some((s) => (same(s[0], a) && same(s[1], b)) || (same(s[0], b) && same(s[1], a)));
  /** The segments of a ring (closed), as pairs. */
  const ringSegs = (r: readonly (readonly number[])[]): Seg[] => r.map((p, i) => [p, r[(i + 1) % r.length]!] as Seg);

  it('dipping bolt: mouth ring, open loop, the slot lines, the below-floor bottom run and the chord, each once', () => {
    const { bolt } = pairOf(hafele(0.75));
    const g = camGroove(bolt)!;
    const rims = holeRims(bolt) as Seg[];
    const bottom = holeRing(bolt, bolt.depth);
    const run = [g.Q![0], ...g.below.map((k) => bottom[k]!), g.Q![1]];
    const expected: Seg[] = [
      ...ringSegs(holeRing(bolt, 0)),
      ...g.loop.slice(1).map((p, i) => [g.loop[i]!, p] as Seg),
      [g.P[0], g.Q![0]], [g.P[1], g.Q![1]],
      ...run.slice(1).map((p, i) => [run[i]!, p] as Seg),
      [g.Q![0], g.Q![1]],
    ];
    expect(rims).toHaveLength(n + (g.loop.length - 1) + 2 + (run.length - 1) + 1);
    expect(rims).toHaveLength(expected.length);
    for (const e of expected) expect(has(rims, e[0], e[1])).toBe(true);
    const allowed = [...holeRing(bolt, 0), ...bottom, ...g.loop, ...g.P, ...g.Q!];
    for (const p of pts(rims)) expect(isOneOf(p, allowed)).toBe(true);
    // Each crease once: no segment appears twice.
    rims.forEach((s, i) => rims.forEach((t, j) => { if (i < j) expect(has([t], s[0], s[1])).toBe(false); }));
  });

  it('dipping cam: mouth ring, far ring with P1, P2 inserted and the window run absent', () => {
    const { bolt, cam } = pairOf(hafele(0.75));
    const g = camGroove(bolt)!;
    const rims = holeRims(cam) as Seg[];
    const far = holeRing(cam, cam.depth);
    const mouthSegs = ringSegs(holeRing(cam, 0));
    for (const m of mouthSegs) expect(has(rims, m[0], m[1])).toBe(true);
    const farSegs = rims.filter((s) => !has(mouthSegs, s[0], s[1]));
    // The run between P1 and P2 on the bolt's side: far vertices strictly between them in c, on the bolt's side.
    const { b, c } = axes(bolt);
    const lo = Math.min(g.P[0][c]!, g.P[1][c]!); const hi = Math.max(g.P[0][c]!, g.P[1][c]!);
    const run = far.filter((v) => v[c]! > lo && v[c]! < hi && Math.sign(v[b]! - cam.centre[b]!) === -bolt.dir && !same(v, g.P[0]) && !same(v, g.P[1]));
    expect(run.length).toBeGreaterThan(0);
    for (const s of farSegs) for (const v of run) expect(same(s[0], v) || same(s[1], v)).toBe(false);
    const kept = far.filter((v) => !isOneOf(v, run) && !same(v, g.P[0]) && !same(v, g.P[1]));
    expect(farSegs).toHaveLength(kept.length + 1);          // an open polyline P . . . P
    expect(farSegs.some((s) => same(s[0], g.P[0]) || same(s[1], g.P[0]))).toBe(true);
    expect(farSegs.some((s) => same(s[0], g.P[1]) || same(s[1], g.P[1]))).toBe(true);
    for (const p of pts(farSegs)) expect(isOneOf(p, [...far, ...g.P])).toBe(true);
    // Continuous: every point but P1, P2 occurs in exactly two segments, P1 and P2 in one.
    for (const p of pts(farSegs)) {
      const cnt = pts(farSegs).filter((q) => same(p, q)).length;
      expect(cnt).toBe(same(p, g.P[0]) || same(p, g.P[1]) ? 1 : 2);
    }
  });

  it('touching: the bolt draws the mouth ring and groove.loop; the cam\'s far ring takes P as an endpoint and closes', () => {
    const { bolt, cam } = pairOf(hafele(mm(19)));
    const g = camGroove(bolt)!;
    expect(g.case).toBe('touching');
    const brims = holeRims(bolt) as Seg[];
    expect(brims).toHaveLength(2 * n);
    for (const s of [...ringSegs(holeRing(bolt, 0)), ...ringSegs(g.loop)]) expect(has(brims, s[0], s[1])).toBe(true);
    const crims = holeRims(cam) as Seg[];
    const far = holeRing(cam, cam.depth);
    const mouthSegs = ringSegs(holeRing(cam, 0));
    const farSegs = crims.filter((s) => !has(mouthSegs, s[0], s[1]));
    expect([n, n + 1]).toContain(farSegs.length);
    expect(farSegs.some((s) => same(s[0], g.P[0]) || same(s[1], g.P[0]))).toBe(true);
    for (const p of pts(farSegs)) {
      expect(isOneOf(p, [...far, g.P[0]])).toBe(true);
      expect(pts(farSegs).filter((q) => same(p, q))).toHaveLength(2);   // a closed ring
    }
  });

  it('touching: n segments when P is a far-ring vertex (R2), else n + 1 (never a duplicate)', () => {
    const { bolt, cam } = pairOf(hafele(mm(19)));
    const g = camGroove(bolt)!;
    const far = holeRing(cam, cam.depth);
    const crims = holeRims(cam) as Seg[];
    const farSegs = crims.filter((s) => !has(ringSegs(holeRing(cam, 0)), s[0], s[1]));
    const onVertex = isOneOf(g.P[0], far);
    expect(farSegs).toHaveLength(onVertex ? n : n + 1);
  });

  it('touching with P strictly between two far-ring vertices (a cam centred off the bolt in c): P inserted, n + 1 segments, one point per ring slot', () => {
    const { bolt: b0 } = pairOf(hafele(mm(19)));
    const { c } = axes(b0);
    const centre = [...b0.mate!.centre] as [number, number, number];
    centre[c] = centre[c]! + 0.01;
    const bolt: Hole = { ...b0, mate: { ...b0.mate!, centre } };
    const cam = mateHole(bolt);
    const g = camGroove(bolt)!;
    expect(g.case).toBe('touching');
    const far = holeRing(cam, cam.depth);
    expect(isOneOf(g.P[0], far)).toBe(false);
    const mouthSegs = ringSegs(holeRing(cam, 0));
    const farSegs = (holeRims(cam) as Seg[]).filter((s) => !has(mouthSegs, s[0], s[1]));
    expect(farSegs).toHaveLength(n + 1);
    expect(pts(farSegs).filter((q) => same(q, g.P[0]))).toHaveLength(2);
    for (const p of pts(farSegs)) expect(pts(farSegs).filter((q) => same(p, q))).toHaveLength(2);
    for (const v of far) expect(isOneOf(v, pts(farSegs))).toBe(true);
    // P lies between its two neighbours, not far from either (a ring step is R * 2 sin(pi / n)).
    const step = 2 * cam.radius * Math.sin(Math.PI / n);
    const nb = farSegs.filter((s) => same(s[0], g.P[0]) || same(s[1], g.P[0])).map((s) => (same(s[0], g.P[0]) ? s[1] : s[0]));
    expect(nb).toHaveLength(2);
    for (const q of nb) expect(Math.hypot(q[0]! - g.P[0][0]!, q[1]! - g.P[0][1]!, q[2]! - g.P[0][2]!)).toBeLessThan(step);
  });

  it('clear: holeRims is byte for byte the pre-change output (Object.is per number)', () => {
    const hs = partGeometry(hafele(0.75, mm(14.5))).holes.filter((h) => h.mate);
    const snap = clearRimsSnapshot as { row: string; index: number; rims: number[][][] }[];
    expect(hs).toHaveLength(snap.length);
    for (const h of hs) {
      const e = snap.find((x) => x.row === h.row && x.index === h.index)!;
      const rims = holeRims(h);
      expect(rims).toHaveLength(e.rims.length);
      rims.forEach((s, i) => { expect(same(s[0], e.rims[i]![0]!)).toBe(true); expect(same(s[1], e.rims[i]![1]!)).toBe(true); });
    }
  });
});
