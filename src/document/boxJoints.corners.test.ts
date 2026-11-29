import { createBoard, createDocument, flatDocument } from './document';
import { boardsBounds } from './geometry';
import { applyBoxJoints, boxJointPlan, fingerCorners, fingerLayout, fingerSetAt, fingerSets, notchCuts, type FingerCorner } from './boxJoints';
import { branchOf, plannedWidths, unevenBoxDrawer } from './boxJointsUnevenFixtures';
import type { Units } from '../units/length';
import type { Board, Lean, SloydDocument } from './types';
import { leans } from './lean';

/**
 * Uneven-corners spec, Amended 2026-11-29 (the Plans round, fu 869): PR-1, a part's second reading (the peeled set, read
 * module-privately and observed here through `fingerCorners`' `set`/`peeled`), and PR-2, the ONE box-joint corner pairing.
 */

const METRIC: Units = { display: 'metric-mm', precision: 1 };
const EPS = 1e-9;
const close = (a: number, b: number) => Math.abs(a - b) <= EPS;

const boardsOf = (doc: SloydDocument): Board[] => flatDocument(doc).boards;
const idsOf = (boards: readonly Board[], c: FingerCorner) => c.ends.map((e) => boards[e.part]!.id).sort().join('+');
const endOf = (boards: readonly Board[], corners: readonly FingerCorner[], id: string, partner: string) => {
  const c = corners.find((x) => idsOf(boards, x) === [id, partner].sort().join('+'));
  return c?.ends.find((e) => boards[e.part]!.id === id);
};

/** The even drawer of boxJoints.test.ts' `drawerParts('butt')` (sides full depth, Front/Back between them), planned. */
function evenDrawer(o: { h?: number; w?: number } = {}): SloydDocument {
  const { h = 4, w = 0.5 } = o;
  const t = 0.5;
  const fb = (id: string, name: string, z: number) => createBoard({
    id, name, posture: 'on-edge', rotation: 0, length: 12, width: h, thickness: t, position: [t, 0, z],
  });
  const side = (id: string, name: string, x: number) => createBoard({
    id, name, posture: 'on-edge', rotation: 90, length: 16 + 2 * t, width: h, thickness: t, position: [x, 0, 0],
  });
  const doc: SloydDocument = {
    ...createDocument('Drawer'), boards: [fb('f', 'Front', 0), fb('b', 'Back', 16 + t), side('l', 'Side left', 0), side('r', 'Side right', 12 + t)],
  };
  const plan = boxJointPlan(doc, ['f', 'b', 'l', 'r'], { width: w, swap: false });
  if (typeof plan === 'string') throw new Error(`refused: ${plan}`);
  return applyBoxJoints(doc, plan);
}

/** Every pairing of a drawer's four parts: f–l, f–r, b–l, b–r. */
const DRAWER_PAIRS = ['f+l', 'f+r', 'b+l', 'b+r'];

