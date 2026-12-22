import { describe, expect, it } from 'vitest';
import { ConvexGeometry } from 'three/examples/jsm/geometries/ConvexGeometry.js';
import * as THREE from 'three';
import { axisFrame, boardExtents, createBoard, createDocument, flatDocument, fromWorldOffset } from '../document/document';
import type { Board, Mortise, SloydDocument } from '../document/types';
import { convexPiece, prismPlanes, stadiumRings, type ConvexPiece } from '../document/hulls';
import type { V3 } from '../document/angleCuts';
import { applyLooseTenons, looseTenonPlan, type LooseFields } from '../document/looseTenonPlan';
import { looseTenonHalves } from '../document/looseTenons';
import { dominoDoorFrame } from '../document/looseTenonFixtures';
import { mortiseShapes, mortisesOf, withMortises } from '../document/mortises';
import { pointToLocalXYZ } from '../document/cuts';
import { HOLE_SEGMENTS } from '../document/holes';
import { miterCut } from '../document/angleCuts';
import { kerfPieces } from '../document/keySolids';
import { halfGeometry } from './halfGeometry';

/*
 * fu 1102 (fu 1101's residue): a ROUND loose tenon's and a Domino's drawn half shades as one surface. Every expectation is written
 * from the fixture's own numbers, never from `stadiumNormal`: a 10 × 4 × 2 part, a 2 × 1/2 mortise on its max-length end, mouth
 * width 1..3 by thickness 3/4..5/4, one inch deep. Its stadium's arcs are centred on the segment width 5/4..11/4 at thickness 1,
 * so the outward normal at a side point (l, w, t) is (0, w − cw, t − 1) normalised, cw = clamp(w, 5/4, 11/4). The caps (the
 * mouth and the inner end) lie across the length axis. A side is told from the triangle's own geometry, never from the code.
 */
const RECT: V3[] = [[10, 1, 0.75], [10, 3, 0.75], [10, 3, 1.25], [10, 1, 1.25]];
const BOTTOM: V3[] = RECT.map(([, w, t]) => [9, w, t] as V3);
const EPS = 2e-5;   // float32 positions and normals

function roundPiece(): ConvexPiece {
  const r = stadiumRings(RECT, BOTTOM, HOLE_SEGMENTS / 2);
  return convexPiece(prismPlanes(r.mouth, r.bottom, 0))!;
}
const part = (extra: Partial<Board> = {}): Board => createBoard({ name: 'Rail', length: 10, width: 4, thickness: 2, ...extra });

interface Vert { p: number[]; n: number[] }
/** Every triangle of `geo`, board-local: positions through fromWorldOffset, normals by the frame's dims and signs (inv 44), and
 *  the triangle's own normal from its positions (outward: ConvexHull winds every face outward). */
function triangles(b: Board, geo: THREE.BufferGeometry): { verts: Vert[]; g: number[] }[] {
  const ext = boardExtents(b), frame = axisFrame(b);
  const pos = geo.getAttribute('position'), nor = geo.getAttribute('normal');
  const dims = ['length', 'width', 'thickness'] as const;
  const toLocal = (w: number[], point: boolean) => {
    const out = [0, 0, 0];
    for (let a = 0; a < 3; a += 1) {
      const d = dims.indexOf(frame[a]!.dim as typeof dims[number]);
      out[d] = point ? fromWorldOffset(b, a, w[a]! + ext[a]! / 2) : w[a]! * (frame[a]!.reversed ? -1 : 1);
    }
    return out;
  };
  const out: { verts: Vert[]; g: number[] }[] = [];
  for (let i = 0; i < pos.count; i += 3) {
    const verts = [0, 1, 2].map((j) => ({
      p: toLocal([pos.getX(i + j), pos.getY(i + j), pos.getZ(i + j)], true),
      n: toLocal([nor.getX(i + j), nor.getY(i + j), nor.getZ(i + j)], false),
    }));
    const [a, b2, c] = verts.map((v) => v.p);
    const e1 = b2!.map((x, k) => x - a![k]!), e2 = c!.map((x, k) => x - a![k]!);
    const g = [e1[1]! * e2[2]! - e1[2]! * e2[1]!, e1[2]! * e2[0]! - e1[0]! * e2[2]!, e1[0]! * e2[1]! - e1[1]! * e2[0]!];
    const gl = Math.hypot(...g);
    // A frame that swaps two dims flips the winding: orient g outward by the piece's centre (it is convex).
    const centre = [9.5, 2, 1];
    const s = g.reduce((acc, x, k) => acc + x * (a![k]! - centre[k]!), 0) < 0 ? -1 : 1;
    out.push({ verts, g: g.map((x) => (s * x) / gl) });
  }
  return out;
}
function expected(p: number[]): number[] {
  const cw = Math.min(2.75, Math.max(1.25, p[1]!));
  const dw = p[1]! - cw, dt = p[2]! - 1;
  const l = Math.hypot(dw, dt);
  return [0, dw / l, dt / l];
}
const near = (a: number[], b: number[]) => Math.hypot(...a.map((x, i) => x - b[i]!)) <= EPS;
const isCap = (g: number[]) => Math.abs(Math.abs(g[0]!) - 1) <= 1e-6;

