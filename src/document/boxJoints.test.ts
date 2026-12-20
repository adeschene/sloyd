import { createBoard, createDocument, flatDocument } from './document';
import {
  applyBoxJoints, boxJointPlan, defaultFingerWidth, fingerLayout, oddFingerWidth, fingerSetAt, fingerSets, fingerSetZone, notchCuts, segment,
  type BoxJointOptions, type BoxJointPlan, type FingerLayout, type FingerSet,
} from './boxJoints';
import { BOX_NO_CORNER, BOX_WIDTH_POSITIVE, boxFeatureInTheWay } from './boxJointText';
import { checkDesign, type DesignLimits } from './designCheck';
import { TOUCH } from './checkTolerances';
import { axisDimensions, boardExtents, endFacing, spanToWorldOffset } from './geometry';
import { clippedRegion } from './cuts';
import { worldParts } from './tree';
import { cornerJointed } from './leanKeep';
import { sharedOf } from './links';
import { mirrorDim } from './frames';
import { buildCutList } from './cutlist';
import { taperCut } from './angleCuts';
import { archCurve } from './curves';
import { BUILT_IN_BAND_ID, withBands } from './bandModel';
import { leans } from './lean';
import { refaceFromEnd } from './resizeEnd';
import { findTenons } from './tenons';
import { plannedNotches, plannedWidths, branchOf, rebuilt } from './boxJointsUnevenFixtures';
import { IMPERIAL, type Units } from '../units/length';
import type { AngleCut, Board, Cut, CurveCut, CutFrom, Dimension, HoleRow, Lean, ProfileCut, Rotation, Shape, ShapedBoard, SloydDocument } from './types';

const METRIC: Units = { display: 'metric-mm', precision: 1 };
const other = (dim: Dimension): Dimension => (dim === 'length' ? 'width' : 'length');

describe('fingerLayout (spec, Amended 2026-10-27: equal fingers)', () => {
  it('an exact multiple of w: every finger w, no odd one (N may be even)', () => {
    expect(fingerLayout(4, 0.5)).toEqual({ count: 8, width: 0.5, odd: 0.5, length: 4 });
    expect(fingerLayout(4.5, 0.5)).toEqual({ count: 9, width: 0.5, odd: 0.5, length: 4.5 });
  });

  it('a leftover of w/4 or more is one more, odd, finger', () => {
    expect(fingerLayout(4.25, 0.5)).toEqual({ count: 9, width: 0.5, odd: 0.25, length: 4.25 });
    expect(fingerLayout(2.25, 0.5)).toEqual({ count: 5, width: 0.5, odd: 0.25, length: 2.25 });
  });

  it('a sliver (under w/4) merges into its neighbour', () => {
    // 4.1 − 7·0.5 in floats is 0.5999999999999996, not 0.6: the odd finger is computed directly as H − (N − 1)·w.
    expect(fingerLayout(4.1, 0.5)).toEqual({ count: 8, width: 0.5, odd: 4.1 - 7 * 0.5, length: 4.1 });
    expect(Math.abs(fingerLayout(4.1, 0.5)!.odd - 0.6)).toBeLessThanOrEqual(1e-12);
  });

  it('exactly w/4 is not a sliver', () => {
    expect(fingerLayout(4.125, 0.5)).toEqual({ count: 9, width: 0.5, odd: 0.125, length: 4.125 });
  });

  it('at least four fingers (fu 489: three would read as a tenon)', () => {
    expect(fingerLayout(1.5, 0.5)).toBeNull(); // 3 fingers
    expect(fingerLayout(1.6, 0.5)).toBeNull(); // 3 fingers, the sliver merged
    expect(fingerLayout(2, 0.5)).toEqual({ count: 4, width: 0.5, odd: 0.5, length: 2 });
    expect(fingerLayout(2.1, 0.5)).toEqual({ count: 4, width: 0.5, odd: 2.1 - 3 * 0.5, length: 2.1 }); // the sliver merged
    expect(fingerLayout(1.625, 0.5)).toEqual({ count: 4, width: 0.5, odd: 0.125, length: 1.625 }); // exactly w/4 over three
    expect(fingerLayout(2.5, 0.5)).toEqual({ count: 5, width: 0.5, odd: 0.5, length: 2.5 });
  });

  it('a width of zero or less refuses', () => {
    expect(fingerLayout(4, 0)).toBeNull();
    expect(fingerLayout(4, -0.5)).toBeNull();
  });

  it('metric: 100 mm at 6 mm is 17 fingers, the odd one 4 mm (by the formula)', () => {
    const H = 100 / 25.4;
    const w = 6 / 25.4;
    const k = Math.floor(H / w);
    expect(k).toBe(16);
    expect(fingerLayout(H, w)).toEqual({ count: 17, width: w, odd: H - 16 * w, length: H });
    expect(Math.abs(fingerLayout(H, w)!.odd * 25.4 - 4)).toBeLessThanOrEqual(1e-9);
  });

  it('an H a hair under (or over) a multiple counts as that multiple: no odd finger', () => {
    const w = 12 / 25.4;
    expect(fingerLayout(8 * w - 1e-12, w)).toEqual({ count: 8, width: w, odd: w, length: 8 * w - 1e-12 });
    expect(fingerLayout(8 * w + 1e-12, w)).toEqual({ count: 8, width: w, odd: w, length: 8 * w + 1e-12 });
  });

  it('a leftover within 1e-9 of w/4 is w/4: not a sliver', () => {
    const w = 8 / 25.4;
    expect(fingerLayout(6 * w + w / 4 - 1e-12, w)!.count).toBe(7);
  });

  it('segments are computed directly, cover [0, H], the odd one at the named end', () => {
    const l = fingerLayout(4.25, 0.5)!;
    expect(segment(l, 1, 'max')).toEqual([0, 0.5]);
    expect(segment(l, 8, 'max')).toEqual([3.5, 4]);
    expect(segment(l, 9, 'max')).toEqual([4, 4.25]);
    expect(segment(l, 1, 'min')).toEqual([0, 0.25]);
    expect(segment(l, 2, 'min')).toEqual([0.25, 0.75]);
    expect(segment(l, 9, 'min')).toEqual([3.75, 4.25]);
  });

  it('with no odd finger both ends give the same segments', () => {
    const l = fingerLayout(100 / 25.4, 12.5 / 25.4)!;
    expect(l.odd).toBe(l.width);
    for (let k = 1; k <= l.count; k += 1) expect(segment(l, k, 'min')).toEqual(segment(l, k, 'max'));
  });
});

/** A plain board whose `dim` end `end` carries the planned notches: `dim` is `D` long, the other face dimension `H`. */
function planned(l: FingerLayout, fingerAtMin: boolean, oddEnd: CutFrom, dim: Dimension, end: CutFrom, depth: number, D: number) {
  const n = fingerAtMin ? Math.floor(l.count / 2) : Math.ceil(l.count / 2);
  const ids = Array.from({ length: n }, (_, i) => `n${i}`);
  const cuts = notchCuts(l, fingerAtMin, oddEnd, dim, end, other(dim), depth, ids);
  const board = createBoard({ [dim]: D, [other(dim)]: l.length, thickness: 0.5, cuts } as Partial<Board>);
  return { board, cuts, ids };
}

/** Odd counts and even, with and without an odd finger, a merged sliver, metric. */
const CASES: [number, number][] = [[2, 0.5], [1.75, 0.5], [2.1, 0.5], [3, 0.5], [4.75, 0.5], [4.25, 0.5], [4.1, 0.5], [6, 0.75], [4, 0.5], [100 / 25.4, 6 / 25.4]];
const EVERY = CASES.flatMap(([H, w]) => [true, false].flatMap((fingerAtMin) => (['min', 'max'] as const).flatMap((oddEnd) =>
  (['length', 'width'] as const).flatMap((dim) => (['min', 'max'] as const).map((end) => ({ H, w, fingerAtMin, oddEnd, dim, end }))))));
/** What the recogniser reports for the odd finger's end: null when every finger is `w`. */
const oddEndOf = (l: FingerLayout, oddEnd: CutFrom) => (l.odd === l.width ? null : oddEnd);

describe('notchCuts (spec §3.4)', () => {
  it('one cut per notch in segment order: a finger at J min means notches at EVEN k, else at ODD k', () => {
    const l = fingerLayout(4.5, 0.5)!;
    const a = notchCuts(l, true, 'max', 'length', 'min', 'width', 0.5, ['a', 'b', 'c', 'd']);
    expect(a.map((c) => [c.offset, c.width])).toEqual([[0.5, 0.5], [1.5, 0.5], [2.5, 0.5], [3.5, 0.5]]);
    const b = notchCuts(l, false, 'max', 'width', 'max', 'length', 0.75, ['a', 'b', 'c', 'd', 'e']);
    expect(b.map((c) => c.offset)).toEqual([0, 1, 2, 3, 4]);
    expect(b[0]).toEqual({ id: 'a', face: 'width', from: 'max', across: 'thickness', offset: 0, width: 0.5, depth: 0.75, stopMin: 0, stopMax: 0 });
  });

  it('the odd notch is exactly `odd` wide at either end', () => {
    const l = fingerLayout(4.25, 0.5)!;
    expect(notchCuts(l, false, 'min', 'length', 'min', 'width', 0.5, ['a', 'b', 'c', 'd', 'e']).map((c) => [c.offset, c.width]))
      .toEqual([[0, 0.25], [0.75, 0.5], [1.75, 0.5], [2.75, 0.5], [3.75, 0.5]]);
    expect(notchCuts(l, false, 'max', 'length', 'min', 'width', 0.5, ['a', 'b', 'c', 'd', 'e']).map((c) => [c.offset, c.width]))
      .toEqual([[0, 0.5], [1, 0.5], [2, 0.5], [3, 0.5], [4, 0.25]]);
  });
});

describe('fingerSets (spec §5.1): the round trip', () => {
  it.each(EVERY)('$H at $w, finger at min $fingerAtMin, odd at $oddEnd, $dim $end', ({ H, w, fingerAtMin, oddEnd, dim, end }) => {
    const l = fingerLayout(H, w)!;
    const { board, ids } = planned(l, fingerAtMin, oddEnd, dim, end, 0.5, 20);
    const sets = fingerSets(board);
    expect(sets).toHaveLength(1);
    const [set] = sets;
    // Ints and flags exact; the layout numbers at 1e-9 (recognised, so possibly an ulp off).
    expect({ ...set, layout: undefined }).toEqual({ dim, end, layout: undefined, depth: 0.5, fingerAtMin, oddEnd: oddEndOf(l, oddEnd), cutIds: ids });
    expect(set.layout.count).toBe(l.count);
    expect(set.layout.length).toBe(l.length);
    for (const key of ['width', 'odd'] as const) expect(Math.abs(set.layout[key] - l[key])).toBeLessThanOrEqual(1e-9);
    if (set.oddEnd === null) expect(set.layout.odd).toBe(set.layout.width);
    expect(fingerSetAt(board, dim, end)).toEqual(sets[0]);
    expect(fingerSetAt(board, dim, end === 'min' ? 'max' : 'min')).toBeNull();
    expect(fingerSetAt(board, other(dim), end)).toBeNull();
  });

  it('a metric depth at a MAX end reads back to 1e-9, not exactly (D − (D − depth) is not depth)', () => {
    const l = fingerLayout(100 / 25.4, 6 / 25.4)!;
    const { board } = planned(l, true, 'max', 'length', 'max', 12 / 25.4, 300 / 25.4);
    const [set] = fingerSets(board);
    expect(set.layout.count).toBe(l.count);
    expect(Math.abs(set.layout.odd - l.odd)).toBeLessThanOrEqual(1e-9);
    expect(Math.abs(set.depth - 12 / 25.4)).toBeLessThanOrEqual(1e-9);
  });

  it('sets on both length ends are reported min then max', () => {
    const l = fingerLayout(4.5, 0.5)!;
    const lo = notchCuts(l, true, 'max', 'length', 'min', 'width', 0.5, ['a', 'b', 'c', 'd']);
    const hi = notchCuts(l, false, 'max', 'length', 'max', 'width', 0.5, ['e', 'f', 'g', 'h', 'i']);
    const board = createBoard({ length: 20, width: 4.5, thickness: 0.5, cuts: [...hi, ...lo] });
    expect(fingerSets(board).map((s) => [s.end, s.fingerAtMin, s.cutIds])).toEqual([
      ['min', true, ['a', 'b', 'c', 'd']], ['max', false, ['e', 'f', 'g', 'h', 'i']],
    ]);
  });

  describe('mutations recognise nothing', () => {
    const l = fingerLayout(4.75, 0.5)!;
    const mutate = (fingerAtMin: boolean, f: (cuts: Cut[]) => Cut[]) => {
      const { board } = planned(l, fingerAtMin, 'max', 'length', 'min', 0.5, 20);
      return fingerSets({ ...board, cuts: f(board.cuts.map((c) => ({ ...c }))) });
    };
    const cut = (id: string, offset: number, width: number): Cut => ({
      id, face: 'length', from: 'min', across: 'thickness', offset, width, depth: 0.5, stopMin: 0, stopMax: 0,
    });
    it.each([true, false])('drop one notch (finger at min %s)', (o) => {
      expect(mutate(o, (cs) => cs.filter((_, i) => i !== 1))).toEqual([]);
    });
    it.each([true, false])('shift one inner notch by 1e-6 (finger at min %s)', (o) => {
      expect(mutate(o, (cs) => { cs[1].offset += 1e-6; return cs; })).toEqual([]);
    });
    it.each([true, false])('widen one inner notch by 1e-6 (finger at min %s)', (o) => {
      expect(mutate(o, (cs) => { cs[2].width += 1e-6; return cs; })).toEqual([]);
    });
    it.each([true, false])('deepen one notch by 1e-6 (finger at min %s)', (o) => {
      expect(mutate(o, (cs) => { cs[1].depth += 1e-6; return cs; })).toEqual([]);
    });
    it.each([true, false])('stop one short of the thickness (finger at min %s)', (o) => {
      expect(mutate(o, (cs) => { cs[1].stopMin = 0.01; return cs; })).toEqual([]);
    });
    it('two differing end segments are no set over the whole J; pass 2 peels the wood end and reads the five inside it', () => {
      // notch 1/4, finger, notch, finger, notch, finger 3/8: inner all 1/2, both ends off w (and off each other), so no set
      // over the whole J. Uneven-corners spec §4.3 (Reclassification; controller ruling 2026-11-01): pass 2 peels the 3/8
      // wood end and reads notch…notch as a set with a SPAN, which an even corner's set never has.
      const cuts = [cut('a', 0, 0.25), cut('b', 0.75, 0.5), cut('c', 1.75, 0.5)];
      const peeled = fingerSets(createBoard({ length: 20, width: 2.625, thickness: 0.5, cuts }));
      expect(peeled.map((s) => [s.layout.count, s.oddEnd, s.layout.odd, s.span])).toEqual([[5, 'min', 0.25, [0, 2.25]]]);
      // The same with the far end exactly w: a set, the odd one at min.
      const ok = fingerSets(createBoard({ length: 20, width: 2.75, thickness: 0.5, cuts }));
      expect(ok.map((s) => [s.layout.count, s.oddEnd, s.layout.odd])).toEqual([[6, 'min', 0.25]]);
    });
    it('an odd end segment of 1.25w or more is not a set; just under is', () => {
      const at = (odd: number) => fingerSets(createBoard({
        length: 20, width: odd + 2, thickness: 0.5, cuts: [cut('a', 0, odd), cut('b', odd + 0.5, 0.5), cut('c', odd + 1.5, 0.5)],
      }));
      expect(at(0.625)).toEqual([]);
      expect(at(0.7)).toEqual([]);
      expect(at(0.625 - 1e-6).map((s) => [s.layout.count, s.oddEnd])).toEqual([[5, 'min']]);
    });
    it('an even count (a notch at one edge, a finger at the other) IS a set: no odd finger', () => {
      // notch, finger, notch, finger, notch, finger, all 1/2: N = 6 (before the ruling this was refused).
      const cuts = [cut('a', 0, 0.5), cut('b', 1, 0.5), cut('c', 2, 0.5)];
      const sets = fingerSets(createBoard({ length: 20, width: 3, thickness: 0.5, cuts }));
      expect(sets.map((s) => [s.layout, s.fingerAtMin, s.oddEnd])).toEqual([[{ count: 6, width: 0.5, odd: 0.5, length: 3 }, false, null]]);
    });
    it('four segments are a set (fu 489: the floor is four)', () => {
      const cuts = [cut('a', 0, 0.5), cut('b', 1, 0.5)];
      const sets = fingerSets(createBoard({ length: 20, width: 2, thickness: 0.5, cuts }));
      expect(sets.map((s) => [s.layout, s.fingerAtMin, s.oddEnd])).toEqual([[{ count: 4, width: 0.5, odd: 0.5, length: 2 }, false, null]]);
    });
    it('three segments (two edge notches: the tenon shape) are not a set', () => {
      const three: FingerLayout = { count: 3, width: 0.5, odd: 0.5, length: 1.5 };
      const cuts = notchCuts(three, false, 'max', 'length', 'min', 'width', 0.5, ['a', 'b']);
      expect(fingerSets(createBoard({ length: 20, width: 1.5, thickness: 0.5, cuts }))).toEqual([]);
    });
    it('an edge notch shifted off the edge is no set over the whole J; pass 2 reads it with a span past the 1e-6 sliver', () => {
      // Uneven-corners spec §4.3 (Reclassification; controller ruling 2026-11-01): the 1e-6 sliver and the 1/4 end finger are
      // wood ends, peeled; what is left reads with a SPAN, so a planner shifting an edge notch on an EVEN corner (whose set
      // never has one) is still caught.
      const sets = mutate(false, (cs) => { cs[0].offset += 1e-6; cs[0].width -= 1e-6; return cs; });
      expect(sets).toHaveLength(1);
      expect(sets[0].span).toEqual([1e-6, 4.5]);
    });
  });

  it.each(EVERY)('re-stored by refaceFromEnd (as a resize stores them): $H at $w, finger at min $fingerAtMin, odd at $oddEnd, $dim $end',
    ({ H, w, fingerAtMin, oddEnd, dim, end }) => {
      const l = fingerLayout(H, w)!;
      const { board, ids } = planned(l, fingerAtMin, oddEnd, dim, end, 0.5, 20);
      const restored = { ...board, cuts: board.cuts.map((c) => refaceFromEnd(board, c, dim)!) };
      // The re-store really changed the stored fields: no notch is stored INTO `dim` any more.
      expect(restored.cuts.every((c) => c && c.face !== dim)).toBe(true);
      const [set, ...rest] = fingerSets(restored);
      expect(rest).toEqual([]);
      expect({ ...set, layout: undefined }).toEqual({ dim, end, layout: undefined, depth: 0.5, fingerAtMin, oddEnd: oddEndOf(l, oddEnd), cutIds: ids });
      expect(set.layout.count).toBe(l.count);
      expect(set.layout.length).toBe(l.length);
      expect(Math.abs(set.layout.width - l.width)).toBeLessThanOrEqual(1e-9);
      expect(Math.abs(set.layout.odd - l.odd)).toBeLessThanOrEqual(1e-9);
    });
});