describe('fingerCorners (fu 869, PR-1, PR-2): drawer D, the Front 1/2" taller above', () => {
  const doc = unevenBoxDrawer({ below: 0, above: 0.5 });
  const boards = boardsOf(doc);
  const corners = fingerCorners(boards);

  it('four corners, one per drawer corner', () => {
    expect(corners.map((c) => idsOf(boards, c)).sort()).toEqual([...DRAWER_PAIRS].sort());
  });

  it('at the front corners the Front prints its PEELED reading, 7 × 3/4" over [0, 5 1/4], with fingerSetAt\'s cut ids', () => {
    const f = boards.find((b) => b.id === 'f')!;
    for (const side of ['l', 'r']) {
      const e = endOf(boards, corners, 'f', side)!;
      expect(e.peeled).toBe(true);
      expect(e.set.layout.count).toBe(7);
      expect(close(e.set.layout.width, 0.75)).toBe(true);
      expect(close(e.set.layout.odd, 0.75)).toBe(true);
      expect(close(e.set.layout.length, 5.25)).toBe(true);
      expect(e.set.span).toBeDefined();
      expect(close(e.set.span![0], 0)).toBe(true);
      expect(close(e.set.span![1], 5.25)).toBe(true);
      // Pass 1 misreads it (8 fingers, the plain 1/2" as an odd one); the cut ids are the same either way.
      const p1 = fingerSetAt(f, e.dim, e.end)!;
      expect(p1.layout.count).toBe(8);
      expect(e.set.cutIds).toEqual(p1.cutIds);
    }
  });

  it('the sides print pass 1 (7, never the peeled 5) at every corner, and the Back pass 1', () => {
    for (const [id, partner] of [['l', 'f'], ['r', 'f'], ['l', 'b'], ['r', 'b'], ['b', 'l'], ['b', 'r']] as const) {
      const e = endOf(boards, corners, id, partner)!;
      expect(e.peeled).toBe(false);
      expect(e.set.layout.count).toBe(7);
      expect(e.set).toEqual(fingerSetAt(boards[e.part]!, e.dim, e.end));
    }
  });

  it('ends[0].part < ends[1].part, and the key names both ends, the lower index first', () => {
    for (const c of corners) {
      const [a, b] = c.ends;
      expect(a.part).toBeLessThan(b.part);
      expect(c.key).toBe(`${a.part}:${a.dim}-${a.end}|${b.part}:${b.dim}-${b.end}`);
    }
  });
});

describe('fingerCorners: corners that pair today are unchanged (pass 1 on both)', () => {
  it.each([
    ['drawer B (Front 1" taller, read by pass 2 already)', () => unevenBoxDrawer({ below: 0, above: 1 })],
    ['an even drawer (8 × 1/2")', () => evenDrawer()],
    ['an even drawer, odd count (7 × 3/4")', () => evenDrawer({ h: 5.25, w: 0.75 })],
  ])('%s: four corners, every end pass 1 and its set fingerSetAt\'s', (_, make) => {
    const boards = boardsOf(make());
    const corners = fingerCorners(boards);
    expect(corners.map((c) => idsOf(boards, c)).sort()).toEqual([...DRAWER_PAIRS].sort());
    for (const e of corners.flatMap((c) => c.ends)) {
      expect(e.peeled).toBe(false);
      expect(e.set).toEqual(fingerSetAt(boards[e.part]!, e.dim, e.end));
    }
  });

  it('drawer B\'s Front: its printed set deep-equals fingerSetAt (the peeled reading IS its pass 1)', () => {
    const boards = boardsOf(unevenBoxDrawer({ below: 0, above: 1 }));
    const corners = fingerCorners(boards);
    const f = boards.find((b) => b.id === 'f')!;
    const e = endOf(boards, corners, 'f', 'l')!;
    expect(e.set.span).toBeDefined();
    expect(e.set).toEqual(fingerSetAt(f, e.dim, e.end));
  });
});

