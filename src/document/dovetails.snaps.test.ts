import { describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { createBoard, createDocument, migrateDocument, worldParts } from './document';
import type { Board, Dimension, Dovetail } from './types';
import { applyDovetails, builtDovetails, dovetailCorners, dovetailLayout, dovetailPlan, dovetailRun, dovetailSpan, jointLineOf, type DovetailOptions } from './dovetails';
import { partGeometry } from './bodies';
import { stockProbe } from './cuts';
import { boardSnapPoints, fromWorld } from './snapPoints';

/**
 * fu 870 (dovetails spec, Amended 2026-11-29, DC-1–DC-3): every corner of every socket outline a BUILT dovetail draws is a
 * snap point — the tails' FLOOR corners on both thickness faces, the pins' INSIDE-face corners at both run stations — on
 * wood, and judged against the part's drawn EDGES (`partGeometry(b).edges`), never against `dovetailViewCurves` (which the
 * code under test reads). Each fixture is a drawer the planner dovetails (the lipped viewing test's drawer).
 */

const DIMS: Dimension[] = ['length', 'width', 'thickness'];
const near = (x: number, y: number) => Math.abs(x - y) <= 1e-9;
const same = (p: Record<Dimension, number>, q: Record<Dimension, number>) => DIMS.every((k) => near(p[k], q[k]));

const fb = (id: string, name: string, z: number) => createBoard({ id, name, posture: 'on-edge', rotation: 0, length: 12, width: 4, thickness: 0.5, position: [0.5, 0, z] });
const side = (id: string, name: string, x: number) => createBoard({ id, name, posture: 'on-edge', rotation: 90, length: 17, width: 4, thickness: 0.5, position: [x, 0, 0] });
function drawer(o: Partial<DovetailOptions>): Board[] {
  const doc0 = { ...createDocument('Drawer'), boards: [fb('df', 'Front', 0), fb('db', 'Back', 16.5), side('dl', 'Left', 0), side('dr', 'Right', 12.5)] };
  const plan = dovetailPlan(doc0, ['df', 'db', 'dl', 'dr'], { slope: 8, count: null, swap: false, lap: null, ...o });
  if (typeof plan === 'string') throw new Error(plan);
  return worldParts(migrateDocument(applyDovetails(doc0, plan)));
}

const CASES: [string, Partial<DovetailOptions>][] = [
  ['through', { joint: 'through' }],
  ['half-blind', { joint: 'half-blind' }],
  ['lipped, ends', { joint: 'lipped', lipEdges: 'ends' }],
  ['lipped, ends and top', { joint: 'lipped', lipEdges: 'ends-top' }],
  ['lipped, all round', { joint: 'lipped', lipEdges: 'all' }],
];

/** The pinned counts per kind (DC-3), `N` the tail count: through and half-blind derived by hand from the outlines (tails:
 *  today's 2N end-face boundaries × 2 faces, plus 2(N+1) floor corners × 2 faces; pins: today's 2N × 2 stations, plus 2N
 *  inside-face corners × 2 stations); lipped pins add the end rabbet's 6 (unchanged), counted off the edges once. */
const count = (kind: string, d: Dovetail): number => {
  const N = d.count;
  if (d.role === 'tails') return 4 * N + 4 * (N + 1);
  return kind.startsWith('lipped') ? 8 * N + 6 : 8 * N;
};

for (const [kind, o] of CASES) {
  describe(`dovetail corners, ${kind} (fu 870, DC-1–DC-3)`, () => {
    const parts = drawer(o);
    const entries = parts.flatMap((b) => builtDovetails(b).map((d) => [b, d] as const));
    it('the fixture dovetails all four corners, both roles', () => {
      expect(entries).toHaveLength(8);
      expect(new Set(entries.map(([, d]) => d.role))).toEqual(new Set(['tails', 'pins']));
    });
    it('every corner is an endpoint of a drawn edge (partGeometry(b).edges), to 1e-9', () => {
      for (const [b, d] of entries) {
        const ends = partGeometry(b).edges.flatMap(([p, q]) => [p, q]);
        for (const c of dovetailCorners(b, d)) expect(ends.some((e) => same(e, c)), `${b.name} ${JSON.stringify(c)}`).toBe(true);
      }
    });
    it('every corner is on wood (stockProbe, closed): nothing in air', () => {
      for (const [b, d] of entries) {
        const wood = stockProbe(b);
        for (const c of dovetailCorners(b, d)) expect(wood(c), `${b.name} ${JSON.stringify(c)}`).toBe(true);
      }
    });
    it('the counts per kind are pinned, with no point emitted twice', () => {
      for (const [b, d] of entries) {
        const cs = dovetailCorners(b, d);
        expect(cs, `${b.name} ${d.role}`).toHaveLength(count(kind, d));
        for (let i = 0; i < cs.length; i += 1) for (let j = i + 1; j < cs.length; j += 1) expect(same(cs[i]!, cs[j]!)).toBe(false);
      }
    });
    it('the floor corners (tails) and the inside-face corners (pins), hand-derived, are each offered as a snap point', () => {
      for (const [b, d] of entries) {
        const J = jointLineOf(d.dim);
        const [j0, j1] = dovetailSpan(b, d);
        const bounds = dovetailLayout(j1 - j0, d.count, d.slope, d.pin).bounds.map((x) => x + j0);
        const T = b.thickness;
        const N = d.count;
        const e = d.end === 'max' ? b[d.dim] : 0;
        const sign = d.end === 'max' ? -1 : 1;
        const pt = (run: number, j: number, t: number) => ({ [d.dim]: run, [J]: j, thickness: t }) as Record<Dimension, number>;
        const want: Record<Dimension, number>[] = [];
        if (d.role === 'tails') {
          // The tails' shoulders: each pin socket's floor corners, `depth / slope` out from its end-face bounds (its own edge
          // station at k = 0 and k = N), on both faces.
          const r = e + sign * d.depth;
          const w = d.depth / d.slope;
          for (let k = 0; k <= N; k += 1) {
            const a = k === 0 ? bounds[0]! : bounds[2 * k]! - w, c = k === N ? bounds[2 * N + 1]! : bounds[2 * k + 1]! + w;
            for (const t of [0, T]) want.push(pt(r, a, t), pt(r, c, t));
          }
        } else {
          // The pins' inside face: each tail socket's narrow corners, at both run stations (the shoulder when lipped).
          const vi = d.outside === 'max' ? 0 : T;
          const w = (d.lap === undefined ? T : T - d.lap) / d.slope;
          const L = dovetailRun(d) - d.depth;
          const stations = [e + sign * L, e + sign * dovetailRun(d)];
          for (let k = 0; k < N; k += 1) {
            for (const s of stations) want.push(pt(s, bounds[2 * k + 1]! + w, vi), pt(s, bounds[2 * k + 2]! - w, vi));
          }
        }
        const cs = dovetailCorners(b, d);
        const snaps = boardSnapPoints(b).map((q) => fromWorld(b, q.at) as Record<Dimension, number>);
        for (const q of want) {
          expect(cs.some((c) => same(c, q)), `${b.name} ${JSON.stringify(q)}`).toBe(true);
          expect(snaps.some((c) => same(c, q)), `${b.name} snap ${JSON.stringify(q)}`).toBe(true);
        }
      }
    });
    it('never the rabbet\'s air corner (end, inside face)', () => {
      for (const [b, d] of entries) {
        if (d.role !== 'pins' || d.lip === undefined) continue;
        const e = d.end === 'max' ? b[d.dim] : 0;
        const vi = d.outside === 'max' ? 0 : b.thickness;
        expect(dovetailCorners(b, d).some((c) => near(c[d.dim], e) && near(c.thickness, vi))).toBe(false);
      }
    });
  });
}

describe('a dovetail-free part\'s snap points are byte for byte as before (fu 870, DC-3)', () => {
  it('plain parts in every posture: the digest pinned before the change', () => {
    const parts = [
      createBoard({ id: 'a', name: 'A', length: 12, width: 4, thickness: 0.75 }),
      createBoard({ id: 'b', name: 'B', posture: 'on-edge', rotation: 90, length: 17, width: 4, thickness: 0.5, position: [1, 2, 3] }),
      createBoard({ id: 'c', name: 'C', posture: 'upright', length: 30, width: 2, thickness: 2, position: [0, 0, 5] }),
      ...drawer({ joint: 'through' }).map((b) => ({ ...b, dovetails: undefined })).map(({ dovetails: _d, ...b }) => b as Board),
    ];
    const digest = createHash('sha256').update(JSON.stringify(parts.map((b) => boardSnapPoints(b)))).digest('hex');
    expect(digest).toBe('25f2ddef314d3302b7d956ed5eaadcdb61577be77f2bcbc547c3c827b509b3ee');
  });
});
