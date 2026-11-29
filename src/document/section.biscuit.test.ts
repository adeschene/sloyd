import { describe, expect, it } from 'vitest';
import { createBoard, miterCut, type Board } from './document';
import { keptHalfSpace } from './angleCuts';
import { biscuitLens, slotFace } from './miterSlots';
import { biscuitArcRadius, biscuitSpec } from './biscuitModel';
import { miterSlotFaults } from './miterSlotFaults';
import { sectionCaps, type Section } from './section';
import { fromWorld } from './snapPoints';
import { slopeOf } from './lean';
import type { V3 } from './angleCuts';
import type { MiterSlot } from './types';

/*
 * Biscuits Task 4 (biscuits spec §3.1, §5; inv 51): a section cap subtracts a biscuit slot's DRAWN lens (what a person sees cut
 * away), never the judged lens (the deciders') and never the box; both cap sites — `sectionCaps`' local path and its leaning path
 * — and the plane-reaches-it bound, which reads the lens. A slot without `biscuit` is cut as before (pinned here and in
 * `section.test.ts`).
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
const plainOf = (s: MiterSlot): MiterSlot => { const { biscuit: _b, ...rest } = s; return rest; };

/** A biscuit slot centred on `b`'s max-end miter face at the #10's numbers. */
function centred(b: Board): MiterSlot {
  const sp = biscuitSpec('10');
  const f = slotFace(b, 'max')!;
  return { id: 'b1', end: 'max', stationFrom: 'min', station: (f.U - sp.long) / 2, long: sp.long, insetFrom: 'min', inset: (f.V - sp.short) / 2, short: sp.short, depth: sp.depth, biscuit: '10' };
}

/**
 * The cap outline's vertices inside slot `s` (part-local): deeper than the miter face, no deeper than `depth`, within the
 * chord's run along u and the kerf along v. Each with its distance from the arc's axis (the line along v through its centre)
 * and its depth from the face.
 */
function slotVertices(b: Board, s: MiterSlot, outline: readonly (readonly (readonly number[])[])[]) {
  const f = slotFace(b, s.end)!;
  const lens = biscuitLens(b, s, 'drawn')!;
  const A = lens.near[0]!;
  const r = biscuitArcRadius(s.long!, s.depth);
  const centre: V3 = [0, 1, 2].map((i) => A[i]! + (s.long! / 2) * f.u[i]! + (s.depth - r) * f.n[i]!) as V3;
  const h = keptHalfSpace(b, b.angleCuts[0]!)!;
  const out: { axis: number; deep: number }[] = [];
  for (const p of outline.flat()) {
    const q = fromWorld(b, p);
    const l: V3 = [q.length, q.width, q.thickness];
    const deep = dot(h.n, l) + h.d;
    const along = dot(sub(l, A), f.u);
    const across = dot(sub(l, A), f.v);
    if (deep <= 1e-7 || deep > s.depth + 1e-6 || along < -1e-6 || along > s.long! + 1e-6 || across < -1e-6 || across > s.short + 1e-6) continue;
    const d = sub(l, centre);
    const t = dot(d, f.v);
    out.push({ axis: Math.hypot(d[0] - t * f.v[0], d[1] - t * f.v[1], d[2] - t * f.v[2]), deep });
  }
  return { r, out };
}

describe('sectionCaps: a biscuit slot (local path)', () => {
  // A 20 × 2 × 3/4" rail (length on x, thickness on y, width on z), its max end frame-mitered at 45°: the blade's plane (u, n)
  // is level, so a Top cut at mid-thickness slices the slot square to its kerf and shows the arc itself.
  const rail = (over: Partial<Board> = {}): Board => {
    const b = createBoard({ id: 'rl', length: 20, width: 2, thickness: 0.75, position: [0, 0, 0] });
    return { ...b, angleCuts: [{ id: 'm', ...miterCut({ end: 'max', across: 'width', longSide: 'min', ratio: 1 }, b) }], ...over };
  };
  const S = centred(rail());
  const mid: Section = { axis: 'top', at: 0.375, flip: false };

  it('the fixture is fault-free', () => {
    expect(miterSlotFaults(rail({ miterSlots: [S] }), S)).toEqual([]);
  });
  it('the cap loses the DRAWN lens: its area to 1e-6, every outline vertex in the slot ON the arc (1e-9), the deepest at `depth`', () => {
    const b = rail({ miterSlots: [S] });
    const plain = sectionCaps(rail(), mid)!;
    const cut = sectionCaps(b, mid)!;
    const lens = biscuitLens(b, S, 'drawn')!;
    // The drawn segment's area in its own plane: the near polygon (part-local, a rigid map from world here).
    const segment = area(lens.near as P3[]);
    expect(totalArea(plain.pieces as P3[][]) - totalArea(cut.pieces as P3[][])).toBeCloseTo(segment, 6);
    const { r, out } = slotVertices(b, S, cut.outline);
    expect(out.length).toBeGreaterThanOrEqual(lens.near.length - 2);
    for (const v of out) expect(Math.abs(v.axis - r)).toBeLessThanOrEqual(1e-9);
    expect(Math.abs(Math.max(...out.map((v) => v.deep)) - S.depth)).toBeLessThanOrEqual(1e-9);
  });
  it('a spline slot of the #10\'s numbers still loses its box: long × depth (pinned; a 3" rail, where the box stays in the wood)', () => {
    const wide = (over: Partial<Board> = {}): Board => {
      const b = createBoard({ id: 'rl3', length: 20, width: 3, thickness: 0.75, position: [0, 0, 0] });
      return { ...b, angleCuts: [{ id: 'm', ...miterCut({ end: 'max', across: 'width', longSide: 'min', ratio: 1 }, b) }], ...over };
    };
    const plain = plainOf(centred(wide()));
    expect(miterSlotFaults(wide({ miterSlots: [plain] }), plain)).toEqual([]);
    const removed = totalArea(sectionCaps(wide(), mid)!.pieces as P3[][]) - totalArea(sectionCaps(wide({ miterSlots: [plain] }), mid)!.pieces as P3[][]);
    expect(removed).toBeCloseTo(plain.long! * plain.depth, 6);
  });
  it('the cap cache tells a biscuit slot from a spline slot of the same id and numbers', () => {
    const a = totalArea(sectionCaps(rail({ miterSlots: [plainOf(S)] }), mid)!.pieces as P3[][]);
    const b = totalArea(sectionCaps(rail({ miterSlots: [S] }), mid)!.pieces as P3[][]);
    expect(b - a).toBeGreaterThan(0.1 * S.long! * S.depth);
  });
});