describe('fingerCorners: Review Focus 2–4', () => {
  it('Focus 3: both plain ends finger-shaped (h 4 1/2, w 1/2, 1/2 each way): the Front pairs peeled, its span in the middle', () => {
    const l = fingerLayout(4.5, 0.5)!;
    expect(l.count % 2).toBe(1);
    expect(branchOf(plannedWidths(l.count, l.width, l.odd, 'min'), 0.5, 0.5, 0.5).branch).toBe('pass 1');
    const boards = boardsOf(unevenBoxDrawer({ h: 4.5, w: 0.5, below: 0.5, above: 0.5 }));
    const corners = fingerCorners(boards);
    expect(corners.map((c) => idsOf(boards, c)).sort()).toEqual([...DRAWER_PAIRS].sort());
    const f = boards.find((b) => b.id === 'f')!;
    for (const side of ['l', 'r']) {
      const e = endOf(boards, corners, 'f', side)!;
      expect(fingerSetAt(f, e.dim, e.end)!.layout.count).toBe(11); // pass 1's misreading
      expect(e.peeled).toBe(true);
      expect(e.set.layout.count).toBe(9);
      expect(close(e.set.span![0], 0.5)).toBe(true);
      expect(close(e.set.span![1], 5)).toBe(true);
      expect(endOf(boards, corners, side, 'f')!.peeled).toBe(false);
    }
  });

  it('Focus 2: metric (140 mm sides, 20 mm fingers, Front 10 mm taller above): it pairs, the Front peeled', () => {
    const mm = (v: number) => v / 25.4;
    const l = fingerLayout(mm(140), mm(20))!;
    expect(branchOf(plannedWidths(l.count, l.width, l.odd, 'min'), mm(20), 0, mm(10)).branch).toBe('pass 1');
    const boards = boardsOf(unevenBoxDrawer({ units: METRIC, h: mm(140), w: mm(20), below: 0, above: mm(10) }));
    const corners = fingerCorners(boards);
    expect(corners.map((c) => idsOf(boards, c)).sort()).toEqual([...DRAWER_PAIRS].sort());
    for (const side of ['l', 'r']) {
      const e = endOf(boards, corners, 'f', side)!;
      expect(e.peeled).toBe(true);
      expect(e.set.layout.count).toBe(7);
      expect(close(e.set.span![1] - e.set.span![0], mm(140))).toBe(true);
    }
  });

  it.each([
    ['sides on sides (5 1/4): the lower Front\'s plain wood overlaps the upper sides on J', 5.25],
    ['Front on Front (5 3/4)', 5.75],
  ])('Focus 4: two drawer D copies stacked, %s: exactly eight corners, none across drawers', (_, dy) => {
    const lower = boardsOf(unevenBoxDrawer({ below: 0, above: 0.5 }));
    const upper = lower.map((b) => ({ ...b, id: `${b.id}2`, position: [b.position[0], b.position[1] + dy, b.position[2]] as [number, number, number] }));
    const boards = [...lower, ...upper];
    const corners = fingerCorners(boards);
    expect(corners).toHaveLength(8);
    for (const c of corners) expect(c.ends[0].part < 4).toBe(c.ends[1].part < 4);
    // Every Front still prints its peeled 7.
    for (const id of ['f', 'f2']) {
      for (const side of id === 'f' ? ['l', 'r'] : ['l2', 'r2']) expect(endOf(boards, corners, id, side)!.set.layout.count).toBe(7);
    }
  });
});

