import { describe, expect, it } from 'vitest';
import { createBoard, createDocument, partBounds, worldParts } from './document';
import type { Board, Cut, Definition, HoleRow, RectTenon, ShapedBoard, SloydDocument } from './document';
import { sharedOf } from './links';
import { axisDimensions, endFacing, toWorldOffset } from './geometry';
import { holeInstances } from './holes';
import { archCurve, localSegments, uvDims } from './curves';
import { toWorld } from './snapPoints';
import { endCutOf } from './roundTenons';
import { rectTenonsOf, shoulderPlane } from './rectTenons';
import { growForTenon } from './tenonGrow';
import { stepCentre } from './mortises';
import { rectTenonLeaning, rectTenonShrinkClear, rectTenonShrinkCuts } from './rectTenonText';
import type { AngleCut, BiscuitSlot, Dimension } from './types';

/** Hand-placed tenons Task 3 (spec §3.1): the grow keeps the shoulder on the old end, exact, and every other feature in the world. */
const rail = (over: Partial<Board> = {}) => createBoard({ id: 'r', name: 'Rail', length: 20, width: 3, thickness: 0.75, ...over });
const docOf = (...boards: Board[]): SloydDocument => ({ ...createDocument('T'), boards });
const T = (end: RectTenon['end'], length = 1): RectTenon =>
  ({ id: `t-${end}`, end, length, width: 2, widthFrom: 'min', widthInset: 0.5, thickness: 0.25, thicknessFrom: 'min', thicknessInset: 0.25 });
const adding = (t: RectTenon) => (b: Board) => [...rectTenonsOf(b), t];
const keep = (b: Board) => [...rectTenonsOf(b)];
const part = (doc: SloydDocument, id = 'r') => worldParts(doc).find((b) => b.id === id)!;
const ok = (r: SloydDocument | string): SloydDocument => {
  if (typeof r === 'string') throw new Error(`refused: ${r}`);
  return r;
};
const lengthAxis = (b: Board) => axisDimensions(b).indexOf('length');
/** The world coordinate, along the part's length axis, of the length-local value `x` (on the section's min corner). */
const worldAlong = (b: Board, x: number) => { const k = lengthAxis(b); return b.position[k]! + toWorldOffset(b, k, x); };
/** A part end's world face coordinate. */
const faceOf = (b: Board, end: 'min' | 'max') => {
  const k = lengthAxis(b);
  const bx = partBounds(b);
  return endFacing(b, k, -1) === end ? bx.min[k]! : bx.max[k]!;
};
/** The world shoulder along the length axis (a square tip: the plane is x = const in the part). */
const shoulderAt = (b: Board, end: 'min' | 'max') => {
  const sh = shoulderPlane(b, rectTenonsOf(b).find((t) => t.end === end)!)!;
  return worldAlong(b, -sh.d / sh.n[0]);
};