describe('halfGeometry (fu 1102): a round half shades as one surface', () => {
  it('every posture and turn: each side vertex takes the stadium\'s outward normal, each cap its flat one', () => {
    for (const posture of ['flat', 'on-edge', 'upright'] as const) for (const rotation of [0, 90, 180, 270] as const) {
      const b = part({ posture, rotation });
      const tris = triangles(b, halfGeometry(b, roundPiece(), RECT));
      let sides = 0, caps = 0;
      for (const { verts, g } of tris) {
        if (isCap(g)) { caps += 1; for (const v of verts) expect(near(v.n, g), `${posture} ${rotation} cap`).toBe(true); continue; }
        sides += 1;
        expect(Math.abs(g[0]!)).toBeLessThan(1e-6);   // a side contains the length axis
        for (const v of verts) expect(near(v.n, expected(v.p)), `${posture} ${rotation} at ${v.p}`).toBe(true);
      }
      expect(sides).toBeGreaterThan(HOLE_SEGMENTS);
      expect(caps).toBeGreaterThan(0);
    }
  });

  it('a vertex where a flat meets its first arc chord shares one normal across the two (no crease)', () => {
    const b = part();
    const at = new Map<string, number[][]>();
    for (const { verts, g } of triangles(b, halfGeometry(b, roundPiece(), RECT))) {
      if (isCap(g)) continue;
      for (const v of verts) { const k = v.p.map((x) => x.toFixed(4)).join(','); at.set(k, [...(at.get(k) ?? []), v.n]); }
    }
    // (10, 1.25, 0.75): the bottom flat's end, where the min-width arc starts. Its normal is straight down the thickness.
    const ns = at.get('10.0000,1.2500,0.7500')!;
    expect(ns.length).toBeGreaterThan(1);
    for (const n of ns) expect(near(n, [0, 0, -1])).toBe(true);
  });

  it('no stadium: the plain ConvexGeometry, byte for byte (a square half, a spline half, a key half)', () => {
    const b = part({ posture: 'upright', rotation: 90 });
    const sq = convexPiece(prismPlanes(RECT, BOTTOM, 0))!;
    for (const p of [sq, roundPiece()]) {
      const got = halfGeometry(b, p);
      const want = new ConvexGeometry(p.verts.map((v) => new THREE.Vector3(...pointToLocalXYZ(b, { length: v[0], width: v[1], thickness: v[2] }))));
      expect([...got.getAttribute('position').array]).toEqual([...want.getAttribute('position').array]);
      expect([...got.getAttribute('normal').array]).toEqual([...want.getAttribute('normal').array]);
    }
  });
});

/*
 * The halves carry the stadium only when round (looseTenonHalves): the planner's leg-and-apron (an upright walnut leg, an on-edge
 * oak apron, one 1/4" × 2" tenon), its mortises then written round by hand; and the Domino door frame.
 */
