import { describe, expect, it } from 'vitest';
import { checkDesign } from './designCheck';
import { createBoard, createDocument, migrateDocument } from './document';
import type { Board, Definition, MiterKey, SloydDocument } from './document';
import { miterCut } from './angleCuts';
import { endFacing } from './geometry';
import { keyEdge } from './miterKeys';
import { miterKeyFaults } from './miterKeyFaults';
import { TOUCH } from './checkTolerances';
import { toWorld } from './snapPoints';
import { flatDocument } from './tree';
import { keyJoints, keyOf } from './keyedMiters';
import { keyFaultNote } from './keyText';
import { boxParts, BOX } from './splineFixtures';
import { problemKey } from '../generate/run';

// Keyed miters spec §6: the key joint, the ONE recogniser (invs 38, 39 (d), the fifth kind). The fixture is taperChecks.test.ts'
// upright mitered frame (12 x 12 outside, 1.5 wide, 3/4 thick, X-Y plane), with HAND-PLACED canonical kerfs (the planner is
// Task 7). Every frame corner's edge runs along world Z (the parts' thickness); a kerf centred on the 3/4 (at 5/16, kerf 1/8)
// reads the same from either side, so the stile's and the rail's stored kerfs are equal.

const lim = { width: null, depth: null, height: null, maxParts: 20 };
const reports = (doc: SloydDocument) => checkDesign(flatDocument(doc), lim).map((v) => `${v.kind}:${v.parts.join(',')}`);

function stileOf(id: string, name: string, x: number, outer: -1 | 1): Board {
  const b = createBoard({ id, name, posture: 'upright', position: [x, 0, 0], length: 12, width: 1.5, thickness: 0.75 });
  return { ...b, angleCuts: [{ id: 'm', ...miterCut({ end: endFacing(b, 1, 1), across: 'width', longSide: endFacing(b, 0, outer), ratio: 1 }, b) }] };
}
function railOf(o: { ratio?: number; thickness?: number } = {}): Board {
  const b = createBoard({ id: 'r', name: 'Top rail', posture: 'on-edge', position: [0, 10.5, 0], length: 12, width: 1.5, thickness: o.thickness ?? 0.75 });
  return { ...b, angleCuts: ([-1, 1] as const).map((s, i) =>
    ({ id: `m${i}`, ...miterCut({ end: endFacing(b, 0, s), across: 'width', longSide: endFacing(b, 1, 1), ratio: o.ratio ?? 1 }, b) })) };
}

const KEY = { line: 'thickness', from: 'min', at: 0.3125, kerf: 0.125, depth: 0.5 } as const;
const key = (id: string, end: 'min' | 'max', over: Partial<MiterKey> = {}): MiterKey => ({ id, end, ...KEY, ...over });

/** The keyed frame: one kerf per corner on both parts. */
function frame(over: { rail?: Partial<MiterKey>; left?: Partial<MiterKey>; railRatio?: number; railThickness?: number } = {}): Board[] {
  const rail = railOf({ ratio: over.railRatio, thickness: over.railThickness });
  return [
    { ...stileOf('L', 'Left', 0, -1), miterKeys: [key('k', 'max', over.left)] },
    { ...stileOf('R', 'Right', 10.5, 1), miterKeys: [key('k', 'max')] },
    { ...rail, miterKeys: [key('a', 'min', over.rail), key('b', 'max')] },
  ];
}
const docOf = (boards: Board[]): SloydDocument => ({ ...createDocument('Frame'), boards });
const jointsOf = (boards: Board[]) => keyJoints(flatDocument(docOf(boards)));
const unkeyed = (boards: Board[]) => boards.map(({ miterKeys: _k, ...b }) => b);

