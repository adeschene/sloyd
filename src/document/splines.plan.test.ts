import { describe, expect, it } from 'vitest';
import { createBoard, createDocument } from './document';
import { BOX, boxParts, FRAME, frameParts, rabbetedFrameParts, rail, scarf, SLEEVE, sleeveParts } from './splineFixtures';
import type { Board, Definition, MiterSlot, SloydDocument } from './document';
import { miterCut, miterLongSide } from './angleCuts';
import { endFacing } from './geometry';
import { flatDocument, worldParts } from './tree';
import { slotFace, slotPrism } from './miterSlots';
import { miterSlotFaults } from './miterSlotFaults';
import { toWorld } from './snapPoints';
import { applySplines, miterCorners, splineJoints, splineOf, splinePlan, type MiterCorner, type SplineFields, type SplinePlan } from './splines';
import {
  splineCutInTheWay, splineDifferentWays, splineLeaning, splineMeetsAt, splineThroughLengths, splineThroughMeets, splineTwoParts, SPLINE_COUNT,
  SPLINE_MATERIAL_UNKNOWN, SPLINE_NO_CORNER, SPLINE_SIZE_POSITIVE, splinedThroughNote,
} from './splineText';
import type { HoleRow } from './types';
import { clippedRegion } from './cuts';

// Splined miters spec §7 (Task 7): the corners, the Auto values (C10–C12) and the plan (C13, C14), on `splineFixtures.ts`.

const docOf = (boards: Board[], over: Partial<SloydDocument> = {}): SloydDocument => ({ ...createDocument('Frame'), boards, ...over });
const AUTO: SplineFields = { count: 1, kerf: null, depth: null, stops: [null, null], through: false, material: null };
const METRIC = { units: { display: 'metric-mm', precision: 16 } } as const;
/** The planner's slot-length snap (Task 9 fix round 1, the controller's ruling): DOWN to 1/16" (`per` 16) or 1 mm (`per` 25.4),
 *  the planner's own `floorTo` tolerance. The remainder lands at the `stops[1]` end. */
const snap = (x: number, per = 16) => Math.floor(x * per + 1e-9) / per;
const runOf = (doc: SloydDocument, a: string, b: string) => {
  const [c] = miterCorners(flatDocument(doc), [a, b]) as MiterCorner[];
  return c!.run[1] - c!.run[0];
};
function planOf(doc: SloydDocument, ids: readonly string[], f: SplineFields = AUTO): SplinePlan {
  const p = splinePlan(doc, ids, f);
  if (typeof p === 'string') throw new Error(p);
  return p;
}
const slotsOf = (p: SplinePlan, id: string): MiterSlot[] => p.parts.get(id)!.miterSlots!;
const pairsOf = (doc: SloydDocument, ids: readonly string[]) => {
  const m = miterCorners(flatDocument(doc), ids);
  if (typeof m === 'string') throw new Error(m);
  return m.map((c) => `${c.a}.${c.endA}-${c.b}.${c.endB}`);
};

/** The slot's mouth along the line from world point `from` toward `to` (the face's long axis, in the world): [near, far]. */
function along(b: Board, s: MiterSlot, from: readonly number[], to: readonly number[]): [number, number] {
  const d = [to[0]! - from[0]!, to[1]! - from[1]!, to[2]! - from[2]!];
  const n = Math.hypot(...d);
  const ts = slotPrism(b, s)!.mouth.map((p) => {
    const w = toWorld(b, { length: p[0], width: p[1], thickness: p[2] });
    return ((w[0] - from[0]!) * d[0]! + (w[1] - from[1]!) * d[1]! + (w[2] - from[2]!) * d[2]!) / n;
  });
  return [Math.min(...ts), n - Math.max(...ts)];
}

describe('miterCorners (spec §7.1)', () => {
  it('the 4-part frame: 4 corners, each end in one', () => {
    expect(pairsOf(docOf(frameParts()), FRAME)).toEqual(['L.max-T.min', 'L.min-B.min', 'R.max-T.max', 'R.min-B.max']);
  });

  it('a 4-sided box of case miters: 4 corners', () => {
    expect(pairsOf(docOf(boxParts(0.75)), BOX)).toHaveLength(4);
  });

  it('a collinear 45° scarf counts (and its run is A\'s whole face)', () => {
    const doc = docOf(scarf(1));
    const m = miterCorners(flatDocument(doc), ['A', 'B']);
    expect(m).toEqual([{ a: 'A', b: 'B', endA: 'max', endB: 'min', run: [0, slotFace(doc.boards[0] as Board, 'max')!.U], first: 0 }]);
  });

  it('only selected parts count; no corner at all is an empty list', () => {
    expect(pairsOf(docOf(frameParts()), ['L', 'T'])).toEqual(['L.max-T.min']);
    expect(pairsOf(docOf(frameParts()), ['L', 'R'])).toEqual([]);
  });

  it('an end meeting two parts refuses', () => {
    const boards = [...frameParts(), { ...rail('T', 'Top', true), id: 'T2', name: 'Top copy' }];
    expect(miterCorners(flatDocument(docOf(boards)), [...FRAME, 'T2'])).toBe(splineTwoParts('Left', 'max'));
  });

  it('a coplanar pair whose faces only touch (no positive overlap) is skipped, never refused (here: a leaning stile)', () => {
    // The rail slid down its own miter plane by one face length: its face meets the stile's at the short point only.
    const [L] = frameParts();
    const T = rail('T', 'Top', true);
    const slid = { ...T, position: [1.5, 9, 0] as [number, number, number] };
    const leaning = { ...L!, lean: { x: 1e-12, z: 0, face: 'width' as const } };
    expect(miterCorners(flatDocument(docOf([leaning, slid])), ['L', 'T'])).toEqual([]);
    expect(miterCorners(flatDocument(docOf([leaning, T])), ['L', 'T'])).toBe(splineLeaning('Left'));   // overlapping: refused
  });

  it('a frame-type miter against a case-type one refuses: "…a spline needs both mitered the same way"', () => {
    // The left stile modelled with its thickness (1.5, along X) larger than its width (3/4, along Z): its miter runs along its
    // thickness (a case miter), on the same plane as the rail's frame miter, so its u (its width, world Z) is square to the rail's.
    const b = createBoard({ id: 'L', name: 'Left', posture: 'upright', rotation: 90, position: [0, 0, 0], length: 12, width: 0.75, thickness: 1.5 });
    const L = { ...b, angleCuts: [{ id: 'm', ...miterCut({ end: endFacing(b, 1, 1), across: 'thickness', longSide: endFacing(b, 0, -1), ratio: 1 }, b) }] };
    expect(miterCorners(flatDocument(docOf([L, rail('T', 'Top', true)])), ['L', 'T'])).toBe(splineDifferentWays('Left', 'thickness', 'Top', 'width'));
    expect(splineDifferentWays('Left', 'thickness', 'Top', 'width')).toBe('Left is mitered across its thickness and Top across its width — a spline needs both mitered the same way.');
  });
});

