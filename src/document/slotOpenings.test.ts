import { describe, expect, it } from 'vitest';
import { createDocument, worldParts } from './document';
import type { Board, MiterSlot } from './document';
import type { V3 } from './angleCuts';
import { miterSlotDrawingSegments } from './holeDrawing';
import { stockChecks } from './holeFaults';
import { dot } from './hulls';
import { miterSlotFaults, miterSlotInStock } from './miterSlotFaults';
import { miterSlotLines, slotFace, slotPlanes, slotStockPlanes } from './miterSlots';
import { slotDrawing } from './slotSolids';
import { FRAME, frameParts, rabbetedFrameParts } from './splineFixtures';
import { applySplines, splinePlan } from './splines';

// Fu 791: a through slot that opens into a rabbet or a groove draws its outline on that cut's faces.

const slotAt = (b: Board, end: 'min' | 'max', over: Partial<MiterSlot> = {}): [Board, MiterSlot] => {
  const s: MiterSlot = { id: 's', end, through: true, insetFrom: 'min', inset: (slotFace(b, end)!.V - 0.125) / 2, short: 0.125, depth: 0.375, ...over };
  const out = { ...b, miterSlots: [s] };
  expect(miterSlotFaults(out, s)).toEqual([]);
  return [out, s];
};
const openingsOf = (b: Board, s: MiterSlot) => slotDrawing(b, s, miterSlotInStock(b, s), stockChecks(b).regions).openings;
const L = () => frameParts()[0]!;
type RectCut = Board['cuts'][number];
const cut = (over: Partial<RectCut>): RectCut => ({ id: 'c', face: 'thickness', from: 'min', across: 'length', offset: 1.125, width: 0.375, depth: 0.375, stopMin: 0, stopMax: 0, ...over });
/** In the part's wood: in the stock, on the kept side of its miters, outside its one cut and its kerf. */
const inWood = (b: Board, s: MiterSlot, p: V3) => slotStockPlanes(b).every((h) => dot(h.n, p) + h.d >= 0)
  && !stockChecks(b).regions.some((r) => (['length', 'width', 'thickness'] as const).every((d, i) => p[i]! > r[d][0] && p[i]! < r[d][1]))
  && !slotPlanes(b, s)!.every((h) => dot(h.n, p) + h.d > 0);
const mid = ([a, z]: readonly [V3, V3]) => a.map((x, i) => (x + z[i]!) / 2) as V3;