describe('fingerCorners: no pairing', () => {
  /** The even drawer with the Front's notches at its Side-left end rewritten by `edit` (ids kept). */
  function frontRecut(edit: (f: Board, at: { dim: 'length' | 'width'; end: 'min' | 'max' }) => Board, drawer = evenDrawer()): { boards: Board[]; end: { dim: string; end: string } } {
    const boards = boardsOf(drawer);
    const e = endOf(boards, fingerCorners(boards), 'f', 'l')!;
    const i = boards.findIndex((b) => b.id === 'f');
    const out = boards.slice();
    out[i] = edit(boards[i]!, { dim: e.dim as 'length' | 'width', end: e.end });
    return { boards: out, end: { dim: e.dim, end: e.end } };
  }
  const frontEndPaired = (boards: readonly Board[], at: { dim: string; end: string }) => fingerCorners(boards)
    .some((c) => c.ends.some((e) => boards[e.part]!.id === 'f' && e.dim === at.dim && e.end === at.end));

  it('the control: the even drawer, re-cut unchanged, still pairs that end', () => {
    const { boards, end } = frontRecut((f) => f);
    expect(frontEndPaired(boards, end)).toBe(true);
    expect(fingerCorners(boards)).toHaveLength(4);
  });

  it('hand-cut notches of the same width but the SAME phase as the partner: no corner at that end', () => {
    const { boards, end } = frontRecut((f, at) => {
      const set = fingerSetAt(f, at.dim, at.end)!;
      const flipped = notchCuts(set.layout, !set.fingerAtMin, set.oddEnd ?? 'max', at.dim, at.end, at.dim === 'length' ? 'width' : 'length', set.depth,
        Array.from({ length: set.layout.count }, (_, k) => `h${k}`));
      return { ...f, cuts: [...f.cuts.filter((c) => !set.cutIds.includes(c.id)), ...flipped] };
    });
    // The re-cut end is still a set of its own (8 × 1/2"), just not the partner's complement.
    const f = boards.find((b) => b.id === 'f')!;
    expect(fingerSetAt(f, end.dim as 'length', end.end as 'min')!.layout.count).toBe(8);
    expect(frontEndPaired(boards, end)).toBe(false);
    expect(fingerCorners(boards)).toHaveLength(3);
  });

  it('the odd finger at the OTHER world end (9 × 1/2", odd 1/4", phase at the min kept): no corner at that end', () => {
    const drawer = evenDrawer({ h: 4.25 });
    const control = frontRecut((f) => f, drawer);
    expect(frontEndPaired(control.boards, control.end)).toBe(true);
    const { boards, end } = frontRecut((f, at) => {
      const set = fingerSetAt(f, at.dim, at.end)!;
      expect([set.layout.count, set.layout.odd, set.oddEnd !== null]).toEqual([9, 0.25, true]);
      const moved = notchCuts(set.layout, set.fingerAtMin, set.oddEnd === 'min' ? 'max' : 'min', at.dim, at.end, at.dim === 'length' ? 'width' : 'length',
        set.depth, Array.from({ length: set.layout.count }, (_, k) => `h${k}`));
      return { ...f, cuts: [...f.cuts.filter((c) => !set.cutIds.includes(c.id)), ...moved] };
    }, drawer);
    const f = boards.find((b) => b.id === 'f')!;
    const set = fingerSetAt(f, end.dim as 'length', end.end as 'min')!;
    expect([set.layout.count, set.layout.odd]).toEqual([9, 0.25]);
    expect(frontEndPaired(boards, end)).toBe(false);
  });

  it('notches 1/16" deeper than the partner is thick: no corner at that end', () => {
    const { boards, end } = frontRecut((f, at) => {
      const set = fingerSetAt(f, at.dim, at.end)!;
      return { ...f, cuts: f.cuts.map((c) => (set.cutIds.includes(c.id) ? { ...c, depth: c.depth + 1 / 16 } : c)) };
    });
    const f = boards.find((b) => b.id === 'f')!;
    expect(close(fingerSetAt(f, end.dim as 'length', end.end as 'min')!.depth, 0.5 + 1 / 16)).toBe(true);
    expect(frontEndPaired(boards, end)).toBe(false);
    expect(fingerCorners(boards)).toHaveLength(3);
  });

  it('a lone part: no corner', () => {
    const boards = boardsOf(unevenBoxDrawer({ below: 0, above: 0.5 }));
    expect(fingerCorners([boards.find((b) => b.id === 'f')!])).toEqual([]);
    expect(fingerCorners([boards.find((b) => b.id === 'l')!])).toEqual([]);
  });

  it('a lone notched part whose pass 1 reads a set: no corner; a plain board: no corner (Task 1\'s null readings, R1)', () => {
    const f = boardsOf(evenDrawer()).find((b) => b.id === 'f')!;
    expect(fingerSets(f).length).toBeGreaterThan(0);
    expect(fingerCorners([f])).toEqual([]);
    const plain = createBoard({ id: 'p', name: 'Plain', posture: 'on-edge', rotation: 90, length: 17, width: 4, thickness: 0.5, position: [0, 0, 0] });
    expect(fingerCorners([plain])).toEqual([]);
    // Beside the notched Front, at its corner (Side left's place): touching, but no notches of its own, so no pairing.
    expect(fingerCorners([f, plain])).toEqual([]);
  });

  it('a LEANING part (inv 57: its pre-lean box is never its extent): nothing pairs at its corners; the others still do', () => {
    // Drawer D's sides are on-edge, where a lean is not a lean (`leans` is upright-only), so this is the planner's upright
    // carcass (boxJoints.test.ts): two upright sides and a top, 15 x 3/4" over 11", then Side left leaned.
    const side = (id: string, name: string, x: number) => createBoard({
      id, name, posture: 'upright', rotation: 90, length: 30, width: 11, thickness: 0.75, position: [x, 0, 0],
    });
    const top = createBoard({ id: 't', name: 'Top', posture: 'flat', rotation: 0, length: 24, width: 11, thickness: 0.75, position: [0.75, 29.25, 0] });
    const doc: SloydDocument = { ...createDocument('Carcass'), boards: [side('l', 'Side left', 0), side('r', 'Side right', 24.75), top] };
    const plan = boxJointPlan(doc, ['l', 'r', 't'], { width: 0.75, swap: false });
    if (typeof plan === 'string') throw new Error(`refused: ${plan}`);
    const jointed = boardsOf(applyBoxJoints(doc, plan));
    expect(fingerCorners(jointed).map((c) => idsOf(jointed, c)).sort()).toEqual(['l+t', 'r+t']);
    const lean: Lean = { x: 0.05, z: 0, face: 'thickness' };
    const leaned = jointed.map((b) => (b.id === 'l' ? { ...b, lean } : b));
    expect(leans(leaned.find((b) => b.id === 'l')!)).toBe(true);
    expect(fingerCorners(leaned).map((c) => idsOf(leaned, c))).toEqual(['r+t']);
  });

  it('uncut parts between the paired ones are skipped, and every corner keeps the ORIGINAL part indices (final review #3)', () => {
    const drawer = boardsOf(evenDrawer());
    const plain = (n: number) => createBoard({ id: `p${n}`, name: `Plain ${n}`, length: 3, width: 3, thickness: 0.5, position: [40 + 5 * n, 0, 0] });
    const mixed = [plain(0), drawer[0]!, plain(1), plain(2), drawer[1]!, drawer[2]!, plain(3), drawer[3]!];
    expect(mixed.filter((b) => b.cuts.length === 0)).toHaveLength(4);
    const corners = fingerCorners(mixed);
    expect(corners).toHaveLength(4);
    for (const c of corners) for (const e of c.ends) expect(mixed[e.part]!.cuts.length).toBeGreaterThan(0);
    expect(new Set(corners.flatMap((c) => c.ends.map((e) => e.part)))).toEqual(new Set([1, 4, 5, 7]));
    // The same pairing as the drawer alone, ends re-indexed into `mixed`.
    const at = [1, 4, 5, 7];
    expect(corners.map((c) => c.key)).toEqual(fingerCorners(drawer).map((c) => c.ends.map((e) => `${at[e.part]}:${e.dim}-${e.end}`).join('|')));
  });

  it('an end confirming with two partners (Side left duplicated in place): no corner at either of its ends', () => {
    const boards = boardsOf(evenDrawer());
    const l = boards.find((b) => b.id === 'l')!;
    const withTwin = [...boards, { ...l, id: 'l2' }];
    const corners = fingerCorners(withTwin);
    // Front and Back each confirm twice at their left ends; only the right side's two corners are left.
    expect(corners.map((c) => idsOf(withTwin, c)).sort()).toEqual(['b+r', 'f+r']);
  });
});