describe('keyJoints: the key joint holds a mitered part (spec §6)', () => {
  it('the keyed frame: every kerf fault-free, two joints of one pair each, and the top rail checks clean', () => {
    const boards = frame();
    for (const b of boards) for (const k of b.miterKeys!) expect(miterKeyFaults(b, k)).toEqual([]);
    expect(jointsOf(boards)).toEqual([{ a: 0, b: 2, pairs: [{ ka: 'k', kb: 'a' }] }, { a: 1, b: 2, pairs: [{ ka: 'k', kb: 'b' }] }]);
    expect(reports(docOf(boards))).toEqual([]);
    // The unkeyed twin still reports (taperChecks.test.ts' ruling), so the kerfs are what holds it.
    expect(reports(docOf(unkeyed(boards)))).toEqual(['unsupported:Top rail']);
  });

  it('only the left corner keyed: the rail is still held (one key is a joint, C3)', () => {
    const [l, r, rail] = frame();
    const { miterKeys: _k, ...right } = r!;
    const boards = [l!, right, { ...rail!, miterKeys: [rail!.miterKeys![0]!] }];
    expect(jointsOf(boards)).toEqual([{ a: 0, b: 2, pairs: [{ ka: 'k', kb: 'a' }] }]);
    expect(reports(docOf(boards))).toEqual([]);
  });

  describe('each condition, mutated, takes the left joint away', () => {
    const leftJoint = (boards: Board[]) => jointsOf(boards).filter((j) => j.a === 0);

    it('1: a faulted kerf (the rail\'s kerf deeper than its face run) joins nothing', () => {
      const boards = frame({ rail: { depth: 2.2 } });
      expect(miterKeyFaults(boards[2]!, boards[2]!.miterKeys![0]!)).toContain('off-face');
      expect(leftJoint(boards)).toEqual([]);
      // The same kerf on the stile too (so condition 3 alone would pass): still nothing.
      const both = frame({ rail: { depth: 2.2 }, left: { depth: 2.2 } });
      expect(miterKeyFaults(both[0]!, both[0]!.miterKeys![0]!)).toContain('off-face');
      expect(leftJoint(both)).toEqual([]);
    });

    it('2: kept normals not opposite (the rail mitered at 40°)', () => {
      const boards = frame({ railRatio: Math.tan((40 * Math.PI) / 180) });
      expect(miterKeyFaults(boards[2]!, boards[2]!.miterKeys![0]!)).toEqual([]);
      expect(leftJoint(boards)).toEqual([]);
    });

    it('2: the same face twice, normals the SAME way (two copies of the rail on one spot), vertices coinciding', () => {
      const rail = { ...railOf(), miterKeys: [key('a', 'min')] };
      expect(jointsOf([rail, { ...rail, id: 'r2', name: 'Copy' }])).toEqual([]);
    });

    // The plane clause is implied by condition 3 (the miter-face vertices lie on the faces), so either catches this mutation.
    it('2: the planes apart by 2·TOUCH (the stile moved off along the face\'s normal)', () => {
      const [l, r, rail] = frame();
      const d = (2 * TOUCH) / Math.SQRT2;
      expect(leftJoint([{ ...l!, position: [-d, -d, 0] }, r!, rail!])).toEqual([]);
      const e = (0.5 * TOUCH) / Math.SQRT2;
      expect(leftJoint([{ ...l!, position: [-e, -e, 0] }, r!, rail!])).toHaveLength(1);   // within TOUCH: still joined
    });

    it('3: one kerf\'s `at` off by 2·TOUCH', () => {
      expect(leftJoint(frame({ rail: { at: 0.3125 + 2 * TOUCH } }))).toEqual([]);
      expect(leftJoint(frame({ rail: { at: 0.3125 + 0.5 * TOUCH } }))).toHaveLength(1);
    });

    it('3: `depth` off by 2·TOUCH', () => {
      expect(leftJoint(frame({ rail: { depth: 0.5 + 2 * TOUCH } }))).toEqual([]);
      expect(leftJoint(frame({ rail: { depth: 0.5 + 0.5 * TOUCH } }))).toHaveLength(1);
    });

    it('3: `kerf` off by 2·TOUCH on the other part (the stile)', () => {
      expect(leftJoint(frame({ left: { kerf: 0.125 + 2 * TOUCH } }))).toEqual([]);
    });

    it('3, BOTH covers: a thin kerf (0.04, under 2·TOUCH) at the other kerf\'s face, on either part: no joint', () => {
      // The rail's run spans [0.3125, 0.4375]; the stile's [0.2925, 0.3325] sits 0.02 either side of 0.3125, so every stile
      // vertex is within TOUCH of a rail vertex (the forward cover passes) but not the reverse.
      const boards = frame({ left: { at: 0.2925, kerf: 0.04 } });
      expect(miterKeyFaults(boards[0]!, boards[0]!.miterKeys![0]!)).toEqual([]);
      expect(0.04).toBeLessThanOrEqual(2 * TOUCH);
      expect(leftJoint(boards)).toEqual([]);
      // The same thin kerf on the RAIL (part b; its thickness runs down world Z, so its run is [0.4175, 0.4575], 0.02 either
      // side of the stile's far face 0.4375): now the forward cover is the one that fails.
      const other = frame({ rail: { at: 0.2925, kerf: 0.04 } });
      expect(miterKeyFaults(other[2]!, other[2]!.miterKeys![0]!)).toEqual([]);
      expect(leftJoint(other)).toEqual([]);
    });
  });

  it('Review Focus 1: the mitered box keyed level at two heights per corner reads every wall held', () => {
    // The side walls lifted 1/2 off the floor, so only the keys hold them (a sloped face is never a contact). Every corner's
    // edge runs along the parts' width, world Y: the kerfs are level. The fronts' kerfs at 1 and 2 1/2 from the floor; the
    // sides' measured from their own width min, 1/2 higher.
    const lift = 0.5;
    const raw = boxParts(0.75).map((b) => (b.id === 'l' || b.id === 'r' ? { ...b, position: [b.position[0], lift, b.position[2]] as Board['position'] } : b));
    const keyed = raw.map((b) => {
      const off = b.id === 'l' || b.id === 'r' ? lift : 0;
      return { ...b, miterKeys: (['min', 'max'] as const).flatMap((end) => [1, 2.5].map((h, i): MiterKey =>
        ({ id: `${end}${i}`, end, line: 'width', from: 'min', at: h - off, kerf: 0.125, depth: 0.5 }))) };
    });
    for (const b of keyed) {
      expect(BOX).toContain(b.id);
      for (const k of b.miterKeys) {
        expect(miterKeyFaults(b, k)).toEqual([]);
        const g = keyEdge(b, k.end)!;
        const p = toWorld(b, { length: g.p0[0], width: g.p0[1], thickness: g.p0[2] });
        const q = toWorld(b, { length: g.p0[0] + g.l[0], width: g.p0[1] + g.l[1], thickness: g.p0[2] + g.l[2] });
        expect([Math.abs(q[0] - p[0]), Math.abs(q[1] - p[1]), Math.abs(q[2] - p[2])]).toEqual([0, 1, 0]);   // level kerfs
      }
    }
    expect(jointsOf(keyed).map((j) => j.pairs.length)).toEqual([2, 2, 2, 2]);
    expect(reports(docOf(keyed))).toEqual([]);
    expect(reports(docOf(raw))).toEqual(expect.arrayContaining(['unsupported:Side left', 'unsupported:Side right']));
  });

  it('Review Focus 2: a mirrored instance of the keyed frame is still joined, and checks clean', () => {
    const d: Definition = { id: 'd', boards: frame(), instances: [], hardware: [] };
    for (const mirrored of [false, true]) {
      const doc = migrateDocument({ ...createDocument('Mirror'), definitions: [d],
        instances: [{ id: 'i', name: 'Frame', definition: 'd', position: [3, 0, 2], rotation: 0, ...(mirrored ? { mirrored: true } : {}) }] });
      expect(keyJoints(flatDocument(doc)).map((j) => j.pairs.length)).toEqual([1, 1]);
      expect(reports(doc)).toEqual([]);
    }
  });

  it('Review Focus 2: an off-centre kerf in a mirrored instance is joined (the stored `from` lowered, not world-hand)', () => {
    // At 1/8 from the stile's thickness min (world z 0) the rail's kerf is 1/2 from its own min (the rail's thickness runs down
    // world Z), so the corner is chiral along Z, and the instance mirrors along X.
    const boards = frame({ left: { at: 0.125 }, rail: { at: 0.5 } });
    expect(jointsOf(boards).filter((j) => j.a === 0)).toHaveLength(1);
    const d: Definition = { id: 'd', boards, instances: [], hardware: [] };
    const doc = migrateDocument({ ...createDocument('Mirror'), definitions: [d],
      instances: [{ id: 'i', name: 'Frame', definition: 'd', position: [3, 0, 2], rotation: 90, mirrored: true }] });
    expect(keyJoints(flatDocument(doc)).map((j) => j.pairs.length)).toEqual([1, 1]);
  });

  it('a corner across two assemblies is joined', () => {
    const [l, r, rail] = frame();
    const d1: Definition = { id: 'd1', boards: [l!], instances: [], hardware: [] };
    const d2: Definition = { id: 'd2', boards: [r!, rail!], instances: [], hardware: [] };
    const doc = migrateDocument({ ...createDocument('Two'), definitions: [d1, d2], instances: [
      { id: 'i1', name: 'Left side', definition: 'd1', position: [0, 0, 0], rotation: 0 },
      { id: 'i2', name: 'The rest', definition: 'd2', position: [0, 0, 0], rotation: 0 },
    ] });
    const flat = flatDocument(doc);
    const names = keyJoints(flat).map((j) => [flat.boards[j.a]!.name, flat.boards[j.b]!.name]);
    expect(names).toHaveLength(2);
    expect(names.some(([a, b]) => a!.includes('Left') && b!.includes('Top rail'))).toBe(true);
    expect(reports(doc)).toEqual([]);
  });

  it('C9: a frame-type end keys to a case-type end (a flat top rail, its miter across its 1 1/2 thickness)', () => {
    const b = createBoard({ id: 'r', name: 'Top rail', posture: 'flat', position: [0, 10.5, 0], length: 12, width: 0.75, thickness: 1.5 });
    const rail: Board = { ...b, angleCuts: ([-1, 1] as const).map((s, i) =>
      ({ id: `m${i}`, ...miterCut({ end: endFacing(b, 0, s), across: 'thickness', longSide: endFacing(b, 1, 1), ratio: 1 }, b) })) };
    expect(keyEdge(rail, 'min')!.line).toBe('width');   // a case miter: its edge runs along the width
    const [l, r] = frame();
    const caseKey = (id: string, end: 'min' | 'max'): MiterKey => ({ ...key(id, end), line: 'width' });
    const boards = [l!, r!, { ...rail, miterKeys: [caseKey('a', 'min'), caseKey('b', 'max')] }];
    for (const k of boards[2]!.miterKeys!) expect(miterKeyFaults(boards[2]!, k)).toEqual([]);
    expect(jointsOf(boards)).toEqual([{ a: 0, b: 2, pairs: [{ ka: 'k', kb: 'a' }] }, { a: 1, b: 2, pairs: [{ ka: 'k', kb: 'b' }] }]);
    expect(reports(docOf(boards))).toEqual([]);
  });

  it('each kerf is used once: two identical stiles both matching the rail\'s kerf, the first wins', () => {
    const [l, , rail] = frame();
    const one = { ...rail!, miterKeys: [rail!.miterKeys![0]!] };
    expect(jointsOf([one, l!, { ...l!, id: 'L2', name: 'Left copy' }])).toEqual([{ a: 0, b: 1, pairs: [{ ka: 'a', kb: 'k' }] }]);
    expect(jointsOf([l!, { ...l!, id: 'L2', name: 'Left copy' }, one])).toEqual([{ a: 0, b: 2, pairs: [{ ka: 'k', kb: 'a' }] }]);
  });

  it('two kerfs on one corner make one joint of two pairs, in a\'s stored order', () => {
    const [l, , rail] = frame();
    // The stile's kerfs at 1/16 and 9/16 from world z 0; the rail's thickness runs down world Z, so its matches are the other
    // way round (at = 3/4 − at − kerf).
    const boards = [
      { ...l!, miterKeys: [key('p', 'max', { at: 0.0625 }), key('q', 'max', { at: 0.5625 })] },
      { ...rail!, miterKeys: [key('x', 'min', { at: 0.0625 }), key('y', 'min', { at: 0.5625 })] },
    ];
    expect(jointsOf(boards)).toEqual([{ a: 0, b: 1, pairs: [{ ka: 'p', kb: 'y' }, { ka: 'q', kb: 'x' }] }]);
  });

  it('Review Focus 4: a thickness resize faults the rail\'s kerfs (KEPT, listed as key-fault), and the rail reads unsupported', () => {
    // 3/8 thick: each kerf's run [5/16, 7/16] passes the edge's end.
    const boards = frame({ railThickness: 0.375 });
    const rail = boards[2]!;
    const faults = rail.miterKeys!.map((k) => miterKeyFaults(rail, k));
    expect(faults.every((f) => f.includes('off-face'))).toBe(true);
    expect(jointsOf(boards)).toEqual([]);
    const out = checkDesign(flatDocument(docOf(boards)), lim);
    expect(out.some((v) => v.kind === 'overlap')).toBe(false);
    expect(out.map((v) => `${v.kind}:${v.parts.join(',')}`)).toContain('unsupported:Top rail');
    const listed = out.filter((v) => v.kind === 'key-fault');
    expect(listed.map((v) => v.message)).toEqual(rail.miterKeys!.flatMap((k, i) => faults[i]!.map((f) => keyFaultNote('Top rail', rail, k, f))));
    expect(listed.every((v) => v.parts.length === 1 && v.parts[0] === 'Top rail')).toBe(true);
    // The key-fault entries come last (after every other check), as slot-fault's.
    expect(out.slice(-listed.length).every((v) => v.kind === 'key-fault')).toBe(true);
  });

  it('a key-free document: no joint, and its checks are exactly the unkeyed frame\'s', () => {
    expect(jointsOf(unkeyed(frame()))).toEqual([]);
    expect(checkDesign(flatDocument(docOf(unkeyed(frame()))), lim).map((v) => v.kind)).toEqual(['unsupported']);
  });
});

