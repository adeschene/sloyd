import { createBoard } from './document';
import { fingerLayout, fingerSets, notchCuts, segment, type FingerSet } from './boxJoints';
import type { CutFrom } from './types';

/**
 * Uneven-corners spec §4.3 (plan Task 7, chunk 2's risk-first proof): the TALLER part of an uneven corner (Hi) is
 * notched at BOTH edges of the shared span (§4.2), offset by its plain margin below (`notchCuts`' `base`), with plain
 * wood `below` and `above` it. Read back from the cuts' shape alone (inv 61: nothing is stored), it must give the planned
 * cut ids, depth and notches exactly; the planned layout and span, except where all of Hi's plain wood is finger-shaped,
 * when pass 1 reads the same cuts as a longer set over Hi's whole J.
 *
 * The oracle is built from the INPUTS (the layout's count, width, odd and odd end, and the margins), never through the
 * recogniser: the full segment sequence `[below?, the planned segments…, above?]` is finger-shaped when it meets today's
 * end-segment rule (every inner segment exactly `w`, at most one end segment differing, that one in `(0, 1.25w)`, `N ≥ 5`),
 * and then pass 1's reading applies; otherwise pass 2's (controller ruling, 2026-11-01: the brief's narrower predicate
 * missed the odd segment sitting at Hi's flush board edge with the other margin exactly `w`).
 */

const EPS = 1e-9;
const D = 20;
const DEPTH = 0.5;
/** Hi is notched at ODD `k`: no layout finger at either end of its joint (§4.2). Mutation (d) sets this true. */
const HI_FINGER_AT_MIN = false;

const LAYOUTS: [number, number][] = [[5.25, 3 / 4], [4.5, 1 / 2], [5.5, 5 / 8], [140 / 25.4, 13 / 25.4]];
const marginsFor = (w: number): [number, number][] => [
  [0, 1 / 2], [1 / 2, 0], [1 / 2, 1], [0, w], [w, 0], [w, w], [0, 0.1], [2, 0.3],
];
const FAMILY = LAYOUTS.flatMap(([H, w]) => marginsFor(w).flatMap(([below, above]) =>
  (['min', 'max'] as const).flatMap((oddEnd) => (['min', 'max'] as const).map((end) => ({ H, w, below, above, oddEnd, end })))));

/** The planned segment widths, in order from the shared span's min, straight from the layout's numbers. */
function plannedWidths(count: number, w: number, odd: number, oddEnd: CutFrom): number[] {
  const out = Array.from({ length: count }, () => w);
  if (odd !== w) out[oddEnd === 'min' ? 0 : count - 1] = odd;
  return out;
}

/** The planned notches (Hi notched at odd `k`), part-local on J: `below +` each segment's start, its planned width. */
function plannedNotches(H: number, widths: number[], below: number): [number, number][] {
  const out: [number, number][] = [];
  let starts = 0;
  // A running sum is fine in the ORACLE: it is compared at 1e-9, and it is not the code under test's arithmetic.
  widths.forEach((width, i) => {
    if (i % 2 === 0) out.push([below + starts, i === widths.length - 1 ? below + H : below + starts + width]);
    starts += width;
  });
  return out;
}

type Branch = 'pass 1' | 'pass 2';

/** Which reading applies, from the inputs: today's end-segment rule over the full sequence. */
function branchOf(widths: number[], w: number, below: number, above: number): { branch: Branch; full: number[] } {
  const full = [...(below > EPS ? [below] : []), ...widths, ...(above > EPS ? [above] : [])];
  const N = full.length;
  const inner = full.slice(1, N - 1).every((s) => Math.abs(s - w) <= EPS);
  const off = [full[0], full[N - 1]].filter((s) => Math.abs(s - w) > EPS);
  const shaped = N >= 5 && inner && off.length <= 1 && off.every((s) => s > 0 && s < 1.25 * w - EPS);
  return { branch: shaped ? 'pass 1' : 'pass 2', full };
}

function hiOf({ H, w, below, above, oddEnd, end }: (typeof FAMILY)[number]) {
  const l = fingerLayout(H, w)!;
  const n = HI_FINGER_AT_MIN ? Math.floor(l.count / 2) : Math.ceil(l.count / 2);
  const ids = Array.from({ length: n }, (_, i) => `n${i}`);
  const cuts = notchCuts(l, HI_FINGER_AT_MIN, oddEnd, 'length', end, 'width', DEPTH, ids, below);
  const board = createBoard({ length: D, width: H + below + above, thickness: 0.5, cuts });
  return { l, ids, board };
}

/** The notch regions a reading rebuilds from its own layout, odd end, phase and span (part-local on J). */
function rebuilt(set: FingerSet): [number, number][] {
  const base = set.span?.[0] ?? 0;
  const out: [number, number][] = [];
  for (let k = set.fingerAtMin ? 2 : 1; k <= set.layout.count; k += 2) {
    const [lo, hi] = segment(set.layout, k, set.oddEnd ?? 'max');
    out.push([base + lo, base + hi]);
  }
  return out;
}