describe('findTenons never claims a finger set (spec §3.3, why four: fu 489)', () => {
  it.each(EVERY)('$H at $w, finger at min $fingerAtMin, odd at $oddEnd, $dim $end', ({ H, w, fingerAtMin, oddEnd, dim, end }) => {
    const { board } = planned(fingerLayout(H, w)!, fingerAtMin, oddEnd, dim, end, 0.5, 20);
    expect(findTenons(board)).toEqual([]);
  });

  it('a hand-built three-segment set IS claimed by findTenons: why the minimum is four', () => {
    const three: FingerLayout = { count: 3, width: 0.5, odd: 0.5, length: 1.5 };
    const cuts = notchCuts(three, false, 'max', 'length', 'min', 'width', 0.5, ['a', 'b']);
    const board = createBoard({ length: 20, width: 1.5, thickness: 0.5, cuts });
    expect(findTenons(board)).not.toEqual([]);
  });

  it('the layout refuses three fingers at 1.5 by 1/2', () => {
    expect(fingerLayout(1.5, 0.5)).toBeNull();
  });

  // Fu 489 (four-finger corners design, measured): a part's reading is part-local, so a three-segment floor would re-read
  // these two ordinary shapes, in every saved project, as box joints. Pinned so a later floor change meets them.
  it('an equal-thirds tenon (two edge notches through the thickness) stays a tenon, never a finger set', () => {
    const cut = (id: string, offset: number): Cut => ({ id, face: 'length', from: 'max', across: 'thickness', offset, width: 1, depth: 1, stopMin: 0, stopMax: 0 });
    const rail = createBoard({ length: 10, width: 3, thickness: 0.75, cuts: [cut('a', 0), cut('b', 2)] });
    expect(fingerSetAt(rail, 'length', 'max')).toBeNull();
    expect(fingerSets(rail)).toEqual([]);
    expect(findTenons(rail).map((t) => t.cutIds)).toEqual([['a', 'b']]);
  });

  it('a centred open slot (one notch, equal thirds) is never a finger set', () => {
    const slot: Cut = { id: 's', face: 'length', from: 'max', across: 'thickness', offset: 1, width: 1, depth: 1, stopMin: 0, stopMax: 0 };
    const rail = createBoard({ length: 10, width: 3, thickness: 0.75, cuts: [slot] });
    expect(fingerSets(rail)).toEqual([]);
  });

  it('three fingers would read as a tenon, which is why the layout refuses them', () => {
    // Asserts only when the layout's minimum is mutated down to three (N = 3); the task-2 and task-9 reports record that
    // run failing HERE, on the findTenons line.
    const l = fingerLayout(1.5, 0.5);
    if (l) expect(findTenons(planned(l, false, 'max', 'length', 'min', 0.5, 20).board)).toEqual([]);
  });
});

describe('defaultFingerWidth (spec §3.3)', () => {
  it('the thinner thickness rounded DOWN to the drag grid, never below 1/4" (6 mm)', () => {
    expect(defaultFingerWidth(0.75, IMPERIAL)).toBe(0.75);
    expect(defaultFingerWidth(0.2, IMPERIAL)).toBe(0.25);
    expect(defaultFingerWidth(0.5, METRIC)).toBe(12 / 25.4);
    expect(defaultFingerWidth(0.2, METRIC)).toBe(6 / 25.4);
  });

  it('a thickness already on the grid stays (no float floor one step down)', () => {
    expect(defaultFingerWidth(12 / 25.4, METRIC)).toBe(12 / 25.4);
    expect(defaultFingerWidth(19 / 25.4, METRIC)).toBe(19 / 25.4);
    expect(defaultFingerWidth(11 / 16 + 1 / 64, IMPERIAL)).toBe(11 / 16);
  });
});

describe('notchCuts guards its axes', () => {
  it('throws when `along` is not the cut\'s position axis', () => {
    const l = fingerLayout(4.5, 0.5)!;
    expect(() => notchCuts(l, true, 'max', 'length', 'min', 'length', 0.5, ['a', 'b', 'c', 'd'])).toThrow();
    expect(() => notchCuts(l, true, 'max', 'length', 'min', 'thickness', 0.5, ['a', 'b', 'c', 'd'])).toThrow();
  });
});

// ---------------------------------------------------------------------------------------------------------------------
// The planner (Task 3; spec §3, §6; plan Spec difference 3 revised)
// ---------------------------------------------------------------------------------------------------------------------

const EPS = 1e-9;
const NO_LIMITS: DesignLimits = { width: null, depth: null, height: null, maxParts: 100 };
const T = 0.5;

/** A drawer (task brief): Front, Back, Side left, Side right, 1/2" thick, `h` tall, inside 12 × 16. Front/Back are on
 *  edge along X (thickness on Z), the sides on edge turned 90 along Z (thickness on X). `butt`: the sides run the full
 *  depth and Front/Back sit between them; `overlap`: every part runs to the outside; `empty`: every part stops at the
 *  inside faces. */
type Corners = 'butt' | 'overlap' | 'empty';
function drawerParts(kind: Corners, o: { h?: number; t?: number; inside?: [number, number] } = {}): Board[] {
  const h = o.h ?? 4;
  const t = o.t ?? T;
  const [iw, id] = o.inside ?? [12, 16];
  const fbX = kind === 'empty' || kind === 'butt' ? t : 0;
  const fbL = kind === 'overlap' ? iw + 2 * t : iw;
  const sZ = kind === 'empty' ? t : 0;
  const sL = kind === 'empty' ? id : id + 2 * t;
  const fb = (id_: string, name: string, z: number) => createBoard({
    id: id_, name, posture: 'on-edge', rotation: 0, length: fbL, width: h, thickness: t, position: [fbX, 0, z],
  });
  const side = (id_: string, name: string, x: number) => createBoard({
    id: id_, name, posture: 'on-edge', rotation: 90, length: sL, width: h, thickness: t, position: [x, 0, sZ],
  });
  return [fb('f', 'Front', 0), fb('b', 'Back', id + t), side('l', 'Side left', 0), side('r', 'Side right', iw + t)];
}
const docOf = (boards: Board[], extra: Partial<SloydDocument> = {}): SloydDocument => ({ ...createDocument('Drawer'), boards, ...extra });
const DRAWER_IDS = ['f', 'b', 'l', 'r'];
const ok = (p: BoxJointPlan | string): BoxJointPlan => {
  if (typeof p === 'string') throw new Error(`refused: ${p}`);
  return p;
};
/** A refusal: the sentence, and the document untouched (the same `boards` object, the same JSON). */
const expectRefusal = (doc: SloydDocument, ids: string[], sentence: string, opts: Partial<BoxJointOptions> = {}) => {
  const before = JSON.stringify(doc);
  const boards = doc.boards;
  expect(boxJointPlan(doc, ids, { width: 0.5, swap: false, ...opts })).toBe(sentence);
  expect(doc.boards).toBe(boards);
  expect(JSON.stringify(doc)).toBe(before);
};
const span = (b: Board, k: number): [number, number] => [b.position[k]!, b.position[k]! + boardExtents(b)[k]!];
const part = (doc: SloydDocument, id: string) => worldParts(doc).find((b) => b.id === id)!;

/** The world J-intervals of `b`'s notches at its end facing world `side` along axis `k`, sorted. */
function notchIntervals(b: Board, k: number, side: -1 | 1, J: number): [number, number][] {
  const d = axisDimensions(b)[k]!;
  const set = fingerSetAt(b, d, endFacing(b, k, side));
  if (!set) throw new Error(`${b.name}: no finger set`);
  const jd = axisDimensions(b)[J]!;
  return set.cutIds.map((cid) => {
    const r = clippedRegion(b, b.cuts.find((c) => c.id === cid)!);
    const [lo, hi] = spanToWorldOffset(b, J, r[jd]);
    return [b.position[J]! + lo, b.position[J]! + hi] as [number, number];
  }).sort((x, y) => x[0] - y[0]);
}
/** The complement of `iv` within [lo, hi]. */
const complement = (iv: [number, number][], lo: number, hi: number): [number, number][] => {
  const out: [number, number][] = [];
  let at = lo;
  for (const [a, b] of iv) { if (a > at + EPS) out.push([at, a]); at = b; }
  if (at < hi - EPS) out.push([at, hi]);
  return out;
};
const closeIv = (x: [number, number][], y: [number, number][]) =>
  x.length === y.length && x.every((v, i) => Math.abs(v[0] - y[i]![0]) <= EPS && Math.abs(v[1] - y[i]![1]) <= EPS);

/** Does `b`'s set at its end facing world `side` along `k` carry a finger at J's world `jSide` edge: read off the WORLD
 *  notch intervals, never through the recogniser's flags or `boxJoints.ts`' parity helper (it would mutate with them). */
const fingerAtWorld = (b: Board, k: number, side: -1 | 1, J: number, jSide: -1 | 1): boolean => {
  const at = jSide === -1 ? 0 : 1;
  return !notchIntervals(b, k, side, J).some((iv) => Math.abs(iv[at] - span(b, J)[at]) <= EPS);
};
/** The world side of J the odd finger is at, or null. */
const oddWorldSide = (b: Board, set: FingerSet, J: number): -1 | 1 | null =>
  (set.oddEnd === null ? null : endFacing(b, J, -1) === set.oddEnd ? -1 : 1);

/**
 * The corner of `a` (thickness on world `ta`) and `b` (thickness on `tb`) in `doc` is exactly filled: `a`'s end along
 * `tb` sits at `b`'s outside face and vice versa, each notch is the other's thickness deep, and `a`'s notches along J
 * are exactly `b`'s fingers (the corner square's union, no overlap, to 1e-9).
 */
function expectComplementary(doc: SloydDocument, aId: string, bId: string) {
  const a = part(doc, aId);
  const b = part(doc, bId);
  const ta = axisDimensions(a).indexOf('thickness');
  const tb = axisDimensions(b).indexOf('thickness');
  const J = 3 - ta - tb;
  const sideOf = (p: Board, q: Board, k: number): -1 | 1 => ((span(p, k)[0] + span(p, k)[1]) / 2 < (span(q, k)[0] + span(q, k)[1]) / 2 ? 1 : -1);
  const sa = sideOf(a, b, tb);
  const sb = sideOf(b, a, ta);
  // Each end at the other's outside face.
  expect(Math.abs(span(a, tb)[sa === 1 ? 1 : 0] - span(b, tb)[sa === 1 ? 1 : 0])).toBeLessThanOrEqual(EPS);
  expect(Math.abs(span(b, ta)[sb === 1 ? 1 : 0] - span(a, ta)[sb === 1 ? 1 : 0])).toBeLessThanOrEqual(EPS);
  const setA = fingerSetAt(a, axisDimensions(a)[tb]!, endFacing(a, tb, sa))!;
  const setB = fingerSetAt(b, axisDimensions(b)[ta]!, endFacing(b, ta, sb))!;
  // RECOGNISED depths: an ulp off the planned ones on a non-dyadic size (Task 2), so at 1e-9.
  expect(Math.abs(setA.depth - b.thickness)).toBeLessThanOrEqual(EPS);
  expect(Math.abs(setB.depth - a.thickness)).toBeLessThanOrEqual(EPS);
  // World terms (the two parts' J frames may differ): exactly one has a finger at J's world min, and the odd finger
  // (if any) is at the same world end on both, one layout.
  expect(fingerAtWorld(a, tb, sa, J, -1)).toBe(!fingerAtWorld(b, ta, sb, J, -1));
  expect(oddWorldSide(a, setA, J)).toBe(oddWorldSide(b, setB, J));
  expect(setA.layout.count).toBe(setB.layout.count);
  const [lo, hi] = span(a, J);
  expect(closeIv(notchIntervals(a, tb, sa, J), complement(notchIntervals(b, ta, sb, J), lo, hi))).toBe(true);
}