describe('keyOf: the derived key (spec §6, C6)', () => {
  const keyIn = (boards: Board[], units?: SloydDocument['units']) => {
    const flat = flatDocument({ ...docOf(boards), ...(units ? { units } : {}) });
    const [j] = keyJoints(flat);
    return keyOf(flat, j!, 0);
  };

  it('at 45°, depth 1/2, kerf 1/8: base 1, height 1/2, kerf 1/8, in part a\'s material', () => {
    const [l, r, rail] = frame();
    expect(keyIn([{ ...l!, material: 'walnut' }, r!, rail!])).toEqual({ base: 1, height: 0.5, kerf: 0.125, material: 'walnut' });
  });

  it('a stored `material` wins over the part\'s', () => {
    const [l, r, rail] = frame({ left: { material: 'maple' }, rail: { material: 'maple' } });
    expect(keyIn([{ ...l!, material: 'walnut' }, r!, rail!]).material).toBe('maple');
  });

  it('a 0.53 depth rounds the base (1.06) and the height UP to 1/16: 1 1/16 × 9/16', () => {
    const [l, r, rail] = frame({ left: { depth: 0.53 }, rail: { depth: 0.53 } });
    expect(keyIn([l!, r!, rail!])).toEqual({ base: 1.0625, height: 0.5625, kerf: 0.125, material: l!.material });
  });

  it('metric: rounded UP to whole mm', () => {
    const [l, r, rail] = frame({ left: { depth: 0.53 }, rail: { depth: 0.53 } });
    const k = keyIn([l!, r!, rail!], { ...createDocument('M').units, display: 'metric-mm' });
    expect(k.base * 25.4).toBeCloseTo(27, 9);     // 1.06" = 26.92 mm
    expect(k.height * 25.4).toBeCloseTo(14, 9);   // 0.53" = 13.46 mm
  });
});

describe('problemKey: a key fault is keyed by its message (fu 779\'s reason, beside slot-fault)', () => {
  it('two different key faults on one part are two problems', () => {
    const v = (message: string) => ({ kind: 'key-fault' as const, message, parts: ['Top rail'] });
    expect(problemKey(v('a'))).not.toBe(problemKey(v('b')));
  });
});