const close = (a: number, b: number) => Math.abs(a - b) <= EPS;

describe('uneven: the recogniser reads Hi with plain wood past its joint (uneven-corners spec §4.3)', () => {
  it('every layout in the family is an odd count (the uneven corner requires it, §4.2)', () => {
    expect(LAYOUTS.map(([H, w]) => fingerLayout(H, w)!.count % 2)).toEqual([1, 1, 1, 1]);
  });

  it.each(FAMILY)('$H at $w, plain $below below and $above above, odd at $oddEnd, length $end', (c) => {
    const { l, ids, board } = hiOf(c);
    const widths = plannedWidths(l.count, l.width, l.odd, c.oddEnd);
    const planned = plannedNotches(c.H, widths, c.below);
    const { branch, full } = branchOf(widths, c.w, c.below, c.above);
    const sets = fingerSets(board);
    expect(sets).toHaveLength(1);
    const [set] = sets;

    // Always: the planned cut ids, depth and notches; nothing misplaced.
    expect(set.dim).toBe('length');
    expect(set.end).toBe(c.end);
    expect(set.cutIds).toEqual(ids);
    expect(close(set.depth, DEPTH)).toBe(true);
    const got = rebuilt(set);
    expect(got).toHaveLength(planned.length);
    got.forEach(([lo, hi], i) => {
      expect(close(lo, planned[i][0])).toBe(true);
      expect(close(hi, planned[i][1])).toBe(true);
    });

    if (branch === 'pass 1') {
      // The same cuts read as a longer set over Hi's whole J, the plain wood as its end fingers.
      const N = full.length;
      const oddAt: CutFrom | null = !close(full[0], c.w) ? 'min' : !close(full[N - 1], c.w) ? 'max' : null;
      expect('span' in set).toBe(false);
      expect(set.layout.count).toBe(N);
      expect(set.layout.length).toBe(board.width);
      expect(close(set.layout.width, c.w)).toBe(true);
      expect(close(set.layout.odd, oddAt === null ? c.w : full[oddAt === 'min' ? 0 : N - 1])).toBe(true);
      expect(set.fingerAtMin).toBe(c.below > EPS);
      expect(set.oddEnd).toBe(oddAt);
    } else {
      // The planned layout over the planned span.
      expect(set.layout.count).toBe(l.count);
      for (const key of ['width', 'odd', 'length'] as const) expect(close(set.layout[key], l[key])).toBe(true);
      expect(set.fingerAtMin).toBe(false);
      expect(set.oddEnd).toBe(l.odd === l.width ? null : c.oddEnd);
      expect(set.span).toBeDefined();
      expect(close(set.span![0], c.below)).toBe(true);
      expect(close(set.span![1], c.below + c.H)).toBe(true);
    }
  });

  it('the family splits as enumerated: pass 1 where all the plain wood is finger-shaped, else pass 2', () => {
    const pass1 = FAMILY.filter((c) => {
      const l = fingerLayout(c.H, c.w)!;
      return branchOf(plannedWidths(l.count, l.width, l.odd, c.oddEnd), c.w, c.below, c.above).branch === 'pass 1';
    }).map((c) => [+(c.H * 25.4).toFixed(3), +(c.w * 25.4).toFixed(3), +(c.below * 25.4).toFixed(3), +(c.above * 25.4).toFixed(3), c.oddEnd, c.end]);
    // With no odd finger (5.25 at 3/4, 4.5 at 1/2) every margin pair but (1/2, 1) and (2, 0.3) is finger-shaped, at either
    // odd end and either end of the part: 6 pairs (4.5's (0, 1/2) and (0, w) are the same pair, listed twice) × 2 × 2 each.
    // With one (5.5 at 5/8, 140 mm at 13 mm) only the odd segment at the flush board edge with the other margin exactly w:
    // 1 × 2 each. 56 of 128 read by pass 1, 72 by pass 2.
    const perLayout = LAYOUTS.map(([H, w]) => pass1.filter((r) => r[0] === +(H * 25.4).toFixed(3) && r[1] === +(w * 25.4).toFixed(3)).length);
    expect(perLayout).toEqual([24, 24, 4, 4]);
    expect(FAMILY).toHaveLength(128);
    const odd = (H: number, w: number) => pass1.filter((r) => r[0] === +(H * 25.4).toFixed(3) && r[1] === +(w * 25.4).toFixed(3))
      .map((r) => r.slice(2, 5));
    expect(odd(5.5, 5 / 8)).toEqual([[0, 15.875, 'min'], [0, 15.875, 'min'], [15.875, 0, 'max'], [15.875, 0, 'max']]);
    expect(odd(140 / 25.4, 13 / 25.4)).toEqual([[0, 13, 'min'], [0, 13, 'min'], [13, 0, 'max'], [13, 0, 'max']]);
  });
});
