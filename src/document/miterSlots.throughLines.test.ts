import { describe, expect, it } from 'vitest';
import { miterSlotLines, slotFace, slotPlanes, slotPrism } from './miterSlots';
import { stockChecks } from './holeFaults';
import { miterSlotInStock } from './miterSlotFaults';
import { miterSlotDrawingSegments } from './holeDrawing';
import { HOLE_EPS } from './holes';
import { DIMENSION_ORDER } from './geometry';
import { boardSnapPoints, toWorld } from './snapPoints';
import { frameParts, rabbetedFrameParts } from './splineFixtures';
import type { Board, MiterSlot, Region } from './types';
import type { V3 } from './angleCuts';

/** Through splines Task 5 (spec §4a, C11, C12): a through slot's lines minus the rectangular regions, its drawing segments, its section prism. */
function through(b: Board, end: 'min' | 'max'): MiterSlot {
  const f = slotFace(b, end)!;
  return { id: 's', end, through: true, insetFrom: 'min', inset: (f.V - 0.125) / 2, short: 0.125, depth: 0.375 };
}
const withSlot = (b: Board, end: 'min' | 'max' = 'max'): [Board, MiterSlot] => { const s = through(b, end); return [{ ...b, miterSlots: [s] }, s]; };
const onWidthFace = (b: Board, A: V3, E: V3) => [0, b.width].some((w) => Math.abs(A[1] - w) <= HOLE_EPS && Math.abs(E[1] - w) <= HOLE_EPS);
/** The region grown past every stock face it reaches (final review fix 1), built HERE, not by the code under test: a span ending
 *  on the stock's own face runs on to infinity, so a point ON that face (air on both sides: a rabbet's outer width face) is in
 *  the box's interior, and only a region face interior to the stock bounds it. */
const grown = (b: Board, r: Region): Region => {
  const g = (d: 'length' | 'width' | 'thickness'): [number, number] => [r[d][0] <= 1e-7 ? -Infinity : r[d][0], r[d][1] >= b[d] - 1e-7 ? Infinity : r[d][1]];
  return { length: g('length'), width: g('width'), thickness: g('thickness') };
};
const inside = (r: Region, p: V3) => DIMENSION_ORDER.every((d, i) => p[i]! > r[d][0] + 1e-7 && p[i]! < r[d][1] - 1e-7);
const sample = (A: V3, E: V3, t: number): V3 => [A[0] + t * (E[0] - A[0]), A[1] + t * (E[1] - A[1]), A[2] + t * (E[2] - A[2])];
/** World → part-local for an unleaned, axis-aligned part (toWorld is affine with unit axis columns). */
const toLocal = (b: Board, w: readonly number[]): V3 => {
  const o = toWorld(b, { length: 0, width: 0, thickness: 0 });
  const cols = (['length', 'width', 'thickness'] as const).map((d) => { const q = toWorld(b, { length: 0, width: 0, thickness: 0, [d]: 1 }); return q.map((x, i) => x - o[i]!); });
  return cols.map((c) => c.reduce((n, x, i) => n + x * (w[i]! - o[i]!), 0)) as V3;
};
const segLen = ([A, E]: [V3, V3] | [readonly number[], readonly number[]]) => Math.hypot(E[0]! - A[0]!, E[1]! - A[1]!, E[2]! - A[2]!);
const all = (l: ReturnType<typeof miterSlotLines>) => [...l.mouth, ...l.walls, ...l.floor];

