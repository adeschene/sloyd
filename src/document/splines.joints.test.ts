import { describe, expect, it } from 'vitest';
import { checkDesign } from './designCheck';
import { createBoard, createDocument, migrateDocument } from './document';
import type { Board, Definition, MiterSlot, SloydDocument } from './document';
import { miterCut } from './angleCuts';
import { endFacing } from './geometry';
import { slotFace } from './miterSlots';
import { miterSlotFaults } from './miterSlotFaults';
import { TOUCH } from './checkTolerances';
import { flatDocument } from './tree';
import { splineJoints, splineOf } from './splines';
import { slotFaultNote } from './splineText';

// Splined miters spec §6: the spline joint, the ONE recogniser (invs 38, 39 (d)). The fixture is taperChecks.test.ts' upright
// mitered frame (12 x 12 outside, 1.5 wide, 3/4 thick, X-Y plane), with HAND-PLACED canonical slots (the planner is Task 7).

const lim = { width: null, depth: null, height: null, maxParts: 20 };
const reports = (doc: SloydDocument) => checkDesign(flatDocument(doc), lim).map((v) => `${v.kind}:${v.parts.join(',')}`);

function stileOf(id: string, name: string, x: number, outer: -1 | 1, ratio = 1): Board {
  const b = createBoard({ id, name, posture: 'upright', position: [x, 0, 0], length: 12, width: 1.5, thickness: 0.75 });
  return { ...b, angleCuts: [{ id: 'm', ...miterCut({ end: endFacing(b, 1, 1), across: 'width', longSide: endFacing(b, 0, outer), ratio }, b) }] };
}
function railOf(ratio = 1, width = 1.5): Board {
  // A narrower rail keeps its top at 12 (so its miters still lie on the stiles' diagonals and nothing overlaps).
  const b = createBoard({ id: 'r', name: 'Top rail', posture: 'on-edge', position: [0, 12 - width, 0], length: 12, width, thickness: 0.75 });
  return { ...b, angleCuts: ([-1, 1] as const).map((s, i) =>
    ({ id: `m${i}`, ...miterCut({ end: endFacing(b, 0, s), across: 'width', longSide: endFacing(b, 1, 1), ratio }, b) })) };
}

// The rail's slot: 1 long, 1/8 kerf centred across the 3/4 thickness, 3/8 deep, 1/2 from its face's corner.
const SLOT = { stationFrom: 'min', station: 0.5, long: 1, insetFrom: 'min', inset: 0.3125, short: 0.125, depth: 0.375 } as const;
const slot = (id: string, end: 'min' | 'max', over: Partial<MiterSlot> = {}): MiterSlot => ({ id, end, ...SLOT, ...over });

/**
 * The splined frame. Read off the face frames (printed once while writing this): at the LEFT corner the stile's face corner
 * `o` sits at the rail's (U, V) corner and both its axes run the other way, so its station is U − 0.5 − 1 and its inset
 * V − 0.3125 − 0.125 = 0.3125; at the RIGHT corner the two `o`s coincide, u runs the same way, v the other way.
 */
function frame(over: { rail?: Partial<MiterSlot>; railRatio?: number; railWidth?: number; left?: Partial<MiterSlot> } = {}): Board[] {
  const left = stileOf('L', 'Left', 0, -1);
  const right = stileOf('R', 'Right', 10.5, 1);
  const rail = railOf(over.railRatio, over.railWidth);
  const U = slotFace(left, 'max')!.U;
  return [
    { ...left, miterSlots: [slot('s', 'max', { station: U - 1.5, ...over.left })] },
    { ...right, miterSlots: [slot('s', 'max')] },
    { ...rail, miterSlots: [slot('a', 'min', over.rail), slot('b', 'max')] },
  ];
}
const docOf = (boards: Board[]): SloydDocument => ({ ...createDocument('Frame'), boards });
const jointsOf = (boards: Board[]) => splineJoints(flatDocument(docOf(boards)));

