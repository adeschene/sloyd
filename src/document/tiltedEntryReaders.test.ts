import { describe, expect, it } from 'vitest';
import { buildDiagrams } from './diagram';
import { holeDrawingSegments } from './holeDrawing';
import { cutEntry, cutHoleRims, entryWoodDepth, slideToCut } from './holeFaults';
import { HOLE_SEGMENTS, holeBottom, holeInstances, holeRing, type Hole } from './holes';
import { entryInWood, holeSizeText } from './holeText';
import { boardSnapPoints, fromWorld, toWorld } from './snapPoints';
import { dowelMouth } from './dowelJoints';
import { slotFace } from './miterSlots';
import { DIMENSION_ORDER } from './geometry';
import type { V3 } from './angleCuts';
import { IMPERIAL } from '../units/length';
import type { Board, CutFrom, HoleRow } from './types';
import { caseMiterPart, frameMiterPart, identityCases, squareToMiterRow } from './dowelledMiterFixtures';

/*
 * Readers of a TILTED entering bore (dowelled miters spec §5): each follows the bore onto the miter face along the BIT —
 * the mouth ring and the walls start on the plane, the mouth snap is `c + run·bit`, the printed depth is measured from the
 * miter face along the bit. Nothing is drawn in the waste (inv 16). The square branch of every reader is untouched (G4).
 */

const dot = (a: readonly number[], b: readonly number[]) => a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!;
const KINDS = [['frame', frameMiterPart], ['case', caseMiterPart]] as const;
const RATIOS = [1, Math.tan(Math.PI / 6)];
const ENDS = ['min', 'max'] as const;
const WOOD = 0.5;
const mid = (b: Board, end: CutFrom, fu = 0.6, fv = 0.5) => ({ u: fu * slotFace(b, end)!.U, v: fv * slotFace(b, end)!.V });

interface Case { name: string; board: Board; row: HoleRow; h: Hole; n: V3; d: number; run: number }
function cases(): Case[] {
  const out: Case[] = [];
  for (const [kind, mk] of KINDS)
    for (const ratio of RATIOS)
      for (const end of ENDS) {
        const b = mk({ width: 2.5, thickness: 0.75, ratio, end });
        const row = squareToMiterRow(b, end, mid(b, end), 0.25, WOOD);
        const board = { ...b, holes: [row] };
        const h = holeInstances(board, row)[0]!;
        const e = cutEntry(board, h);
        if (!e) throw new Error(`fixture: ${kind} ${ratio} ${end} does not enter`);
        out.push({ name: `${kind} miter, ratio ${ratio.toFixed(3)}, ${end} end`, board, row, h, n: e.n, d: e.d, run: e.run });
      }
  return out;
}
const f = (c: Pick<Case, 'n' | 'd'>, p: readonly number[]) => dot(c.n, p) + c.d;
const local = (b: Board, w: readonly number[]): V3 => { const p = fromWorld(b, w); return [p.length, p.width, p.thickness]; };
const world = (b: Board, p: readonly number[]) => toWorld(b, { length: p[0]!, width: p[1]!, thickness: p[2]! });
const mouthCentre = (c: Case): V3 => [0, 1, 2].map((i) => c.h.centre[i]! + c.run * c.h.bit[i]!) as V3;

/** Placements: as built, and turned and stood up (inv 44: every reader maps through the one composition). */
const placements = (b: Board): Board[] => [b, { ...b, posture: 'flat', rotation: 90, position: [1, 2, 3] }, { ...b, posture: 'upright', rotation: 270, position: [-4, 0.5, 7] }];

describe('slideToCut, tilted (spec §5)', () => {
  for (const c of cases())
    it(`${c.name}: a point slid along the BIT lands on the plane`, () => {
      const p: V3 = [c.h.centre[0] + 0.05, c.h.centre[1] - 0.07, c.h.centre[2] + 0.03];
      const q = slideToCut({ cut: 'm', n: c.n, d: c.d, run: c.run }, c.h, p);
      expect(Math.abs(f(c, q))).toBeLessThan(1e-12);
      // q − p is parallel to the bit
      const s = (q[0] - p[0]) / c.h.bit[0];
      for (let i = 0; i < 3; i += 1) expect(Math.abs(q[i]! - p[i]! - s * c.h.bit[i]!)).toBeLessThan(1e-12);
    });
});

