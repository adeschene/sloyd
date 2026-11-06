import { describe, expect, it } from 'vitest';
import { createBoard } from './document';
import { defaultHole } from './holes';
import { faceBiscuitLens, faceSlotFace } from './biscuitSlots';
import { biscuitSlotFaults } from './biscuitSlotFaults';
import { biscuitArcRadius, biscuitSpec } from './biscuitModel';
import { sectionCaps, type Section } from './section';
import { fromWorld } from './snapPoints';
import { slopeOf } from './lean';
import type { V3 } from './angleCuts';
import type { BiscuitSlot, Board } from './types';

/*
 * Butt biscuits Task 4 (spec §5; inv 51): a section cap subtracts a FACE biscuit slot's DRAWN lens (what a person sees cut away),
 * never the judged lens and never the box; the cap's outline follows the arc; the plane-reaches-it bound reads the lens; the cap
 * cache tells a slotted part from a slot-free one of the same id.
 */

type P3 = [number, number, number];
const area = (poly: readonly P3[]) => {
  let x = 0, y = 0, z = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i]!, b = poly[(i + 1) % poly.length]!;
    x += (a[1] - b[1]) * (a[2] + b[2]); y += (a[2] - b[2]) * (a[0] + b[0]); z += (a[0] - b[0]) * (a[1] + b[1]);
  }
  return Math.hypot(x, y, z) / 2;
};
const totalArea = (pieces: readonly P3[][]) => pieces.reduce((s, p) => s + area(p), 0);
const sub = (a: readonly number[], b: readonly number[]): V3 => [a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!];
const dot = (a: readonly number[], b: readonly number[]) => a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!;

const SP = biscuitSpec('20');
/** A 30 × 11 1/4 × 3/4" side (length on x, thickness on y, width on z) with a #20 centred on its length-min end. */
const side = (over: Partial<Board> = {}): Board => ({ ...createBoard({ id: 'fs', length: 30, width: 11.25, thickness: 0.75, position: [0, 0, 0] }), ...over });
const S: BiscuitSlot = {
  id: 'f1', face: 'length', from: 'min', along: 'width', alongFrom: 'min', station: (11.25 - SP.long) / 2, long: SP.long,
  acrossFrom: 'min', inset: (0.75 - SP.short) / 2, short: SP.short, depth: SP.depth, biscuit: '20',
};
const slotted = (s: BiscuitSlot = S) => side({ biscuitSlots: [s] });
const mid: Section = { axis: 'top', at: 0.375, flip: false };

/** The cap outline's vertices inside slot `S` (part-local): deeper than the face, no deeper than `depth`, within the chord's run;
 *  each with its distance from the arc's axis and its depth, and the arc's radius. */
function slotVertices(b: Board, outline: readonly (readonly (readonly number[])[])[]) {
  const lens = faceBiscuitLens(b, S, 'drawn');
    const f = faceSlotFace(b, S);
    const r = biscuitArcRadius(S.long, S.depth);
    const A = lens.near[0]!;
    const centre: V3 = [0, 1, 2].map((i) => A[i]! + (S.long / 2) * f.u[i]! + (S.depth - r) * f.n[i]!) as V3;
    const out: { axis: number; deep: number }[] = [];
    for (const p of outline.flat()) {
      const q = fromWorld(b, p);
      const l: V3 = [q.length, q.width, q.thickness];
      const deep = dot(f.n, sub(l, A));
      const along = dot(sub(l, A), f.u);
      if (deep <= 1e-7 || deep > S.depth + 1e-6 || along < -1e-6 || along > S.long + 1e-6) continue;
      const d = sub(l, centre);
      const t = dot(d, f.v);
      out.push({ axis: Math.hypot(d[0] - t * f.v[0], d[1] - t * f.v[1], d[2] - t * f.v[2]), deep });
    }
  return { r, out };
}