describe('boxJointPlan (spec §3): the drawer', () => {
  it('the fixture: Front/Back thickness on Z, the sides thickness on X', () => {
    const [f, , l] = drawerParts('butt');
    expect(boardExtents(f!)).toEqual([12, 4, 0.5]);
    expect(boardExtents(l!)).toEqual([0.5, 4, 17]);
  });

  it('butt corners, all four: 4 corners, Front and Back 1" longer, the sides unchanged; complementary; checks clean', () => {
    const doc = docOf(drawerParts('butt'));
    const plan = ok(boxJointPlan(doc, DRAWER_IDS, { width: 0.5, swap: false }));
    expect(plan.corners).toHaveLength(4);
    expect(plan.corners.every((c) => c.layout.count === 8 && c.layout.width === 0.5 && c.layout.odd === 0.5)).toBe(true);
    const out = applyBoxJoints(doc, plan);
    expect(['f', 'b', 'l', 'r'].map((id) => part(out, id).length)).toEqual([13, 13, 17, 17]);
    for (const [x, y] of [['f', 'l'], ['f', 'r'], ['b', 'l'], ['b', 'r']]) expectComplementary(out, x!, y!);
    expect(checkDesign(flatDocument(out), NO_LIMITS)).toEqual([]);
    expect(plan.notes).toEqual([
      'Jointed 4 corners: 8 fingers, 1/2" wide.',
      'Front is now 1" longer.',
      'Back is now 1" longer.',
    ]);
  });

  it('overlapping corners: the same joints, no length changes', () => {
    const doc = docOf(drawerParts('overlap'));
    const plan = ok(boxJointPlan(doc, DRAWER_IDS, { width: 0.5, swap: false }));
    const out = applyBoxJoints(doc, plan);
    expect(['f', 'b', 'l', 'r'].map((id) => part(out, id).length)).toEqual([13, 13, 17, 17]);
    for (const [x, y] of [['f', 'l'], ['f', 'r'], ['b', 'l'], ['b', 'r']]) expectComplementary(out, x!, y!);
    expect(checkDesign(flatDocument(out), NO_LIMITS)).toEqual([]);
    expect(plan.notes).toEqual(['Jointed 4 corners: 8 fingers, 1/2" wide.']);
  });

  it('empty corners: every part grows by one thickness at each end (1" in all)', () => {
    const doc = docOf(drawerParts('empty'));
    const plan = ok(boxJointPlan(doc, DRAWER_IDS, { width: 0.5, swap: false }));
    const out = applyBoxJoints(doc, plan);
    expect(['f', 'b', 'l', 'r'].map((id) => part(out, id).length)).toEqual([13, 13, 17, 17]);
    for (const [x, y] of [['f', 'l'], ['f', 'r'], ['b', 'l'], ['b', 'r']]) expectComplementary(out, x!, y!);
    expect(checkDesign(flatDocument(out), NO_LIMITS)).toEqual([]);
    expect(plan.notes.slice(1)).toEqual(['Front is now 1" longer.', 'Back is now 1" longer.', 'Side left is now 1" longer.', 'Side right is now 1" longer.']);
  });

  it('the start-edge (top) finger lands on the sides (run axis Z first); Swap fingers puts it on Front/Back', () => {
    const doc = docOf(drawerParts('butt'));
    const topFingerOn = (swap: boolean) => {
      const out = applyBoxJoints(doc, ok(boxJointPlan(doc, DRAWER_IDS, { width: 0.5, swap })));
      return ['f', 'b', 'l', 'r'].map((id) => {
        const b = part(out, id);
        const k = axisDimensions(b).indexOf('length');
        return ([-1, 1] as const).map((side) => fingerAtWorld(b, k, side, 1, 1));
      });
    };
    expect(topFingerOn(false)).toEqual([[false, false], [false, false], [true, true], [true, true]]);
    expect(topFingerOn(true)).toEqual([[true, true], [true, true], [false, false], [false, false]]);
  });

  it('the run-out is EXACT, never grid-rounded (inv 25): an odd inside width lands on the outside faces', () => {
    const doc = docOf(drawerParts('empty', { inside: [12.3, 16.1] }));
    const out = applyBoxJoints(doc, ok(boxJointPlan(doc, DRAWER_IDS, { width: 0.5, swap: false })));
    expect(span(part(out, 'f'), 0)).toEqual([0, 12.3 + 1]);
    expect(span(part(out, 'l'), 2)[0]).toBe(0);
    expect(Math.abs(span(part(out, 'l'), 2)[1] - 17.1)).toBeLessThanOrEqual(EPS);
  });

  it('a corner just within TOUCH of meeting is a corner; just beyond is not', () => {
    const near = drawerParts('butt');
    near[0] = { ...near[0]!, position: [T + TOUCH * 0.99, 0, 0], length: 12 - 2 * TOUCH * 0.99 };
    expect(typeof boxJointPlan(docOf(near.slice(0, 1).concat(near.slice(2, 3))), ['f', 'l'], { width: 0.5, swap: false })).toBe('object');
    const far = drawerParts('butt');
    far[0] = { ...far[0]!, position: [T + TOUCH * 1.01, 0, 0], length: 12 - 2 * TOUCH * 1.01 };
    expect(boxJointPlan(docOf(far.slice(0, 1).concat(far.slice(2, 3))), ['f', 'l'], { width: 0.5, swap: false })).toBe(BOX_NO_CORNER);
  });
});

describe('boxJointPlan: equal fingers, the odd one at the bottom (spec, Amended 2026-10-27)', () => {
  /** Every recognised segment's world J interval on `b`'s set facing `side` along `k`: the notches and the fingers. */
  const worldSegments = (b: Board, k: number, side: -1 | 1, J: number) => {
    const notches = notchIntervals(b, k, side, J);
    const [lo, hi] = span(b, J);
    return [...notches, ...complement(notches, lo, hi)].sort((x, y) => x[0] - y[0]);
  };

  it('a 4"-tall drawer at 1/2": 8 fingers, every one 1/2", each corner exact complements', () => {
    const doc = docOf(drawerParts('butt'));
    const out = applyBoxJoints(doc, ok(boxJointPlan(doc, DRAWER_IDS, { width: 0.5, swap: false })));
    for (const id of DRAWER_IDS) {
      const b = part(out, id);
      const sets = fingerSets(b);
      expect(sets.map((s) => [s.layout.count, s.oddEnd])).toEqual([[8, null], [8, null]]);
      const k = axisDimensions(b).indexOf('length');
      for (const side of [-1, 1] as const) {
        const segs = worldSegments(b, k, side, 1);
        expect(segs).toHaveLength(8);
        for (const [a, z] of segs) expect(Math.abs(z - a - 0.5)).toBeLessThanOrEqual(EPS);
      }
    }
    for (const [x, y] of [['f', 'l'], ['f', 'r'], ['b', 'l'], ['b', 'r']]) expectComplementary(out, x!, y!);
  });

  it('a 4-1/4" drawer: 9 fingers, the odd 1/4" one at the BOTTOM (world min Y) on both parts of every corner', () => {
    const doc = docOf(drawerParts('butt', { h: 4.25 }));
    const plan = ok(boxJointPlan(doc, DRAWER_IDS, { width: 0.5, swap: false }));
    expect(plan.notes[0]).toBe('Jointed 4 corners: 9 fingers, 1/2" wide (one odd finger 1/4").');
    const out = applyBoxJoints(doc, plan);
    for (const id of DRAWER_IDS) {
      const b = part(out, id);
      const k = axisDimensions(b).indexOf('length');
      for (const s of fingerSets(b)) {
        expect(s.layout.count).toBe(9);
        expect(oddWorldSide(b, s, 1)).toBe(-1);
      }
      for (const side of [-1, 1] as const) {
        const segs = worldSegments(b, k, side, 1);
        expect(closeIv([segs[0]!], [[0, 0.25]])).toBe(true);
        for (const [a, z] of segs.slice(1)) expect(Math.abs(z - a - 0.5)).toBeLessThanOrEqual(EPS);
      }
    }
    for (const [x, y] of [['f', 'l'], ['f', 'r'], ['b', 'l'], ['b', 'r']]) expectComplementary(out, x!, y!);
    expect(checkDesign(flatDocument(out), NO_LIMITS)).toEqual([]);
  });

  /** Two upright sides and a top between them (J = world Z, horizontal), the top turned `topRot`, `h` along J. */
  const carcass = (topRot: Rotation, h: number) => {
    const side = (id: string, name: string, x: number) => createBoard({
      id, name, posture: 'upright', rotation: 90, length: 30, width: h, thickness: 0.75, position: [x, 0, 0],
    });
    const top = createBoard({ id: 't', name: 'Top', posture: 'flat', rotation: topRot, length: 24, width: h, thickness: 0.75, position: [0.75, 29.25, 0] });
    expect(boardExtents(top)).toEqual([24, 0.75, h]);
    return docOf([side('l', 'Side left', 0), side('r', 'Side right', 24.75), top]);
  };

  it('a horizontal J (a carcass\'s corners, J along Z): full fingers start at the FRONT (world max Z), the odd one at the BACK', () => {
    // Ruled 2026-10-27 after review: the odd finger is at J's world MIN on every axis (+Z is the front, drawing.ts).
    // 11" at 3/4": 15 fingers, the odd one 1/2".
    const out = applyBoxJoints(carcass(0, 11), ok(boxJointPlan(carcass(0, 11), ['l', 'r', 't'], { width: 0.75, swap: false })));
    for (const id of ['l', 'r', 't']) {
      const b = part(out, id);
      for (const s of fingerSets(b)) {
        expect([s.layout.count, s.layout.odd]).toEqual([15, 0.5]);
        expect(oddWorldSide(b, s, 2)).toBe(-1);
      }
    }
    const t = part(out, 't');
    const segs = worldSegments(t, 0, 1, 2);
    expect(closeIv([segs[0]!, segs[1]!, segs.at(-1)!], [[0, 0.5], [0.5, 1.25], [10.25, 11]])).toBe(true);
    expectComplementary(out, 't', 'l');
    expectComplementary(out, 't', 'r');
  });

  it('J along X (a shelf meeting a back along its length): the odd finger at the LEFT (world min X)', () => {
    // 23-1/2" at 3/4": 31 full fingers and a 1/4" leftover (≥ w/4): 32 fingers, the odd one 1/4".
    const shelf = createBoard({ id: 's', name: 'Shelf', posture: 'flat', rotation: 90, length: 11, width: 23.5, thickness: 0.75, position: [0, 0, 0] });
    const back = createBoard({ id: 'k', name: 'Back', posture: 'on-edge', rotation: 0, length: 23.5, width: 11, thickness: 0.75, position: [0, 0, -0.75] });
    expect([boardExtents(shelf), boardExtents(back)]).toEqual([[23.5, 0.75, 11], [23.5, 11, 0.75]]);
    const doc = docOf([shelf, back]);
    const plan = ok(boxJointPlan(doc, ['s', 'k'], { width: 0.75, swap: false }));
    expect(plan.notes[0]).toBe('Jointed 1 corner: 32 fingers, 3/4" wide (one odd finger 1/4").');
    const out = applyBoxJoints(doc, plan);
    for (const id of ['s', 'k']) {
      const b = part(out, id);
      const [set] = fingerSets(b);
      expect(set!.layout.count).toBe(32);
      expect(oddWorldSide(b, set!, 0)).toBe(-1);
    }
    expectComplementary(out, 's', 'k');
    expect(checkDesign(flatDocument(out), NO_LIMITS)).toEqual([]);
  });

  it('a part turned 180° (its local J reversed) still puts the odd finger at the same world end', () => {
    // J = Y is never reversed by a turn (turns are about Y), so the 180° case is pinned on a horizontal J: the top's
    // width runs along world Z, reversed at 180°.
    const plain = applyBoxJoints(carcass(0, 11), ok(boxJointPlan(carcass(0, 11), ['l', 'r', 't'], { width: 0.75, swap: false })));
    const turned = applyBoxJoints(carcass(180, 11), ok(boxJointPlan(carcass(180, 11), ['l', 'r', 't'], { width: 0.75, swap: false })));
    const [s0, s180] = [plain, turned].map((d) => fingerSets(part(d, 't')));
    // The local odd end really differs: the part-local J is reversed.
    expect(s0!.map((s) => s.oddEnd)).toEqual(['min', 'min']);
    expect(s180!.map((s) => s.oddEnd)).toEqual(['max', 'max']);
    for (const s of s180!) expect(oddWorldSide(part(turned, 't'), s, 2)).toBe(-1);
    expectComplementary(turned, 't', 'l');
    expectComplementary(turned, 't', 'r');
    expect(checkDesign(flatDocument(turned), NO_LIMITS)).toEqual([]);
  });
});

describe('boxJointPlan: what is a corner', () => {
  it('a drawer stacked above another is not at a corner with it (the spans along J must overlap)', () => {
    const lower = drawerParts('butt');
    const upper = drawerParts('butt').map((b) => ({ ...b, id: `${b.id}2`, name: `${b.name} 2`, position: [b.position[0], 5, b.position[2]] as [number, number, number] }));
    const doc = docOf([...lower, ...upper]);
    const plan = ok(boxJointPlan(doc, [...DRAWER_IDS, ...DRAWER_IDS.map((id) => `${id}2`)], { width: 0.5, swap: false }));
    expect(plan.corners).toHaveLength(8);
  });
});

describe('boxJointPlan: two drawers touching (fu 891, the planner half)', () => {
  type V = [number, number, number];
  /** `parts` moved by `by` and re-id'd with `tag` (names too, so every refusal sentence is unambiguous). */
  const moved = (parts: readonly Board[], by: V, tag: string): Board[] => parts.map((b) => ({
    ...b, id: `${b.id}${tag}`, name: `${b.name}${tag}`, position: b.position.map((v, k) => v + by[k]!) as V,
  }));
  const W = 12 + 2 * T;
  const D = 16 + 2 * T;
  const idsOf = (tag: string) => DRAWER_IDS.map((id) => `${id}${tag}`);
  /** A part's planned after-state, ids stripped (minted ids differ between two plans). */
  const shapeOf = (b: Board) => ({ position: b.position, length: b.length, width: b.width, cuts: b.cuts.map(({ id: _id, ...c }) => c) });
  /** Each drawer planned together equals that drawer planned ALONE (same document, its own four ids). */
  const expectEachAsAlone = (doc: SloydDocument, tags: readonly string[]) => {
    const together = ok(boxJointPlan(doc, tags.flatMap(idsOf), { width: 0.5, swap: false }));
    expect(together.corners).toHaveLength(4 * tags.length);
    for (const tag of tags) {
      const alone = ok(boxJointPlan(doc, idsOf(tag), { width: 0.5, swap: false }));
      for (const id of idsOf(tag)) expect(shapeOf(together.parts.get(id)!)).toEqual(shapeOf(alone.parts.get(id)!));
    }
    return together;
  };
  const planned = (tag: string, doc: SloydDocument) => applyBoxJoints(doc, ok(boxJointPlan(doc, idsOf(tag), { width: 0.5, swap: false })));

  it('back to back, unplanned: each drawer plans as it does alone (was "Back meets two parts at one end")', () => {
    const doc = docOf([...moved(drawerParts('butt'), [0, 0, 0], ''), ...moved(drawerParts('butt'), [0, 0, D], '2')]);
    expectEachAsAlone(doc, ['', '2']);
  });

  it('side by side, unplanned: each as alone (a control: nothing was ambiguous before planning)', () => {
    const doc = docOf([...moved(drawerParts('butt'), [0, 0, 0], ''), ...moved(drawerParts('butt'), [W, 0, 0], '2')]);
    expectEachAsAlone(doc, ['', '2']);
  });

  it.each([
    ['side by side', [W, 0, 0] as V],
    ['back to back', [0, 0, D] as V],
  ])('%s, both already jointed: the re-plan takes each as alone (was "Front meets two parts at one end")', (_, by) => {
    const first = drawerParts('butt');
    const second = moved(drawerParts('butt'), by, '2');
    let doc = docOf([...first, ...second]);
    doc = planned('', doc);
    doc = planned('2', doc);
    expectEachAsAlone(doc, ['', '2']);
  });

  it('each drawer in its OWN assembly, back to back: plans (the tie-break runs before the containers test)', () => {
    const doc: SloydDocument = {
      ...createDocument('Two'), boards: [],
      instances: [
        { id: 'i1', name: 'Box', definition: 'd1', position: [0, 0, 0], rotation: 0 },
        { id: 'i2', name: 'Box 2', definition: 'd1', position: [0, 0, D], rotation: 0 },
      ],
      definitions: [{ id: 'd1', boards: drawerParts('butt'), instances: [], hardware: [] }],
    };
    const ids = ['i1', 'i2'].flatMap((i) => DRAWER_IDS.map((id) => `${i}/${id}`));
    expect(ok(boxJointPlan(doc, ids, { width: 0.5, swap: false })).corners).toHaveLength(8);
  });

  it('the control: 1/16" apart, both drawers already planned together (the shared plane is what the tie-break is about)', () => {
    const doc = docOf([...moved(drawerParts('butt'), [0, 0, 0], ''), ...moved(drawerParts('butt'), [W + 1 / 16, 0, 0], '2')]);
    expectEachAsAlone(doc, ['', '2']);
  });

  it('an end the tie-break would leave in NO corner refuses as two corners, never silently losing it', () => {
    // Drawer A's Side Q (x [0, T]) and Front R (z [0, T], flush with Q's outside face at x 0); behind it, Back P (z [-T, 0])
    // starting at x 0 and Side S (x [-T, 0]) ending at z 0. P's x-min end: flush in (P, Q), not in (P, S): (P, S) goes. Q's
    // z-min end: flush in (R, Q), not in (P, Q): (P, Q) goes. So P's end is in none: refused, not planned without it.
    const on = (id: string, name: string, rotation: 0 | 90, length: number, position: V) => createBoard({
      id, name, posture: 'on-edge', rotation, length, width: 4, thickness: T, position,
    });
    const doc = docOf([
      on('q', 'Side Q', 90, 16, [0, 0, 0]),
      on('r', 'Front R', 0, 12, [0, 0, 0]),
      on('p', 'Back P', 0, 12, [0, 0, -T]),
      on('s', 'Side S', 90, 16, [-T, 0, -16]),
    ]);
    expectRefusal(doc, ['q', 'r', 'p', 's'], 'Back P meets two parts at one end.');
  });
});