const AUTO: LooseFields = { thickness: null, width: null, depth: null, count: null, domino: null, material: null };
function joined(): SloydDocument {
  const doc: SloydDocument = { ...createDocument('Round'), boards: [
    createBoard({ id: 'L', name: 'Leg', length: 28, width: 1.75, thickness: 1.75, posture: 'upright', material: 'walnut' }),
    createBoard({ id: 'A', name: 'Apron', length: 10, width: 4, thickness: 0.75, posture: 'on-edge', position: [1.75, 24, 0.5], material: 'oak' }),
  ] };
  const p = looseTenonPlan(doc, ['L', 'A'], AUTO);
  if (typeof p === 'string') throw new Error(p);
  return applyLooseTenons(doc, p);
}
const rounded = (doc: SloydDocument, ids: string[]): SloydDocument => ({
  ...doc, boards: (doc.boards as Board[]).map((b) => (ids.includes(b.id) ? withMortises(b, mortisesOf(b).map((m): Mortise => ({ ...m, ends: 'round' }))) : b)),
});

describe('looseTenonHalves\' stadium (fu 1102)', () => {
  it('a square pair carries none (no key at all)', () => {
    for (const [, hs] of looseTenonHalves(flatDocument(joined()))) for (const h of hs) expect('stadium' in h).toBe(false);
  });

  it('a round pair (either half round, C6): each half carries ITS OWN side\'s mouth rectangle, the one its rings were built from', () => {
    for (const ids of [['L'], ['A'], ['L', 'A']]) {
      const flat = flatDocument(rounded(joined(), ids));
      const halves = looseTenonHalves(flat);
      expect(halves.size).toBe(2);
      for (const [id, hs] of halves) {
        const s = mortiseShapes(flat.boards.find((x) => x.id === id)!)[0]!;
        for (const h of hs) expect(h.stadium).toEqual(s.mouth);
      }
    }
  });

  it('a Domino pair carries it; its half shades round', () => {
    const flat = dominoDoorFrame();
    const halves = looseTenonHalves(flat);
    expect(halves.size).toBe(4);
    for (const [id, hs] of halves) {
      const b = flat.boards.find((x) => x.id === id)!;
      for (const h of hs) {
        expect(h.stadium).toBeDefined();
        const plain = new ConvexGeometry(h.pieces[0]!.verts.map((v) => new THREE.Vector3(...pointToLocalXYZ(b, { length: v[0], width: v[1], thickness: v[2] }))));
        const got = halfGeometry(b, h.pieces[0]!, h.stadium);
        expect([...got.getAttribute('normal').array]).not.toEqual([...plain.getAttribute('normal').array]);
        expect([...got.getAttribute('position').array]).toEqual([...plain.getAttribute('position').array]);
      }
    }
  });
});