describe('the Auto values (spec §7.2, C10–C12): the measured numbers, exact', () => {
  it('3/4" frame stock at 45°: depth 3/8, kerf 1/8; stops 1/2 at the long-point end and 1/8 at the other', () => {
    const doc = docOf(frameParts());
    const p = planOf(doc, FRAME);
    for (const id of FRAME) for (const s of slotsOf(p, id)) {
      expect(s.depth).toBe(0.375);
      expect(s.short).toBe(0.125);
      expect(s.inset).toBe(0.3125);   // centred across the 3/4 face
    }
    // The left stile's top slot and the top rail's min slot, measured in the WORLD from the outer corner (the long points).
    const L = p.parts.get('L')!;
    const T = p.parts.get('T')!;
    const [long, short] = [[0, 12, 0], [1.5, 10.5, 0]];
    const run = runOf(doc, 'L', 'T');
    for (const [b, end] of [[L, 'max'], [T, 'min']] as const) {
      const slot = b.miterSlots!.find((s) => s.end === end)!;
      const [atLong, atShort] = along(b, slot, long, short);
      expect(atLong).toBeCloseTo(0.5, 12);
      // The slot's length snapped DOWN to 1/16"; the remainder joins the 1/8" stop at the short point.
      expect(slot.long).toBe(snap(run - 0.5 - 0.125));
      expect(atShort).toBeCloseTo(run - 0.5 - slot.long!, 12);
      expect(atShort).toBeGreaterThanOrEqual(0.125);
    }
    // The stile's u runs from its outer (long-point) edge, so its stored station is the stop itself, exactly.
    expect(L.miterSlots!.map((s) => s.station)).toEqual([0.5, 0.5]);
  });

  it('30°: 3/8 at the long-point end and 1/8 at the other (a scarf whose B face runs on past A\'s short point)', () => {
    const r = Math.tan(Math.PI / 6);
    const doc = docOf(scarf(r, 2));
    const p = planOf(doc, ['A', 'B']);
    const [a] = slotsOf(p, 'A');
    const U = slotFace(doc.boards[0] as Board, 'max')!.U;
    expect(a!.station).toBe(0.375);                         // A's u runs from its long point (width min)
    expect(a!.long).toBe(snap(U - 0.375 - 0.125));
    expect(a!.depth).toBe(0.375);
    // At 45° the same fixture gives 1/2 and 1/8; a plain scarf (both long points in the run) gives both stops at the long-point value.
    const [a45] = slotsOf(planOf(docOf(scarf(1, 2)), ['A', 'B']), 'A');
    const U45 = slotFace(scarf(1, 2)[0]!, 'max')!.U;
    expect([a45!.station, a45!.long]).toEqual([0.5, snap(U45 - 0.5 - 0.125)]);
    const [both] = slotsOf(planOf(docOf(scarf(r)), ['A', 'B']), 'A');
    expect(both!.station).toBe(0.375);
    expect(both!.long).toBe(snap(U - 0.375 - 0.375));
  });

  it('3/4" case at 45°: depth 3/8 (the wall it leaves is 0.0656"); 1/2" case: depth 3/16', () => {
    const p = planOf(docOf(boxParts(0.75)), BOX);
    for (const id of BOX) for (const s of slotsOf(p, id)) expect(s.depth).toBe(0.375);
    const half = planOf(docOf(boxParts(0.5)), BOX);
    for (const id of BOX) for (const s of slotsOf(half, id)) expect(s.depth).toBe(0.1875);
    // The 3/4 case's floor corner nearest a thickness face (the fault-free proof is the planner's own confirmation).
    const f = p.parts.get('f')!;
    const s = f.miterSlots![0]!;
    const floorT = slotPrism(f, s)!.floor.map((q) => q[2]);
    expect(Math.min(...floorT.map((t) => Math.min(t, 0.75 - t)))).toBeCloseTo(0.0656, 4);
  });

  it('metric: 3 mm kerf, whole-mm depth and stops (Review Focus 4)', () => {
    const mm = (n: number) => n / 25.4;
    const L0 = createBoard({ id: 'L', name: 'Left', posture: 'upright', position: [0, 0, 0], length: mm(300), width: mm(38), thickness: mm(19) });
    const L = { ...L0, angleCuts: [{ id: 'm', ...miterCut({ end: 'max', across: 'width', longSide: endFacing(L0, 0, -1), ratio: 1 }, L0) }] };
    const T0 = createBoard({ id: 'T', name: 'Top', posture: 'on-edge', position: [0, mm(300 - 38), 0], length: mm(300), width: mm(38), thickness: mm(19) });
    const T = { ...T0, angleCuts: [{ id: 'm', ...miterCut({ end: endFacing(T0, 0, -1), across: 'width', longSide: endFacing(T0, 1, 1), ratio: 1 }, T0) }] };
    const p = planOf(docOf([L, T], METRIC), ['L', 'T']);
    const [s] = slotsOf(p, 'L');
    expect(s!.short).toBe(mm(3));
    expect(s!.depth).toBe(mm(9));              // 19/2 = 9.5 mm, rounded DOWN
    expect(s!.station).toBe(mm(12));           // 9 mm at 45° + 3 mm, at the long point
    const U = slotFace(L, 'max')!.U;
    expect(s!.long).toBe(snap(U - mm(12) - mm(3), 25.4));  // whole mm; 3 mm (plus the snap's remainder) at the other end
    expect(s!.long! * 25.4).toBeCloseTo(Math.round(s!.long! * 25.4), 9);
  });

  it('metric, thick stock (30 mm): the 1/2" depth cap, rounded down to 12 mm', () => {
    const mm = (n: number) => n / 25.4;
    const L0 = createBoard({ id: 'L', name: 'Left', posture: 'upright', position: [0, 0, 0], length: mm(300), width: mm(50), thickness: mm(30) });
    const L = { ...L0, angleCuts: [{ id: 'm', ...miterCut({ end: 'max', across: 'width', longSide: endFacing(L0, 0, -1), ratio: 1 }, L0) }] };
    const T0 = createBoard({ id: 'T', name: 'Top', posture: 'on-edge', position: [0, mm(250), 0], length: mm(300), width: mm(50), thickness: mm(30) });
    const T = { ...T0, angleCuts: [{ id: 'm', ...miterCut({ end: endFacing(T0, 0, -1), across: 'width', longSide: endFacing(T0, 1, 1), ratio: 1 }, T0) }] };
    const p = planOf(docOf([L, T], METRIC), ['L', 'T']);
    for (const id of ['L', 'T']) expect(slotsOf(p, id)[0]!.depth).toBe(mm(12));   // 15 mm by T/2, capped at 12.7, floored
  });

  it('Count 3: each slot is (run − stopA − stopB) / 5 long, gaps one slot long, placed from the first', () => {
    const doc = docOf(frameParts());
    const p = planOf(doc, FRAME, { ...AUTO, count: 3 });
    const [{ run }] = miterCorners(flatDocument(doc), ['L', 'T']) as MiterCorner[] as [MiterCorner];
    const long = snap((run[1] - run[0] - 0.5 - 0.125) / 5);
    const top = slotsOf(p, 'L').filter((s) => s.end === 'max');
    expect(top.map((s) => s.long)).toEqual([long, long, long]);
    expect(top.map((s) => s.station)).toEqual([0, 1, 2].map((k) => 0.5 + 2 * k * long));
    expect(p.perCorner).toBe(3);
    expect(p.corners).toBe(4);
  });

  it('typed values are used as typed; one typed stop leaves the other Auto', () => {
    const p = planOf(docOf(frameParts()), FRAME, { count: 1, kerf: 0.25, depth: 0.25, stops: [0.75, null], through: false, material: null });
    const s = slotsOf(p, 'L').find((x) => x.end === 'max')!;
    expect([s.short, s.depth, s.station, s.inset]).toEqual([0.25, 0.25, 0.75, 0.25]);
    const U = slotFace(frameParts()[0]!, 'max')!.U;
    expect(s.long).toBe(snap(U - 0.75 - 0.125));
  });
});