describe('boxJointPlan: a carcass (spec §5.3)', () => {
  it('two upright sides and a top between them: the checks stay clean', () => {
    const side = (id: string, name: string, x: number) => createBoard({
      id, name, posture: 'upright', rotation: 90, length: 30, width: 11, thickness: 0.75, position: [x, 0, 0],
    });
    const top = createBoard({ id: 't', name: 'Top', posture: 'flat', rotation: 90, length: 24, width: 11, thickness: 0.75, position: [0.75, 29.25, 0] });
    const sides = [side('l', 'Side left', 0), side('r', 'Side right', 24.75)];
    expect(boardExtents(sides[0]!)).toEqual([0.75, 30, 11]);
    const flatTop = { ...top, rotation: 0 as const };
    expect(boardExtents(flatTop)).toEqual([24, 0.75, 11]);
    const doc = docOf([...sides, flatTop]);
    const plan = ok(boxJointPlan(doc, ['l', 'r', 't'], { width: 0.75, swap: false }));
    expect(plan.corners).toHaveLength(2);
    const out = applyBoxJoints(doc, plan);
    expect(part(out, 't').length).toBe(25.5);
    expectComplementary(out, 't', 'l');
    expectComplementary(out, 't', 'r');
    expect(checkDesign(flatDocument(out), NO_LIMITS)).toEqual([]);
  });
});

describe('boxJointPlan: linked carcass sides (a mirrored user whose run dimension is NOT mirrorDim)', () => {
  /** Two upright sides (mirrorDim width, on world Z = the corner's J; run along length) linked to one Shape, and a top
   *  between them; `h` the sides' and top's width along J, `rRot` the right side's turn. */
  const carcass = (lm: boolean, rm: boolean, rRot: Rotation, h: number, o: { length?: number; cuts?: Cut[] } = {}) => {
    const side = (id: string, name: string, x: number, rotation: Rotation) => createBoard({
      id, name, posture: 'upright', rotation, length: o.length ?? 30, width: h, thickness: 0.75, position: [x, 0, 0],
      cuts: (o.cuts ?? []).map((c) => ({ ...c })),
    });
    const l = side('l', 'Side left', 0, 90);
    const r = side('r', 'Side right', 24.75, rRot);
    expect(mirrorDim(l)).toBe('width');
    const top = createBoard({ id: 't', name: 'Top', posture: 'flat', rotation: 0, length: 24, width: h, thickness: 0.75, position: [0.75, 29.25, 0] });
    const shape: Shape = { id: 's1', ...sharedOf(l) };
    const user = (b: Board, mirrored: boolean): ShapedBoard =>
      ({ id: b.id, name: b.name, position: b.position, rotation: b.rotation, shape: 's1', ...(mirrored ? { mirrored: true as const } : {}) });
    return docOf([user(l, lm), user(r, rm), top] as Board[], { shapes: [shape] });
  };
  // [left mirrored, right mirrored, right's turn, height along J]. Mirror's own result (a mirrored user at the inverse
  // turn, 270) is a true mirror image; both mirrored at one turn are the same part twice; and a mirrored user at the
  // SAME turn (90) is a Z-reflection of the other, which an equal-finger layout survives only when it is symmetric
  // along J: an odd count with no odd finger (11-1/4" at 3/4", 15 fingers).
  // 10-1/2" is 14 fingers, an EVEN count with no odd one: through the flag the phase itself flips.
  const SUCCEEDS: [boolean, boolean, Rotation, number][] = [
    [false, true, 270, 11], [true, true, 90, 11], [false, true, 90, 11.25], [false, true, 270, 10.5], [true, true, 90, 10.5],
  ];

  it.each(SUCCEEDS)('upright sides, mirrored %s/%s, right turned %s, %s" along J: one Shape, complementary, checks clean', (lm, rm, rRot, h) => {
    // Both mirrored: the Shape's own board is planned in a MIRRORED user's frame, its sides flipped only along mirrorDim
    // (and its phase and odd end flipped with them, mirrorDim being J).
    const doc = carcass(lm, rm, rRot, h);
    const out = applyBoxJoints(doc, ok(boxJointPlan(doc, ['l', 'r', 't'], { width: 0.75, swap: false })));
    const shapeIds = ['l', 'r'].map((id) => (out.boards.find((b) => b.id === id) as ShapedBoard).shape);
    expect(shapeIds[0]).toBeDefined();
    expect(shapeIds[1]).toBe(shapeIds[0]);
    expectComplementary(out, 't', 'l');
    expectComplementary(out, 't', 'r');
    expect(checkDesign(flatDocument(out), NO_LIMITS)).toEqual([]);
  });

  it.each([11, 10.5])('a mirrored user at the SAME turn, %s" along J: the Z-reflected sides would need different joints, so it refuses', (h) => {
    // 11" at 3/4": 15 fingers, the odd one 1/2" at J's world max (Z max) on every part; through the right side's flag its
    // odd finger would sit at the Shape's other J end from the left side's. 10-1/2": 14 fingers, no odd one, but an even
    // count, so through the flag the finger at J's min becomes a notch. One Shape cannot carry both.
    expectRefusal(carcass(false, true, 90, h), ['l', 'r', 't'], 'These linked parts would need different box joints: Side left, Side right.', { width: 0.75 });
  });

  it.each([11, 10.5])('UNMIRRORED users at opposite turns (90 and 270), %s" along J: the odd finger cannot be at one world edge on both, so it refuses', (h) => {
    // The coordinator's ruling (2026-10-27): with an asymmetric layout (an odd finger at 11", an even count at 10-1/2") one
    // Shape read at two opposite turns puts its odd end (or its phase) at opposite world edges. The same sentence as the
    // mirrored case.
    expectRefusal(carcass(false, false, 270, h), ['l', 'r', 't'], 'These linked parts would need different box joints: Side left, Side right.', { width: 0.75 });
  });

  it('UNMIRRORED users at opposite turns with a symmetric layout (11-1/4": 15 fingers, no odd one): one Shape, complementary', () => {
    const doc = carcass(false, false, 270, 11.25);
    const out = applyBoxJoints(doc, ok(boxJointPlan(doc, ['l', 'r', 't'], { width: 0.75, swap: false })));
    const shapeIds = ['l', 'r'].map((id) => (out.boards.find((b) => b.id === id) as ShapedBoard).shape);
    expect(shapeIds[0]).toBeDefined();
    expect(shapeIds[1]).toBe(shapeIds[0]);
    expectComplementary(out, 't', 'l');
    expectComplementary(out, 't', 'r');
    expect(checkDesign(flatDocument(out), NO_LIMITS)).toEqual([]);
  });

  it.each(SUCCEEDS)('sides that GROW (stopping under the top), mirrored %s/%s, right turned %s, %s" along J: a shelf dado stays put in the world', (lm, rm, rRot, h) => {
    // The run-out moves each side's top end up 3/4"; the dado across each side's inside face must not move (spec §3.2).
    const dado: Cut = { id: 'd', face: 'thickness', from: 'max', across: 'width', offset: 15, width: 0.75, depth: 0.25, stopMin: 0, stopMax: 0 };
    const doc = carcass(lm, rm, rRot, h, { length: 29.25, cuts: [dado] });
    const dadoY = (d: SloydDocument, id: string) => {
      const b = part(d, id);
      const c = b.cuts.find((x) => x.id === 'd')!;
      const [lo, hi] = spanToWorldOffset(b, 1, clippedRegion(b, c).length);
      return [b.position[1] + lo, b.position[1] + hi];
    };
    const before = ['l', 'r'].map((id) => dadoY(doc, id));
    const out = applyBoxJoints(doc, ok(boxJointPlan(doc, ['l', 'r', 't'], { width: 0.75, swap: false })));
    expect(['l', 'r'].map((id) => part(out, id).length)).toEqual([30, 30]);
    expect(['l', 'r'].map((id) => dadoY(out, id))).toEqual(before);
    expectComplementary(out, 't', 'l');
    expectComplementary(out, 't', 'r');
  });
});

describe('boxJointPlan: what a part may already carry (spec §3.5)', () => {
  /** A bottom groove on each side: into the broad face, running along the length. */
  const groove = (id: string): Cut => ({ id, face: 'thickness', from: 'max', across: 'length', offset: 0.25, width: 0.25, depth: 0.25, stopMin: 0, stopMax: 0 });
  const grooved = (kind: Corners) => drawerParts(kind).map((b) => (b.id === 'l' || b.id === 'r' ? { ...b, cuts: [groove(`g${b.id}`)] } : b));

  it.each(['butt', 'empty'] as Corners[])('a grooved drawer (%s): not refused, the grooves still run out at both ends', (kind) => {
    const doc = docOf(grooved(kind));
    const plan = ok(boxJointPlan(doc, DRAWER_IDS, { width: 0.5, swap: false }));
    for (const id of ['l', 'r']) {
      const g = plan.parts.get(id)!.cuts.find((c) => c.id === `g${id}`)!;
      expect([g.across, g.stopMin, g.stopMax]).toEqual(['length', 0, 0]);
    }
    expect(checkDesign(flatDocument(applyBoxJoints(doc, plan)), NO_LIMITS)).toEqual([]);
  });

  it('re-run with a new width: lengths unchanged, every finger set re-laid, no stray cut', () => {
    const doc0 = docOf(grooved('butt'));
    const doc = applyBoxJoints(doc0, ok(boxJointPlan(doc0, DRAWER_IDS, { width: 0.5, swap: false })));
    const plan = ok(boxJointPlan(doc, DRAWER_IDS, { width: 0.375, swap: false }));
    const out = applyBoxJoints(doc, plan);
    expect(['f', 'b', 'l', 'r'].map((id) => part(out, id).length)).toEqual([13, 13, 17, 17]);
    for (const id of ['f', 'b', 'l', 'r']) {
      const b = part(out, id);
      const sets = fingerSets(b);
      expect(sets).toHaveLength(2);
      for (const s of sets) {
        expect(s.layout.count).toBe(11);
        expect(Math.abs(s.layout.width - 0.375)).toBeLessThanOrEqual(EPS);
        expect(Math.abs(s.layout.odd - 0.25)).toBeLessThanOrEqual(EPS);
        expect(oddWorldSide(b, s, 1)).toBe(-1);
      }
      const inSets = new Set(sets.flatMap((s) => s.cutIds));
      expect(b.cuts.filter((c) => !inSets.has(c.id)).map((c) => c.id)).toEqual(id === 'l' || id === 'r' ? [`g${id}`] : []);
    }
    for (const [x, y] of [['f', 'l'], ['f', 'r'], ['b', 'l'], ['b', 'r']]) expectComplementary(out, x!, y!);
    expect(plan.notes).toEqual(['Jointed 4 corners: 11 fingers, 3/8" wide (one odd finger 1/4").']);
  });
});

describe('boxJointPlan: linked parts (spec §6; Spec difference 3 revised)', () => {
  const linkSides = (parts: Board[], opts: { rightMirrored?: boolean; leftMirrored?: boolean } = {}): SloydDocument => {
    const l = parts.find((b) => b.id === 'l')!;
    const r = parts.find((b) => b.id === 'r')!;
    const shape: Shape = { id: 's1', ...sharedOf(l) };
    const user = (b: Board, mirrored?: boolean): ShapedBoard =>
      ({ id: b.id, name: b.name, position: b.position, rotation: b.rotation, shape: 's1', ...(mirrored ? { mirrored: true as const } : {}) });
    return docOf(parts.map((b) => (b === l ? user(l, opts.leftMirrored) : b === r ? user(r, opts.rightMirrored ?? true) : b)) as Board[], { shapes: [shape] });
  };
  const linkFrontBack = (parts: Board[], backRotation: Rotation): SloydDocument => {
    const f = parts.find((b) => b.id === 'f')!;
    const shape: Shape = { id: 's2', ...sharedOf(f) };
    const user = (b: Board, rotation: Rotation): ShapedBoard => ({ id: b.id, name: b.name, position: b.position, rotation, shape: 's2' });
    return docOf(parts.map((b) => (b.id === 'f' ? user(b, 0) : b.id === 'b' ? user(b, backRotation) : b)) as Board[], { shapes: [shape] });
  };
  const oneShapeFor = (doc: SloydDocument, ids: string[]) => {
    const shapeIds = ids.map((id) => (doc.boards.find((b) => b.id === id) as ShapedBoard).shape);
    expect(new Set(shapeIds).size).toBe(1);
    expect(shapeIds[0]).toBeDefined();
  };
  const reachesOutside = (doc: SloydDocument) => {
    for (const id of ['f', 'b']) expect(closeIv([span(part(doc, id), 0)], [[0, 13]])).toBe(true);
    for (const id of ['l', 'r']) expect(closeIv([span(part(doc, id), 2)], [[0, 17]])).toBe(true);
  };

  it('linked, mirrored sides: one Shape both sides resolve, one cut-list row', () => {
    const doc = linkSides(drawerParts('butt'));
    const out = applyBoxJoints(doc, ok(boxJointPlan(doc, DRAWER_IDS, { width: 0.5, swap: false })));
    oneShapeFor(out, ['l', 'r']);
    for (const [x, y] of [['f', 'l'], ['f', 'r'], ['b', 'l'], ['b', 'r']]) expectComplementary(out, x!, y!);
    const rows = buildCutList(flatDocument(out)).groups.flatMap((g) => g.rows);
    expect(rows.find((r) => r.names.includes('Side left'))!.names).toEqual(['Side left', 'Side right']);
    expect(checkDesign(flatDocument(out), NO_LIMITS)).toEqual([]);
  });

  it('(a) linked Front/Back on the butt drawer, Back turned 180°: both grow, both reach the outside, checks clean', () => {
    const doc = linkFrontBack(drawerParts('butt'), 180);
    const out = applyBoxJoints(doc, ok(boxJointPlan(doc, DRAWER_IDS, { width: 0.5, swap: false })));
    oneShapeFor(out, ['f', 'b']);
    reachesOutside(out);
    for (const [x, y] of [['f', 'l'], ['f', 'r'], ['b', 'l'], ['b', 'r']]) expectComplementary(out, x!, y!);
    expect(checkDesign(flatDocument(out), NO_LIMITS)).toEqual([]);
  });

  it('(b) linked mirrored sides on the EMPTY drawer: both grow, both reach the outside, checks clean', () => {
    const doc = linkSides(drawerParts('empty'));
    const out = applyBoxJoints(doc, ok(boxJointPlan(doc, DRAWER_IDS, { width: 0.5, swap: false })));
    oneShapeFor(out, ['l', 'r']);
    reachesOutside(out);
    for (const [x, y] of [['f', 'l'], ['f', 'r'], ['b', 'l'], ['b', 'r']]) expectComplementary(out, x!, y!);
    expect(checkDesign(flatDocument(out), NO_LIMITS)).toEqual([]);
  });

  it('linked sides in a drawer assembly turned 90°: lands exactly (keepWorld)', () => {
    const inner = linkSides(drawerParts('empty'));
    const doc: SloydDocument = {
      ...createDocument('Turned'), shapes: inner.shapes, boards: [],
      instances: [{ id: 'i1', name: 'Drawer', definition: 'd1', position: [40, 0, 40], rotation: 90 }],
      definitions: [{ id: 'd1', boards: inner.boards, instances: [], hardware: [] }],
    };
    const ids = DRAWER_IDS.map((id) => `i1/${id}`);
    const out = applyBoxJoints(doc, ok(boxJointPlan(doc, ids, { width: 0.5, swap: false })));
    for (const [x, y] of [['f', 'l'], ['f', 'r'], ['b', 'l'], ['b', 'r']]) expectComplementary(out, `i1/${x}`, `i1/${y}`);
    expect(checkDesign(flatDocument(out), NO_LIMITS)).toEqual([]);
  });

  it('Front and Side left only, with the sides linked: the linked-mate sentence naming Side right', () => {
    const doc = linkSides(drawerParts('butt'));
    expectRefusal(doc, ['f', 'l'], "Side left is linked to Side right — select Side right's corner too, or Unlink first.");
  });

  it('linked fronts of two drawers that need different joints: the disagreement sentence', () => {
    const a = drawerParts('butt');
    const b = drawerParts('butt', { t: 0.75 }).map((p) => ({
      ...p, id: `${p.id}2`, name: `${p.name} 2`, position: [p.position[0] + 40, p.position[1], p.position[2]] as [number, number, number],
    }));
    // Front 2 is a 1/2" part between 3/4" sides: the same Shape as Front.
    const f2 = b.find((p) => p.id === 'f2')!;
    const f = a.find((p) => p.id === 'f')!;
    const shape: Shape = { id: 's3', ...sharedOf(f) };
    const user = (p: Board, x: number): ShapedBoard => ({ id: p.id, name: p.name, position: [x, 0, 0], rotation: 0, shape: 's3' });
    const parts = [...a.filter((p) => p !== f), ...b.filter((p) => p !== f2)];
    const doc = docOf([...parts, user(f, 0.5), user(f2, 40.75)] as Board[], { shapes: [shape] });
    expectRefusal(doc, doc.boards.map((x) => x.id), 'These linked parts would need different box joints: Front, Front 2.');
  });

  it('linked fronts of two identical drawers at non-dyadic X offsets: every offset succeeds, one Shape (the size at 1e-9)', () => {
    // Measured in the final review: the run-out size is a world subtraction (`e.far - p0`), so the same drawer at another
    // X offset can plan a size an ulp off; compared exactly, 14 of 40 offsets on the 7 mm grid refused as disagreeing.
    const mm = (v: number) => v / 25.4;
    const dims = { t: mm(12), h: mm(100), inside: [mm(300), mm(400)] as [number, number] };
    const offsets = [...Array.from({ length: 40 }, (_, i) => mm(7 * (i + 1) + 400)), 13.37, 20.01];
    const refused: string[] = [];
    for (const dx of offsets) {
      const a = drawerParts('butt', dims);
      const b = drawerParts('butt', dims).map((p) => ({
        ...p, id: `${p.id}2`, name: `${p.name} 2`, position: [p.position[0] + dx, p.position[1], p.position[2]] as [number, number, number],
      }));
      const f = a.find((p) => p.id === 'f')!;
      const f2 = b.find((p) => p.id === 'f2')!;
      const shape: Shape = { id: 's4', ...sharedOf(f) };
      const user = (p: Board): ShapedBoard => ({ id: p.id, name: p.name, position: p.position, rotation: 0, shape: 's4' });
      const parts = [...a.filter((p) => p !== f), ...b.filter((p) => p !== f2)];
      const doc = docOf([...parts, user(f), user(f2)] as Board[], { shapes: [shape], units: METRIC });
      const plan = boxJointPlan(doc, doc.boards.map((x) => x.id), { width: mm(12), swap: false });
      if (typeof plan === 'string') { refused.push(`${dx}: ${plan}`); continue; }
      const out = applyBoxJoints(doc, plan);
      oneShapeFor(out, ['f', 'f2']);
      for (const [x, y] of [['f', 'l'], ['f', 'r'], ['f2', 'l2'], ['f2', 'r2']]) expectComplementary(out, x!, y!);
    }
    expect(refused).toEqual([]);
  });

  it('every user mirrored on a non-dyadic size: the write would split the Shape, so the plan refuses (post-condition)', () => {
    // Found by search: lowering the mirrored founder's new cuts back through mirrorCut is not bit-exact here (a dado
    // across the side at 64 mm), so regroupShapes would leave the two sides on two Shapes.
    const mm = (v: number) => v / 25.4;
    const parts = drawerParts('empty', { t: mm(12), h: mm(100), inside: [mm(300), mm(400)] });
    const dado: Cut = { id: 'd', face: 'thickness', from: 'max', across: 'width', offset: mm(64), width: mm(12), depth: mm(6), stopMin: 0, stopMax: 0 };
    const withDado = parts.map((b) => (b.id === 'l' ? { ...b, cuts: [dado] } : b));
    const doc = { ...linkSides(withDado, { leftMirrored: true, rightMirrored: true }), units: METRIC };
    const before = JSON.stringify(doc);
    expect(boxJointPlan(doc, DRAWER_IDS, { width: mm(12), swap: false }))
      .toBe("Box joints can't keep these linked parts linked: Side left, Side right. Unlink them first.");
    expect(JSON.stringify(doc)).toBe(before);
  });
});

