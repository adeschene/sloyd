import { describe, expect, it } from 'vitest';
import { keyEdge, keyHull, keyPlanes, keyPrism, keyVolume } from './miterKeys';
import { keptHalfSpace, miterCut, miterRatio, taperCut, type MiterFields, type V3 } from './angleCuts';
import { cross, dot, hullsMeet, len, type Hull } from './hulls';
import { createBoard, createDocument } from './document';
import { toWorld } from './snapPoints';
import { miterCorners } from './splines';
import { flatDocument } from './tree';
import { boxParts, BOX, frameParts, FRAME } from './splineFixtures';
import type { AngleCut, Board, CutFrom, MiterKey } from './types';

/**
 * Keyed miters Task 3 (spec §3, "The corner's edge", "The kerf's triangle", "The face run"): the corner's edge frame (p0, l, e,
 * w, θ, R, L) and the kerf's triangular prism, the ONE reader of a kerf's geometry.
 */
const ENDS: CutFrom[] = ['min', 'max'];
const SIDES: CutFrom[] = ['min', 'max'];
const FRAME_DIMS = { length: 20, width: 2, thickness: 0.75 };
const CASE_DIMS = { length: 20, width: 10, thickness: 0.75 };
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const IX = { length: 0, width: 1, thickness: 2 } as const;

function mitered(dims: typeof FRAME_DIMS, f: MiterFields, extra: AngleCut[] = []): Board {
  const b = createBoard({ name: 'P', ...dims });
  return { ...b, angleCuts: [{ id: 'm', ...miterCut(f, b) }, ...extra] };
}
const key = (o: Partial<MiterKey> = {}): MiterKey =>
  ({ id: 'k', end: 'min', line: 'thickness', from: 'min', at: 0.2, kerf: 0.125, depth: 0.5, ...o });
const onMiter = (b: Board, p: V3) => { const { n, d } = keptHalfSpace(b, b.angleCuts[0]!)!; return dot(n, p) + d; };
const close = (a: V3, b: V3, tol: number) => a.every((x, i) => Math.abs(x - b[i]!) <= tol);

/** Every flag combination of one miter shape, at 45° and 30°. */
function* cases(kind: 'frame' | 'case') {
  const across = kind === 'frame' ? 'width' : 'thickness';
  for (const end of ENDS) for (const longSide of SIDES) for (const ratio of [1, miterRatio(30)]) {
    yield { b: mitered(kind === 'frame' ? FRAME_DIMS : CASE_DIMS, { end, across, longSide, ratio }), end, longSide, ratio, across } as const;
  }
}