describe('typed stops are PHYSICAL per corner (Task 7 fix round 1)', () => {
  it('a frame whose corners\' a parts have long points on DIFFERENT width sides: stops [3/4, Auto] land at the long point everywhere', () => {
    const doc = docOf(frameParts());
    // The stiles are each corner's `a`; the left one's long points are on its width min side, the right one's on its max.
    const [L, R] = doc.boards as Board[];
    expect([miterLongSide(L!.angleCuts[0]!, L!), miterLongSide(R!.angleCuts[0]!, R!)]).toEqual(['min', 'max']);
    const p = planOf(doc, FRAME, { ...AUTO, stops: [0.75, null] });
    // Each corner: the outer (long) point and the inner (short) point, world, and its two parts.
    const corners: [string, string, number[], number[]][] = [
      ['L', 'T', [0, 12, 0], [1.5, 10.5, 0]], ['L', 'B', [0, 0, 0], [1.5, 1.5, 0]],
      ['R', 'T', [12, 12, 0], [10.5, 10.5, 0]], ['R', 'B', [12, 0, 0], [10.5, 1.5, 0]],
    ];
    for (const [a, b, outer, inner] of corners) {
      for (const id of [a, b]) {
        const part = p.parts.get(id)!;
        const slot = part.miterSlots!.find((s) => {
          const [near] = along(part, s, outer, inner);
          return near > -1e-9 && near < 3;
        })!;
        const [atLong, atShort] = along(part, slot, outer, inner);
        const run = runOf(doc, a, b);
        expect(atLong, `${a}-${b} ${id}`).toBeCloseTo(0.75, 12);
        // The typed stop is exact at the long point; the remainder of the 1/16" snap joins the Auto stop.
        expect(slot.long, `${a}-${b} ${id}`).toBe(snap(run - 0.75 - 0.125));
        expect(atShort, `${a}-${b} ${id}`).toBeCloseTo(run - 0.75 - slot.long!, 12);
      }
    }
  });

  it('a case sleeve (the run along world Z): stops [3/4, Auto] land on the LOWER Z end, in either document order', () => {
    for (const parts of [sleeveParts(), (() => { const [t, b, l, r] = sleeveParts(); return [l!, r!, t!, b!]; })()]) {
      const doc = docOf(parts);
      expect(miterCorners(flatDocument(doc), SLEEVE)).toHaveLength(4);
      const p = planOf(doc, SLEEVE, { ...AUTO, stops: [0.75, null] });
      for (const id of SLEEVE) for (const s of slotsOf(p, id)) {
        const b = p.parts.get(id)!;
        const z = slotPrism(b, s)!.mouth.map((q) => toWorld(b, { length: q[0], width: q[1], thickness: q[2] })[2]);
        expect(Math.min(...z), id).toBeCloseTo(0.75, 12);
        expect(4 - Math.max(...z), id).toBeCloseTo(0.125, 12);
      }
    }
    // The order really flips which part is `a` and so which way its u runs: the two orders give different `first`s.
    const firstsOf = (parts: Board[]) => (miterCorners(flatDocument(docOf(parts)), SLEEVE) as MiterCorner[]).map((c) => c.first);
    const [t, b, l, r] = sleeveParts();
    expect(firstsOf(sleeveParts())).not.toEqual(firstsOf([l!, r!, t!, b!]));
  });
});