describe('growForTenon (hand-placed tenons spec §3.1)', () => {
  it('max end: the world shoulder is the old world end, exact', () => {
    const doc = docOf(rail());
    const after = ok(growForTenon(doc, 'r', 'max', 1, adding(T('max'))));
    const b = part(after);
    expect(b.length).toBe(21);
    expect(b.position).toEqual([0, 0, 0]);
    expect(shoulderAt(b, 'max')).toBe(20);
    expect(faceOf(b, 'max')).toBe(21);
    // The input document is untouched (the grow works on a clone).
    expect((doc.boards[0] as Board).length).toBe(20);
  });

  it('min end on a TURNED part (rotation 90, on-edge): position moves back, shoulder at the old min end', () => {
    const before = rail({ rotation: 90, posture: 'on-edge', position: [3, 1, 7] });
    const k = lengthAxis(before);
    const was = partBounds(before);
    const minIsLow = endFacing(before, k, -1) === 'min';
    const after = part(ok(growForTenon(docOf(before), 'r', 'min', 1, adding(T('min')))));
    const now = partBounds(after);
    expect(after.length).toBe(21);
    if (minIsLow) {
      expect(now.min[k]).toBe(was.min[k]! - 1);
      expect(now.max[k]).toBe(was.max[k]);
    } else {
      expect(now.max[k]).toBe(was.max[k]! + 1);
      expect(now.min[k]).toBe(was.min[k]);
    }
    expect(shoulderAt(after, 'min')).toBe(minIsLow ? was.min[k] : was.max[k]);
  });

  it('other features stay in the world', () => {
    const row: HoleRow = { id: 'h', face: 'thickness', from: 'min', diameter: 0.25, depth: 0.5, along: 'length', alongFrom: 'max', station: 5.3, count: 2, pitch: 3.1, acrossFrom: 'min', inset: 1.5 };
    const curve = { id: 'c', ...archCurve({ through: 'thickness', along: 'length', side: 'min', from: 'max', start: 5.7, span: 6.2, rise: 0.4 }) };
    const holesW = (b: Board) => b.holes.flatMap((r) => holeInstances(b, r)).map((h) => toWorld(b, { length: h.centre[0], width: h.centre[1], thickness: h.centre[2] }));
    const curveW = (b: Board) => b.curves.flatMap((c) => {
      const [u, v] = uvDims(c.through);
      return localSegments(b, c).flatMap((s) => [s.a, s.b]).map((p) => {
        const q = { length: 0, width: 0, thickness: 0 } as Record<Dimension, number>;
        q[u] = p[0]; q[v] = p[1];
        return toWorld(b, q);
      });
    });
    for (const end of ['min', 'max'] as const) {
      const b0 = rail({ rotation: 90, holes: [row], curves: [curve] });
      const b1 = part(ok(growForTenon(docOf(b0), 'r', end, 1, adding(T(end)))));
      const close = (xs: number[][], ys: number[][]) => {
        expect(ys.length).toBe(xs.length);
        xs.forEach((p, i) => p.forEach((x, n) => expect(Math.abs(x - ys[i]![n]!)).toBeLessThan(1e-9)));
      };
      close(holesW(b0), holesW(b1));
      close(curveW(b0), curveW(b1));
    }
  });

  it('an end miter at the grown end moves out with the end (it becomes the tip)', () => {
    const rise = 3 * Math.tan((10 * Math.PI) / 180);
    const miter: AngleCut = { id: 'm', kind: 'miter', face: 'length', from: 'max', along: 'width', alongFrom: 'min', points: [[0, 0], [3, rise]] };
    const b0 = rail({ angleCuts: [miter] });
    const b1 = part(ok(growForTenon(docOf(b0), 'r', 'max', 1, adding(T('max')))));
    const cut = endCutOf(b1, 'max');
    expect(cut).not.toBeNull();
    expect(cut).not.toBe('other');
    expect((cut as AngleCut).id).toBe('m');
    // The tip plane 1 further out: its stored points are measured from the max end, so they are unchanged.
    expect((cut as AngleCut).points).toEqual(miter.points);
    expect(b1.length).toBe(21);
    // The shoulder (the tip moved 1 back, parallel) lies on the old tip plane: the length coordinate at each section
    // corner on the grown part's shoulder is the old tip's there.
    const tipX = (b: Board, y: number) => b.length - (y / 3) * rise;
    const sh = shoulderPlane(b1, T('max'))!;
    for (const y of [0, 3]) expect(Math.abs(-(sh.n[1] * y + sh.d) / sh.n[0] - tipX(b0, y))).toBeLessThan(1e-9);
  });

  /** Two users of one Shape, the second mirrored along the length (a flat part's mirrorDim), with a dado at decimal
   *  stations: the mirrored user's grow and lowering do arithmetic on its offset, so the link survives only if it is exact. */
  const linked = (): SloydDocument => {
    const dado: Cut = { id: 'd', face: 'thickness', from: 'min', across: 'width', offset: 5.3, width: 0.7, depth: 0.25, stopMin: 0, stopMax: 0 };
    const row: HoleRow = { id: 'h', face: 'thickness', from: 'min', diameter: 0.25, depth: 0.5, along: 'length', alongFrom: 'max', station: 2.3, count: 1, pitch: 0, acrossFrom: 'min', inset: 1.5 };
    return {
      ...createDocument('Pair'),
      shapes: [{ id: 's1', ...sharedOf(rail({ cuts: [dado], holes: [row] })) }],
      boards: [
        { id: 'a', name: 'Front', position: [0, 0, 0], rotation: 0, shape: 's1' } satisfies ShapedBoard,
        { id: 'b', name: 'Back', position: [0, 0, 10], rotation: 0, shape: 's1', mirrored: true } satisfies ShapedBoard,
      ],
    };
  };

  for (const [who, end] of [['a', 'max'], ['a', 'min'], ['b', 'max'], ['b', 'min']] as const) {
    it(`a mirror-linked rail pair: both grow at their own ends, the link survives (${who} at ${end})`, () => {
      const doc = linked();
      const before = new Map(worldParts(doc).map((b) => [b.id, b]));
      const after = ok(growForTenon(doc, who, end, 1.3, adding(T(end, 1.3))));
      expect(after.shapes).toHaveLength(1);
      expect(after.boards.every((b) => 'shape' in b && b.shape === after.shapes[0]!.id)).toBe(true);
      expect(after.shapes[0]!.length).toBe(21.3);
      // Each user's tenon sits on its own end, its world shoulder on that end's old face.
      for (const u of ['a', 'b']) {
        const b0 = before.get(u)!;
        const b1 = part(after, u);
        const mine = rectTenonsOf(b1);
        expect(mine).toHaveLength(1);
        const e = mine[0]!.end;
        expect(e).toBe(u === who ? end : end === 'min' ? 'max' : 'min');
        expect(Math.abs(shoulderAt(b1, e) - faceOf(b0, e))).toBeLessThan(1e-9);
        expect(faceOf(b1, e === 'min' ? 'max' : 'min')).toBe(faceOf(b0, e === 'min' ? 'max' : 'min'));
      }
    });
  }

  it('a definition with two copies: one edit, both copies grown', () => {
    const d: Definition = { id: 'd', boards: [rail()], instances: [], hardware: [] };
    const doc: SloydDocument = { ...createDocument('Copies'), definitions: [d], instances: [
      { id: 'i1', name: 'Frame', definition: 'd', position: [0, 0, 0], rotation: 0 },
      { id: 'i2', name: 'Frame 2', definition: 'd', position: [0, 0, 20], rotation: 90 },
    ] };
    const after = ok(growForTenon(doc, 'i2/r', 'max', 1, adding(T('max'))));
    expect(after.definitions[0]!.boards).toHaveLength(1);
    expect((after.definitions[0]!.boards[0] as Board).length).toBe(21);
    for (const id of ['i1/r', 'i2/r']) {
      expect(part(after, id).length).toBe(21);
      expect(rectTenonsOf(part(after, id))).toHaveLength(1);
      expect(faceOf(part(after, id), 'min')).toBe(faceOf(part(doc, id), 'min'));
      expect(shoulderAt(part(after, id), 'max')).toBe(faceOf(part(doc, id), 'max'));
    }
  });

  /** A mate's world shoulder lands EXACTLY on its own old end face, and the link holds. */
  const mateCase = (doc: SloydDocument, mate: string, mateEnd: 'min' | 'max') => {
    const after = ok(growForTenon(doc, 'a', 'max', 1, adding(T('max'))));
    expect(after.shapes).toHaveLength(1);
    expect(shoulderAt(part(after, 'a'), 'max')).toBe(faceOf(part(doc, 'a'), 'max'));
    const m = part(after, mate);
    expect(rectTenonsOf(m).map((t) => t.end)).toEqual([mateEnd]);
    expect(m.length).toBe(21);
    expect(shoulderAt(m, mateEnd)).toBe(faceOf(part(doc, mate), mateEnd));
  };

  it('a Shape mate on the other side through a MIRRORED INSTANCE (chain parity, not its own flag): grows at its own end', () => {
    const d: Definition = { id: 'd', boards: [{ id: 'u', name: 'Back', position: [0, 0, 0], rotation: 0, shape: 's1' } satisfies ShapedBoard], instances: [], hardware: [] };
    const doc: SloydDocument = {
      ...createDocument('Mirrored copy'),
      shapes: [{ id: 's1', ...sharedOf(rail()) }],
      boards: [{ id: 'a', name: 'Front', position: [0, 0, 0], rotation: 0, shape: 's1' } satisfies ShapedBoard],
      definitions: [d],
      instances: [{ id: 'i', name: 'Frame', definition: 'd', position: [30, 0, 10], rotation: 0, mirrored: true }],
    };
    mateCase(doc, 'i/u', 'min');
  });

  it('a Shape mate at rotation 180 (endFacing reversed): its max end grows toward world min', () => {
    const doc: SloydDocument = {
      ...createDocument('Turned mate'),
      shapes: [{ id: 's1', ...sharedOf(rail()) }],
      boards: [
        { id: 'a', name: 'Front', position: [0, 0, 0], rotation: 0, shape: 's1' } satisfies ShapedBoard,
        { id: 'b', name: 'Back', position: [5, 0, 10], rotation: 180, shape: 's1' } satisfies ShapedBoard,
      ],
    };
    const k = lengthAxis(part(doc, 'b'));
    expect(endFacing(part(doc, 'b'), k, -1)).toBe('max');
    mateCase(doc, 'b', 'max');
    const after = ok(growForTenon(doc, 'a', 'max', 1, adding(T('max'))));
    expect(part(after, 'b').position[k]).toBe(4);
  });

  it('down then up returns the same length and position', () => {
    const b0 = rail({ rotation: 90, position: [1.1, 0, 2.3], rectTenons: [T('min')] });
    for (const end of ['min', 'max'] as const) {
      const start = docOf(end === 'min' ? b0 : rail({ rotation: 90, position: [1.1, 0, 2.3], rectTenons: [T('max')] }));
      const down = ok(growForTenon(start, 'r', end, -0.25, (b) => rectTenonsOf(b).map((t) => ({ ...t, length: 0.75 }))));
      const up = ok(growForTenon(down, 'r', end, 0.25, (b) => rectTenonsOf(b).map((t) => ({ ...t, length: 1 }))));
      expect(part(up).length).toBe(20);
      expect(part(up).position).toEqual(part(start).position);
    }
  });

  it('a leaning part refuses, naming it', () => {
    const leg = rail({ posture: 'upright', lean: { x: 0.1, z: 0, face: 'width' } });
    expect(growForTenon(docOf(leg), 'r', 'max', 1, adding(T('max')))).toBe(rectTenonLeaning('Rail'));
  });

  it('a shrink on a tenon with a KEPT clear fault refuses before any resize (controller ruling, fix 1)', () => {
    const row: HoleRow = { id: 'h', face: 'thickness', from: 'min', diameter: 0.25, depth: 0.5, along: 'length', alongFrom: 'max', station: 0.1, count: 1, pitch: 0, acrossFrom: 'min', inset: 1.5 };
    const b = rail({ holes: [row], rectTenons: [T('max')] });
    expect(growForTenon(docOf(b), 'r', 'max', -0.25, keep)).toBe(rectTenonShrinkClear('Rail'));
    // Growing it is not a shrink: allowed.
    expect(typeof growForTenon(docOf(b), 'r', 'max', 0.25, keep)).toBe('object');
  });

  it('the storability backstop: a shrink with no tenon at that end that would cut a hole row off refuses', () => {
    // Unreachable through the store once the clear-fault rule above holds (no clear fault ⇒ nothing in the trimmed band);
    // kept as a backstop, pinned on a part with no tenon at the shrinking end.
    const row: HoleRow = { id: 'h', face: 'thickness', from: 'min', diameter: 0.25, depth: 0.5, along: 'length', alongFrom: 'max', station: 0.1, count: 1, pitch: 0, acrossFrom: 'min', inset: 1.5 };
    expect(growForTenon(docOf(rail({ holes: [row] })), 'r', 'max', -0.25, keep)).toBe(rectTenonShrinkCuts('Rail'));
    expect(typeof growForTenon(docOf(rail({ holes: [{ ...row, station: 0.3 }] })), 'r', 'max', -0.25, keep)).toBe('object');
  });
});