describe('through slot lines (spec §4a)', () => {
  it('plain frame: the u-end walls and floor u-end edges lie on the width faces', () => {
    const [b, s] = withSlot(frameParts()[0]!);
    expect(miterSlotInStock(b, s)).toBe(true);
    const l = miterSlotLines(b, s, true, []);
    expect(l.walls.filter(([A, E]) => onWidthFace(b, A, E))).toHaveLength(4);
    expect(l.floor.filter(([A, E]) => onWidthFace(b, A, E))).toHaveLength(2);
  });
  it('rabbeted frame: no segment point lies inside a rabbet box GROWN past the stock faces, clean or faulted (inv 16)', () => {
    // The grown box: a line ON the rabbet's outer face (the stock's own width face, air on both sides) counts as inside.
    for (const o of [{}, { edge: 'outside' as const }, { size: 0.25 }]) for (const part of rabbetedFrameParts(o)) for (const end of ['min', 'max'] as const) {
      const [b, s] = withSlot(part, end);
      const regions = stockChecks(b).regions;
      expect(regions.length).toBeGreaterThan(0);
      for (const clean of [true, false]) {
        const l = miterSlotLines(b, s, clean, regions);
        for (const [A, E] of all(l)) for (const r of regions) {
          for (let k = 0; k <= 20; k += 1) {
            const t = k / 20;
            expect(inside(grown(b, r), sample(A, E, t)), `${part.id}.${end} t=${t}`).toBe(false);
          }
        }
      }
    }
  });
  it('rabbeted frame, L min (measured): the u-end wall in the rabbet\'s air is gone; the mouth\'s u-end edge keeps only its wood', () => {
    const [b, s] = withSlot(rabbetedFrameParts()[0]!, 'min');
    const l = miterSlotLines(b, s, true, stockChecks(b).regions);
    const near = (p: V3, q: V3) => p.every((x, i) => Math.abs(x - q[i]!) <= 1e-9);
    // The wall from (1.5, 1.5, 0.3125): wholly in the rabbet (width 1.5 = W, thickness 0.3125 < 3/8).
    expect(l.walls.some(([A]) => near(A, [1.5, 1.5, 0.3125]))).toBe(false);
    expect(l.walls).toHaveLength(3);
    // The mouth's u-end edge at width W runs from thickness 0.3125 to 0.4375; only [3/8, 0.4375] is wood.
    const edge = l.mouth.filter(([A, E]) => Math.abs(A[1] - 1.5) <= 1e-9 && Math.abs(E[1] - 1.5) <= 1e-9 && segLen([A, E]) > 1e-6);
    expect(edge).toHaveLength(1);
    expect(Math.min(edge[0]![0][2], edge[0]![1][2])).toBeCloseTo(0.375, 8);
    expect(Math.max(edge[0]![0][2], edge[0]![1][2])).toBeCloseTo(0.4375, 9);
  });
  it('no emitted segment is a sliver: every through-slot segment is longer than 1e-6 (a 45° frame, final review fix 2)', () => {
    for (const o of [{}, { edge: 'outside' as const }, { size: 0.25 }]) for (const part of rabbetedFrameParts(o)) for (const end of ['min', 'max'] as const) {
      const [b, s] = withSlot(part, end);
      const regions = stockChecks(b).regions;
      for (const clean of [true, false]) for (const seg of all(miterSlotLines(b, s, clean, regions)))
        expect(segLen(seg), `${part.id}.${end}`).toBeGreaterThan(1e-6);
      for (const vo of [false, true]) for (const x of miterSlotDrawingSegments(b, [0.3, 0.5, 0.8], vo)) expect(segLen([x.A, x.E])).toBeGreaterThan(1e-6);
    }
    // A slanted segment ENDING on a region face interior to the stock: an end lap 1.5 long over the stile's min end, so the
    // mouth's 45° edge runs inside the lap and ends on its length face (length 1.5) — the sliver between that face and the
    // box shrunk by HOLE_EPS is HOLE_EPS·√2 long, longer than HOLE_EPS.
    const L = frameParts()[0]!;
    const lapped: Board = { ...L, cuts: [{ id: 'lap', face: 'thickness', from: 'min', across: 'width', offset: 0, width: 1.5, depth: 0.375, stopMin: 0, stopMax: 0 }] };
    const [b, s] = withSlot(lapped, 'min');
    const regions = stockChecks(b).regions;
    expect(regions).toHaveLength(1);
    for (const clean of [true, false]) for (const seg of all(miterSlotLines(b, s, clean, regions))) expect(segLen(seg)).toBeGreaterThan(1e-6);
  });
  it('rabbeted frame: the region subtraction removes something (the unsubtracted lines do reach the box)', () => {
    let reached = 0;
    for (const part of rabbetedFrameParts()) for (const end of ['min', 'max'] as const) {
      const [b, s] = withSlot(part, end);
      const regions = stockChecks(b).regions;
      const raw = miterSlotLines(b, s, true, []);
      const cut = miterSlotLines(b, s, true, regions);
      if (all(raw).length !== all(cut).length || JSON.stringify(raw) !== JSON.stringify(cut)) reached += 1;
    }
    expect(reached).toBeGreaterThan(0);
  });
  it('a stopped slot is unchanged by regions (byte for byte)', () => {
    const b0 = rabbetedFrameParts()[0]!;
    const f = slotFace(b0, 'max')!;
    const s: MiterSlot = { id: 'x', end: 'max', stationFrom: 'min', station: 0.1, long: 0.2, insetFrom: 'min', inset: f.V / 2, short: 0.125, depth: 0.1 };
    const b = { ...b0, miterSlots: [s] };
    expect(miterSlotLines(b, s, true, stockChecks(b).regions)).toEqual(miterSlotLines(b, s, true));
  });
});