describe('the slot length snapped to the grid (Task 9 fix round 1)', () => {
  it('a metric frame: every corner\'s slots are bitwise equal (`===` longs), whole mm', () => {
    const doc = docOf(frameParts(), METRIC);
    for (const count of [1, 3]) {
      const p = planOf(doc, FRAME, { ...AUTO, count });
      const longs = FRAME.flatMap((id) => slotsOf(p, id).map((s) => s.long));
      expect(longs).toHaveLength(8 * count);
      for (const l of longs) expect(l).toBe(longs[0]);
      expect(longs[0]! * 25.4).toBe(Math.round(longs[0]! * 25.4));
    }
  });

  it('Count 3 laid from the stops[0] end whichever way `a`\'s u runs: a sleeve in both orders, slot k at 13/16 + 2k·long', () => {
    // (4 − 13/16 − 1/8) / 5 = 0.6125 snaps to 9/16: a 1/4" remainder, which must land at the stops[1] (upper) end.
    for (const parts of [sleeveParts(), (() => { const [t, b, l, r] = sleeveParts(); return [l!, r!, t!, b!]; })()]) {
      const doc = docOf(parts);
      const p = planOf(doc, SLEEVE, { ...AUTO, count: 3, stops: [0.8125, null] });
      for (const id of SLEEVE) {
        const b = p.parts.get(id)!;
        const long = b.miterSlots![0]!.long;
        expect(long).toBe(9 / 16);
        for (const end of ['min', 'max'] as const) {
          const lows = b.miterSlots!.filter((s) => s.end === end)
            .map((s) => Math.min(...slotPrism(b, s)!.mouth.map((q) => toWorld(b, { length: q[0], width: q[1], thickness: q[2] })[2])))
            .sort((x, y) => x - y);
          expect(lows.map((z, k) => z - (0.8125 + 2 * k * long!)).every((d) => Math.abs(d) < 1e-12), `${id} ${end}`).toBe(true);
        }
      }
    }
  });
});