/*
 * Fu 857: the grow's `resizeEnd` rebases face biscuit slots too, so a slot set out from the tenoned end keeps its world place; a
 * shrink that would leave one unstorable (cut off with the end) refuses with the storability backstop, as a hole row does.
 */
describe('face biscuit slots through a grow (fu 857)', () => {
  const fs = (over: Partial<BiscuitSlot> = {}): BiscuitSlot => ({
    id: 'fs', face: 'thickness', from: 'min', along: 'length', alongFrom: 'max', station: 4, long: 2.125,
    acrossFrom: 'min', inset: 1.25, short: 0.1575, depth: 0.5, biscuit: '20', ...over,
  });
  it('growing the end its station is measured from rebases the station; the slot\'s world place stays', () => {
    const doc = docOf(rail({ biscuitSlots: [fs()] }));
    const after = part(ok(growForTenon(doc, 'r', 'max', 1, adding(T('max')))));
    const sl = after.biscuitSlots![0]!;
    expect(sl.station).toBe(5);
    // Its far end (from max: length − station) in the world: 16 before, 16 after.
    expect(worldAlong(after, after.length - sl.station)).toBe(worldAlong(part(doc), 20 - 4));
  });
  it('a slot measured from the OTHER end is the same object', () => {
    const sl = fs({ alongFrom: 'min' });
    const after = part(ok(growForTenon(docOf(rail({ biscuitSlots: [sl] })), 'r', 'max', 1, adding(T('max')))));
    expect(after.biscuitSlots![0]).toEqual(sl);
  });
  it('the storability backstop: a shrink that would cut a face slot off refuses; one that leaves it on the part does not', () => {
    expect(growForTenon(docOf(rail({ biscuitSlots: [fs({ station: 0.1 })] })), 'r', 'max', -0.25, keep)).toBe(rectTenonShrinkCuts('Rail'));
    expect(typeof growForTenon(docOf(rail({ biscuitSlots: [fs({ station: 0.3 })] })), 'r', 'max', -0.25, keep)).toBe('object');
  });
});