describe('cutHoleRims, tilted (spec §5)', () => {
  for (const c of cases())
    it(`${c.name}: the mouth ring lies on the plane; the far loop is the bottom disc`, () => {
      const rims = cutHoleRims(c.board, c.h);
      expect(rims).toHaveLength(2 * HOLE_SEGMENTS);
      const mouth = rims.slice(0, HOLE_SEGMENTS).map(([a]) => a);
      for (const p of mouth) expect(Math.abs(f(c, p))).toBeLessThan(1e-12);
      // every mouth point is on the cylinder: its distance from the bit's line is the radius
      const L = Math.hypot(...c.h.bit);
      for (const p of mouth) {
        const q = [0, 1, 2].map((i) => p[i]! - c.h.centre[i]!);
        const t = dot(q, c.h.bit) / (L * L);
        expect(Math.abs(Math.hypot(...q.map((x, i) => x - t * c.h.bit[i]!)) - c.h.radius)).toBeLessThan(1e-12);
      }
      expect(rims.slice(HOLE_SEGMENTS).map(([a]) => a)).toEqual(holeBottom(c.h));
    });
});

describe('holeDrawingSegments, tilted entering (spec §5, inv 16)', () => {
  const TOWARDS: V3[] = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1], [0.6, 0.48, 0.64], [-0.36, 0.8, 0.48]];
  for (const c of cases())
    it(`${c.name}: no endpoint in the waste, in every view and placement; the mouth lies on the plane`, () => {
      for (const b of placements(c.board)) {
        for (const toward of TOWARDS) for (const visibleOnly of [false, true]) {
          const segs = holeDrawingSegments(b, toward, visibleOnly);
          const ends = segs.flatMap(([A, E]) => [A, E]).map((w) => local(b, w));
          for (const p of ends) expect(f(c, p)).toBeGreaterThan(-1e-9);
          // the mouth is drawn: at least one segment ON the plane (an edge-on rim is one segment)
          expect(segs.filter(([A, E]) => Math.abs(f(c, local(b, A))) < 1e-9 && Math.abs(f(c, local(b, E))) < 1e-9).length).toBeGreaterThan(0);
        }
      }
    });
});

describe('the part diagram, tilted entering (spec §5)', () => {
  for (const c of cases())
    it(`${c.name}: the band's mouth corners lie on the miter's trace in the view that sees it edge-on`, () => {
      // The view whose plane holds the miter's normal: the frame miter's across the width (looking along the thickness), the
      // case miter's across the thickness (looking along the width).
      const face = c.n[2] === 0 ? 'thickness' : 'width';
      const views = buildDiagrams(c.board, IMPERIAL).filter((v) => v.face === face);
      expect(views.length).toBeGreaterThan(0);
      for (const view of views) {
        const hi = DIMENSION_ORDER.indexOf(view.horizontal);
        const vi = DIMENSION_ORDER.indexOf(view.vertical);
        const sides = view.holeSides.filter((s) => s.row === c.row.id);
        expect(sides).toHaveLength(1);
        const quad = sides[0]!.quad!;
        const tr = ([h, v]: readonly number[]) => c.n[hi]! * h! + c.n[vi]! * v! + c.d;
        expect(Math.abs(tr(quad[0]))).toBeLessThan(1e-12);
        expect(Math.abs(tr(quad[3]))).toBeLessThan(1e-12);
        // the far corners are in the wood
        expect(tr(quad[1])).toBeGreaterThan(0);
        expect(tr(quad[2])).toBeGreaterThan(0);
      }
    });
});

/** A bore leaning in BOTH directions, off square to the miter face, that still enters: its end-view ellipse's axes are off h
 *  and v (asserted), so a wrong `rot` shows. */
function twoSlopeCases(): Case[] {
  return cases().flatMap((c) => {
    // Off the miter's normal in its own plane too (the slope toward the miter scaled), or the ellipse's axes stay on h and v.
    const lean = c.n[2] === 0 ? { tiltAlong: c.row.tiltAlong! * 0.85, tiltAcross: 0.2 } : { tiltAlong: 0.2, tiltAcross: c.row.tiltAcross! * 0.85 };
    const row = { ...c.row, ...lean };
    const board = { ...c.board, holes: [row] };
    const h = holeInstances(board, row)[0]!;
    const e = cutEntry(board, h);
    return e ? [{ ...c, name: `${c.name}, leaning both ways`, board, row, h, run: e.run }] : [];
  });
}

describe('the part diagram\'s end view, tilted entering (spec §5)', () => {
  it('the two-slope fixture enters in every case', () => expect(twoSlopeCases()).toHaveLength(cases().length));
  for (const c of [...cases(), ...twoSlopeCases()])
    it(`${c.name}: the mouth ellipse is the slid ring seen down the length, centred on c + run·bit`, () => {
      const view = buildDiagrams(c.board, IMPERIAL).find((v) => v.key === `length|${c.row.from}`)!;
      const hi = DIMENSION_ORDER.indexOf(view.horizontal);
      const vi = DIMENSION_ORDER.indexOf(view.vertical);
      const hole = view.holes.find((x) => x.row === c.row.id)!;
      const ec = mouthCentre(c);
      expect(Math.abs(hole.h - ec[hi]!)).toBeLessThan(1e-12);
      expect(Math.abs(hole.v - ec[vi]!)).toBeLessThan(1e-12);
      // every slid mouth point, seen down the length, lies on the drawn ellipse (PartDiagram's parametrisation)
      if (c.name.includes('both')) expect(Math.min(Math.abs(hole.rot!), 90 - Math.abs(hole.rot!))).toBeGreaterThan(0.5);
      const phi = (hole.rot! * Math.PI) / 180;
      for (const [p] of cutHoleRims(c.board, c.h).slice(0, HOLE_SEGMENTS)) {
        const dh = p[hi]! - hole.h; const dv = p[vi]! - hole.v;
        const x = dh * Math.cos(phi) + dv * Math.sin(phi);
        const y = -dh * Math.sin(phi) + dv * Math.cos(phi);
        expect(Math.abs((x / hole.rx!) ** 2 + (y / hole.ry!) ** 2 - 1)).toBeLessThan(1e-9);
      }
    });
});