describe('the plan (spec §7.3)', () => {
  const joinedFaultFree = (doc: SloydDocument, ids: readonly string[], p: SplinePlan) => {
    const after = applySplines(doc, p);
    const flat = flatDocument(after);
    const joints = splineJoints(flat);
    const pairs = miterCorners(flatDocument(doc), ids) as { a: string; b: string }[];
    for (const c of pairs) {
      const [i, j] = [flat.boards.findIndex((b) => b.id === c.a), flat.boards.findIndex((b) => b.id === c.b)];
      expect(joints.find((x) => x.a === Math.min(i, j) && x.b === Math.max(i, j))?.pairs.length).toBe(p.perCorner);
    }
    for (const b of flat.boards) for (const s of b.miterSlots ?? []) expect(miterSlotFaults(b, s, after.bandTypes)).toEqual([]);
    return after;
  };

  it('every planned pair is a spline joint by splineJoints, fault-free: the frame, the box, the scarf, Count 3', () => {
    joinedFaultFree(docOf(frameParts()), FRAME, planOf(docOf(frameParts()), FRAME));
    joinedFaultFree(docOf(boxParts(0.75)), BOX, planOf(docOf(boxParts(0.75)), BOX));
    joinedFaultFree(docOf(scarf(1)), ['A', 'B'], planOf(docOf(scarf(1)), ['A', 'B']));
    joinedFaultFree(docOf(frameParts()), FRAME, planOf(docOf(frameParts()), FRAME, { ...AUTO, count: 3 }));
  });

  it('Review Focus 5: a rail narrower than its stiles — the shared face is the overlap, joined and fault-free', () => {
    const doc = docOf(frameParts({ railWidth: 1.25 }));
    const m = miterCorners(flatDocument(doc), ['L', 'T']) as { run: [number, number] }[];
    expect(m[0]!.run[1] - m[0]!.run[0]).toBeCloseTo(1.25 * Math.SQRT2, 12);   // the rail's face, not the stile's
    joinedFaultFree(doc, FRAME, planOf(doc, FRAME));
  });

  it('C13: stored flags are min and each list is in canonical order (end, then station)', () => {
    const after = applySplines(docOf(frameParts()), planOf(docOf(frameParts()), FRAME, { ...AUTO, count: 2 }));
    for (const b of after.boards as Board[]) {
      const ss = b.miterSlots!;
      expect(ss.every((s) => s.stationFrom === 'min' && s.insetFrom === 'min')).toBe(true);
      const key = (s: MiterSlot) => [s.end === 'min' ? 0 : 1, s.station] as const;
      expect([...ss].sort((x, y) => key(x)[0] - key(y)[0] || key(x)[1]! - key(y)[1]!)).toEqual(ss);
      expect(ss).toHaveLength(4);
    }
  });

  it('C13 through a MIRRORED instance: the stored (definition) slots are min-flagged too, and equal the unmirrored plan\'s', () => {
    const values = (doc: SloydDocument) => {
      const ids = worldParts(doc).map((b) => b.id);
      const after = applySplines(doc, planOf(doc, ids));
      return (after.definitions[0]!.boards as Board[]).map((b) => b.miterSlots!.map(({ id: _id, ...rest }) => rest));
    };
    const d: Definition = { id: 'd', boards: frameParts(), instances: [], hardware: [] };
    const placed = (mirrored: boolean) => docOf([], { definitions: [d],
      instances: [{ id: 'i', name: 'Frame', definition: 'd', position: [3, 0, 2], rotation: 0, ...(mirrored ? { mirrored: true as const } : {}) }] });
    const plain = values(placed(false));
    const mirrored = values(placed(true));
    for (const ss of mirrored) for (const s of ss) expect([s.stationFrom, s.insetFrom]).toEqual(['min', 'min']);
    expect(mirrored.length).toBe(plain.length);
    mirrored.forEach((ss, i) => ss.forEach((s, k) => {
      const t = plain[i]![k]!;
      expect(s.end).toBe(t.end);
      for (const key of ['station', 'long', 'inset', 'short', 'depth'] as const) expect(s[key]).toBeCloseTo(t[key]!, 12);
    }));
  });

  it('the field refusals: Count 1..8 whole, typed sizes > 0; no corner', () => {
    const doc = docOf(frameParts());
    for (const count of [0, 9, 1.5, NaN]) expect(splinePlan(doc, FRAME, { ...AUTO, count })).toBe(SPLINE_COUNT);
    expect(splinePlan(doc, FRAME, { ...AUTO, count: 8 })).not.toBe(SPLINE_COUNT);
    for (const bad of [0, -1, NaN, Infinity]) {
      expect(splinePlan(doc, FRAME, { ...AUTO, kerf: bad })).toBe(SPLINE_SIZE_POSITIVE);
      expect(splinePlan(doc, FRAME, { ...AUTO, depth: bad })).toBe(SPLINE_SIZE_POSITIVE);
      expect(splinePlan(doc, FRAME, { ...AUTO, stops: [null, bad] })).toBe(SPLINE_SIZE_POSITIVE);
    }
    expect(splinePlan(doc, ['L', 'R'], AUTO)).toBe(SPLINE_NO_CORNER);
  });
});