describe('a stepped mortise through a grow (haunched tenons spec §8)', () => {
  const stepped: Board['mortises'] = [{ id: 'ms', face: 'thickness', from: 'min', along: 'length', alongFrom: 'min', station: 8, acrossFrom: 'min', inset: 1.5, long: 2, short: 0.25, depth: 0.5, haunchSide: 'max', haunchLong: 0.5, haunchDepth: 0.25 }];

  it('growing the end its station is measured from rebases the station only: the step group is untouched and its world centre stays to 1e-9', () => {
    const doc = docOf(rail({ mortises: stepped }));
    const before = part(doc);
    const after = part(ok(growForTenon(doc, 'r', 'min', 1, adding(T('min')))));
    const m = after.mortises![0]!;
    expect(m.station).toBe(9);
    expect([m.haunchSide, m.haunchLong, m.haunchDepth]).toEqual(['max', 0.5, 0.25]);
    const c0 = stepCentre(before, before.mortises![0]!)!;
    const c1 = stepCentre(after, m)!;
    expect(Math.abs(worldAlong(after, c1[0]) - worldAlong(before, c0[0]))).toBeLessThan(1e-9);
    expect(c1[1]).toBeCloseTo(c0[1], 9);
    expect(c1[2]).toBeCloseTo(c0[2], 9);
  });

  it('a shrink that would leave the station under zero is refused with the cuts words (a stored step is no exception)', () => {
    const doc = docOf(rail({ length: 21, mortises: [{ ...stepped[0]!, station: 0.5 }] }));
    expect(growForTenon(doc, 'r', 'min', -1, keep)).toBe(rectTenonShrinkCuts('Rail'));
  });
});