describe('keyEdge — the corner\'s edge (spec §3)', () => {
  it('θ = 90° − the miter angle: 45° at ratio 1, 60° at 30°, to 1e-12, every flag, frame and case', () => {
    for (const kind of ['frame', 'case'] as const) for (const { b, end, ratio } of cases(kind)) {
      const g = keyEdge(b, end)!;
      expect(g).not.toBeNull();
      expect(Math.abs(g.theta - (ratio === 1 ? Math.PI / 4 : Math.PI / 3))).toBeLessThanOrEqual(1e-12);
      expect(Math.abs(g.theta - (Math.PI / 2 - Math.atan(ratio)))).toBeLessThanOrEqual(1e-12);
    }
  });

  it('line, L, l, w: the other cross dimension, its length, its unit axis, and the length axis into the part', () => {
    for (const kind of ['frame', 'case'] as const) for (const { b, end, across } of cases(kind)) {
      const g = keyEdge(b, end)!;
      const line = across === 'width' ? 'thickness' : 'width';
      expect(g.line).toBe(line);
      expect(g.L).toBe(b[line]);
      const l: V3 = [0, 0, 0]; l[IX[line]] = 1;
      expect(g.l).toEqual(l);
      expect(g.w).toEqual([end === 'min' ? 1 : -1, 0, 0]);
      expect(dot(g.e, g.l)).toBe(0);
      expect(dot(g.w, g.l)).toBe(0);
      expect(Math.abs(len(g.e) - 1)).toBeLessThanOrEqual(1e-15);
    }
  });

  it('p0 is EXACT: on the length end face and the long point\'s outside face, at line 0', () => {
    for (const kind of ['frame', 'case'] as const) for (const { b, end, longSide, across } of cases(kind)) {
      const g = keyEdge(b, end)!;
      expect(g.p0[0]).toBe(end === 'min' ? 0 : b.length);
      expect(g.p0[IX[across]]).toBe(longSide === 'min' ? 0 : b[across]);
      expect(g.p0[IX[g.line]]).toBe(0);
    }
  });

  it('e points away from the long point along `along`, toward the length end\'s inside, into the face', () => {
    for (const kind of ['frame', 'case'] as const) for (const { b, end, longSide, across } of cases(kind)) {
      const g = keyEdge(b, end)!;
      expect(Math.sign(g.e[IX[across]])).toBe(longSide === 'min' ? 1 : -1);
      expect(Math.sign(g.e[0])).toBe(end === 'min' ? 1 : -1);
      // A point along e stays on the miter plane.
      expect(Math.abs(onMiter(b, [g.p0[0] + g.e[0], g.p0[1] + g.e[1], g.p0[2] + g.e[2]]))).toBeLessThanOrEqual(1e-12);
    }
  });

  it('R is the face run along e: U = 2.1213… on the fixture frame (1.5 wide), V = 0.7071… on a 1/2" box', () => {
    for (const b of frameParts()) for (const end of ENDS) expect(Math.abs(keyEdge(b, end)!.R - 1.5 * Math.SQRT2)).toBeLessThanOrEqual(1e-12);
    for (const b of boxParts(0.5)) for (const end of ENDS) expect(Math.abs(keyEdge(b, end)!.R - 0.5 * Math.SQRT2)).toBeLessThanOrEqual(1e-12);
    // At 30°: the face's run along e, 2/cos 30° (frame) and 0.75/cos 30° (case).
    const c30 = Math.cos(Math.PI / 6);
    for (const { b, end, ratio } of cases('frame')) if (ratio !== 1) expect(Math.abs(keyEdge(b, end)!.R - 2 / c30)).toBeLessThanOrEqual(1e-12);
    for (const { b, end, ratio } of cases('case')) if (ratio !== 1) expect(Math.abs(keyEdge(b, end)!.R - 0.75 / c30)).toBeLessThanOrEqual(1e-12);
  });

  it('null without a usable miter: a square end, a taper only, a compound miter, an offset miter, a second cut on the end', () => {
    const plain = createBoard({ name: 'P', ...FRAME_DIMS });
    expect(keyEdge(plain, 'min')).toBeNull();
    const tapered = { ...plain, angleCuts: [{ id: 't', ...taperCut({ face: 'width', from: 'min', end: 'min', start: 10, amount: 0.25 }) }] };
    expect(keyEdge(tapered, 'min')).toBeNull();
    const m = miterCut({ end: 'min', across: 'width', longSide: 'min', ratio: 1 }, plain);
    const compound = { ...plain, angleCuts: [{ id: 'm', ...m, across: { from: 'min' as const, rise: 0.2 } }] };
    expect(keyEdge(compound, 'min')).toBeNull();
    const offset = { ...plain, angleCuts: [{ id: 'm', ...m, points: [[0, 0.25], [2, 2.25]] as AngleCut['points'] }] };
    expect(keyEdge(offset, 'min')).toBeNull();
    const second = { ...plain, angleCuts: [{ id: 'm', ...m }, { id: 'c', ...m, kind: 'bevel' as const, points: [[0, 0.1], [2, 0.3]] as AngleCut['points'] }] };
    expect(keyEdge(second, 'min')).toBeNull();
    // The control: the same miter alone has an edge.
    expect(keyEdge({ ...plain, angleCuts: [{ id: 'm', ...m }] }, 'min')).not.toBeNull();
  });
});