describe('an eased key is drawn as one solid (fu 804)', () => {
  const key = { id: 'k', end: 'max', line: 'width', from: 'min', at: 1, kerf: 0.125, depth: 0.375 } as const;
  const side = (kind: 'cove' | 'roundover', loop: boolean): Board => {
    const b = createBoard({ id: 'p', name: 'Side', length: 48, width: 4, thickness: 0.75, position: [3, 1, 2], rotation: 90, posture: 'on-edge' });
    const s = { across: 'length', from: 'max' } as const;
    return { ...b, miterKeys: [key], angleCuts: [{ id: 'm', ...miterCut({ end: 'max', across: 'thickness', longSide: 'min', ratio: 1 }, b) }],
      profiles: [{ id: 'e', face: 'min', kind, size: 0.25, fillet: 0, facing: 'face', run: loop ? { loop: true } : { start: { side: s, through: 'min' }, end: { side: s, through: 'max' } } }] };
  };
  for (const [kind, loop] of [['cove', false], ['cove', true], ['roundover', true]] as const) {
    it(`${kind}${loop ? ', looped' : ''}: no triangle between two pieces, and none of the outside missing`, () => {
      const b = side(kind, loop);
      const pieces = kerfPieces(b, key);
      expect(pieces.length).toBeGreaterThan(1);
      expect(pieces.some((p) => p.seams)).toBe(true);
      let drawn: V3 = [0, 0, 0], area = 0, whole = 0;
      for (const p of pieces) {
        for (const [q, on] of [[p, true], [{ ...p, seams: undefined }, false]] as const) {
          const pos = halfGeometry(b, q).getAttribute('position');
          for (let i = 0; i < pos.count; i += 3) {
            const v = [0, 1, 2].map((j): V3 => [pos.getX(i + j), pos.getY(i + j), pos.getZ(i + j)]);
            const e = v[1]!.map((x, a) => x - v[0]![a]!), f = v[2]!.map((x, a) => x - v[0]![a]!);
            const n: V3 = [e[1]! * f[2]! - e[2]! * f[1]!, e[2]! * f[0]! - e[0]! * f[2]!, e[0]! * f[1]! - e[1]! * f[0]!];
            const a = Math.hypot(...n) / 2;
            if (on) { area += a; drawn = [drawn[0] + n[0], drawn[1] + n[1], drawn[2] + n[2]]; } else whole += a;
          }
        }
      }
      // A closed surface's area vectors sum to zero; what is gone is each seam twice.
      expect(Math.hypot(...drawn)).toBeLessThan(1e-5);
      const seams = pieces.flatMap((p) => (p.seams ?? []).map((s) => {
        const on = p.verts.filter((x) => Math.abs(s.n[0] * x[0] + s.n[1] * x[1] + s.n[2] * x[2] + s.d) < 1e-7);
        const c = on.reduce<V3>((m, x) => [m[0] + x[0] / on.length, m[1] + x[1] / on.length, m[2] + x[2] / on.length], [0, 0, 0]);
        return { c, n: s.n };
      }));
      for (const { c, n } of seams) {
        // Just through a seam there is another piece.
        const past: V3 = [c[0] - n[0] * 1e-5, c[1] - n[1] * 1e-5, c[2] - n[2] * 1e-5];
        expect(pieces.some((p) => p.planes.every((q) => q.n[0] * past[0] + q.n[1] * past[1] + q.n[2] * past[2] + q.d >= -1e-9))).toBe(true);
      }
      expect(area).toBeLessThan(whole - 1e-3);
      // The outside: every face of a piece with no other piece behind it is still drawn, so only seams went.
      let seamArea = 0;
      for (const p of pieces) for (const s of p.seams ?? []) {
        const only = convexArea(p.verts.filter((x) => Math.abs(s.n[0] * x[0] + s.n[1] * x[1] + s.n[2] * x[2] + s.d) < 1e-7), s.n);
        seamArea += only;
      }
      expect(whole - area).toBeCloseTo(seamArea, 5);
    });
  }
});

/** A convex planar ring's area, its corners in any order. */
function convexArea(vs: readonly V3[], n: V3): number {
  const c = [0, 1, 2].map((i) => vs.reduce((s, v) => s + v[i]!, 0) / vs.length);
  const e1 = [0, 1, 2].map((i) => vs[0]![i]! - c[i]!), l = Math.hypot(...e1), u = e1.map((x) => x / l);
  const w = [n[1] * u[2]! - n[2] * u[1]!, n[2] * u[0]! - n[0] * u[2]!, n[0] * u[1]! - n[1] * u[0]!];
  const p = vs.map((v) => { const d = [0, 1, 2].map((i) => v[i]! - c[i]!); return [d[0]! * u[0]! + d[1]! * u[1]! + d[2]! * u[2]!, d[0]! * w[0]! + d[1]! * w[1]! + d[2]! * w[2]!] as const; })
    .sort((a, b) => Math.atan2(a[1], a[0]) - Math.atan2(b[1], b[0]));
  return Math.abs(p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]!; return s + a[0] * b[1] - b[0] * a[1]; }, 0)) / 2;
}