describe('SM-R14: Auto\'s stops clear rectangular cut regions (a rabbeted frame)', () => {
  const ROOT2 = Math.SQRT2;
  /** Each part's rabbet region's world centre: the band 3/16" inside the opening's edge (x or y at 1.5 or 10.5), at the back. */
  it('the fixture: every rabbet at its own part\'s INSIDE back edge (asserted in the world, so an outside rabbet cannot pass)', () => {
    for (const b of rabbetedFrameParts()) {
      const r = clippedRegion(b, b.cuts[0]!);
      const c = toWorld(b, { length: (r.length[0] + r.length[1]) / 2, width: (r.width[0] + r.width[1]) / 2, thickness: (r.thickness[0] + r.thickness[1]) / 2 });
      const fromOpening = Math.min(...[c[0], c[1]].flatMap((x) => [Math.abs(x - 1.5), Math.abs(x - 10.5)]));
      const fromOutside = Math.min(...[c[0], c[1]].flatMap((x) => [Math.abs(x), Math.abs(x - 12)]));
      expect(fromOpening).toBeCloseTo(0.1875, 12);
      expect(fromOutside).toBeGreaterThan(1);
      expect(c[2]).toBeCloseTo(0.1875, 12);   // the back (z 0 … 3/8)
    }
  });

  it('Auto plans the rabbeted frame, fault-free, every corner a joint; the inside stop is the least that clears the rabbet', () => {
    // By hand, the left stile's top miter (45°, 1.5 wide): its face's u runs from the long point (width 0) toward the inside at
    // 1/√2 of width per unit, and its depth direction carries the floor AWAY from the inside, so the mouth's inside corners
    // bind. The slot (thickness 5/16 … 7/16) straddles the rabbet's 3/8 line and the rabbet runs the full length, so only width
    // separates: the mouth's inside end at width < 1.5 − 3/8, i.e. a stop > (3/8)·√2 = 0.5303 from the short point. Plus 1/8"
    // = 0.6553, UP to 1/16": 11/16. The long point keeps its 1/2" (the rabbet is nowhere near it).
    const inside = Math.ceil(((3 / 8) * ROOT2 + 1 / 8) * 16) / 16;
    expect(inside).toBe(11 / 16);
    const doc = docOf(rabbetedFrameParts());
    const p = planOf(doc, FRAME);
    const run = runOf(doc, 'L', 'T');
    expect(run).toBeCloseTo(1.5 * ROOT2, 12);
    const L = p.parts.get('L')!;
    const T = p.parts.get('T')!;
    for (const [b, end] of [[L, 'max'], [T, 'min']] as const) {
      const slot = b.miterSlots!.find((s) => s.end === end)!;
      const [atLong, atShort] = along(b, slot, [0, 12, 0], [1.5, 10.5, 0]);
      expect(atLong).toBeCloseTo(0.5, 12);
      expect(slot.long).toBe(snap(run - 0.5 - inside));
      expect(atShort).toBeGreaterThanOrEqual(inside - 1e-12);
    }
    const after = applySplines(doc, p);
    const flat = flatDocument(after);
    for (const b of flat.boards) for (const s of b.miterSlots ?? []) expect(miterSlotFaults(b, s, after.bandTypes)).toEqual([]);
    expect(splineJoints(flat)).toHaveLength(4);
    expect(splineJoints(flat).every((j) => j.pairs.length === 1)).toBe(true);
    // `long` = 14/16 pins the inside stop to 11/16 exactly: 10/16 would give 15/16 and 12/16 13/16 (the snap's remainder joins
    // the inside stop). The hand need, 0.5303, against the ONE decider: the slot with its inside end just past it is clean, just
    // short of it meets.
    const slot = L.miterSlots!.find((s) => s.end === 'max')!;
    const face = slotFace(L, 'max')!;
    for (const [d, faults] of [[1e-6, []], [-1e-6, ['meets']]] as const) {
      const long = face.U - 0.5 - ((3 / 8) * ROOT2 + d);
      const trial = { ...slot, long };
      expect(miterSlotFaults({ ...L, miterSlots: [trial] }, trial, after.bandTypes)).toEqual(faults);
    }
    // A typed inside stop that leaves the slot over the rabbet (3/8: the slot runs to 0.434 from the short point) is refused,
    // naming the stop to raise.
    expect(splinePlan(doc, FRAME, { ...AUTO, stops: [null, 3 / 8] })).toBe(splineMeetsAt('Left', 'max', 1));
  });

  it('an OUTSIDE back rabbet is cleared at the long point instead; a short typed long-point stop names that stop', () => {
    // By hand: the long-point floor corner sits at width (x0 − 3/8)/√2 (depth 3/8 carries it toward width 0), and must clear
    // 3/8: x0 > 3/8 + (3/8)·√2 = 0.9053; plus 1/8, UP to 1/16": 17/16.
    const doc = docOf(rabbetedFrameParts({ edge: 'outside' }));
    const p = planOf(doc, FRAME);
    const L = p.parts.get('L')!;
    const slot = L.miterSlots!.find((s) => s.end === 'max')!;
    expect(along(L, slot, [0, 12, 0], [1.5, 10.5, 0])[0]).toBeCloseTo(Math.ceil((3 / 8 + (3 / 8) * ROOT2 + 1 / 8) * 16) / 16, 12);
    expect(splinePlan(doc, FRAME, { ...AUTO, stops: [0.5, null] })).toBe(splineMeetsAt('Left', 'max', 0));
  });

  it('a cut no stop can clear with a slot left refuses, naming its part (a groove down the middle of the back)', () => {
    const boards = frameParts().map((b) => (b.id === 'L'
      ? { ...b, cuts: [{ id: 'g', face: 'thickness' as const, from: 'min' as const, across: 'length' as const, offset: 0.5, width: 0.5, depth: 0.375, stopMin: 0, stopMax: 0 }] }
      : b));
    expect(splinePlan(docOf(boards), FRAME, AUTO)).toBe(splineCutInTheWay('Left'));
  });

  it('a rabbet on the FRONT (clear of the centred slot) changes nothing: the plain frame\'s numbers', () => {
    const front = rabbetedFrameParts().map((b) => ({ ...b, cuts: b.cuts.map((c) => ({ ...c, from: 'max' as const, depth: 0.25 })) }));
    const plain = planOf(docOf(frameParts()), FRAME);
    const p = planOf(docOf(front), FRAME);
    for (const id of FRAME) expect(slotsOf(p, id).map(({ id: _, ...s }) => s)).toEqual(slotsOf(plain, id).map(({ id: _, ...s }) => s));
  });
});