describe('sectionCaps: a biscuit slot, the plane-reaches-it bound reads the lens', () => {
  // A 20 × 10 × 3/4" case side (length on x, thickness on y, width on z), its max end case-mitered: u runs along z, so a Front
  // cut (z) can pass just past the chord's end. A MAJOR arc (depth > long/2; faulted `size`, KEPT and drawn) bulges past the
  // chord's ends along u, outside `slotPrism`'s box: a plane through the bulge must still subtract it.
  const side = (over: Partial<Board> = {}): Board => {
    const b = createBoard({ id: 'cs-b', length: 20, width: 10, thickness: 0.75, position: [0, 0, 0] });
    return { ...b, angleCuts: [{ id: 'm', ...miterCut({ end: 'max', across: 'thickness', longSide: 'min', ratio: 1 }, b) }], ...over };
  };
  const f = slotFace(side(), 'max')!;
  const S: MiterSlot = { id: 'b1', end: 'max', stationFrom: 'min', station: 5, long: 0.2, insetFrom: 'min', inset: (f.V - 0.157) / 2, short: 0.157, depth: 0.15, biscuit: '0' };
  it('the bulge reaches past the chord end along u', () => {
    expect(miterSlotFaults(side({ miterSlots: [S] }), S)).toContain('size');
    const lens = biscuitLens(side({ miterSlots: [S] }), S, 'drawn')!;
    const zs = lens.near.map((p) => p[1]!);   // width is the local y here; u runs along it
    expect(Math.max(...zs)).toBeGreaterThan(Math.max(lens.mouth[0][1], lens.mouth[1][1]) + 0.005);
  });
  it('a Front cut through the bulge, past the chord\'s end, still cuts the slot out', () => {
    const lens = biscuitLens(side({ miterSlots: [S] }), S, 'drawn')!;
    const chordEnd = Math.max(lens.mouth[0][1], lens.mouth[1][1]);
    const s: Section = { axis: 'front', at: chordEnd + 0.004, flip: false };
    const plain = totalArea(sectionCaps(side(), s)!.pieces as P3[][]);
    const cut = totalArea(sectionCaps(side({ miterSlots: [S] }), s)!.pieces as P3[][]);
    expect(plain - cut).toBeGreaterThan(1e-4);
  });
});

describe('sectionCaps: a biscuit slot (leaning path)', () => {
  // `section.test.ts`' leaning slotted part: upright 28 × 4 × 1 1/2 (length on y), leaned along x, its max end mitered across
  // the width; a #10 centred on the miter face, cut by a Top plane through it.
  const leaning = (over: Partial<Board> = {}): Board => {
    const base = createBoard({ id: 'lean-bis', length: 28, width: 4, thickness: 1.5, posture: 'upright', position: [1, 0, 2] });
    return { ...base, angleCuts: [{ id: 'm', ...miterCut({ end: 'max', across: 'width', longSide: 'min', ratio: 1 }, base) }], lean: { x: slopeOf(8), z: 0, face: 'width' }, ...over };
  };
  const S = centred(leaning());
  const top: Section = { axis: 'top', at: 26, flip: false };
  it('the cap loses the slot, and every cut vertex in it lies inside the DRAWN arc (never on the judged lens outside it)', () => {
    const b = leaning({ miterSlots: [S] });
    const plain = sectionCaps(leaning(), top)!;
    const cut = sectionCaps(b, top)!;
    expect(totalArea(plain.pieces as P3[][]) - totalArea(cut.pieces as P3[][])).toBeGreaterThan(0.01);
    const { r, out } = slotVertices(b, S, cut.outline);
    expect(out.length).toBeGreaterThan(0);
    for (const v of out) expect(v.axis).toBeLessThanOrEqual(r + 1e-9);
    // Some vertex lies on an arc side (near r), so the bound above is a real test of the arc, not only of the mouth's.
    expect(Math.max(...out.map((v) => v.axis))).toBeGreaterThan(r - 0.01);
  });
});