/*
 * Touching drawers (fu 891, the user's ruling 2026-11-29: build the far-face fix). Two identical drawers set flush side by
 * side or back to back: a part's end at the shared plane lies in the NEIGHBOUR's slab too (its NEAR face), so without the
 * far-face test it confirms a second partner and both corners at that end pair nothing. A box joint's end is flush with its
 * partner's OUTSIDE (far) face; the neighbour's near face is not a corner.
 */
describe('fingerCorners: two drawers touching (fu 891)', () => {
  const along = (boards: readonly Board[], k: 0 | 2, by: number, tag: string): Board[] => boards.map((b) => {
    const p: [number, number, number] = [...b.position];
    p[k] += by;
    return { ...b, id: `${b.id}${tag}`, position: p };
  });
  it.each([
    ['even drawer, side by side', () => boardsOf(evenDrawer()), 0 as const],
    ['even drawer, back to back', () => boardsOf(evenDrawer()), 2 as const],
    ['drawer D, side by side', () => boardsOf(unevenBoxDrawer({ below: 0, above: 0.5 })), 0 as const],
    ['drawer D, back to back', () => boardsOf(unevenBoxDrawer({ below: 0, above: 0.5 })), 2 as const],
  ])('%s: eight corners, none across drawers, each the drawer\'s own', (_, make, k) => {
    const one = make();
    const box = boardsBounds(one)!;
    const boards = [...one, ...along(one, k, box.max[k] - box.min[k], '2')];
    const corners = fingerCorners(boards);
    expect(corners).toHaveLength(8);
    for (const c of corners) expect(c.ends[0].part < one.length).toBe(c.ends[1].part < one.length);
    // The second drawer pairs exactly as the first does, its ends at the same dims, ends and readings.
    const alone = fingerCorners(one);
    const shift = (c: FingerCorner) => c.ends.map((e) => `${e.part % one.length}:${e.dim}-${e.end}:${e.peeled}:${e.set.layout.count}`).join('|');
    const [first, second] = [corners.filter((c) => c.ends[0].part < one.length), corners.filter((c) => c.ends[0].part >= one.length)];
    expect(first.map(shift).sort()).toEqual(alone.map(shift).sort());
    expect(second.map(shift).sort()).toEqual(alone.map(shift).sort());
  });

  it('the tolerance: Side left nudged OUTWARD (Front and Back ends still in its slab, short of its far face): 1/16" drops its corners, 1/64" keeps them', () => {
    const one = boardsOf(evenDrawer());
    const nudge = (dx: number) => one.map((b) => (b.id === 'l' ? { ...b, position: [b.position[0] + dx, b.position[1], b.position[2]] as [number, number, number] } : b));
    // 1/16" (> TOUCH, < the side's 1/2"): `cornerCandidate` still holds (the ends are in the slab); only the far face refuses.
    const out = nudge(-1 / 16);
    expect(fingerCorners(out).map((c) => idsOf(out, c)).sort()).toEqual(['b+r', 'f+r']);
    // 1/64" (inside TOUCH) still pairs all four.
    expect(fingerCorners(nudge(-1 / 64))).toHaveLength(4);
  });

  it('the control: 1/16" apart, both drawers already pair all eight (the shared plane is what the fix is about)', () => {
    const one = boardsOf(evenDrawer());
    const box = boardsBounds(one)!;
    const boards = [...one, ...along(one, 0, box.max[0] - box.min[0] + 1 / 16, '2')];
    expect(fingerCorners(boards)).toHaveLength(8);
  });
});