describe('Through (through splines spec §6, C7, C13)', () => {
  const THROUGH: SplineFields = { ...AUTO, through: true };
  /** The plan written: every corner a joint by `splineJoints` with ONE pair, every slot fault-free and THROUGH (the recogniser
   *  assertion, from outside the planner). */
  const joinedThrough = (doc: SloydDocument, ids: readonly string[], p: SplinePlan) => {
    expect(p.perCorner).toBe(1);
    const after = applySplines(doc, p);
    const flat = flatDocument(after);
    const joints = splineJoints(flat);
    const corners = miterCorners(flatDocument(doc), ids) as MiterCorner[];
    expect(joints).toHaveLength(corners.length);
    for (const c of corners) {
      const [i, j] = [flat.boards.findIndex((b) => b.id === c.a), flat.boards.findIndex((b) => b.id === c.b)];
      expect(joints.find((x) => x.a === Math.min(i, j) && x.b === Math.max(i, j))?.pairs.length).toBe(1);
    }
    for (const b of flat.boards) for (const s of b.miterSlots ?? []) {
      expect(s.through).toBe(true);
      expect(miterSlotFaults(b, s, after.bandTypes)).toEqual([]);
    }
    return { after, flat, joints };
  };

  it('the frame: one slot per mitered end, the canonical through form (C13) — keys in order, insetFrom min, centred, Auto depth', () => {
    const doc = docOf(frameParts());
    const p = planOf(doc, FRAME, THROUGH);
    joinedThrough(doc, FRAME, p);
    for (const id of FRAME) {
      const ss = slotsOf(p, id);
      expect(ss.map((s) => s.end)).toEqual(['min', 'max']);
      for (const s of ss) {
        expect(Object.keys(s)).toEqual(['id', 'end', 'through', 'insetFrom', 'inset', 'short', 'depth']);
        expect([s.through, s.insetFrom, s.inset, s.short, s.depth]).toEqual([true, 'min', 0.3125, 0.125, 0.375]);
      }
    }
  });

  it('the box, the scarf and the rabbeted frame: every corner a through joint (the rabbet is waived, never stopped clear of)', () => {
    joinedThrough(docOf(boxParts(0.75)), BOX, planOf(docOf(boxParts(0.75)), BOX, THROUGH));
    for (const r of [1, Math.tan(Math.PI / 6)]) joinedThrough(docOf(scarf(r)), ['A', 'B'], planOf(docOf(scarf(r)), ['A', 'B'], THROUGH));
    joinedThrough(docOf(rabbetedFrameParts()), FRAME, planOf(docOf(rabbetedFrameParts()), FRAME, THROUGH));
    // Auto depth is chunk 1's rule, unchanged: the case's 3/8 and the 1/2" case's 3/16.
    for (const s of slotsOf(planOf(docOf(boxParts(0.5)), BOX, THROUGH), 'f')) expect(s.depth).toBe(0.1875);
  });

  it('the rabbeted frame, STOPPED, still gets SM-R14\'s stops (11/16 at the inside)', () => {
    const doc = docOf(rabbetedFrameParts());
    const L = planOf(doc, FRAME).parts.get('L')!;
    const slot = L.miterSlots!.find((s) => s.end === 'max')!;
    expect(slot.through).toBeUndefined();
    expect(slot.long).toBe(snap(runOf(doc, 'L', 'T') - 0.5 - 11 / 16));
  });

  it('Count is 1 and the stops are ignored: a typed Count 3 (or 0) and typed stops write the Auto through slots', () => {
    const doc = docOf(frameParts());
    const plain = planOf(doc, FRAME, THROUGH);
    const strip = (p: SplinePlan) => FRAME.map((id) => slotsOf(p, id).map(({ id: _, ...s }) => s));
    for (const f of [{ ...THROUGH, count: 3 }, { ...THROUGH, count: 0 }, { ...THROUGH, stops: [5, 0.25] as [number, number] }, { ...THROUGH, stops: [-1, NaN] as [number, number] }]) {
      const p = planOf(doc, FRAME, f);
      expect(p.perCorner).toBe(1);
      for (const id of FRAME) expect(slotsOf(p, id)).toHaveLength(2);
      expect(strip(p)).toEqual(strip(plain));
    }
  });

  it('the success note', () => {
    expect(splinedThroughNote(4)).toBe('Splined 4 corners with through splines');
    expect(splinedThroughNote(1)).toBe('Splined 1 corner with through splines');
  });

  it('typed kerf and depth are used as typed', () => {
    const s = slotsOf(planOf(docOf(frameParts()), FRAME, { ...THROUGH, kerf: 0.25, depth: 0.25 }), 'L')[0]!;
    expect([s.short, s.depth, s.inset]).toEqual([0.25, 0.25, 0.25]);
  });

  it('refuses miters of different lengths: a rail narrower than its stiles, and a scarf whose B is wider (mutated: dropped, red)', () => {
    expect(splinePlan(docOf(frameParts({ railWidth: 1.25 })), FRAME, THROUGH)).toBe(splineThroughLengths('Left', 'Top'));
    expect(splinePlan(docOf(scarf(1, 2)), ['A', 'B'], THROUGH)).toBe(splineThroughLengths('A', 'B'));
    // Stopped, the same corners plan (the shared face is the overlap).
    expect(typeof splinePlan(docOf(frameParts({ railWidth: 1.25 })), FRAME, AUTO)).toBe('object');
    expect(splineThroughLengths('Left', 'Top')).toBe('Left\'s and Top\'s miters are different lengths, so a through spline would stop inside one of them — set Slots to Stopped.');
  });

  it('refuses a bore across the kerf, naming the hole (mutated: dropped, red); the bore elsewhere plans', () => {
    const doc = docOf(frameParts());
    const L = planOf(doc, FRAME, THROUGH).parts.get('L')!;
    const pr = slotPrism(L, L.miterSlots!.find((s) => s.end === 'max')!)!;
    const all = [...pr.mouth, ...pr.floor];
    const c = [0, 1].map((i) => all.reduce((a, q) => a + q[i]!, 0) / all.length);
    const row: HoleRow = { id: 'h', face: 'thickness', from: 'max', diameter: 0.25, depth: 'through', along: 'length', alongFrom: 'min', station: c[0]!, count: 1, pitch: 0, acrossFrom: 'min', inset: c[1]! };
    const holed = (r: HoleRow) => docOf(frameParts().map((b) => (b.id === 'L' ? { ...b, holes: [r] } : b)));
    expect(splinePlan(holed(row), FRAME, THROUGH)).toBe(splineThroughMeets('Left', 'max', 'hole'));
    expect(typeof splinePlan(holed({ ...row, station: 6 }), FRAME, THROUGH)).toBe('object');
    expect(splineThroughMeets('Left', 'max', 'hole')).toBe('The through slot in the miter at Left\'s length max end would run into a hole — a through slot runs the whole miter, so set Slots to Stopped, or remove the hole.');
    expect(splineThroughMeets('Left', 'max', null)).toBe('The through slot in the miter at Left\'s length max end would run into another cut, hole or joint — a through slot runs the whole miter, so set Slots to Stopped.');
    // Copy review fu 789 D: a curve and a box joint's fingers are named for what they are (a rectangular cut never meets a
    // through slot, §4a, so removing the cuts clears only fingers).
    expect(splineThroughMeets('Left', 'max', 'curve')).toBe('The through slot in the miter at Left\'s length max end would run into a curve — a through slot runs the whole miter, so set Slots to Stopped, or remove the curve.');
    expect(splineThroughMeets('Left', 'max', 'box joint')).toBe('The through slot in the miter at Left\'s length max end would run into a box joint — a through slot runs the whole miter, so set Slots to Stopped, or remove the box joint.');
  });
});

