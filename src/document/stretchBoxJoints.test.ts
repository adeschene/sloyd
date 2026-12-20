import { describe, expect, it } from 'vitest';
import type { Board, SloydDocument } from './types';
import { stretchPlan, type StretchPlan } from './stretch';
import { boxJointedDrawer } from './stretchFixtures';
import { unevenBoxDrawer } from './boxJointsUnevenFixtures';
import { applyBoxJoints, boxJointMisfits, boxJointPlan, fingerCorners, fingerSets } from './boxJoints';
import { clippedRegion } from './cuts';
import { createBoard, createDocument, migrateDocument } from './document';
import { worldParts } from './tree';
import { sharedOf } from './links';
import type { Rotation, Shape, ShapedBoard } from './types';
import { boxJointMateStays, boxJointsAcross, boxJointsOdd, boxJointsTooShort, copiesDiffer, linkDiffers } from './stretchText';

// fu 547 residue (stretch box-joint corners design): a box-jointed corner stretched along its J re-lays its fingers. The ORACLE is
// the planner: the drawer planned fresh at the new height (`boxJointedDrawer({ h })`, `unevenBoxDrawer({ h })`) cuts exactly the
// notches the stretch re-lays, compared as clipped regions (part-local, 1e-9), never as cut objects (the planner mints ids).

const ok = (r: ReturnType<typeof stretchPlan>): StretchPlan => {
  if (r === null) throw new Error('expected a plan, got null');
  if ('refused' in r) throw new Error(`refused: ${r.refused}`);
  return r;
};
const refusal = (r: ReturnType<typeof stretchPlan>): string => {
  if (r === null || !('refused' in r)) throw new Error('expected a refusal');
  return r.refused;
};
const part = (doc: SloydDocument, id: string): Board => worldParts(doc).find((b) => b.id === id)!;
type Box = [number, number][];
const notches = (b: Board): Box[] => b.cuts.map((c) => {
  const r = clippedRegion(b, c);
  return [r.length, r.width, r.thickness];
}).sort((x, y) => x[0]![0] - y[0]![0] || x[1]![0] - y[1]![0]);
const expectSameNotches = (a: Board, b: Board) => {
  const [na, nb] = [notches(a), notches(b)];
  expect(na.length, a.name).toBe(nb.length);
  na.forEach((box, i) => box.forEach(([lo, hi], k) => {
    expect(Math.abs(lo - nb[i]![k]![0]), `${a.name} notch ${i} axis ${k}`).toBeLessThanOrEqual(1e-9);
    expect(Math.abs(hi - nb[i]![k]![1]), `${a.name} notch ${i} axis ${k}`).toBeLessThanOrEqual(1e-9);
  }));
};
const IDS = ['f', 'b', 'l', 'r'];
const corners = (doc: SloydDocument) => fingerCorners(worldParts(doc)).length;

