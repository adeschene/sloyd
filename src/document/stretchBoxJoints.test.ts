import { describe, expect, it } from 'vitest';
import type { Board, SloydDocument } from './types';
import { stretchPlan, type StretchPlan } from './stretch';
import { boxJointedDrawer } from './stretchFixtures';
import { unevenBoxDrawer } from './boxJointsUnevenFixtures';
import { boxJointMisfits, fingerCorners, fingerSets } from './boxJoints';
import { clippedRegion } from './cuts';
import { createBoard, createDocument, migrateDocument } from './document';
import { worldParts } from './tree';
import { boxJointMateStays, boxJointsAcross, boxJointsOdd, boxJointsTooShort, copiesDiffer } from './stretchText';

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

  it('shrunk below five fingers: refused, the first grown part named', () => {
    expect(refusal(stretchPlan(boxJointedDrawer(), IDS, 1, 2, 1))).toBe(boxJointsTooShort('Front'));
  });

  it('a mate left out: refused naming the part and its mate', () => {
    const doc = boxJointedDrawer();
    expect(refusal(stretchPlan(doc, ['f'], 1, 8, 3))).toBe(boxJointMateStays('Front', 'Side left'));
    expect(refusal(stretchPlan(doc, ['f', 'b', 'l'], 1, 8, 3))).toBe(boxJointMateStays('Front', 'Side right'));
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
  it('a line in the Front\'s plain wood below the sides: the Front grows there, its sets follow, the rest move; every corner pairs', () => {
    const doc = unevenBoxDrawer();
    const p = ok(stretchPlan(doc, IDS, 1, 6.75, -0.25));
    expect(p.grows).toEqual(['f']);
    expect(fingerSets(part(p.doc, 'f')).map((s) => s.span)).toEqual([[1, 6.25], [1, 6.25]]);
    expect(corners(p.doc)).toBe(4);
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