describe('the spline material (through splines spec §6a, C16)', () => {
  const corner = (doc: SloydDocument) => {
    const flat = flatDocument(doc);
    const j = splineJoints(flat).find((x) => flat.boards[x.a]!.id === 'L' && flat.boards[x.b]!.id === 'T')!;
    return splineOf(flat, j, 0);
  };
  /** A two-species frame: the stiles maple (each corner's part `a`), the rails pine. */
  const twoSpecies = () => docOf(frameParts().map((b) => (b.id === 'L' || b.id === 'R' ? { ...b, material: 'maple' } : b)));

  it('null (Same as the part) writes no `material` key, and the spline is part a\'s', () => {
    for (const through of [false, true]) {
      const doc = twoSpecies();
      const p = planOf(doc, FRAME, { ...AUTO, through });
      for (const id of FRAME) for (const s of slotsOf(p, id)) expect('material' in s).toBe(false);
      expect(corner(applySplines(doc, p)).material).toBe('maple');
    }
  });

  it('Walnut picked: BOTH slots of every pair store walnut, stopped or through, and the spline is walnut (mutated: one side only, red)', () => {
    for (const through of [false, true]) {
      const doc = twoSpecies();
      const p = planOf(doc, FRAME, { ...AUTO, through, material: 'walnut' });
      for (const id of FRAME) for (const s of slotsOf(p, id)) expect(s.material, `${id} ${through}`).toBe('walnut');
      const after = applySplines(doc, p);
      const flat = flatDocument(after);
      for (const j of splineJoints(flat)) for (const pr of j.pairs) {
        const [sa, sb] = [flat.boards[j.a]!.miterSlots!.find((s) => s.id === pr.sa)!, flat.boards[j.b]!.miterSlots!.find((s) => s.id === pr.sb)!];
        expect([sa.material, sb.material]).toEqual(['walnut', 'walnut']);
      }
      expect(corner(after).material).toBe('walnut');
      // A stopped slot is chunk 1's nine keys then `material`, last.
      if (!through) expect(Object.keys(slotsOf(p, 'L')[0]!)).toEqual(['id', 'end', 'stationFrom', 'station', 'long', 'insetFrom', 'inset', 'short', 'depth', 'material']);
      else expect(Object.keys(slotsOf(p, 'L')[0]!)).toEqual(['id', 'end', 'through', 'insetFrom', 'inset', 'short', 'depth', 'material']);
    }
  });

  it('a picked material equal to a part\'s is still stored (C16); a custom one in the catalog is allowed', () => {
    const p = planOf(twoSpecies(), FRAME, { ...AUTO, material: 'pine' });
    expect(slotsOf(p, 'T')[0]!.material).toBe('pine');
    const wenge = { id: 'm-s-wenge', kind: 'solid' as const, label: 'Wenge', color: '#3a2a20' };
    const doc = docOf(frameParts().map((b) => (b.id === 'T' ? { ...b, material: wenge.id } : b)), { materials: [wenge] });
    expect(slotsOf(planOf(doc, FRAME, { ...AUTO, material: wenge.id }), 'L')[0]!.material).toBe(wenge.id);
  });

  it('an id not in the catalog refuses, before anything (mutated: dropped, red)', () => {
    for (const through of [false, true]) {
      expect(splinePlan(docOf(frameParts()), FRAME, { ...AUTO, through, material: 'm-s-wenge' })).toBe(SPLINE_MATERIAL_UNKNOWN);
      expect(splinePlan(docOf(frameParts()), FRAME, { ...AUTO, through, material: 'unobtainium' })).toBe(SPLINE_MATERIAL_UNKNOWN);
    }
  });
});