describe('stretchPlan: a box-jointed drawer heightened along J (fu 547 residue)', () => {
  it('the fixture: four paired corners, 12 fingers of 1/2" each', () => {
    const doc = boxJointedDrawer();
    expect(corners(doc)).toBe(4);
    expect(fingerSets(part(doc, 'f')).map((s) => s.layout.count)).toEqual([12, 12]);
  });

  for (const [to, at] of [[8.25, 3], [9, 0.1], [6.5, 5.9], [2.5, 2], [2.25, 1], [4.75, 3]] as const) {
    it(`6 → ${to} at y ${at}: all four grow, every notch the planner's at ${to}, every corner still pairs, no misfit`, () => {
      const doc = boxJointedDrawer();
      const p = ok(stretchPlan(doc, IDS, 1, to, at));
      expect(p.grows).toEqual(IDS);
      const fresh = boxJointedDrawer({ h: to });
      for (const id of IDS) expectSameNotches(part(p.doc, id), part(fresh, id));
      expect(corners(p.doc)).toBe(4);
      expect(boxJointMisfits(worldParts(p.doc))).toEqual([]);
    });
  }

  it('an odd finger and Swap fingers (6.25 tall, swapped) re-lay as the planner lays them out at 7.5 and at 4.25', () => {
    const doc = boxJointedDrawer({ h: 6.25, swap: true });
    for (const to of [7.5, 4.25]) {
      const p = ok(stretchPlan(doc, IDS, 1, to, 2));
      const fresh = boxJointedDrawer({ h: to, swap: true });
      for (const id of IDS) expectSameNotches(part(p.doc, id), part(fresh, id));
      expect(corners(p.doc)).toBe(4);
    }
  });

  it('the ids: the set\'s own in order, an added notch derived from the last (a pure function: the same plan twice is equal)', () => {
    const doc = boxJointedDrawer();
    const was = part(doc, 'f').cuts.map((c) => c.id);
    const p = ok(stretchPlan(doc, IDS, 1, 8, 3));
    expect(ok(stretchPlan(doc, IDS, 1, 8, 3)).doc).toEqual(p.doc);
    const now = part(p.doc, 'f').cuts.map((c) => c.id);
    expect(now.length).toBe(16);
    // Two sets (length min, length max), six notches each before, eight after.
    expect(now.filter((id) => was.includes(id)).length).toBe(12);
    expect(new Set(now).size).toBe(16);
    expect(now.filter((id) => id.includes('~')).every((id) => /~[12]$/.test(id))).toBe(true);
  });

  it('the size limits: a re-lay landing exactly on 1,000 cuts a part passes; one past it refuses with the store\'s own sentence', () => {
    // 1/16" fingers: 6" is 96. At 62-1/2" 1,000 fingers, 500 notches per end on each part: 1,000 cuts (the cap). 1/16" more: 1,001
    // fingers, and the part with a notch at both ends of each set has 501 per end: 1,002.
    const doc = boxJointedDrawer({ w: 1 / 16 });
    ok(stretchPlan(doc, IDS, 1, 62.5, 3));
    expect(refusal(stretchPlan(doc, IDS, 1, 62.5625, 3))).toMatch(/too many cuts/);
  });
  it('shrunk below four fingers: refused, the first grown part named (fu 489)', () => {
    expect(refusal(stretchPlan(boxJointedDrawer(), IDS, 1, 1.5, 1))).toBe(boxJointsTooShort('Front'));
  });
  it('shrunk to four fingers: plans, every corner still paired (fu 489)', () => {
    const p = ok(stretchPlan(boxJointedDrawer(), IDS, 1, 2, 1));
    expect(corners(p.doc)).toBe(4);
    expect(fingerSets(part(p.doc, 'f')).map((s) => s.layout.count)).toEqual([4, 4]);
  });

  it('a mate left out: refused naming the part and its mate', () => {
    const doc = boxJointedDrawer();
    expect(refusal(stretchPlan(doc, ['f'], 1, 8, 3))).toBe(boxJointMateStays('Front', 'Side left'));
    expect(refusal(stretchPlan(doc, ['f', 'b', 'l'], 1, 8, 3))).toBe(boxJointMateStays('Front', 'Side right'));
  });

  it('Front alone widened along X (its sets\' dim): plans as before, Side right left where it was (the pairing gate is for J only)', () => {
    const p = ok(stretchPlan(boxJointedDrawer(), ['f'], 0, 17, 6.5));
    expect(p.grows).toEqual(['f']);
    expect(corners(p.doc)).toBe(3);
  });
  it('deepened and widened clear of every zone: unchanged behaviour (the notches follow their end)', () => {
    const doc = boxJointedDrawer();
    const p = ok(stretchPlan(doc, IDS, 2, 21.5, 8.75));
    expect(p.grows).toEqual(['l', 'r']);
    expect(corners(p.doc)).toBe(4);
    const q = ok(stretchPlan(doc, IDS, 0, 17, 6.5));
    expect(q.grows).toEqual(['f', 'b']);
    expect(corners(q.doc)).toBe(4);
  });

  it('a lone box-jointed part with no mate (an orphan set) still refuses along J', () => {
    const doc = boxJointedDrawer();
    const lone = { ...doc, boards: doc.boards.filter((b) => b.id === 'f') };
    expect(refusal(stretchPlan(lone, ['f'], 1, 8, 3))).toBe(boxJointsAcross('Front'));
  });

  describe('a drawer definition placed twice', () => {
    const twice = (dx: number, dy: number) => {
      const doc = boxJointedDrawer();
      return migrateDocument({
        ...createDocument('Two drawers'),
        definitions: [{ id: 'dw', boards: doc.boards, instances: [], hardware: [] }],
        instances: [
          { id: 'A', name: 'Drawer A', definition: 'dw', position: [0, 0, 0], rotation: 0 },
          { id: 'B', name: 'Drawer B', definition: 'dw', position: [dx, dy, 0], rotation: 0 },
        ],
      });
    };
    it('one placement heightened: the copies sentence', () => {
      expect(refusal(stretchPlan(twice(0, 10), ['A'], 1, 8, 3))).toBe(copiesDiffer('Drawer B'));
    });
    it('both heightened side by side: passes, each re-laid alike (the added ids agree across occurrences)', () => {
      const p = ok(stretchPlan(twice(20, 0), ['A', 'B'], 1, 8, 3));
      expect(p.grows.length).toBe(8);
      expect(corners(p.doc)).toBe(8);
      expect((p.doc.definitions[0]!.boards.find((b) => b.id === 'f') as Board).cuts.length).toBe(16);
    });
  });
});