describe('splineJoints: the spline joint holds a mitered part (spec §6)', () => {
  it('the splined frame: every slot fault-free, two joints of one pair each, and the top rail checks clean', () => {
    const boards = frame();
    for (const b of boards) for (const s of b.miterSlots!) expect(miterSlotFaults(b, s)).toEqual([]);
    expect(jointsOf(boards)).toEqual([{ a: 0, b: 2, pairs: [{ sa: 's', sb: 'a' }] }, { a: 1, b: 2, pairs: [{ sa: 's', sb: 'b' }] }]);
    expect(reports(docOf(boards))).toEqual([]);
    // The unsplined twin still reports (taperChecks.test.ts' ruling), so the slots are what holds it.
    expect(reports(docOf(boards.map(({ miterSlots: _s, ...b }) => b)))).toContain('unsupported:Top rail');
  });

  it('only the left corner splined: the rail is still held (one joint is enough, C3)', () => {
    const [l, r, rail] = frame();
    const { miterSlots: _s, ...right } = r!;
    const boards = [l!, right, { ...rail!, miterSlots: [rail!.miterSlots![0]!] }];
    expect(jointsOf(boards)).toEqual([{ a: 0, b: 2, pairs: [{ sa: 's', sb: 'a' }] }]);
    expect(reports(docOf(boards))).toEqual([]);
  });

  describe('each condition, mutated, takes the left joint away', () => {
    const leftJoint = (boards: Board[]) => jointsOf(boards).filter((j) => j.a === 0);

    it('1: a faulted slot (the rail\'s slot too deep) joins nothing, and is listed', () => {
      const boards = frame({ rail: { depth: 1.25 } });
      expect(miterSlotFaults(boards[2]!, boards[2]!.miterSlots![0]!)).not.toEqual([]);
      expect(leftJoint(boards)).toEqual([]);
      expect(leftJoint(frame({ rail: { depth: 0.5 } }))).toHaveLength(1);   // a deeper, still clean slot joins
    });

    it('2: kept normals not opposite (the rail\'s miter at 40°)', () => {
      const boards = frame({ railRatio: Math.tan((40 * Math.PI) / 180) });
      expect(miterSlotFaults(boards[2]!, boards[2]!.miterSlots![0]!)).toEqual([]);
      expect(leftJoint(boards)).toEqual([]);
    });

    it('2: the same face twice, normals the SAME way (two copies of the rail on one spot), mouths coinciding', () => {
      const rail = { ...railOf(), miterSlots: [slot('a', 'min')] };
      expect(jointsOf([rail, { ...rail, id: 'r2', name: 'Copy' }])).toEqual([]);
    });

    // The plane clause is implied by condition 3 (the mouth corners lie on the faces), so this mutation is caught by either.
    it('2: the planes apart by 2·TOUCH (the stile moved off along the face\'s normal)', () => {
      const [l, r, rail] = frame();
      const d = (2 * TOUCH) / Math.SQRT2;
      // The left face's kept normal is (−1, −1, 0)/√2 into the stile: move the stile that way, away from the rail.
      expect(leftJoint([{ ...l!, position: [-d, -d, 0] }, r!, rail!])).toEqual([]);
      const e = (0.5 * TOUCH) / Math.SQRT2;
      expect(leftJoint([{ ...l!, position: [-e, -e, 0] }, r!, rail!])).toHaveLength(1);   // within TOUCH: still joined
    });

    it('3: one mouth shifted 2·TOUCH along u', () => {
      expect(leftJoint(frame({ rail: { station: 0.5 + 2 * TOUCH } }))).toEqual([]);
      expect(leftJoint(frame({ rail: { station: 0.5 + 0.5 * TOUCH } }))).toHaveLength(1);
    });

    it('3: `short` differing by 2·TOUCH', () => {
      expect(leftJoint(frame({ rail: { short: 0.125 + 2 * TOUCH } }))).toEqual([]);
      expect(leftJoint(frame({ rail: { short: 0.125 + 0.5 * TOUCH } }))).toHaveLength(1);
    });

    it('3: a thin kerf (0.04, under 2·TOUCH) on the stile against the rail\'s 1/8: both its corners match one rail edge, no joint', () => {
      // The rail's mouth spans stile-inset [0.3125, 0.4375]; the stile's [0.2925, 0.3325] sits 0.02 either side of its 0.3125
      // edge, so every stile corner is within TOUCH of a rail corner (the forward cover passes) but not the reverse.
      const boards = frame({ left: { inset: 0.2925, short: 0.04 } });
      expect(miterSlotFaults(boards[0]!, boards[0]!.miterSlots![0]!)).toEqual([]);
      expect(0.04).toBeLessThanOrEqual(2 * TOUCH);
      expect(leftJoint(boards)).toEqual([]);
    });

    it('3: `long` differing by 2·TOUCH on the other part (the stile)', () => {
      expect(leftJoint(frame({ left: { long: 1 + 2 * TOUCH } }))).toEqual([]);
    });
  });

  it('a mirrored instance of the whole frame is still joined, and checks clean', () => {
    const d: Definition = { id: 'd', boards: frame(), instances: [], hardware: [] };
    for (const mirrored of [false, true]) {
      const doc = migrateDocument({ ...createDocument('Mirror'), definitions: [d],
        instances: [{ id: 'i', name: 'Frame', definition: 'd', position: [3, 0, 2], rotation: 0, ...(mirrored ? { mirrored: true } : {}) }] });
      const flat = flatDocument(doc);
      expect(splineJoints(flat).map((j) => j.pairs.length)).toEqual([1, 1]);
      expect(reports(doc)).toEqual([]);
    }
  });

  it('a corner across two assemblies is still joined', () => {
    const [l, r, rail] = frame();
    const d1: Definition = { id: 'd1', boards: [l!], instances: [], hardware: [] };
    const d2: Definition = { id: 'd2', boards: [r!, rail!], instances: [], hardware: [] };
    const doc = migrateDocument({ ...createDocument('Two'), definitions: [d1, d2], instances: [
      { id: 'i1', name: 'Left side', definition: 'd1', position: [0, 0, 0], rotation: 0 },
      { id: 'i2', name: 'The rest', definition: 'd2', position: [0, 0, 0], rotation: 0 },
    ] });
    const flat = flatDocument(doc);
    const names = splineJoints(flat).map((j) => [flat.boards[j.a]!.name, flat.boards[j.b]!.name]);
    expect(names).toHaveLength(2);
    expect(names.some(([a, b]) => a!.includes('Left') && b!.includes('Top rail'))).toBe(true);
    expect(reports(doc)).toEqual([]);
  });

  it('each slot is used once: the rail first, two identical stiles both matching its slot, the first wins', () => {
    const [l, , rail] = frame();
    const one = { ...rail!, miterSlots: [rail!.miterSlots![0]!] };
    expect(jointsOf([one, l!, { ...l!, id: 'L2', name: 'Left copy' }])).toEqual([{ a: 0, b: 1, pairs: [{ sa: 'a', sb: 's' }] }]);
  });

  it('each slot is used once, the LATER part\'s too: two identical stiles first, then the rail; only the first stile joins', () => {
    const [l, , rail] = frame();
    const one = { ...rail!, miterSlots: [rail!.miterSlots![0]!] };
    expect(jointsOf([l!, { ...l!, id: 'L2', name: 'Left copy' }, one])).toEqual([{ a: 0, b: 2, pairs: [{ sa: 's', sb: 'a' }] }]);
  });

  it('two slot pairs on one corner make one joint of two pairs, in a\'s stored order', () => {
    const U = slotFace(stileOf('L', 'Left', 0, -1), 'max')!.U;
    const [l, , rail] = frame();
    // Rail slots at stations 1/2 and 1 1/4, each 3/8 long; the stile's mirror them along u (U − station − long).
    const boards = [
      { ...l!, miterSlots: [slot('p', 'max', { station: U - 1.625, long: 0.375 }), slot('q', 'max', { station: U - 0.875, long: 0.375 })] },
      { ...rail!, miterSlots: [slot('x', 'min', { station: 0.5, long: 0.375 }), slot('y', 'min', { station: 1.25, long: 0.375 })] },
    ];
    expect(jointsOf(boards)).toEqual([{ a: 0, b: 1, pairs: [{ sa: 'p', sb: 'y' }, { sa: 'q', sb: 'x' }] }]);
  });

  it('splineOf: long × (sa.depth + sb.depth) × short, exact, in part a\'s material (C4)', () => {
    const [l, r, rail] = frame({ left: { depth: 0.3125 } });
    const boards = [{ ...l!, material: 'walnut' }, r!, rail!];
    const flat = flatDocument(docOf(boards));
    const [j] = splineJoints(flat);
    expect(splineOf(flat, j!, 0)).toEqual({ long: 1, width: 0.3125 + 0.375, short: 0.125, material: 'walnut', through: false });
  });

  it('Review Focus 1: resizing the rail\'s width faults its slots (KEPT, listed as slot-fault), and the rail is unsupported again', () => {
    const boards = frame({ railWidth: 1 });
    const rail = boards[2]!;
    const faults = rail.miterSlots!.map((s) => miterSlotFaults(rail, s));
    expect(faults.every((f) => f.length > 0)).toBe(true);
    expect(jointsOf(boards)).toEqual([]);
    const out = checkDesign(flatDocument(docOf(boards)), lim);
    expect(out.some((v) => v.kind === 'overlap')).toBe(false);   // so `unsupported` is not withheld (one fault, one report)
    expect(out.map((v) => `${v.kind}:${v.parts.join(',')}`)).toContain('unsupported:Top rail');
    const listed = out.filter((v) => v.kind === 'slot-fault');
    expect(listed.map((v) => v.message)).toEqual(rail.miterSlots!.flatMap((s, k) => faults[k]!.map((f) => slotFaultNote('Top rail', rail, s, f))));
    expect(listed.every((v) => v.parts.length === 1 && v.parts[0] === 'Top rail')).toBe(true);
  });

  it('the slot-fault words', () => {
    expect(slotFaultNote('Top rail', {}, { id: 'x', end: 'min' }, 'off-face')).toBe('Top rail\'s spline slot in the miter at the length min end runs off its miter face.');
    expect(slotFaultNote('Top rail', {}, { id: 'x', end: 'max' }, 'breaks-out')).toBe('Top rail\'s spline slot in the miter at the length max end breaks out of the part.');
  });

  it('a slot-free document: no joint, partners as before (an empty scan)', () => {
    expect(jointsOf(frame().map(({ miterSlots: _s, ...b }) => b))).toEqual([]);
  });
});