describe('slot openings on a rectangular cut (fu 791)', () => {
  it('the rabbeted stile: the rabbet takes half the kerf: a wall and the floor on its side, the floor on its bottom', () => {
    const [b, s] = slotAt(rabbetedFrameParts()[0]!, 'min');
    const o = openingsOf(b, s);
    const at = (x: V3) => x.map((n) => Math.round(n * 1e4) / 1e4);
    const f = 0.375 * Math.SQRT2;   // the floor, along the length
    const r = (n: number) => Math.round(n * 1e4) / 1e4;
    const got = o.map(({ seg }) => seg.map(at).sort((p, q) => p[0]! - q[0]! || p[2]! - q[2]!));
    expect(got).toHaveLength(3);
    expect(got).toContainEqual([[1.125, 1.125, 0.3125], [r(1.125 + f), 1.125, 0.3125]]);
    expect(got).toContainEqual([[r(1.125 + f), 1.125, 0.3125], [r(1.125 + f), 1.125, 0.375]]);
    expect(got).toContainEqual([[r(1.125 + f), 1.125, 0.375], [r(1.5 + f), 1.5, 0.375]]);
  });

  it('every part and end: each line has wood behind its face and beside the kerf, air in front; the lines drawn before are unchanged', () => {
    for (const p of rabbetedFrameParts()) for (const end of ['min', 'max'] as const) {
      const [b, s] = slotAt(p, end);
      const regions = stockChecks(b).regions;
      const l = slotDrawing(b, s, true, regions);
      const { mouth, walls, floor } = miterSlotLines(b, s, true, regions);
      expect({ mouth: l.mouth, walls: l.walls, floor: l.floor }).toEqual({ mouth, walls, floor });
      expect(l.openings).toHaveLength(3);
      for (const { seg, n } of l.openings) {
        const m = mid(seg);
        const near = [-1, 1].flatMap((g) => [0, 1, 2].filter((i) => n[i] === 0).map((i) => m.map((x, k) => x - 1e-3 * n[k]! + (k === i ? g * 2e-3 : 0)) as V3));
        expect(near.some((q) => inWood(b, s, q))).toBe(true);
        expect(near.some((q) => !inWood(b, s, q))).toBe(true);   // the kerf's side of the line
        expect(inWood(b, s, m.map((x, k) => x + 1e-3 * n[k]!) as V3)).toBe(false);
      }
    }
  });

  it('a groove right through the kerf: a U on each of its two sides', () => {
    const [b, s] = slotAt({ ...L(), cuts: [cut({ offset: 0.6, width: 0.25, depth: 0.5 })] }, 'min');
    const o = openingsOf(b, s);
    expect(o).toHaveLength(6);
    for (const w of [0.6, 0.85]) expect(o.filter(({ seg }) => seg.every((x) => Math.abs(x[1] - w) < 1e-6))).toHaveLength(3);
  });

  it('two cuts side by side, one deeper: each line looks into the cut whose face it is on', () => {
    const shallow = cut({ id: 'a', offset: 0.35, width: 0.25, depth: 0.36 }), deep = cut({ id: 'b', offset: 0.6, width: 0.25, depth: 0.5 });
    for (const cuts of [[shallow, deep], [deep, shallow]]) {
      const [b, s] = slotAt({ ...L(), cuts }, 'min');
      const o = openingsOf(b, s).filter(({ seg }) => seg.every((x) => Math.abs(x[1] - 0.6) < 1e-6));
      expect(o.length).toBeGreaterThan(0);
      expect(o.every(({ n }) => n[1] === 1)).toBe(true);   // the step between them, seen from the deeper one
    }
  });

  it('a cut flush with a wall of the kerf draws no line twice; one that stops at the kerf, or beside it, none', () => {
    const open = (depth: number) => { const [b, s] = slotAt({ ...L(), cuts: [cut({ depth })] }, 'min'); return openingsOf(b, s).length; };
    expect(open(0.4375)).toBe(2);   // the rabbet's bottom is the kerf's far wall: that edge is a line already
    expect(open(0.3125)).toBe(0);
    expect(open(0.25)).toBe(0);
    const [b, s] = slotAt(L(), 'min');
    expect(openingsOf(b, s)).toEqual([]);
  });

  it('drawings: always with hidden lines; without, only where the rabbet faces the viewer', () => {
    const [b, s] = slotAt(rabbetedFrameParts()[0]!, 'min');   // the rabbet at the back (world z min), on the inside (+x)
    const count = (toward: number[], visibleOnly: boolean) => miterSlotDrawingSegments(b, toward, visibleOnly).length;
    const l = slotDrawing(b, s, true, stockChecks(b).regions);
    const [all, seen] = [l.mouth.length + l.walls.length + l.floor.length, l.mouth.length + l.exits.length];
    expect(count([0, 0, 1], false)).toBe(all + 3);
    expect(count([-0.4, 0.4, 0.8], true)).toBe(seen);        // from the front, outside: neither face
    expect(count([0, 0, -1], true)).toBe(seen + 1);          // from the back: the bottom's line alone
    expect(count([0.4, 0.4, -0.8], true)).toBe(seen + 3);
  });

  it('two rows of splines: the row inside the rabbet and the row beyond it', () => {
    const doc = { ...createDocument('r'), boards: rabbetedFrameParts() };
    const p = splinePlan(doc, FRAME, { count: 1, kerf: null, depth: null, stops: [null, null], through: true, material: null, rows: 2 });
    if (typeof p === 'string') throw new Error(p);
    const b = worldParts(applySplines(doc, p)).find((x) => x.id === 'L')!;
    expect(b.miterSlots!.filter((s) => s.end === 'min').map((s) => openingsOf(b, s).length)).toEqual([3, 0]);
  });

  it('a slot with a fault draws none', () => {
    const [b, s] = slotAt(rabbetedFrameParts()[0]!, 'min');
    expect(slotDrawing(b, s, false, stockChecks(b).regions).openings).toEqual([]);
  });
});