describe('stretchPlan: an uneven box-jointed drawer heightened along J (fu 547 residue)', () => {
  it('the fixture: 7 fingers of 3/4" over the sides\' 5 1/4", the Front\'s sets read over a span', () => {
    const doc = unevenBoxDrawer();
    expect(corners(doc)).toBe(4);
    expect(fingerSets(part(doc, 'f')).map((s) => s.span)).toEqual([[0.5, 5.75], [0.5, 5.75]]);
  });
  it('grown by two fingers (5 1/4 → 6 3/4 over the span) and shrunk by two: the planner\'s notches, every corner pairs', () => {
    const doc = unevenBoxDrawer();
    for (const h of [6.75, 3.75]) {
      // The Front is 6 1/4 tall from y −1/2: overall 5 1/4 + 1, the line inside the shared span.
      const p = ok(stretchPlan(doc, IDS, 1, h + 1, 2));
      const fresh = unevenBoxDrawer({ h });
      for (const id of IDS) expectSameNotches(part(p.doc, id), part(fresh, id));
      expect(corners(p.doc)).toBe(4);
    }
  });
  it('grown by one finger: an even count, refused', () => {
    expect(refusal(stretchPlan(unevenBoxDrawer(), IDS, 1, 7, 2))).toBe(boxJointsOdd('Front'));
  });
  it('shrunk to four fingers over the span: the even-count refusal, no longer too short (fu 489 moved the boundary); to three: too short', () => {
    expect(refusal(stretchPlan(unevenBoxDrawer(), IDS, 1, 3 + 1, 2))).toBe(boxJointsOdd('Front'));
    expect(refusal(stretchPlan(unevenBoxDrawer(), IDS, 1, 2.25 + 1, 2))).toBe(boxJointsTooShort('Front'));
  });
  it('a line in the Front\'s plain wood below the sides: the Front grows there, its sets follow, the rest move; every corner pairs', () => {
    const doc = unevenBoxDrawer();
    const p = ok(stretchPlan(doc, IDS, 1, 6.75, -0.25));
    expect(p.grows).toEqual(['f']);
    expect(fingerSets(part(p.doc, 'f')).map((s) => s.span)).toEqual([[1, 6.25], [1, 6.25]]);
    expect(corners(p.doc)).toBe(4);
  });
});