describe('snap points and dowelMouth, tilted entering (spec §5)', () => {
  for (const c of cases())
    it(`${c.name}: the mouth snap and dowelMouth are c + run·bit, on the plane`, () => {
      const ec = mouthCentre(c);
      expect(Math.abs(f(c, ec))).toBeLessThan(1e-12);
      for (const b of placements(c.board)) {
        const w = world(b, ec);
        const near = boardSnapPoints(b).filter((p) => p.kind === 'face-center' && Math.hypot(...p.at.map((x, i) => x - w[i]!)) < 1e-12);
        expect(near).toHaveLength(1);
        const m = dowelMouth(b, c.row).m;
        expect(Math.hypot(...m.map((x, i) => x - w[i]!))).toBeLessThan(1e-12);
      }
    });
});

describe('the depth from the miter face, tilted entering (spec §5)', () => {
  for (const c of cases())
    it(`${c.name}: entryWoodDepth is the wood depth along the bit; the bench line prints it`, () => {
      const d = entryWoodDepth(c.board, c.row)!;
      expect(Math.abs(d - WOOD)).toBeLessThan(1e-12);
      expect(entryInWood(c.board, c.row)).toBe(d);
      expect(holeSizeText(c.row, IMPERIAL, entryInWood(c.board, c.row))).toBe('1/4" dia × 1/2" deep from the end cut');
    });

  it('undefined for a row that does not enter (a square bore short of the miter, a row of two, a through bore)', () => {
    const c = cases()[0]!;
    const short = { ...c.row, depth: c.row.depth as number - WOOD - 0.01 };
    expect(entryWoodDepth({ ...c.board, holes: [short] }, short)).toBeUndefined();
    const two = { ...c.row, count: 2, pitch: 0.3 };
    expect(entryWoodDepth({ ...c.board, holes: [two] }, two)).toBeUndefined();
  });
});

describe('square identity (G4)', () => {
  // The square cases of the identity fixture: their entering bores' printed depth and rims, against today's expressions.
  const squares = identityCases().flatMap((k) => k.parts.flatMap((b) => b.holes.map((r) => ({ name: k.name, b, r }))));
  it('entryWoodDepth on a square entering bore is depth − run, byte for byte', () => {
    let entering = 0;
    for (const { b, r } of squares) {
      if (r.count !== 1 || r.depth === 'through' || r.face !== 'length') continue;
      const h = holeInstances(b, r)[0]!;
      if (h.bit[1] !== 0 || h.bit[2] !== 0) continue;
      const e = cutEntry(b, h);
      if (!e) { expect(entryWoodDepth(b, r)).toBeUndefined(); continue; }
      entering += 1;
      expect(Object.is(entryWoodDepth(b, r), r.depth - e.run)).toBe(true);
    }
    expect(entering).toBeGreaterThan(0);
  });

  it('a square entering bore\'s mouth ring is slid along the axis only (q[a] += dir·s), every component Object.is', () => {
    let entering = 0;
    for (const { b, r } of squares) {
      if (r.face !== 'length') continue;
      for (const h of holeInstances(b, r)) {
        if (h.bit[1] !== 0 || h.bit[2] !== 0) continue;
        const e = cutEntry(b, h);
        if (!e) continue;
        entering += 1;
        const rims = cutHoleRims(b, h);
        const ring = holeRing(h, 0);
        rims.slice(0, HOLE_SEGMENTS).forEach(([p], k) => {
          const o = ring[k]!;
          const s = -(e.n[0] * o[0] + e.n[1] * o[1] + e.n[2] * o[2] + e.d) / (h.dir * e.n[0]);
          const want: V3 = [o[0], o[1], o[2]];
          want[0] += h.dir * s;
          for (let i = 0; i < 3; i += 1) expect(Object.is(p[i], want[i])).toBe(true);
        });
        expect(rims.slice(HOLE_SEGMENTS).map(([p]) => p)).toEqual(holeRing(h, h.depth));
      }
    }
    expect(entering).toBeGreaterThan(0);
  });
});