/*
 * PR-6 (uneven-corners spec, Amended 2026-11-29): §4.3's family, run through the ONE pairing. §4.3's 128 cases vary the
 * odd finger's end and the jointed end of a hand-built Hi; through the planner fixture neither can be reached: the planner
 * puts the odd finger at J's world MIN (`planCorner`'s start edge, J's world max) and `unevenBoxDrawer` joints both of the
 * Front's length ends, so the family here is the layouts × the margin pairs, each planned, each corner read by `fingerCorners`.
 * The oracle is the INPUTS (`fingerLayout(H, w)`, the margins, `branchOf` over the planned widths with the odd one at 'min'),
 * never a recognised set. The `peeled` rule is NARROWED from "pass 1 reads the whole J": with no margins pass 1 reads the
 * whole J and confirms as it is, so peeled is "pass 1 reads the whole J of a Front TALLER than the joint".
 */
describe('fingerCorners: §4.3\'s family, planned (PR-6)', () => {
  const mm = (v: number) => v / 25.4;
  const LAYOUTS: { H: number; w: number; units?: Units }[] = [
    ...[5.25, 4.5, 5.5].flatMap((H) => [3 / 4, 1 / 2, 5 / 8].map((w) => ({ H, w }))),
    { H: mm(140), w: mm(13), units: METRIC },
  ];
  // boxJoints.uneven.test.ts' margin pairs (copied: a test file is never imported), and none at all.
  const marginsFor = (w: number): [number, number][] => [
    [0, 0], [0, 1 / 2], [1 / 2, 0], [1 / 2, 1], [0, w], [w, 0], [w, w], [0, 0.1], [2, 0.3],
  ];
  const FAMILY = LAYOUTS.flatMap((l) => marginsFor(l.w).map(([below, above]) => ({ ...l, below, above })));
  type Case = (typeof FAMILY)[number];
  const plannedOf = (c: Case) => {
    const l = fingerLayout(c.H, c.w)!;
    return { l, branch: branchOf(plannedWidths(l.count, l.width, l.odd, 'min'), c.w, c.below, c.above).branch };
  };
  /** Pinned so the family cannot silently shrink: the planner's refusals, and planned cases by (branch, uneven). */
  // 16 refused: 4 1/2" and 5 1/2" at 3/4" (6 and 8 fingers) with any margin. Planned: 24 finger-shaped uneven (the Front
  // printed peeled), 40 not (pass 1 already reads the span), 10 even drawers (no margins, pass 1 over the whole J).
  const SKIPPED = 16;
  const SPLIT = [24, 40, 10, 0];
  const uneven = (c: Case) => c.below > EPS || c.above > EPS;
  const drawerOf = (c: Case): SloydDocument | null => {
    try {
      return unevenBoxDrawer({ h: c.H, w: c.w, below: c.below, above: c.above, ...(c.units ? { units: c.units } : {}) });
    } catch (err) {
      // The ONE expected refusal: an uneven corner over an even count (§4.2).
      expect(String(err)).toMatch(/refused/);
      expect(uneven(c) && plannedOf(c).l.count % 2 === 0).toBe(true);
      return null;
    }
  };

  it('the family\'s size, its planner refusals (an even count, uneven) and its split, pinned', () => {
    const planned = FAMILY.filter((c) => drawerOf(c) !== null);
    expect(FAMILY).toHaveLength(90);
    expect(FAMILY.length - planned.length).toBe(SKIPPED);
    const split = (b: string, peeled: boolean) => planned.filter((c) => plannedOf(c).branch === b && uneven(c) === peeled).length;
    expect([split('pass 1', true), split('pass 2', true), split('pass 1', false), split('pass 2', false)]).toEqual(SPLIT);
  });

  it.each(FAMILY)('$H at $w, plain $below below and $above above', (c) => {
    const doc = drawerOf(c);
    if (!doc) return;
    const { l, branch } = plannedOf(c);
    const boards = boardsOf(doc);
    const corners = fingerCorners(boards);
    expect(corners.map((x) => idsOf(boards, x)).sort()).toEqual([...DRAWER_PAIRS].sort());
    const f = boards.find((b) => b.id === 'f')!;
    for (const side of ['l', 'r']) {
      const e = endOf(boards, corners, 'f', side)!;
      // The planned layout, whichever reading prints it.
      expect(e.set.layout.count).toBe(l.count);
      expect(close(e.set.layout.width, l.width)).toBe(true);
      expect(close(e.set.layout.odd, l.odd)).toBe(true);
      // The span in the Front's own J terms (its J min is the world min: rotation 0, on edge), or none with no margins.
      if (uneven(c)) {
        expect(e.set.span).toBeDefined();
        expect(close(e.set.span![0], c.below)).toBe(true);
        expect(close(e.set.span![1], c.below + c.H)).toBe(true);
      } else expect(e.set.span).toBeUndefined();
      const p1 = fingerSetAt(f, e.dim, e.end)!;
      expect(e.peeled).toBe(p1.span === undefined && uneven(c));
      // The input oracle agrees: pass 1 reads the whole J exactly where the full sequence is finger-shaped (or no margins).
      expect(p1.span === undefined).toBe(branch === 'pass 1' || !uneven(c));
      expect(e.set.cutIds).toEqual(p1.cutIds);
      // The side at that corner prints pass 1, the planned layout.
      const s = endOf(boards, corners, side, 'f')!;
      expect(s.peeled).toBe(false);
      expect(s.set).toEqual(fingerSetAt(boards[s.part]!, s.dim, s.end));
      expect(s.set.layout.count).toBe(l.count);
    }
  });
});