describe('stretchPlan: linked carcass sides, one mirrored (review, fu 547 residue)', () => {
  // boxJoints.test.ts' linked carcass: two upright sides linked to one Shape (J = their width = world Z = mirrorDim), a top
  // between them; the combinations the planner accepts. A mirrored user reads the Shape's J reversed, so re-laid ids and cut
  // order are counted from the anchor end: every user writes the same Shape (before the fix: the copies check threw).
  const carcass = (lm: boolean, rm: boolean, rRot: Rotation, h: number) => {
    const side = (id: string, name: string, x: number, rotation: Rotation) =>
      createBoard({ id, name, posture: 'upright', rotation, length: 30, width: h, thickness: 0.75, position: [x, 0, 0] });
    const l = side('l', 'Side left', 0, 90);
    const r = side('r', 'Side right', 24.75, rRot);
    const top = createBoard({ id: 't', name: 'Top', posture: 'flat', rotation: 0, length: 24, width: h, thickness: 0.75, position: [0.75, 29.25, 0] });
    const shape: Shape = { id: 's1', ...sharedOf(l) };
    const user = (b: Board, mirrored: boolean): ShapedBoard =>
      ({ id: b.id, name: b.name, position: b.position, rotation: b.rotation, shape: 's1', ...(mirrored ? { mirrored: true as const } : {}) });
    return migrateDocument({ ...createDocument('Carcass'), boards: [user(l, lm), user(r, rm), top] as Board[], shapes: [shape] });
  };
  const jointed = (lm: boolean, rm: boolean, rRot: Rotation, h: number) => {
    const doc = carcass(lm, rm, rRot, h);
    const plan = boxJointPlan(doc, ['l', 'r', 't'], { width: 0.75, swap: false });
    if (typeof plan === 'string') throw new Error(plan);
    return applyBoxJoints(doc, plan);
  };
  const CASES: [boolean, boolean, Rotation, number][] = [
    [false, true, 270, 11], [true, true, 90, 11], [false, true, 90, 11.25], [false, true, 270, 10.5], [true, true, 90, 10.5],
  ];
  for (const [lm, rm, rRot, h] of CASES) {
    it(`mirrored ${lm}/${rm}, right turned ${rRot}, ${h}" along J: every height the planner makes, the Shape kept`, () => {
      const doc = jointed(lm, rm, rRot, h);
      for (const to of [9.75, 10.5, 11.25, 12, 13.5]) {
        if (to === h) continue;
        // A mirrored user at the SAME turn is a Z-reflection: only a symmetric layout (odd count, no odd finger) fits both, as
        // at Box joint (`boxLinkedDisagree`): 10 1/2 (14) and 12 (16, even) refuse; 13 1/2 (18 fingers) too.
        if (!lm && rm && rRot === 90 && [10.5, 12, 13.5].includes(to)) {
          expect(refusal(stretchPlan(doc, ['l', 'r', 't'], 2, to, 5)), `to ${to}`).toBe(linkDiffers('Side left', 'Side right'));
          continue;
        }
        const p = ok(stretchPlan(doc, ['l', 'r', 't'], 2, to, 5));
        const shapes = ['l', 'r'].map((id) => (p.doc.boards.find((b) => b.id === id) as ShapedBoard).shape);
        expect(shapes[1], `to ${to}`).toBe(shapes[0]);
        const fresh = jointed(lm, rm, rRot, to);
        for (const id of ['l', 'r', 't']) expectSameNotches(part(p.doc, id), part(fresh, id));
        expect(corners(p.doc)).toBe(2);
        expect(boxJointMisfits(worldParts(p.doc))).toEqual([]);
      }
    });
  }
});