describe('keyPrism — the kerf\'s triangle swept along line (spec §3)', () => {
  const lineOf = (across: 'width' | 'thickness') => (across === 'width' ? 'thickness' : 'width');

  it('P and P + depth·e on the miter plane; P + (depth/cos θ)·w on the outside face exactly; the bottom square to e', () => {
    for (const kind of ['frame', 'case'] as const) for (const { b, end, longSide, across } of cases(kind)) {
      const k = key({ end, line: lineOf(across), at: 0.1, kerf: 0.125, depth: 0.4 });
      const p = keyPrism(b, k)!;
      for (const tri of [p.near, p.far]) {
        const [P, Q, S] = tri;
        expect(Math.abs(onMiter(b, P))).toBeLessThanOrEqual(1e-12);
        expect(Math.abs(onMiter(b, Q))).toBeLessThanOrEqual(1e-12);
        expect(S[IX[across]]).toBe(longSide === 'min' ? 0 : b[across]);
        expect(P[0]).toBe(end === 'min' ? 0 : b.length);
        expect(P[IX[across]]).toBe(longSide === 'min' ? 0 : b[across]);
        expect(Math.abs(len(sub(Q, P)) - 0.4)).toBeLessThanOrEqual(1e-12);
        const g = keyEdge(b, end)!;
        expect(Math.abs(dot(sub(S, Q), g.e))).toBeLessThanOrEqual(1e-12);
        // S lies inside the part along the length (w into the part).
        expect(end === 'min' ? S[0] > 0 : S[0] < b.length).toBe(true);
      }
      expect(p.near[0][IX[k.line]]).toBe(0.1);
      expect(Math.abs(p.far[0][IX[k.line]] - 0.225)).toBeLessThanOrEqual(1e-15);
    }
  });

  it('both encodings agree: from min at `at` equals from max at L − at − kerf, as point sets', () => {
    for (const kind of ['frame', 'case'] as const) for (const { b, end, across } of cases(kind)) {
      const line = lineOf(across);
      const lo = keyPrism(b, key({ end, line, from: 'min', at: 0.15, kerf: 0.125 }))!;
      const hi = keyPrism(b, key({ end, line, from: 'max', at: b[line] - 0.15 - 0.125, kerf: 0.125 }))!;
      const a = [...lo.near, ...lo.far], c = [...hi.near, ...hi.far];
      for (const p of a) expect(c.some((q) => close(p, q, 1e-12))).toBe(true);
      for (const q of c) expect(a.some((p) => close(p, q, 1e-12))).toBe(true);
      // And not merely as a set: the min encoding's near triangle IS the max encoding's near triangle.
      expect(lo.near.every((p, i) => close(p, hi.near[i]!, 1e-12))).toBe(true);
    }
  });

  it('null when the line disagrees with the edge, and when the end has no usable miter', () => {
    for (const kind of ['frame', 'case'] as const) for (const { b, end, across } of cases(kind)) {
      expect(keyPrism(b, key({ end, line: lineOf(across) }))).not.toBeNull();
      expect(keyPrism(b, key({ end, line: across }))).toBeNull();
      expect(keyHull(b, key({ end, line: across }))).toBeNull();
      expect(keyPlanes(b, key({ end, line: across }))).toBeNull();
    }
    const plain = createBoard({ name: 'P', ...FRAME_DIMS });
    expect(keyPrism(plain, key())).toBeNull();
    expect(keyVolume(plain, key())).toBe(0);
  });

  it('keyVolume = ½·depth²·tan θ·kerf = the triangle\'s area from its vertices times kerf, to 1e-12', () => {
    for (const kind of ['frame', 'case'] as const) for (const { b, end, across, ratio } of cases(kind)) {
      const k = key({ end, line: lineOf(across), depth: 0.4, kerf: 0.125 });
      const [P, Q, S] = keyPrism(b, k)!.near;
      const area = len(cross(sub(Q, P), sub(S, P))) / 2;
      expect(Math.abs(keyVolume(b, k) - area * 0.125)).toBeLessThanOrEqual(1e-12);
      const tan = Math.tan(Math.PI / 2 - Math.atan(ratio));
      expect(Math.abs(keyVolume(b, k) - 0.5 * 0.16 * tan * 0.125)).toBeLessThanOrEqual(1e-12);
    }
  });

  it('keyPlanes: every vertex inside (pushed out), a point past each face outside; the two stock-face walls pushed, the rest exact', () => {
    for (const kind of ['frame', 'case'] as const) for (const { b, end, across } of cases(kind)) {
      const k = key({ end, line: lineOf(across), depth: 0.4 });
      const p = keyPrism(b, k)!;
      const planes = keyPlanes(b, k)!;
      expect(planes).toHaveLength(5);
      for (const v of [...p.near, ...p.far]) for (const q of planes) expect(dot(q.n, v) + q.d).toBeGreaterThanOrEqual(-1e-12);
      const centre = [...p.near, ...p.far].reduce<V3>((acc, v) => [acc[0] + v[0] / 6, acc[1] + v[1] / 6, acc[2] + v[2] / 6], [0, 0, 0]);
      for (const q of planes) {
        expect(Math.abs(len(q.n) - 1)).toBeLessThanOrEqual(1e-15);
        expect(dot(q.n, centre) + q.d).toBeGreaterThan(0);
        // 1e-6 outside this face along its normal is outside the prism.
        const s = dot(q.n, centre) + q.d + 1e-6;
        const out: V3 = [centre[0] - s * q.n[0], centre[1] - s * q.n[1], centre[2] - s * q.n[2]];
        expect(dot(q.n, out) + q.d).toBeLessThan(0);
      }
      // The miter-face wall and the outside-face wall are pushed out by PRISM_EPS: a point ON the miter plane or the outside face reads inside by it.
      const [P, Q, S] = p.near;
      const mid = (x: V3, y: V3): V3 => [(x[0] + y[0]) / 2, (x[1] + y[1]) / 2, (x[2] + y[2]) / 2];
      const pushes = planes.map((q) => Math.min(dot(q.n, mid(mid(P, Q), mid(p.far[0], p.far[1]))) + q.d, dot(q.n, mid(mid(P, S), mid(p.far[0], p.far[2]))) + q.d));
      expect(pushes.filter((x) => Math.abs(x - 1e-7) <= 1e-12)).toHaveLength(2);
      // The bottom and the two kerf walls are exact: each has a vertex ON it.
      const verts = [...p.near, ...p.far];
      expect(planes.filter((q) => Math.abs(Math.min(...verts.map((v) => dot(q.n, v) + q.d))) <= 1e-12)).toHaveLength(3);
    }
  });

  it('keyHull: the bottom\'s normal separates a box just past the bottom face (the S − Q edge is in the hull)', () => {
    const b = mitered(FRAME_DIMS, { end: 'min', across: 'width', longSide: 'min', ratio: 1 });
    const k = key({ end: 'min', line: 'thickness', at: 0.2, kerf: 0.125, depth: 0.4 });
    const h = keyHull(b, k)!;
    const [P, Q, S] = keyPrism(b, k)!.near;
    // A tiny cube centred a hair beyond the bottom's midpoint, along e (square to the bottom), inside the run.
    const g = keyEdge(b, 'min')!;
    const m: V3 = [(Q[0] + S[0]) / 2 + 1e-3 * g.e[0], (Q[1] + S[1]) / 2 + 1e-3 * g.e[1], 0.25];
    const r = 5e-4;
    const box: Hull = { verts: [-1, 1].flatMap((x) => [-1, 1].flatMap((y) => [-1, 1].map((z) => [m[0] + x * r, m[1] + y * r, m[2] + z * r] as V3))),
      edges: [[1, 0, 0], [0, 1, 0], [0, 0, 1]] };
    expect(hullsMeet(h, box)).toBe(false);
    // The control: moved back across the bottom, it meets.
    const m2: V3 = [(Q[0] + S[0]) / 2 - 1e-3 * g.e[0], (Q[1] + S[1]) / 2 - 1e-3 * g.e[1], 0.25];
    const box2: Hull = { ...box, verts: box.verts.map((v) => [v[0] - m[0] + m2[0], v[1] - m[1] + m2[1], v[2]] as V3) };
    expect(hullsMeet(h, box2)).toBe(true);
    void P;
  });
});