describe('sectionCaps: a face biscuit slot', () => {
  it('the fixture is fault-free', () => {
    expect(biscuitSlotFaults(slotted(), S)).toEqual([]);
  });
  it('a Top cut at mid-thickness loses the DRAWN lens: its area to 1e-6, every outline vertex in the slot ON the arc (1e-9), the deepest at `depth`', () => {
    const b = slotted();
    const plain = sectionCaps(side(), mid)!;
    const cut = sectionCaps(b, mid)!;
    const lens = faceBiscuitLens(b, S, 'drawn');
    expect(totalArea(plain.pieces as P3[][]) - totalArea(cut.pieces as P3[][])).toBeCloseTo(area(lens.near as P3[]), 6);
    const { r, out } = slotVertices(b, cut.outline);
    expect(out.length).toBeGreaterThanOrEqual(lens.near.length - 2);
    for (const v of out) expect(Math.abs(v.axis - r)).toBeLessThanOrEqual(1e-9);
    expect(Math.abs(Math.max(...out.map((v) => v.deep)) - S.depth)).toBeLessThanOrEqual(1e-9);
  });
  it('a plane that also meets a bore still cuts the slot out, the outline on the arc (the plane-reaches-it bound reads the lens)', () => {
    const bore = { ...defaultHole(side()), id: 'h1', face: 'thickness' as const, from: 'max' as const, depth: 'through' as const, along: 'length' as const, alongFrom: 'min' as const, station: 10, acrossFrom: 'min' as const, inset: 5 };
    const b = slotted();
    const drilled = { ...b, holes: [bore] };
    const plain = totalArea(sectionCaps({ ...side(), holes: [bore] }, mid)!.pieces as P3[][]);
    const cut = sectionCaps(drilled, mid)!;
    expect(plain - totalArea(cut.pieces as P3[][])).toBeCloseTo(area(faceBiscuitLens(b, S, 'drawn').near as P3[]), 6);
    const { r, out } = slotVertices(drilled, cut.outline);
    expect(out.length).toBeGreaterThan(4);
    for (const v of out) expect(Math.abs(v.axis - r)).toBeLessThanOrEqual(1e-9);
  });
  it('a Front cut through the middle of the chord loses the kerf: depth × short (the lens\' full depth), not the box above it', () => {
    const b = slotted();
    const front: Section = { axis: 'front', at: S.station + S.long / 2, flip: false };
    const removed = totalArea(sectionCaps(side(), front)!.pieces as P3[][]) - totalArea(sectionCaps(b, front)!.pieces as P3[][]);
    expect(removed).toBeCloseTo(S.depth * S.short, 6);
  });
  it('a Front cut a quarter of the way along the chord loses LESS than the box (the lens, not the prism)', () => {
    const b = slotted();
    const front: Section = { axis: 'front', at: S.station + S.long / 4, flip: false };
    const removed = totalArea(sectionCaps(side(), front)!.pieces as P3[][]) - totalArea(sectionCaps(b, front)!.pieces as P3[][]);
    expect(removed).toBeGreaterThan(0.5 * S.depth * S.short);
    expect(removed).toBeLessThan(S.depth * S.short - 1e-3);
  });
  it('a Front cut past the chord\'s end loses nothing', () => {
    const front: Section = { axis: 'front', at: S.station + S.long + 0.01, flip: false };
    expect(totalArea(sectionCaps(slotted(), front)!.pieces as P3[][])).toBeCloseTo(totalArea(sectionCaps(side(), front)!.pieces as P3[][]), 9);
  });
  it('the cap cache tells a slotted part from a slot-free one of the same id, in either order', () => {
    const a = totalArea(sectionCaps(slotted(), mid)!.pieces as P3[][]);
    const b = totalArea(sectionCaps(side(), mid)!.pieces as P3[][]);
    expect(b - a).toBeGreaterThan(0.1);
    expect(totalArea(sectionCaps(slotted(), mid)!.pieces as P3[][])).toBeCloseTo(a, 9);
    // A deeper slot of the same id is another cap, not the cached one.
    const deeper = totalArea(sectionCaps(slotted({ ...S, depth: S.depth * 1.1 }), mid)!.pieces as P3[][]);
    expect(deeper).toBeLessThan(a - 1e-4);
  });
  it('a slot-free part\'s cap is the whole 30 x 11 1/4 section', () => {
    expect(totalArea(sectionCaps(side(), mid)!.pieces as P3[][])).toBeCloseTo(30 * 11.25, 9);
  });
});

describe('sectionCaps: a face biscuit slot (leaning path)', () => {
  // An upright 28 x 4 x 1 1/2 leg (length on y), leaned along x, a #10 on its width-min EDGE centred across the thickness, 10" up;
  // cut by a Top plane through the slot.
  const sp = biscuitSpec('10');
  const leg = (over: Partial<Board> = {}): Board => ({
    ...createBoard({ id: 'lean-fb', length: 28, width: 4, thickness: 1.5, posture: 'upright', position: [1, 0, 2] }),
    lean: { x: slopeOf(8), z: 0, face: 'width' }, ...over,
  });
  const T: BiscuitSlot = { id: 'l1', face: 'width', from: 'min', along: 'length', alongFrom: 'min', station: 10, long: sp.long, acrossFrom: 'min', inset: (1.5 - sp.short) / 2, short: sp.short, depth: sp.depth, biscuit: '10' };
  const top: Section = { axis: 'top', at: 10 + sp.long / 2, flip: false };
  it('the cap loses the slot: more than nothing, less than the box (the lens, not the prism)', () => {
    const plain = totalArea(sectionCaps(leg(), top)!.pieces as P3[][]);
    const cut = totalArea(sectionCaps(leg({ biscuitSlots: [T] }), top)!.pieces as P3[][]);
    expect(plain - cut).toBeGreaterThan(0.01);
    expect(plain - cut).toBeLessThan(sp.depth * sp.short * 1.01);
  });
});