describe('boxJointPlan: refusals (each leaves the document unchanged)', () => {
  const refuses = expectRefusal;

  it('a width of zero', () => refuses(docOf(drawerParts('butt')), DRAWER_IDS, BOX_WIDTH_POSITIVE, { width: 0 }));

  it('no corner at all', () => {
    const [f, b] = drawerParts('butt');
    refuses(docOf([f!, b!]), ['f', 'b'], BOX_NO_CORNER);
  });

  it('a part inside a mirrored copy', () => {
    const doc: SloydDocument = {
      ...createDocument('M'), boards: [],
      instances: [{ id: 'i1', name: 'Drawer', definition: 'd1', position: [0, 0, 0], rotation: 0, mirrored: true }],
      definitions: [{ id: 'd1', boards: drawerParts('butt'), instances: [], hardware: [] }],
    };
    refuses(doc, DRAWER_IDS.map((id) => `i1/${id}`), "Box joints can't reach a part inside a mirrored copy yet: Drawer › Front.");
  });

  it('the parts of a corner in different containers', () => {
    const [f, , l] = drawerParts('butt');
    const doc: SloydDocument = {
      ...createDocument('C'), boards: [f!],
      instances: [{ id: 'i1', name: 'Box', definition: 'd1', position: [0, 0, 0], rotation: 0 }],
      definitions: [{ id: 'd1', boards: [l!], instances: [], hardware: [] }],
    };
    refuses(doc, ['f', 'i1/l'], 'Front and Box › Side left must be in the same assembly.');
  });

  it('different heights along the joint', () => {
    // Uneven corners Task 8 (re-pointed): box joints take an uneven corner now (spec §3.1), so Side left 1" taller is no
    // heights refusal; at 1/2" over the shared 4" it is an EVEN count (8), which refuses (§4.2).
    const parts = drawerParts('butt').map((b) => (b.id === 'l' ? { ...b, width: 5 } : b));
    refuses(docOf(parts), DRAWER_IDS,
      'Front and Side left need an odd number of fingers, so Side left can hold Front\'s fingers at both edges; try 7/16" fingers.');
  });

  it('uneven corners for box joints since they opt in (uneven corners Task 8, re-pointed from Task 3\'s pin): taller, shorter, staggered', () => {
    // A Front 1" taller above and one 1/2" taller below and above: uneven corners, which at 1/2" over the sides' 4" are an
    // even count (the odd-count sentence); a staggered pair (the Front up 1/2", Side left down 1/2"): the staggered sentence.
    // The document untouched every time.
    const odd = 'Front and Side left need an odd number of fingers, so Front can hold Side left\'s fingers at both edges; try 7/16" fingers.';
    const patched = (f: Partial<Board>, l: Partial<Board> = {}) =>
      docOf(drawerParts('butt').map((b) => (b.id === 'f' ? { ...b, ...f } : b.id === 'l' ? { ...b, ...l } : b)));
    refuses(patched({ width: 5 }), DRAWER_IDS, odd);
    refuses(patched({ width: 5.5, position: [T, -0.5, 0] }), DRAWER_IDS, odd);
    refuses(patched({ position: [T, 0.5, 0] }, { position: [0, -0.5, 0] }), DRAWER_IDS,
      'Front and Side left each run past the other along the joint; one of them has to cover the other\'s whole height.');
  });

  it('one end meeting two parts', () => {
    const parts = drawerParts('butt');
    const l2 = { ...parts[2]!, id: 'l2', name: 'Side left 2' };
    refuses(docOf([...parts, l2]), [...DRAWER_IDS, 'l2'], 'Front meets two parts at one end.');
  });

  it('a three-way corner (a tray: four sides and a bottom jointed along its edges)', () => {
    const bottom = createBoard({ id: 'bt', name: 'Bottom', posture: 'flat', rotation: 0, length: 13, width: 17, thickness: T, position: [0, 0, 0] });
    expect(boardExtents(bottom)).toEqual([13, 0.5, 17]);
    refuses(docOf([...drawerParts('overlap'), bottom]), [...DRAWER_IDS, 'bt'],
      'Front would be box-jointed on two different edges — that isn\'t supported yet.');
  });

  it('too short for four fingers (H = 1.6, w = 1/2: three, the sliver merged)', () => {
    refuses(docOf(drawerParts('butt', { h: 1.6 })), DRAWER_IDS, 'Front and Side left are too narrow for four 1/2" fingers — try narrower fingers.');
  });

  it('an UNEVEN corner laid out at four: the odd-count refusal with a suggested width, not "too narrow" (fu 489 moved the boundary)', () => {
    // The uneven drawer's parts unjointed: the Front 1/2" taller above and below a 2" shared span; 1/2" fingers lay out 4 (even).
    const front = createBoard({ id: 'f', name: 'Front', posture: 'on-edge', rotation: 0, length: 12, width: 3, thickness: T, position: [T, -0.5, 0] });
    const [, b, l, r] = drawerParts('butt', { h: 2 });
    const doc = docOf([front, b!, l!, r!]);
    const out = boxJointPlan(doc, DRAWER_IDS, { width: 0.5, swap: false });
    expect(out).toMatch(/^Front and Side left need an odd number of fingers, so Front can hold Side left's fingers at both edges; try 7\/16" fingers\.$/);
  });

  it.each([[2, 0.5, 0.5], [1.9, 0.5, 0.4], [1.75, 0.5, 0.25]])('four fingers (fu 489): H %s at %s plans every corner, complementary, no tenon read (odd %s)', (h, w, odd) => {
    const doc = docOf(drawerParts('butt', { h }));
    const plan = ok(boxJointPlan(doc, DRAWER_IDS, { width: w, swap: false }));
    expect(plan.corners).toHaveLength(4);
    for (const c of plan.corners) {
      expect(c.layout.count).toBe(4);
      expect(Math.abs(c.layout.odd - odd)).toBeLessThanOrEqual(EPS);
    }
    const out = applyBoxJoints(doc, plan);
    for (const [a, b] of [['f', 'l'], ['f', 'r'], ['b', 'l'], ['b', 'r']] as const) expectComplementary(out, a, b);
    for (const id of DRAWER_IDS) {
      const p = part(out, id);
      expect(fingerSets(p).map((s) => s.layout.count)).toEqual([4, 4]);
      expect(findTenons(p)).toEqual([]);
    }
    const rows = buildCutList(flatDocument(out)).groups.flatMap((g) => g.rows).flatMap((r) => r.setup);
    expect(rows.filter((s) => s.startsWith('Box joint — 4 fingers'))).toHaveLength(4);
  });

  describe('plain stock only (spec §3.5)', () => {
    const tenon = { id: 'rt', end: 'max' as const, diameter: 0.25, length: 0.5 };
    const angle = { id: 'ac', ...taperCut({ face: 'thickness', from: 'max', end: 'min', amount: 0.125, start: 6 }) } as AngleCut;
    const curve = { id: 'cv', ...archCurve({ through: 'thickness', along: 'length', side: 'max', from: 'min', start: 4, span: 4, rise: 0.5 }) } as CurveCut;
    const profile: ProfileCut = { id: 'pf', face: 'max', kind: 'roundover', size: 0.125, facing: 'face',
      run: { start: { side: { across: 'width', from: 'max' }, from: 'min', at: 2 }, end: { side: { across: 'width', from: 'max' }, from: 'min', at: 8 } } };
    const bands = withBands([], [{ across: 'width', from: 'max' }], BUILT_IN_BAND_ID);
    const onBack = (patch: Partial<Board>) => drawerParts('butt').map((b) => (b.id === 'b' ? { ...b, ...patch } : b));
    // Joints on featured parts (spec §4.1): angle cuts, curves, profiles and bands are no longer plain-stock refusals; each is
    // judged clear of the joint AFTER the ends move (`notClear`). The taper runs to the Back's min end, into its zone: the
    // in-the-way sentence. The arch (4 to 8) and the stopped roundover (2 to 8) are clear of both 1/2" zones, and the
    // built-in band is iron-on tape, 0 thick (never judged): each plans. A round tenon keeps its plain-stock sentence.
    it('an angle cut reaching the jointed end: in the way', () => {
      refuses(docOf(onBack({ angleCuts: [angle] })), DRAWER_IDS, boxFeatureInTheWay('Back', 'angle cut'));
    });
    it.each([
      ['a curve', { curves: [curve] }],
      ['an edge profile', { profiles: [profile] }],
      ['edge banding (tape)', { bands }],
    ] as [string, Partial<Board>][])('%s clear of the joint: plans', (_word, patch) => {
      expect(typeof boxJointPlan(docOf(onBack(patch)), DRAWER_IDS, { width: 0.5, swap: false })).not.toBe('string');
    });
    it('a round tenon', () => {
      refuses(docOf(onBack({ tenons: [tenon] })), DRAWER_IDS, `Back has a round tenon — box joints work on plain stock for now.`);
    });
    it('the copy order: a part with two features gets the earlier word', () => {
      // Joints on featured parts (spec §4.1): the plain-stock kinds (`featureOf`) are tested before any end moves, so a round
      // tenon is named before an angle cut in the way.
      refuses(docOf(onBack({ tenons: [tenon], angleCuts: [angle] })), DRAWER_IDS, 'Back has a round tenon — box joints work on plain stock for now.');
      // Neither a clear curve nor a tape band (0 thick) is a refusal now (spec §4.1): the pair plans.
      expect(typeof boxJointPlan(docOf(onBack({ bands, curves: [curve] })), DRAWER_IDS, { width: 0.5, swap: false })).not.toBe('string');
    });
    it('a LEANING candidate (judged on its pre-lean box): the lean sentence, before the heights test', () => {
      // Side left leans and is also a different height from the top along the joint: the lean is decided first.
      const side = (id: string, name: string, x: number, width: number, lean?: Lean) => createBoard({
        id, name, posture: 'upright', rotation: 90, length: 30, width, thickness: 0.75, position: [x, 0, 0], ...(lean ? { lean } : {}),
      });
      const top = createBoard({ id: 't', name: 'Top', posture: 'flat', rotation: 0, length: 24, width: 11, thickness: 0.75, position: [0.75, 29.25, 0] });
      const l = side('l', 'Side left', 0, 10, { x: 0.05, z: 0, face: 'thickness' });
      expect(leans(l)).toBe(true);
      const doc = docOf([l, side('r', 'Side right', 24.75, 11), top]);
      refuses(doc, ['l', 'r', 't'], 'Side left has a lean — box joints work on plain stock for now.');
      // Unleaned, the same selection takes the uneven corner's sentence (re-pointed, uneven corners Task 8: the Top 1" deeper
      // than Side left is an uneven corner, 20 fingers at 1/2" an even count): the order is what the test above pins.
      const plain = docOf([side('l', 'Side left', 0, 10), side('r', 'Side right', 24.75, 11), top]);
      refuses(plain, ['l', 'r', 't'],
        'Side left and Top need an odd number of fingers, so Top can hold Side left\'s fingers at both edges; try 7/16" fingers.');
    });
  });

  /** Side left (turn 90: length along +Z from min... read through endFacing) with one cut at its end facing Front. */
  const sideWith = (cut: Omit<Cut, 'id'>) => drawerParts('butt').map((b) => (b.id === 'l' ? { ...b, cuts: [{ id: 'x', ...cut }] } : b));
  const frontEnd = (): CutFrom => endFacing(drawerParts('butt')[2]!, 2, -1);

  it('a cut in the corner region that does not run through it', () => {
    const e = frontEnd();
    const L = 17;
    const offset = e === 'min' ? 0.1 : L - 0.3;
    refuses(docOf(sideWith({ face: 'thickness', from: 'max', across: 'width', offset, width: 0.2, depth: 0.25, stopMin: 0, stopMax: 0 })),
      DRAWER_IDS, 'Side left has a cut where the fingers go — remove it first.');
  });

  it('a PARTIAL-thickness rabbet across the end, over the fingers (the recogniser ignores it; the planner must not)', () => {
    const e = frontEnd();
    const offset = e === 'min' ? 0 : 17 - T;
    refuses(docOf(sideWith({ face: 'thickness', from: 'max', across: 'width', offset, width: T, depth: 0.25, stopMin: 0, stopMax: 0 })),
      DRAWER_IDS, 'Side left has a cut where the fingers go — remove it first.');
  });

  it('an end-grain mortise in the jointed end (resizeEnd cannot re-face it): the cut sentence, not a throw', () => {
    refuses(docOf(sideWith({ face: 'length', from: frontEnd(), across: 'width', offset: 0.15, width: 0.2, depth: 0.3, stopMin: 1, stopMax: 1 })),
      DRAWER_IDS, 'Side left has a cut where the fingers go — remove it first.');
  });

  it('an end rabbet WIDER than the other part\'s thickness (it runs past the region, but across J, not along the run)', () => {
    const offset = frontEnd() === 'min' ? 0 : 17 - 0.75;
    refuses(docOf(sideWith({ face: 'thickness', from: 'max', across: 'width', offset, width: 0.75, depth: 0.25, stopMin: 0, stopMax: 0 })),
      DRAWER_IDS, 'Side left has a cut where the fingers go — remove it first.');
  });

  it('a rectangular tenon\'s cheeks, longer than the other part\'s thickness, on an end that does not move', () => {
    // The butt drawer's sides do not move; two cheeks 3/4" long (the front is 1/2" thick) leave a centred tenon.
    const e = frontEnd();
    const offset = e === 'min' ? 0 : 17 - 0.75;
    const cheek = (id: string, from: CutFrom): Cut => ({ id, face: 'thickness', from, across: 'width', offset, width: 0.75, depth: 0.125, stopMin: 0, stopMax: 0 });
    const parts = drawerParts('butt').map((b) => (b.id === 'l' ? { ...b, cuts: [cheek('c1', 'min'), cheek('c2', 'max')] } : b));
    refuses(docOf(parts), DRAWER_IDS, 'Side left has a cut where the fingers go — remove it first.');
  });

  it('a hole touching the corner region', () => {
    const e = frontEnd();
    const row: HoleRow = { id: 'h', face: 'thickness', from: 'max', diameter: 0.25, depth: 0.25, along: 'length', alongFrom: e, station: 0.25, count: 1, pitch: 1, acrossFrom: 'min', inset: 2 };
    const parts = drawerParts('butt').map((b) => (b.id === 'l' ? { ...b, holes: [row] } : b));
    refuses(docOf(parts), DRAWER_IDS, 'Side left has a hole where the fingers go — move or remove it first.');
  });
});

describe('boxJointPlan: notes', () => {
  it('a shelf touching nothing at a corner: success, the ignored line last', () => {
    // Mid-depth and clear of the drawer: no end of it lies in any drawer part's slab, so it is no candidate under spec
    // §3.1's two tests alone (independent of the J-overlap rule, which the stacked-drawer test pins).
    const shelf = createBoard({ id: 's', name: 'Shelf', length: 10, width: 4, thickness: T, position: [30, 0, 6] });
    const doc = docOf([...drawerParts('butt'), shelf]);
    const plan = ok(boxJointPlan(doc, [...DRAWER_IDS, 's'], { width: 0.5, swap: false }));
    expect(plan.notes.at(-1)).toBe("Shelf isn't at a corner with another selected part.");
    expect(plan.parts.has('s')).toBe(false);
  });

  it('the jointed line: singular, every finger w (no parenthesis), and per corner when the layouts differ', () => {
    const [f, , l] = drawerParts('butt');
    expect(ok(boxJointPlan(docOf([f!, l!]), ['f', 'l'], { width: 0.5, swap: false })).notes)
      .toEqual(['Jointed 1 corner: 8 fingers, 1/2" wide.', 'Front is now 1/2" longer.']);
    const [f45, , l45] = drawerParts('butt', { h: 4.5 });
    expect(ok(boxJointPlan(docOf([f45!, l45!]), ['f', 'l'], { width: 0.5, swap: false })).notes[0])
      .toBe('Jointed 1 corner: 9 fingers, 1/2" wide.');
    const [f6, , l6] = drawerParts('butt', { h: 6.25 }).map((b) => ({
      ...b, id: `${b.id}2`, name: `${b.name} 2`, position: [b.position[0] + 40, b.position[1], b.position[2]] as [number, number, number],
    }));
    const two = ok(boxJointPlan(docOf([f!, l!, f6!, l6!]), ['f', 'l', 'f2', 'l2'], { width: 0.5, swap: false }));
    expect(two.notes.slice(0, 3)).toEqual([
      'Jointed 2 corners:',
      'Front and Side left: 8 fingers, 1/2" wide.',
      'Front 2 and Side left 2: 13 fingers, 1/2" wide (one odd finger 1/4").',
    ]);
  });

  it('a metric drawer (12 mm stock): the default width is 12 mm and the notes print mm', () => {
    const mm = (v: number) => v / 25.4;
    const parts = drawerParts('butt', { t: mm(12), h: mm(100), inside: [mm(300), mm(400)] });
    const doc = docOf(parts, { units: METRIC });
    const w = defaultFingerWidth(mm(12), METRIC);
    expect(w).toBe(12 / 25.4);
    const plan = ok(boxJointPlan(doc, DRAWER_IDS, { width: w, swap: false }));
    expect(plan.notes[0]).toBe('Jointed 4 corners: 9 fingers, 12 mm wide (one odd finger 4 mm).');
    expect(plan.notes.slice(1)).toEqual(['Front is now 24 mm longer.', 'Back is now 24 mm longer.']);
    const out = applyBoxJoints(doc, plan);
    for (const [x, y] of [['f', 'l'], ['f', 'r'], ['b', 'l'], ['b', 'r']]) expectComplementary(out, x!, y!);
    expect(checkDesign(flatDocument(out), NO_LIMITS)).toEqual([]);
  });
});

// ---------------------------------------------------------------------------------------------------------------------
// Uneven corners (uneven-corners spec §4.1–§4.4; plan Task 7): `notchCuts`' base, the recogniser's second pass, the zone.
// The family over H, w and margins is boxJoints.uneven.test.ts.
// ---------------------------------------------------------------------------------------------------------------------

describe('uneven: the recogniser (uneven-corners spec §4.3)', () => {
  const cut = (id: string, offset: number, width: number): Cut => ({
    id, face: 'length', from: 'min', across: 'thickness', offset, width, depth: 0.5, stopMin: 0, stopMax: 0,
  });
  const read = (J: number, cuts: Cut[]) => fingerSets(createBoard({ length: 20, width: J, thickness: 0.5, cuts }));

  it('notchCuts\' base offsets every notch by base and leaves the widths alone; 0 is byte for byte as without it', () => {
    for (const [H, w] of [[4.25, 0.5], [4.5, 0.5], [100 / 25.4, 6 / 25.4]] as const) {
      const l = fingerLayout(H, w)!;
      for (const oddEnd of ['min', 'max'] as const) {
        const ids = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i'];
        const today = notchCuts(l, false, oddEnd, 'length', 'min', 'width', 0.5, ids);
        expect(notchCuts(l, false, oddEnd, 'length', 'min', 'width', 0.5, ids, 0)).toEqual(today);
        const based = notchCuts(l, false, oddEnd, 'length', 'min', 'width', 0.5, ids, 0.75);
        expect(based).toEqual(today.map((c) => ({ ...c, offset: 0.75 + c.offset })));
      }
    }
  });

  it.each(EVERY)('today\'s sets carry no span key: $H at $w, finger at min $fingerAtMin, odd at $oddEnd, $dim $end',
    ({ H, w, fingerAtMin, oddEnd, dim, end }) => {
      const { board } = planned(fingerLayout(H, w)!, fingerAtMin, oddEnd, dim, end, 0.5, 20);
      const restored = { ...board, cuts: board.cuts.map((c) => refaceFromEnd(board, c, dim)!) };
      for (const b of [board, restored]) {
        const sets = fingerSets(b);
        expect(sets).toHaveLength(1);
        expect('span' in sets[0]).toBe(false);
      }
    });

  it('reclassification: a hand-made peelable pattern (an odd count, plain wood at both ends) reads as a set with a span', () => {
    // plain 0.3, notch, finger, notch, finger, notch, plain 0.7 (all 1/2): nothing today (two differing ends).
    const sets = read(3.5, [cut('a', 0.3, 0.5), cut('b', 1.3, 0.5), cut('c', 2.3, 0.5)]);
    expect(sets).toHaveLength(1);
    const [s] = sets;
    expect({ ...s, layout: undefined, span: undefined }).toEqual({
      dim: 'length', end: 'min', layout: undefined, depth: 0.5, fingerAtMin: false, oddEnd: null, cutIds: ['a', 'b', 'c'], span: undefined,
    });
    expect(s.layout.count).toBe(5);
    for (const [k, v] of [['width', 0.5], ['odd', 0.5], ['length', 2.5]] as const) expect(Math.abs(s.layout[k] - v)).toBeLessThanOrEqual(EPS);
    expect(Math.abs(s.span![0] - 0.3)).toBeLessThanOrEqual(EPS);
    expect(Math.abs(s.span![1] - 2.8)).toBeLessThanOrEqual(EPS);
  });

  it('reclassification: an even set with plain wood past its edge notch reads as the five-set inside it (the spec\'s rule)', () => {
    // [plain 1, notch, finger, notch, finger, notch, finger 1/2]: today nothing (ends 1 and 1/2 both off… 1 is 2w). Pass 2
    // peels BOTH wood ends, the edge finger included (§4.3: "no order, no choice"), leaving notch…notch, five. The shape
    // cannot tell this from 1/2 plain past an odd seven-set with a finger at min (§4.2's reason Hi never ends in a finger).
    const sets = read(4, [cut('a', 1, 0.5), cut('b', 2, 0.5), cut('c', 3, 0.5)]);
    expect(sets.map((s) => [s.layout.count, s.fingerAtMin, s.oddEnd, s.span])).toEqual([[5, false, null, [1, 3.5]]]);
  });

  it('pass 2 reads nothing when what is left is no set', () => {
    // Three left (notch, finger, notch): fewer than four, the floor since fu 489 (plain 1 each side, 2w, so today's reading is no set either).
    expect(read(3.5, [cut('a', 1, 0.5), cut('b', 2, 0.5)])).toEqual([]);
    // An odd segment INSIDE what is left (a 1/4 finger between full ones): no set by today's rule.
    expect(read(3.75, [cut('a', 0.5, 0.5), cut('b', 1.25, 0.5), cut('c', 2.25, 0.5)])).toEqual([]);
    // Two differing ends left after peeling (an odd notch at each end).
    expect(read(3.5, [cut('a', 0.5, 0.25), cut('b', 1.25, 0.5), cut('c', 2.25, 0.25)])).toEqual([]);
    // A notch depth that differs still refuses before either pass.
    expect(read(3.5, [cut('a', 0.3, 0.5), cut('b', 1.3, 0.5), { ...cut('c', 2.3, 0.5), depth: 0.6 }])).toEqual([]);
  });

  it('the builder check\'s case: 5.5 at 3/4 is an EVEN count (8), the input the planner refuses on an uneven corner', () => {
    const l = fingerLayout(5.5, 0.75)!;
    expect([l.count, l.odd]).toEqual([8, 0.25]);
    // Why: with N even, Hi must end in a layout finger at one edge. Cut so (finger at J min, the odd 1/4 at min, plain
    // 1/2 above), its two wood ends are the odd finger and the plain wood, and pass 2 peels both: a seven-set over
    // [1/4, 5.5], not the planned eight over [0, 5.5].
    const ids = ['a', 'b', 'c', 'd'];
    const b = createBoard({ length: 20, width: 6, thickness: 0.5, cuts: notchCuts(l, true, 'min', 'length', 'min', 'width', 0.5, ids) });
    const [s] = fingerSets(b);
    expect([s.layout.count, s.cutIds, s.span]).toEqual([7, ids, [0.25, 5.5]]);
  });

  it('fingerSetZone narrows J to a set\'s span, and is unchanged without one', () => {
    const b = { length: 20, width: 6, thickness: 0.5 };
    expect(fingerSetZone(b, { dim: 'length', end: 'max', depth: 0.5 })).toEqual({ length: [19.5, 20], width: [0, 6], thickness: [0, 0.5] });
    expect(fingerSetZone(b, { dim: 'length', end: 'max', depth: 0.5, span: [0.5, 5] }))
      .toEqual({ length: [19.5, 20], width: [0.5, 5], thickness: [0, 0.5] });
    expect(fingerSetZone(b, { dim: 'width', end: 'min', depth: 0.5, span: [1, 15] }))
      .toEqual({ length: [1, 15], width: [0, 0.5], thickness: [0, 0.5] });
  });
});

// ---------------------------------------------------------------------------------------------------------------------
// Uneven corners, the planner (uneven-corners spec §4.1, §4.2; plan Task 8): the layout over the shared span, Hi notched at
// both edges of it (an odd count, the user's ruling 2026-11-01), the phase fixed, Swap set aside. Every planned part is
// recognised against Task 7's oracle (boxJointsUnevenFixtures.ts), built from the inputs.
// ---------------------------------------------------------------------------------------------------------------------

describe('uneven: the planner (uneven-corners spec §4.1, §4.2)', () => {
  /** The drawer with sides `h` tall and the Front `below` / `above` past them on world Y (the Back as tall as the sides);
   *  `sidesUp` instead makes both SIDES that much taller (Hi turned 90°, the Front and Back the sides' old height). */
  const unevenDrawer = (h: number, below: number, above: number, o: { sidesUp?: boolean; units?: Units } = {}) => {
    const parts = drawerParts('butt', { h });
    const grow = (b: Board): Board => ({ ...b, width: h + below + above, position: [b.position[0], -below, b.position[2]] });
    return docOf(parts.map((b) => ((o.sidesUp ? b.id === 'l' || b.id === 'r' : b.id === 'f') ? grow(b) : b)), o.units ? { units: o.units } : {});
  };
  const plan = (doc: SloydDocument, ids: string[], w: number, swap = false) => boxJointPlan(doc, ids, { width: w, swap });
  const jointed = (doc: SloydDocument, ids: string[], w: number, swap = false) => applyBoxJoints(doc, ok(plan(doc, ids, w, swap)));

  /** World J span of `b`. */
  const jSpan = (b: Board, J: number) => span(b, J);
  /** The end of `b` along run axis `k` that faces `other`. */
  const endToward = (b: Board, other: Board, k: number): -1 | 1 => ((span(b, k)[0] + span(b, k)[1]) / 2 < (span(other, k)[0] + span(other, k)[1]) / 2 ? 1 : -1);

  /**
   * Task 7's oracle on one planned end: `b`'s set at its end facing world `side` along `k`, against the layout over the
   * shared span `shared` (world, on `J`) at width `w`, the odd finger at the shared span's world-J min; `hi`: `b` is
   * notched at both edges of it, else fingered there. Pass 1 or pass 2 as the oracle says; the notches exactly.
   */
  function expectOracle(b: Board, k: number, side: -1 | 1, J: number, shared: [number, number], w: number, hi: boolean) {
    const d = axisDimensions(b)[k]!;
    const set = fingerSetAt(b, d, endFacing(b, k, side));
    expect(set).not.toBeNull();
    const H = shared[1] - shared[0];
    const l = fingerLayout(H, w)!;
    const [p0, p1] = jSpan(b, J);
    const minAtWorldMin = endFacing(b, J, -1) === 'min';
    const [belowL, aboveL] = minAtWorldMin ? [shared[0] - p0, p1 - shared[1]] : [p1 - shared[1], shared[0] - p0];
    const oddEndL: CutFrom = minAtWorldMin ? 'min' : 'max';
    const widths = plannedWidths(l.count, l.width, l.odd, oddEndL);
    const notches = plannedNotches(H, widths, belowL, hi ? 0 : 1);
    const got = rebuilt(set!);
    expect(got).toHaveLength(notches.length);
    got.forEach(([lo, z], i) => {
      expect(Math.abs(lo - notches[i]![0])).toBeLessThanOrEqual(EPS);
      expect(Math.abs(z - notches[i]![1])).toBeLessThanOrEqual(EPS);
    });
    expect(set!.cutIds).toHaveLength(notches.length);
    if (!hi) {
      // Lo: its whole J is the shared span; today's reading, a finger at both ends.
      expect('span' in set!).toBe(false);
      expect(set!.layout.count).toBe(l.count);
      expect(set!.fingerAtMin).toBe(true);
      expect(set!.oddEnd).toBe(l.odd === l.width ? null : oddEndL);
      return;
    }
    const { branch, full } = branchOf(widths, w, belowL, aboveL);
    if (branch === 'pass 1') {
      const N = full.length;
      const at = (s: number) => Math.abs(s - w) <= EPS;
      expect('span' in set!).toBe(false);
      expect(set!.layout.count).toBe(N);
      expect(set!.fingerAtMin).toBe(belowL > EPS);
      expect(set!.oddEnd).toBe(!at(full[0]!) ? 'min' : !at(full[N - 1]!) ? 'max' : null);
    } else {
      expect(set!.layout.count).toBe(l.count);
      expect(set!.fingerAtMin).toBe(false);
      expect(set!.oddEnd).toBe(l.odd === l.width ? null : oddEndL);
      expect(set!.span).toBeDefined();
      expect(Math.abs(set!.span![0] - belowL)).toBeLessThanOrEqual(EPS);
      expect(Math.abs(set!.span![1] - (belowL + H))).toBeLessThanOrEqual(EPS);
    }
    return branch;
  }

  /**
   * The box-joint twin of `expectPartition` on an uneven corner (`hiId` the taller part): each end at the other's outside
   * face, each notch the other's thickness deep; Hi's notches all inside the shared span (Lo's world J span) and at BOTH its
   * edges, Lo's notches exactly the complement of Hi's over it (to 1e-9), so the plain band past it is Hi's wood alone.
   */
  function expectUnevenComplementary(doc: SloydDocument, hiId: string, loId: string) {
    const hi = part(doc, hiId);
    const lo = part(doc, loId);
    const th = axisDimensions(hi).indexOf('thickness');
    const tl = axisDimensions(lo).indexOf('thickness');
    const J = 3 - th - tl;
    const sh = endToward(hi, lo, tl);
    const sl = endToward(lo, hi, th);
    expect(Math.abs(span(hi, tl)[sh === 1 ? 1 : 0] - span(lo, tl)[sh === 1 ? 1 : 0])).toBeLessThanOrEqual(EPS);
    expect(Math.abs(span(lo, th)[sl === 1 ? 1 : 0] - span(hi, th)[sl === 1 ? 1 : 0])).toBeLessThanOrEqual(EPS);
    const setH = fingerSetAt(hi, axisDimensions(hi)[tl]!, endFacing(hi, tl, sh))!;
    const setL = fingerSetAt(lo, axisDimensions(lo)[th]!, endFacing(lo, th, sl))!;
    expect(Math.abs(setH.depth - lo.thickness)).toBeLessThanOrEqual(EPS);
    expect(Math.abs(setL.depth - hi.thickness)).toBeLessThanOrEqual(EPS);
    const [s0, s1] = jSpan(lo, J);
    const nh = notchIntervals(hi, tl, sh, J);
    for (const [a, z] of nh) {
      expect(a).toBeGreaterThanOrEqual(s0 - EPS);
      expect(z).toBeLessThanOrEqual(s1 + EPS);
    }
    expect(Math.abs(nh[0]![0] - s0)).toBeLessThanOrEqual(EPS);
    expect(Math.abs(nh.at(-1)![1] - s1)).toBeLessThanOrEqual(EPS);
    expect(closeIv(notchIntervals(lo, th, sl, J), complement(nh, s0, s1))).toBe(true);
    // The plain band(s): Hi's own J past the shared span carries no notch, and Lo has no wood there.
    const [h0, h1] = jSpan(hi, J);
    expect(h0).toBeLessThanOrEqual(s0 + EPS);
    expect(h1).toBeGreaterThanOrEqual(s1 - EPS);
  }

  /** Every corner of the planned drawer: the Front's two (uneven unless `sidesUp`) and the Back's two. */
  const DRAWER_CORNERS = [['f', 'l'], ['f', 'r'], ['b', 'l'], ['b', 'r']] as const;
  function expectDrawer(out: SloydDocument, w: number, sidesUp: boolean) {
    for (const [fb, s] of DRAWER_CORNERS) {
      const uneven = sidesUp || fb === 'f';
      if (!uneven) { expectComplementary(out, fb, s); continue; }
      const [hiId, loId] = sidesUp ? [s, fb] : [fb, s];
      expectUnevenComplementary(out, hiId, loId);
      const hi = part(out, hiId);
      const lo = part(out, loId);
      const th = axisDimensions(hi).indexOf('thickness');
      const tl = axisDimensions(lo).indexOf('thickness');
      expectOracle(hi, tl, endToward(hi, lo, tl), 1, jSpan(lo, 1), w, true);
      expectOracle(lo, th, endToward(lo, hi, th), 1, jSpan(lo, 1), w, false);
    }
    expect(checkDesign(flatDocument(out), NO_LIMITS)).toEqual([]);
  }

  it('the brief\'s drawer: sides 5-1/4", the Front 1/2" taller above, 3/4" fingers: 7 fingers; the Front reads by pass 1', () => {
    // The oracle (spec §4.3): the Front's full J is seven 3/4" segments and a 1/2" plain end, finger-shaped, so pass 1 reads
    // it as an 8-set over its whole J (no span), the same notches; the sides read as planned.
    const doc = unevenDrawer(5.25, 0, 0.5);
    const p = ok(plan(doc, DRAWER_IDS, 0.75));
    expect(p.corners.map((c) => [c.layout.count, c.layout.odd])).toEqual([[7, 0.75], [7, 0.75], [7, 0.75], [7, 0.75]]);
    const out = applyBoxJoints(doc, p);
    expectDrawer(out, 0.75, false);
    const front = part(out, 'f');
    expect(fingerSets(front).map((s) => ['span' in s, s.layout.count])).toEqual([[false, 8], [false, 8]]);
    for (const id of ['l', 'r', 'b']) expect(fingerSets(part(out, id)).every((s) => !('span' in s) && s.layout.count === 7)).toBe(true);
    expect(p.notes).toEqual([
      'Jointed 4 corners: 7 fingers, 3/4" wide.',
      'Front runs 1/2" past Side left above the joint; that wood is left plain.',
      'Front runs 1/2" past Side right above the joint; that wood is left plain.',
      'Front is now 1" longer.',
      'Back is now 1" longer.',
    ]);
  });

  it('the Front 1" taller above (not finger-shaped): the Front\'s sets carry the span [0, 5-1/4], the sides\' none', () => {
    const out = jointed(unevenDrawer(5.25, 0, 1), DRAWER_IDS, 0.75);
    expectDrawer(out, 0.75, false);
    const sets = fingerSets(part(out, 'f'));
    expect(sets.map((s) => [s.layout.count, s.fingerAtMin, s.span])).toEqual([[7, false, [0, 5.25]], [7, false, [0, 5.25]]]);
    for (const id of ['l', 'r']) expect(fingerSets(part(out, id)).every((s) => !('span' in s))).toBe(true);
  });

  // [sides' height, below, above, finger width, sides taller]: Hi below-only, above-only and both; finger-shaped margins and
  // not; an odd finger (5-1/2" at 5/8": 9 fingers, the odd 1/2" at the bottom); the sides as Hi (turned 90°).
  const FAMILY: [number, number, number, number, boolean][] = [
    [5.25, 0, 0.5, 0.75, false], [5.25, 0.5, 0, 0.75, false], [5.25, 0.5, 1, 0.75, false], [5.25, 0.75, 0.75, 0.75, false],
    [5.25, 1, 0, 0.75, false], [5.5, 0, 0.5, 0.625, false], [5.5, 0.5, 0, 0.625, false], [5.5, 0.25, 1, 0.625, false],
    [5.5, 0, 0.625, 0.625, false], [5.25, 0, 0.5, 0.75, true], [5.25, 0.5, 0.25, 0.75, true], [5.5, 1, 0, 0.625, true],
  ];
  it.each(FAMILY)('sides %s", Hi %s" below and %s" above, %s" fingers, sides taller %s: both selection orders plan alike and read as planned',
    (h, below, above, w, sidesUp) => {
      const doc = unevenDrawer(h, below, above, { sidesUp });
      const orders = [DRAWER_IDS, ['l', 'r', 'f', 'b'], ['r', 'b', 'l', 'f']];
      const outs = orders.map((ids) => jointed(doc, ids, w));
      for (const out of outs) expectDrawer(out, w, sidesUp);
      // The same plan whichever part is selected first (Review Focus 1): every part's sizes, place and notches, to 1e-9.
      const key = (out: SloydDocument) => DRAWER_IDS.map((id) => {
        const b = part(out, id);
        const k = axisDimensions(b).indexOf('length');
        return [...span(b, 0), ...span(b, 1), ...span(b, 2), ...([-1, 1] as const).flatMap((sd) => notchIntervals(b, k, sd, 1).flat())];
      }).flat();
      for (const out of outs.slice(1)) {
        const [x, y] = [key(outs[0]!), key(out)];
        expect(y).toHaveLength(x.length);
        y.forEach((v, i) => expect(Math.abs(v - x[i]!)).toBeLessThanOrEqual(EPS));
      }
    });

  /** The carcass (J = world Z): two upright sides `hs` deep from z 0 and a top `ht` deep from z `zt`, turned `topRot`. */
  const carcassOf = (hs: number, ht: number, zt: number, topRot: Rotation) => {
    const side = (id: string, name: string, x: number) => createBoard({
      id, name, posture: 'upright', rotation: 90, length: 30, width: hs, thickness: 0.75, position: [x, 0, 0],
    });
    const top = createBoard({ id: 't', name: 'Top', posture: 'flat', rotation: topRot, length: 24, width: ht, thickness: 0.75, position: [0.75, 29.25, zt] });
    return docOf([side('l', 'Side left', 0), side('r', 'Side right', 24.75), top]);
  };

  it.each([0, 180] as const)('a horizontal J, the TOP taller (turned %s°, its local J reversed at 180): read as planned, the odd finger at the back', (rot) => {
    // Sides 11" deep at 3/4": 15 fingers, the odd 1/2" one at J's world min (the back); the top 1/4" past them at the back
    // and 1/2" at the front.
    const doc = carcassOf(11, 11.75, -0.25, rot);
    const p = ok(plan(doc, ['l', 'r', 't'], 0.75));
    expect(p.notes.slice(1, 3)).toEqual([
      'Top runs 1/4" past Side left on one side of the joint and 1/2" on the other; that wood is left plain.',
      'Top runs 1/4" past Side right on one side of the joint and 1/2" on the other; that wood is left plain.',
    ]);
    const out = applyBoxJoints(doc, p);
    const t = part(out, 't');
    for (const sid of ['l', 'r']) {
      const s = part(out, sid);
      expectUnevenComplementary(out, 't', sid);
      expect(expectOracle(t, 0, endToward(t, s, 0), 2, jSpan(s, 2), 0.75, true)).toBe('pass 2');
      expectOracle(s, 1, endToward(s, t, 1), 2, jSpan(s, 2), 0.75, false);
    }
    // The part-local odd end really differs between the turns.
    expect(fingerSets(t).map((s) => s.oddEnd)).toEqual(rot === 0 ? ['min', 'min'] : ['max', 'max']);
    expect(checkDesign(flatDocument(out), NO_LIMITS)).toEqual([]);
  });

  /** The carcass with the SIDES taller and linked to one Shape (mirrorDim width, on world Z = J), users mirrored
   *  `lm`/`rm`, the right one turned `rRot`; the top 11" deep from z 1/4 (sides 11-3/4": 1/4" plain at the back, 1/2" at
   *  the front: asymmetric margins). */
  const linkedCarcass = (lm: boolean, rm: boolean, rRot: Rotation, zt = 0.25, ht = 11) => {
    const side = (id: string, name: string, x: number, rotation: Rotation) => createBoard({
      id, name, posture: 'upright', rotation, length: 30, width: 11.75, thickness: 0.75, position: [x, 0, 0],
    });
    const l = side('l', 'Side left', 0, 90);
    const r = side('r', 'Side right', 24.75, rRot);
    const top = createBoard({ id: 't', name: 'Top', posture: 'flat', rotation: 0, length: 24, width: ht, thickness: 0.75, position: [0.75, 29.25, zt] });
    const shape: Shape = { id: 's1', ...sharedOf(l) };
    const user = (b: Board, mirrored: boolean): ShapedBoard =>
      ({ id: b.id, name: b.name, position: b.position, rotation: b.rotation, shape: 's1', ...(mirrored ? { mirrored: true as const } : {}) });
    return docOf([user(l, lm), user(r, rm), top] as Board[], { shapes: [shape] });
  };

  it.each([[false, true, 270], [true, true, 90]] as [boolean, boolean, Rotation][])(
    'linked sides as Hi, mirrored along J (%s/%s, right turned %s): one Shape, each read as planned', (lm, rm, rRot) => {
      // Both mirrored: the Shape's own board is planned in a MIRRORED user's frame (flips.j), where the span starts at the
      // part's OTHER margin.
      const doc = linkedCarcass(lm, rm, rRot);
      const out = applyBoxJoints(doc, ok(plan(doc, ['l', 'r', 't'], 0.75)));
      const shapeIds = ['l', 'r'].map((id) => (out.boards.find((b) => b.id === id) as ShapedBoard).shape);
      expect(shapeIds[0]).toBeDefined();
      expect(shapeIds[1]).toBe(shapeIds[0]);
      const t = part(out, 't');
      for (const sid of ['l', 'r']) {
        const s = part(out, sid);
        expectUnevenComplementary(out, sid, 't');
        expect(expectOracle(s, 1, endToward(s, t, 1), 2, jSpan(t, 2), 0.75, true)).toBe('pass 2');
        expectOracle(t, 0, endToward(t, s, 0), 2, jSpan(t, 2), 0.75, false);
      }
      expect(checkDesign(flatDocument(out), NO_LIMITS)).toEqual([]);
    });

  it('linked sides of an uneven drawer (the Front taller): one Shape, both read as planned', () => {
    const doc0 = unevenDrawer(5.25, 0.5, 1);
    const boards0 = doc0.boards as Board[];
    const l = boards0.find((b) => b.id === 'l')!;
    const shape: Shape = { id: 's1', ...sharedOf(l) };
    const user = (b: Board, mirrored?: boolean): ShapedBoard =>
      ({ id: b.id, name: b.name, position: b.position, rotation: b.rotation, shape: 's1', ...(mirrored ? { mirrored: true as const } : {}) });
    const doc = { ...doc0, shapes: [shape], boards: boards0.map((b) => (b.id === 'l' ? user(b) : b.id === 'r' ? user(b, true) : b)) as Board[] };
    const out = jointed(doc, DRAWER_IDS, 0.75);
    const shapeIds = ['l', 'r'].map((id) => (out.boards.find((b) => b.id === id) as ShapedBoard).shape);
    expect(shapeIds[0]).toBeDefined();
    expect(shapeIds[1]).toBe(shapeIds[0]);
    expectDrawer(out, 0.75, false);
  });

  /** Two drawers whose Fronts are linked to one Shape; the second drawer's sides at `y2`, the second drawer moved `dx`. */
  const linkedFronts = (y2: number, dx = 40, dy = 0) => {
    const a = unevenDrawer(5.25, 0, 0.5).boards as Board[];
    const b = (unevenDrawer(5.25, 0, 0.5).boards as Board[]).map((p) => ({
      ...p, id: `${p.id}2`, name: `${p.name} 2`,
      position: [p.position[0] + dx, p.position[1] + dy + (p.id === 'f' ? 0 : y2), p.position[2]] as [number, number, number],
    }));
    const f = a.find((p) => p.id === 'f')!;
    const f2 = b.find((p) => p.id === 'f2')!;
    const shape: Shape = { id: 's3', ...sharedOf(f) };
    const user = (p: Board): ShapedBoard => ({ id: p.id, name: p.name, position: p.position, rotation: 0, shape: 's3' });
    return docOf([...a.filter((p) => p !== f), ...b.filter((p) => p !== f2), user(f), user(f2)] as Board[], { shapes: [shape] });
  };

  it('linked Fronts whose plain margins differ: the disagreement sentence (the generic margins comparison covers box joints)', () => {
    // Drawer 2's sides sit 1/4" higher: its Front runs 1/4" below them and 1/4" above, drawer 1's 1/2" above only. The
    // same layout, phase and odd end; only the margins differ.
    const doc = linkedFronts(0.25);
    expectRefusal(doc, doc.boards.map((x) => x.id), 'These linked parts would need different box joints: Front, Front 2.', { width: 0.75 });
  });

  it('linked Fronts of two identical uneven drawers at non-dyadic Y offsets: every offset plans, one Shape (margins at 1e-9)', () => {
    const refused: string[] = [];
    for (const dy of [1.03, 20, 13.37, 0.1, 7.7]) {
      const doc = linkedFronts(0, 40, dy);
      const p = plan(doc, doc.boards.map((x) => x.id), 0.75);
      if (typeof p === 'string') { refused.push(`${dy}: ${p}`); continue; }
      const out = applyBoxJoints(doc, p);
      const shapeIds = ['f', 'f2'].map((id) => (out.boards.find((b) => b.id === id) as ShapedBoard).shape);
      expect(shapeIds[1]).toBe(shapeIds[0]);
      expectUnevenComplementary(out, 'f2', 'l2');
    }
    expect(refused).toEqual([]);
  });

  describe('an even count refuses (the user\'s ruling 2026-11-01), the document untouched', () => {
    it('5-1/2" at 3/4" (8 fingers, the builder check\'s case): try 5/8"', () => {
      expectRefusal(unevenDrawer(5.5, 0, 0.5), DRAWER_IDS,
        'Front and Side left need an odd number of fingers, so Front can hold Side left\'s fingers at both edges; try 5/8" fingers.', { width: 0.75 });
      // Side first: the corner's names in selection order, Hi and Lo the same.
      expectRefusal(unevenDrawer(5.5, 0, 0.5), ['l', 'r', 'f', 'b'],
        'Side left and Front need an odd number of fingers, so Front can hold Side left\'s fingers at both edges; try 5/8" fingers.', { width: 0.75 });
    });

    it('and 5/8" really is odd at 5-1/2" (9 fingers), and plans', () => {
      expect(fingerLayout(5.5, 0.625)!.count).toBe(9);
      expect(typeof plan(unevenDrawer(5.5, 0, 0.5), DRAWER_IDS, 0.625)).toBe('object');
    });

    it('a metric drawer, sides 140 mm at 12 mm (12 fingers): try 11 mm', () => {
      const mm = (v: number) => v / 25.4;
      expect(fingerLayout(mm(140), mm(12))!.count).toBe(12);
      expect(fingerLayout(mm(140), mm(11))!.count).toBe(13);
      expectRefusal(unevenDrawer(mm(140), 0, mm(20), { units: METRIC }), DRAWER_IDS,
        'Front and Side left need an odd number of fingers, so Front can hold Side left\'s fingers at both edges; try 11 mm fingers.', { width: mm(12) });
    });

    it('no odd width down to 1/4": the fallback', () => {
      // 2-1/2" at 5/16" is 8 fingers and at 1/4" 10: no width on the grid between gives an odd count.
      expect([fingerLayout(2.5, 5 / 16)!.count, fingerLayout(2.5, 0.25)!.count]).toEqual([8, 10]);
      expectRefusal(unevenDrawer(2.5, 0, 0.5), DRAWER_IDS,
        'Front and Side left need an odd number of fingers, so Front can hold Side left\'s fingers at both edges; try a different finger width.', { width: 5 / 16 });
      // At 1/4" itself there is nothing narrower to try.
      expectRefusal(unevenDrawer(1.5, 0, 0.5), DRAWER_IDS,
        'Front and Side left need an odd number of fingers, so Front can hold Side left\'s fingers at both edges; try a different finger width.', { width: 0.25 });
    });

    it.each([[5.5, 0, 0.5, 0.75], [5.25, 0.5, 0.5, 7 / 16], [4, 0, 1, 0.5], [140 / 25.4, 0.25, 0, 12 / 25.4]])(
      'sides %s", the Front %s" below and %s" above, %s" fingers (an even count): refused, never planned into a set that reads otherwise',
      (h, below, above, w) => {
        // Through the recogniser, not only the sentence: a planner that kept the even count would cut Hi with a layout
        // finger at one edge, which reads back over the wrong span (the builder check, spec §4.2); the oracle catches it.
        expect(fingerLayout(h, w)!.count % 2).toBe(0);
        const doc = unevenDrawer(h, below, above);
        const p = plan(doc, DRAWER_IDS, w);
        if (typeof p === 'string') {
          expect(p).toMatch(/^Front and Side left need an odd number of fingers, so Front can hold Side left's fingers at both edges; try /);
          return;
        }
        expectDrawer(applyBoxJoints(doc, p), w, false);
      });

    it('an OFF-grid typed width: the suggestion is a grid width, the one checked (3-1/2" at 0.6": try 1/2")', () => {
      // 0.6" is 9.6/16: the nearest grid width below is 9/16, which at 3-1/2" is 6 fingers (a 1/8" sliver merged), so 8/16.
      expect([fingerLayout(3.5, 0.6)!.count, fingerLayout(3.5, 9 / 16)!.count, fingerLayout(3.5, 0.5)!.count]).toEqual([6, 6, 7]);
      expectRefusal(unevenDrawer(3.5, 0, 0.5), DRAWER_IDS,
        'Front and Side left need an odd number of fingers, so Front can hold Side left\'s fingers at both edges; try 1/2" fingers.', { width: 0.6 });
    });

    it('an even corner keeps an even count (the 2026-10-27 ruling unchanged there)', () => {
      expect(ok(plan(docOf(drawerParts('butt', { h: 5.5 })), DRAWER_IDS, 0.75)).corners[0]!.layout.count).toBe(8);
    });
  });

  describe('Swap fingers (spec §4.2)', () => {
    /** Does `b` carry a finger at the shared span's world-J max (the top) at its end toward `other`: off the WORLD notch
     *  intervals, never through the recogniser's flags. */
    const fingerAtTop = (out: SloydDocument, id: string, otherId: string) => {
      const b = part(out, id);
      const o = part(out, otherId);
      const k = axisDimensions(b).indexOf('length');
      const s1 = Math.min(jSpan(b, 1)[1], jSpan(o, 1)[1]);
      return !notchIntervals(b, k, endToward(b, o, k), 1).some((iv) => Math.abs(iv[1] - s1) <= EPS);
    };

    it('on an uneven drawer the phase is unchanged and the note says so', () => {
      const doc = unevenDrawer(5.25, 0, 1);
      const [plainOut, swapOut] = [false, true].map((swap) => jointed(doc, DRAWER_IDS, 0.75, swap));
      for (const out of [plainOut, swapOut]) {
        expect(fingerAtTop(out, 'f', 'l')).toBe(false);
        expect(fingerAtTop(out, 'l', 'f')).toBe(true);
        expectDrawer(out, 0.75, false);
      }
      const p = ok(plan(doc, DRAWER_IDS, 0.75, true));
      expect(p.notes.slice(0, 5)).toEqual([
        'Jointed 4 corners: 7 fingers, 3/4" wide.',
        'Swap fingers left Front and Side left as they are: Front\'s notches have to hold Side left\'s edge fingers.',
        'Swap fingers left Front and Side right as they are: Front\'s notches have to hold Side right\'s edge fingers.',
        'Front runs 1" past Side left above the joint; that wood is left plain.',
        'Front runs 1" past Side right above the joint; that wood is left plain.',
      ]);
      expect(ok(plan(doc, DRAWER_IDS, 0.75, false)).notes.some((n) => n.startsWith('Swap fingers left'))).toBe(false);
    });

    it('on a mixed selection (the Back\'s corners even, the Front\'s uneven) the even corners swap', () => {
      const doc = unevenDrawer(5.25, 0, 1);
      const [a, b] = [false, true].map((swap) => jointed(doc, DRAWER_IDS, 0.75, swap));
      expect([fingerAtTop(a, 'b', 'l'), fingerAtTop(a, 'l', 'b')]).toEqual([false, true]);
      expect([fingerAtTop(b, 'b', 'l'), fingerAtTop(b, 'l', 'b')]).toEqual([true, false]);
      expectComplementary(b, 'b', 'l');
      expectComplementary(b, 'b', 'r');
    });
  });

  describe('oddFingerWidth (spec §4.2: the nearest grid width below the typed one with an odd count)', () => {
    const mm = (v: number) => v / 25.4;
    it('on the grid: the next step down, then down until odd', () => {
      // 5-1/2" at 3/4": 11/16 is exactly 8 fingers (even), 5/8" is 9.
      expect([fingerLayout(5.5, 11 / 16)!.count, fingerLayout(5.5, 5 / 8)!.count]).toEqual([8, 9]);
      expect(oddFingerWidth(5.5, 0.75, IMPERIAL)).toBe(5 / 8);
    });
    it('off the grid: 0.7" (11.2 steps) starts at 11/16, a grid width, and the count there is odd', () => {
      // 4-5/16" at 11/16": 6 full and a 3/16" leftover (≥ w/4), 7 fingers.
      expect(fingerLayout(4.3125, 11 / 16)!.count).toBe(7);
      expect(oddFingerWidth(4.3125, 0.7, IMPERIAL)).toBe(11 / 16);
      // 3-1/2" at 0.6" (9.6 steps): 9/16 is 6 fingers, so 1/2".
      expect(oddFingerWidth(3.5, 0.6, IMPERIAL)).toBe(0.5);
    });
    it('the floor: nothing below 1/4" (6 mm) is tried, so null', () => {
      expect(oddFingerWidth(1.5, 0.25, IMPERIAL)).toBeNull();
      expect(fingerLayout(2.5, 0.25)!.count).toBe(10);
      expect(oddFingerWidth(2.5, 5 / 16, IMPERIAL)).toBeNull();
      expect(oddFingerWidth(mm(60), mm(6), METRIC)).toBeNull();
      // 60 mm at 6 mm is 10 fingers (even): 7 mm typed tries 6 mm only.
      expect(fingerLayout(mm(60), mm(6))!.count).toBe(10);
      expect(oddFingerWidth(mm(60), mm(7), METRIC)).toBeNull();
    });
    it('metric: exactly k / 25.4 (140 mm at 12 mm: 11 mm, 13 fingers)', () => {
      expect(oddFingerWidth(mm(140), 12 / 25.4, METRIC)).toBe(11 / 25.4);
      // Off the grid in mm: 12.4 mm starts at 12 mm (12 fingers, even), then 11.
      expect(oddFingerWidth(mm(140), mm(12.4), METRIC)).toBe(11 / 25.4);
    });
  });

  it('a staggered pair refuses with the staggered sentence (cornerStaggered) for box joints now', () => {
    const parts = drawerParts('butt', { h: 5.25 }).map((b) => (b.id === 'f' ? { ...b, position: [T, 0.5, 0] as [number, number, number] } : b));
    expectRefusal(docOf(parts), DRAWER_IDS,
      'Front and Side left each run past the other along the joint; one of them has to cover the other\'s whole height.', { width: 0.75 });
  });

  it('a re-plan in place: the same notches, the old set replaced (not added to)', () => {
    const once = jointed(unevenDrawer(5.25, 0.5, 1), DRAWER_IDS, 0.75);
    const twice = jointed(once, DRAWER_IDS, 0.75);
    for (const id of DRAWER_IDS) {
      const [a, b] = [part(once, id), part(twice, id)];
      expect(b.cuts).toHaveLength(a.cuts.length);
      const k = axisDimensions(a).indexOf('length');
      for (const sd of [-1, 1] as const) expect(closeIv(notchIntervals(b, k, sd, 1), notchIntervals(a, k, sd, 1))).toBe(true);
      expect([b.length, b.width, ...b.position]).toEqual([a.length, a.width, ...a.position]);
    }
    expectDrawer(twice, 0.75, false);
  });
});

describe('segment: no odd finger, one formula (R15, M2 BX11)', () => {
  it('with every finger full width, both ends give the same bytes (3 mm fingers, 5 to 40 of them)', () => {
    const w = 3 / 25.4;
    for (let N = 5; N <= 40; N++) {
      const l = { count: N, width: w, odd: w, length: N * w };
      for (let k = 1; k <= N; k++) expect(segment(l, k, 'min'), `N ${N}, k ${k}`).toEqual(segment(l, k, 'max'));
    }
  });
});

describe('a part jointed at two neighbouring ends reads both sets (fu 882 B-1, inv 61)', () => {
  // A 10 × 6 × 1/2 flat part, 1" fingers, a notch at each end of each run, both 1/2" deep: its length end jointed across the
  // width and its width end along the length, the corner square in both. Files from before 2026-11-02 can carry one.
  const notchAt = (dim: 'length' | 'width', end: CutFrom, at: number, id: string, depth = 0.5): Cut =>
    ({ id, face: dim, from: end, across: 'thickness', offset: at, width: 1, depth, stopMin: 0, stopMax: 0 });
  const part = (lEnd: CutFrom, wEnd: CutFrom, o: { cornerDepth?: number } = {}): Board => {
    const b = createBoard({ id: 'p', name: 'P', length: 10, width: 6, thickness: 0.5 });
    const across = [0, 2, 4].map((x, i) => notchAt('length', lEnd, x, `L${i}`));
    const along = [0, 2, 4, 6, 8].map((x, i) => notchAt('width', wEnd, x, `W${i}`, i === 0 ? (o.cornerDepth ?? 0.5) : 0.5));
    return { ...b, cuts: [...across, ...along] };
  };
  const read = (b: Board) => fingerSets(b).map((s) => [s.dim, s.end, s.layout.count, s.depth, [...s.cutIds].sort()]);

  it.each([['min', 'min'], ['min', 'max'], ['max', 'min'], ['max', 'max']] as const)('length %s and width %s: both sets, each with its own notches only', (l, w) => {
    const b = part(l, w);
    expect(read(b)).toEqual([
      ['length', l, 6, 0.5, ['L0', 'L1', 'L2']],
      ['width', w, 10, 0.5, ['W0', 'W1', 'W2', 'W3', 'W4']],
    ]);
    // Every cut claimed by a set: the cut list prints two finger lines, not a line per notch; Refine keeps the part whole.
    expect(fingerSets(b).flatMap((s) => s.cutIds).sort()).toEqual(b.cuts.map((c) => c.id).sort());
    expect(cornerJointed(b)).toBe(true);
  });

  it('each end alone reads exactly as before', () => {
    const b = part('min', 'min');
    expect(read({ ...b, cuts: b.cuts.filter((c) => c.id.startsWith('L')) })).toEqual([['length', 'min', 6, 0.5, ['L0', 'L1', 'L2']]]);
    expect(read({ ...b, cuts: b.cuts.filter((c) => c.id.startsWith('W')) })).toEqual([['width', 'min', 10, 0.5, ['W0', 'W1', 'W2', 'W3', 'W4']]]);
  });

  it('a corner notch of THIS end stays this end\'s, even when its depth into the neighbour matches the neighbour\'s', () => {
    // 1/2" fingers, 1/2" deep: the length end starts with a notch (its corner square `L0` is 1/2" into the width too, the width
    // end's depth), the width end starts with a finger (its first notch at 1/2"). `L0` is the length end's by its own depth.
    const half = (dim: 'length' | 'width', at: number, id: string): Cut => ({ id, face: dim, from: 'min', across: 'thickness', offset: at, width: 0.5, depth: 0.5, stopMin: 0, stopMax: 0 });
    const b: Board = { ...createBoard({ id: 'p', name: 'P', length: 10, width: 6, thickness: 0.5 }),
      cuts: [...Array.from({ length: 6 }, (_, i) => half('length', i, `L${i}`)), ...Array.from({ length: 10 }, (_, i) => half('width', i + 0.5, `W${i}`))] };
    // `L0` cuts away the width end's first finger, so along the length that end is notched [0, 1]: a run with no finger
    // between, no set (as before the change); the length end reads whole, `L0` among its notches.
    expect(read(b)).toEqual([['length', 'min', 12, 0.5, ['L0', 'L1', 'L2', 'L3', 'L4', 'L5']]]);
  });

  it('a corner cut is set aside only when its depth into the neighbouring end is that end\'s: otherwise no set, as ever', () => {
    // The width end's corner notch (`W0`) 3/4" deep, not the 1/2" its other notches share: the length end cannot give it away.
    const b = part('min', 'min', { cornerDepth: 0.75 });
    expect(read(b).filter((s) => s[0] === 'length')).toEqual([]);
  });
});