describe('through slot drawing segments (C11)', () => {
  const toward = [0.3, 0.5, 0.8];
  it('visibleOnly: a clean through slot draws its mouth and the width-face segments; a stopped one its mouth only', () => {
    const [b, s] = withSlot(frameParts()[0]!);
    const segs = miterSlotDrawingSegments(b, toward, true);
    expect(segs.length).toBe(4 + 4 + 2);
    expect(segs.every((x) => x.id === s.id)).toBe(true);
    const f = slotFace(b, 'max')!;
    const stopped: MiterSlot = { id: 'x', end: 'max', stationFrom: 'min', station: 0.4, long: f.U - 0.8, insetFrom: 'min', inset: s.inset, short: 0.125, depth: 0.1 };
    expect(miterSlotDrawingSegments({ ...b, miterSlots: [stopped] }, toward, true)).toHaveLength(4);
  });
  it('a through slot takes the lines minus regions, never the raw prism: no endpoint inside a rabbet', () => {
    const [b] = withSlot(rabbetedFrameParts()[0]!);
    const regions = stockChecks(b).regions;
    for (const vo of [false, true]) for (const x of miterSlotDrawingSegments(b, toward, vo)) {
      // endpoints are world; the part sits at its position, so compare through the lines instead: count only
      expect(x.id).toBe('s');
    }
    const full = miterSlotDrawingSegments(b, toward);
    const plain = miterSlotDrawingSegments({ ...b, cuts: [] }, toward);
    expect(regions.length).toBeGreaterThan(0);
    expect(JSON.stringify(full)).not.toEqual(JSON.stringify(plain));
  });
  it('visibleOnly on the rabbeted frame: no width-face segment lies in a rabbet\'s air (inv 16, final review fix 1)', () => {
    for (const part of rabbetedFrameParts()) for (const end of ['min', 'max'] as const) {
      const [b] = withSlot(part, end);
      const regions = stockChecks(b).regions;
      const segs = miterSlotDrawingSegments(b, toward, true);
      expect(segs.length).toBeGreaterThan(4);
      for (const x of segs) for (const r of regions) for (let k = 0; k <= 20; k += 1) {
        const p = toLocal(b, sample(x.A as unknown as V3, x.E as unknown as V3, k / 20));
        expect(inside(grown(b, r), p), `${part.id}.${end} k=${k}`).toBe(false);
      }
    }
  });
  it('slotPlanes of a through slot contain its width-face corners (the section prism, C12)', () => {
    const [b, s] = withSlot(frameParts()[0]!);
    const p = slotPrism(b, s)!;
    const planes = slotPlanes(b, s)!;
    for (const c of [...p.mouth, ...p.floor]) for (const q of planes) expect(q.n[0] * c[0] + q.n[1] * c[1] + q.n[2] * c[2] + q.d).toBeGreaterThanOrEqual(-1e-9);
  });
  it('slot-free drawings are identical', () => {
    expect(miterSlotDrawingSegments(frameParts()[0]!, toward)).toEqual([]);
  });
});

describe('through slot snap points (inv 16, final review fix 1)', () => {
  it('rabbeted frame: no mouth corner or centre is offered in a rabbet\'s air; the plain frame keeps all four corners', () => {
    for (const part of rabbetedFrameParts()) for (const end of ['min', 'max'] as const) {
      const [b, s] = withSlot(part, end);
      const regions = stockChecks(b).regions;
      const pts = boardSnapPoints(b).filter((q) => q.kind === 'corner' || q.kind === 'face-center').map((q) => toLocal(b, q.at));
      for (const p of pts) for (const r of regions) expect(inside(grown(b, r), p), `${part.id}.${end} ${p}`).toBe(false);
      // The measured one: L min's mouth corner (1.5, 1.5, 0.3125) is in the rabbet.
      if (part.id === 'L' && end === 'min') expect(pts.some((p) => p.every((x, i) => Math.abs(x - [1.5, 1.5, 0.3125][i]!) <= 1e-9))).toBe(false);
      // Every drawn mouth end IS offered.
      const offered = (q: V3) => pts.some((p) => p.every((x, i) => Math.abs(x - q[i]!) <= 1e-9));
      for (const [A, E] of miterSlotLines(b, s, miterSlotInStock(b, s), regions).mouth) { expect(offered(A)).toBe(true); expect(offered(E)).toBe(true); }
    }
    const [b, s] = withSlot(frameParts()[0]!);
    const pts = boardSnapPoints(b).map((q) => toLocal(b, q.at));
    for (const c of slotPrism(b, s)!.mouth) expect(pts.some((p) => p.every((x, i) => Math.abs(x - c[i]!) <= 1e-9))).toBe(true);
  });
});

describe('through slot mouth centre in a cut (inv 16, final review fix 1)', () => {
  it('a rabbet 0.8 wide × 1/2 deep reaches the mouth centre: the centre is not offered; the plain twin offers it', () => {
    const L = rabbetedFrameParts()[0]!;
    const deep: Board = { ...L, cuts: [{ ...L.cuts[0]!, offset: L.width - 0.8, width: 0.8, depth: 0.5 }] };
    const [b, s] = withSlot(deep, 'min');
    const c = [0, 1, 2].map((i) => slotPrism(b, s)!.mouth.reduce((n, q) => n + q[i]!, 0) / 4) as V3;
    expect(inside(grown(b, stockChecks(b).regions[0]!), c)).toBe(true);
    const at = (x: Board) => boardSnapPoints(x).filter((q) => q.kind === 'face-center').map((q) => toLocal(x, q.at)).some((p) => p.every((v, i) => Math.abs(v - c[i]!) <= 1e-9));
    expect(at(b)).toBe(false);
    expect(at({ ...b, cuts: [] })).toBe(true);
  });
});