describe('the world joint: on every miterCorners corner, the two parts\' triangles coincide (spec §3)', () => {
  const W = (b: Board, p: V3): V3 => toWorld(b, { length: p[0], width: p[1], thickness: p[2] });
  const check = (parts: Board[], ids: string[]) => {
    const flat = flatDocument({ ...createDocument(), boards: parts });
    const corners = miterCorners(flat, ids);
    if (typeof corners === 'string') throw new Error(corners);
    expect(corners).toHaveLength(4);
    const byId = new Map(parts.map((b) => [b.id, b]));
    for (const cr of corners) {
      const A = byId.get(cr.a)!, B = byId.get(cr.b)!;
      const ga = keyEdge(A, cr.endA)!, gb = keyEdge(B, cr.endB)!;
      const depth = 0.5, kerf = 0.125;
      const ka = key({ end: cr.endA, line: ga.line, at: 0.3, kerf, depth });
      const pa = keyPrism(A, ka)!;
      // B's line coordinates of A's two kerf faces, by projecting onto B's world edge (B may run `line` the other way).
      const b0 = W(B, gb.p0), b1 = W(B, [gb.p0[0] + gb.l[0], gb.p0[1] + gb.l[1], gb.p0[2] + gb.l[2]]);
      const dl = sub(b1, b0);
      const tOf = (p: V3) => dot(sub(W(A, p), b0), dl) / dot(dl, dl);
      const t0 = Math.min(tOf(pa.near[0]), tOf(pa.far[0]));
      const pb = keyPrism(B, key({ end: cr.endB, line: gb.line, at: t0, kerf, depth }))!;
      const aw = [...pa.near, ...pa.far].map((p) => W(A, p));
      const bw = [...pb.near, ...pb.far].map((p) => W(B, p));
      // P and Q (the edge and the bottom on the shared miter face) coincide; S_A, Q, S_B collinear; the apex at P is 90°.
      for (const tri of [[0, 1, 2], [3, 4, 5]]) {
        const [Pa, Qa, Sa] = tri.map((i) => aw[i]!) as [V3, V3, V3];
        const Pb = bw.find((p, i) => i % 3 === 0 && len(sub(p, Pa)) <= 1e-9);
        expect(Pb).toBeDefined();
        const j = bw.indexOf(Pb!);
        const Qb = bw[j + 1]!, Sb = bw[j + 2]!;
        expect(len(sub(Qa, Qb))).toBeLessThanOrEqual(1e-9);
        expect(len(cross(sub(Sa, Qa), sub(Sb, Qa)))).toBeLessThanOrEqual(1e-9);
        expect(dot(sub(Sa, Qa), sub(Sb, Qa))).toBeLessThan(0);
        const ang = Math.acos(dot(sub(Sa, Pa), sub(Sb, Pa)) / len(sub(Sa, Pa)) / len(sub(Sb, Pa)));
        expect(Math.abs(ang - Math.PI / 2)).toBeLessThanOrEqual(1e-9);
      }
    }
  };
  it('the splineFixtures frame (frame miters)', () => check(frameParts(), FRAME));
  it('the splineFixtures box (case miters, 1/2")', () => check(boxParts(0.5), BOX));
});