describe('stretchPlan: linked mirrored sides whose cut list interleaves a groove among the notches', () => {
  it('the re-laid notches take the LIST place of the set\'s first cut, so both users write one Shape', () => {
    const side = (id: string, name: string, x: number, rotation: Rotation) =>
      createBoard({ id, name, posture: 'upright', rotation, length: 30, width: 11, thickness: 0.75, position: [x, 0, 0] });
    const l = side('l', 'Side left', 0, 90);
    const top = createBoard({ id: 't', name: 'Top', posture: 'flat', rotation: 0, length: 24, width: 11, thickness: 0.75, position: [0.75, 29.25, 0] });
    const user = (id: string, name: string, x: number, rotation: Rotation, mirrored: boolean): ShapedBoard =>
      ({ id, name, position: [x, 0, 0], rotation, shape: 's1', ...(mirrored ? { mirrored: true as const } : {}) });
    const doc0 = migrateDocument({ ...createDocument('Carcass'), boards: [user('l', 'Side left', 0, 90, false), user('r', 'Side right', 24.75, 270, true), top] as Board[],
      shapes: [{ id: 's1', ...sharedOf(l) }] });
    const plan = boxJointPlan(doc0, ['l', 'r', 't'], { width: 0.75, swap: false });
    if (typeof plan === 'string') throw new Error(plan);
    const jointed = applyBoxJoints(doc0, plan);
    // A groove along the length, stopped 5 from each end (no corner zone), put third in the Shape's list.
    const groove = { id: 'g', face: 'thickness' as const, from: 'max' as const, across: 'length' as const, offset: 1, width: 0.25, depth: 0.25, stopMin: 5, stopMax: 5 };
    const shape = jointed.shapes[0]!;
    const doc = { ...jointed, shapes: [{ ...shape, cuts: [...shape.cuts.slice(0, 3), groove, ...shape.cuts.slice(3)] }] };
    expect(fingerSets(part(doc, 'l')).length).toBe(1);
    const p = ok(stretchPlan(doc, ['l', 'r', 't'], 2, 12, 5));
    expect(corners(p.doc)).toBe(2);
    const shapes = ['l', 'r'].map((id) => (p.doc.boards.find((b) => b.id === id) as ShapedBoard).shape);
    expect(shapes[1]).toBe(shapes[0]);
  });
});

describe('stretchPlan: a selected mate that moves whole (review, fu 547 residue)', () => {
  it('an uneven Front with plain wood only below, the line under the sides: the line sentence, not "select both"', () => {
    // The Front's margin reads as a finger (pass 1, UC-SD5), so its whole-J set is re-laid and the corner no longer pairs.
    const doc = unevenBoxDrawer({ below: 0.5, above: 0 });
    expect(refusal(stretchPlan(doc, IDS, 1, 6.5, -0.4))).toBe(boxJointsAcross('Front'));
  });
});

// The rail fixture with no mate (a plain board with notches across its width), as stretchPart.test's: kept here as the plan-level
// pin that a set re-laid alone, its corner unpaired, refuses.
describe('stretchPlan: a notched rail no part meets', () => {
  it('along J refuses with the box-joint sentence', () => {
    const notch = (id: string, offset: number) =>
      ({ id, face: 'length' as const, from: 'max' as const, across: 'thickness' as const, offset, width: 1, depth: 0.75, stopMin: 0, stopMax: 0 });
    const rail = createBoard({ id: 'x', name: 'Rail', length: 30, width: 5, thickness: 0.75 });
    const doc: SloydDocument = { ...createDocument('Rail'), boards: [{ ...rail, cuts: [notch('n1', 1), notch('n2', 3)] }] };
    const k = worldParts(doc)[0]!.position;
    expect(fingerSets(doc.boards[0] as Board).length).toBe(1);
    // The rail lies flat: its width is world Z.
    expect(refusal(stretchPlan(doc, ['x'], 2, 6, k[2] + 2.5))).toBe(boxJointsAcross('Rail'));
  });
});
