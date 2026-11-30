import { describe, expect, it } from 'vitest';
import { checkDesign, type DesignLimits } from './designCheck';
import { createBoard, createDocument, flatDocument, migrateDocument } from './document';
import type { FlatDocument } from './document';
import type { Board, HoleRow } from './types';
import { miterCut } from './angleCuts';
import { holeInstances } from './holes';
import { cutEntry, holeFaults } from './holeFaults';
import { boreEnds } from './legSockets';
import { camRowIds } from './camBolt';
import { TOUCH } from './checkTolerances';
import { dowelJoints, isDowelPair } from './dowelJoints';
import { BOLT, CAM, camPart } from './camBoltFixtures';

const NO_LIMITS: DesignLimits = { width: null, depth: null, height: null, maxParts: 100 };
const D = 3 / 8;
const flatOf = (...boards: Board[]): FlatDocument => flatDocument(migrateDocument({ ...createDocument('Dowels'), boards }));
const checks = (doc: FlatDocument) => checkDesign(doc, NO_LIMITS).map((v) => `${v.kind}:${v.parts.join(',')}`);

// ---- Posts and a rail ------------------------------------------------------------------------------------------------

/** An upright 1.5 x 1.5 x 30 post at x0 (X = width, Y = length, Z = thickness at turn 0), standing on the floor. */
const post = (name: string, x0: number, holes: HoleRow[] = [], y0 = 0): Board =>
  ({ ...createBoard({ name, posture: 'upright', length: 30, width: 1.5, thickness: 1.5, position: [x0, y0, 0] }), holes });
/** A single blind bore into a post's X face (`from` 'min' the −X face) at height 8.375 and depth station z. */
const postBore = (id: string, from: 'min' | 'max', z: number, over: Partial<HoleRow> = {}): HoleRow =>
  ({ id, face: 'width', from, diameter: D, depth: 0.75, along: 'length', alongFrom: 'min', station: 8.375, count: 1, pitch: 0, acrossFrom: 'min', inset: z, ...over });
/** A single blind bore into a rail's end (`from` its end), square, on the thickness centre, at width station z. */
const railBore = (id: string, from: 'min' | 'max', z: number, over: Partial<HoleRow> = {}): HoleRow =>
  ({ id, face: 'length', from, diameter: D, depth: 1, along: 'width', alongFrom: 'min', station: z, count: 1, pitch: 0, acrossFrom: 'min', inset: 0.375, ...over });

/**
 * A flat rail (X = length 10, Y = thickness 0.75, Z = width 1.5) at height 8 between Post A (x −1.5..0) and Post B
 * (x 10..11.5), its stock ends ON the post faces. Each end carries a shallow end miter (long point on the top, 0.05" deep
 * at the bottom, 0.025" at the bore's centre): its end face is sloped, so it is never a contact (inv 38) and the rail
 * is unsupported by contact alone, while each bore ENTERS through the cut face (`cutEntry`) with its mouth 0.025" off the
 * post face, inside TOUCH (1/32").
 */
const MITER = 0.05 / 0.75;
const railOf = (holes: HoleRow[], x0 = 0, length = 10): Board => {
  const r0 = createBoard({ name: 'Rail', posture: 'flat', length, width: 1.5, thickness: 0.75, position: [x0, 8, 0] });
  return { ...r0, holes, angleCuts: [
    { id: 'm0', ...miterCut({ end: 'min', across: 'thickness', longSide: 'max', ratio: MITER }, r0) },
    { id: 'm1', ...miterCut({ end: 'max', across: 'thickness', longSide: 'max', ratio: MITER }, r0) },
  ] };
};
const RAIL_ROWS = [railBore('r1', 'min', 0.375), railBore('r2', 'min', 1.125), railBore('r3', 'max', 0.375), railBore('r4', 'max', 1.125)];
const postA = (over: Partial<HoleRow> = {}) => post('Post A', -1.5, [postBore('a1', 'max', 0.375, over), postBore('a2', 'max', 1.125, over)]);
const postB = (over: Partial<HoleRow> = {}, x0 = 10) => post('Post B', x0, [postBore('b1', 'min', 0.375, over), postBore('b2', 'min', 1.125, over)]);

describe('a rail dowelled between two posts (aprons §5.1)', () => {
  it('two coaxial blind 3/8" pairs at each end: two joints, and the rail is held', () => {
    const doc = flatOf(postA(), postB(), railOf(RAIL_ROWS));
    const rail = doc.boards[2]!;
    // What it claims: each rail bore enters through its end cut, its mouth 0.025 off the post face; every row fault-free.
    for (const r of rail.holes) {
      const e = cutEntry(rail, holeInstances(rail, r)[0]!);
      expect(e?.run, r.id).toBeCloseTo(0.025, 12);
      expect(holeFaults(rail, r), r.id).toEqual([]);
    }
    expect(0.025).toBeLessThan(TOUCH);
    // Without the dowels the rail is unsupported (the sloped ends are no contact) — the case the joint must change.
    expect(checks(flatOf(post('Post A', -1.5), post('Post B', 10), railOf([])))).toEqual(['unsupported:Rail']);
    expect(dowelJoints(doc)).toEqual([
      { a: 0, b: 2, pairs: [{ rowA: 'a1', rowB: 'r1' }, { rowA: 'a2', rowB: 'r2' }] },
      { a: 1, b: 2, pairs: [{ rowA: 'b1', rowB: 'r3' }, { rowA: 'b2', rowB: 'r4' }] },
    ]);
    expect(isDowelPair(rail, rail.holes[0]!, doc.boards[0]!, doc.boards[0]!.holes[0]!)).toBe(true); // either way round
    expect(checks(doc)).toEqual([]);
  });

  it('one pair only per end: no joint, and the rail is still unsupported (a single dowel holds nothing)', () => {
    const doc = flatOf(post('Post A', -1.5, [postBore('a1', 'max', 0.375)]), post('Post B', 10, [postBore('b1', 'min', 0.375)]),
      railOf([railBore('r1', 'min', 0.375), railBore('r3', 'max', 0.375)]));
    expect(isDowelPair(doc.boards[0]!, doc.boards[0]!.holes[0]!, doc.boards[2]!, doc.boards[2]!.holes[0]!)).toBe(true);
    expect(dowelJoints(doc)).toEqual([]);
    expect(checks(doc)).toEqual(['unsupported:Rail']);
  });

  it('one dowelled end is enough to hold the rail toward the floor (clause (d): one grounded partner)', () => {
    const doc = flatOf(postA(), post('Post B', 10), railOf(RAIL_ROWS));
    expect(dowelJoints(doc).map((j) => [j.a, j.b])).toEqual([[0, 2]]);
    expect(checks(doc)).toEqual([]);
  });

  it('mouths more than TOUCH apart: no joint', () => {
    // Post B moved 1/16" out: its mouths 1/16 + 0.025 off the rail's cut-face mouths. (The brief's "1/32 apart" is EXACTLY
    // TOUCH, which is within it, so the gap here is strictly beyond; 1/16 also keeps the stock-face distance off TOUCH.)
    const out = 1 / 16;
    const doc = flatOf(postA(), postB({}, 10 + out), railOf(RAIL_ROWS));
    expect(boreEnds(doc.boards[1]!, doc.boards[1]!.holes[0]!)[0][0]).toBeCloseTo(10 + out, 12);
    expect(dowelJoints(doc).map((j) => [j.a, j.b])).toEqual([[0, 2]]); // A's end still joins; B's does not
    const both = flatOf(post('Post A', -1.5 - out, [postBore('a1', 'max', 0.375), postBore('a2', 'max', 1.125)]), postB({}, 10 + out), railOf(RAIL_ROWS));
    expect(dowelJoints(both)).toEqual([]);
    expect(checks(both)).toEqual(['unsupported:Rail']);
  });

  it('mouths more than TOUCH apart with the parts touching: no joint', () => {
    // A steeper end miter at B's end (0.1" at the bore's centre): the stock end is still on B's face, so the bounds touch,
    // but the entering mouths sit 0.1" off B's.
    const r = railOf(RAIL_ROWS);
    const steep: Board = { ...r, angleCuts: [r.angleCuts[0]!, { id: 'm1', ...miterCut({ end: 'max', across: 'thickness', longSide: 'max', ratio: 0.2 / 0.75 }, r) }] };
    const doc = flatOf(postA(), postB(), steep);
    const w = doc.boards[2]!;
    expect(cutEntry(w, holeInstances(w, w.holes[2]!)[0]!)?.run).toBeCloseTo(0.1, 12);
    expect(dowelJoints(doc).map((j) => [j.a, j.b])).toEqual([[0, 2]]);
  });

  it('different diameters: no joint', () => {
    const doc = flatOf(postA({ diameter: 0.5 }), postB({ diameter: 0.5 }), railOf(RAIL_ROWS));
    expect(dowelJoints(doc)).toEqual([]);
    expect(checks(doc)).toEqual(['unsupported:Rail']);
  });

  it('a through bore: no joint', () => {
    const doc = flatOf(postA({ depth: 'through' }), postB({ depth: 'through' }), railOf(RAIL_ROWS));
    expect(dowelJoints(doc)).toEqual([]);
    expect(checks(doc)).toEqual(['unsupported:Rail']);
  });

  it('a headed row: no joint', () => {
    const head: Partial<HoleRow> = { head: 'counterbore', headDiameter: 0.75, headDepth: 0.25 };
    const doc = flatOf(postA(head), postB(head), railOf(RAIL_ROWS));
    expect(doc.boards[0]!.holes[0]!.head).not.toBeUndefined();
    expect(dowelJoints(doc)).toEqual([]);
    expect(checks(doc)).toEqual(['unsupported:Rail']);
  });

  it('a rail whose posts float (neither reaches the floor): still unsupported', () => {
    const lift = (b: Board): Board => ({ ...b, position: [b.position[0], 1, b.position[2]] });
    const a = lift(postA());
    const b = lift(postB());
    const rail = { ...railOf(RAIL_ROWS.map((r) => ({ ...r }))), position: [0, 9, 0] as [number, number, number] };
    const doc = flatOf(a, b, rail);
    expect(dowelJoints(doc)).toHaveLength(2);
    expect(checks(doc)).toEqual(['unsupported:Post A', 'unsupported:Post B', 'unsupported:Rail']);
  });
});

// ---- Held WITHOUT me through a joint (code review R8b, N1-d; T7g amended) -------------------------------------------

describe('a joint holds only a part its partner holds WITHOUT it (inv 39 (d), N1-d)', () => {
  const hangs = (doc: FlatDocument) => checkDesign(doc, NO_LIMITS).filter((v) => v.kind === 'hangs');
  const who = (doc: FlatDocument) => hangs(doc).map((v) => v.parts[0]);
  const base = () => createBoard({ name: 'Base', posture: 'flat', length: 34, thickness: 1, width: 22, position: [-4, 0, -10] });
  // An upright 2 x 2 post standing on the base (X = width, Y = length, Z = thickness at turn 0).
  const column = () => createBoard({ name: 'Post', posture: 'upright', length: 30, width: 2, thickness: 2, position: [0, 1, 0] });
  // A flat panel (X = length, Y = thickness, Z = width): 20 x 6 x 3/4 off the post's +X face, its END on it (edge contact).
  const panel = (name: string, z0: number, holes: HoleRow[] = []): Board =>
    ({ ...createBoard({ name, posture: 'flat', length: 20, thickness: 6, width: 0.75, position: [2, 21, z0] }), holes });
  const faceBore = (id: string, from: 'min' | 'max', station: number): HoleRow =>
    ({ id, face: 'width', from, diameter: D, depth: 0.5, along: 'length', alongFrom: 'min', station, count: 1, pitch: 0, acrossFrom: 'min', inset: 3 });
  const mutual = (dowelled: boolean) => flatOf(base(), column(),
    panel('Panel A', 0, dowelled ? [faceBore('a1', 'max', 5), faceBore('a2', 'max', 15)] : []),
    panel('Panel B', 0.75, dowelled ? [faceBore('b1', 'min', 5), faceBore('b2', 'min', 15)] : []));

  it('two panels dowelled face to face, each only end-butted to the post, hold neither up', () => {
    const doc = mutual(true);
    expect(dowelJoints(doc).map((j) => [j.a, j.b])).toEqual([[2, 3]]); // what it claims: the joint is recognised
    expect(who(doc)).toEqual(['Panel A', 'Panel B']);
    expect(who(mutual(false))).toEqual(['Panel A', 'Panel B']); // undowelled: the lap alone (D6), the same
  });

  it('the sentence is the lap\'s: a joined partner that also laps is named once', () => {
    expect(hangs(mutual(true)).map((v) => v.message)).toEqual(hangs(mutual(false)).map((v) => v.message));
  });

  // A rail dowelled at one end into an upright post that hangs from a beam by its top end (an END contact: nothing holds
  // it). The rail's mitered ends touch nothing; `edge` adds a floor column against the rail's -Z EDGE (holds nothing either).
  const hungPost = (edge: boolean) => {
    const column1 = createBoard({ name: 'Column', posture: 'flat', length: 1.5, thickness: 31, width: 1.5, position: [-6, 0, 0] });
    const beam = createBoard({ name: 'Beam', posture: 'flat', length: 9, thickness: 1.5, width: 1.5, position: [-6, 31, 0] });
    const pa = { ...postA(), position: [-1.5, 1, 0] as [number, number, number] };
    const rail = { ...railOf(RAIL_ROWS.slice(0, 2)), position: [0, 9, 0] as [number, number, number] };
    const stop = createBoard({ name: 'Stop', posture: 'flat', length: 2, thickness: 12, width: 1.5, position: [4, 0, -1.5] });
    return flatOf(column1, beam, pa, rail, ...(edge ? [stop] : []));
  };
  it('fu 879 C1: a post–rail–post chain hung by the posts\' ends, joined only to each other, is ONE report (the loop pass adds none)', () => {
    const column = createBoard({ name: 'Column', posture: 'flat', length: 1.5, thickness: 31, width: 1.5, position: [-6, 0, 0] });
    const beam = createBoard({ name: 'Beam', posture: 'flat', length: 19.5, thickness: 1.5, width: 1.5, position: [-6, 31, 0] });
    const doc = flatOf(column, beam, { ...postA(), position: [-1.5, 1, 0] }, { ...railOf(RAIL_ROWS), position: [0, 9, 0] }, { ...postB(), position: [10, 1, 0] });
    expect(dowelJoints(doc).map((j) => [j.a, j.b])).toEqual([[2, 3], [3, 4]]);
    expect(who(doc)).toEqual(['Rail']);
  });
  it('a rail dowelled into a post that hangs anyway is not blamed: the post is the fault (one fault, one report)', () => {
    const doc = hungPost(false);
    expect(dowelJoints(doc).map((j) => [j.a, j.b])).toEqual([[2, 3]]);
    expect(who(doc)).toEqual(['Post A']);
  });
  it('a rail and a post each held only through the other, by an end joint: both named, the joint in the sentence', () => {
    const doc = hungPost(true);
    expect(dowelJoints(doc).map((j) => [j.a, j.b])).toEqual([[2, 3]]);
    expect(who(doc)).toEqual(['Post A', 'Rail']);
    expect(hangs(doc)[0]!.message).toContain(' Rail, joined to it, is not held without Post A. Rest');
    expect(hangs(doc)[1]!.message).toContain(' Post A, joined to it, is not held without Rail. Rest');
  });

  it('a block dowelled up into a cleat screwed under a table top is held (the cleat is held by the top without the block)', () => {
    const leg = (name: string, x: number, z: number) => createBoard({ name, posture: 'flat', length: 2, thickness: 29, width: 2, position: [x, 0, z] });
    const flat = (name: string, mn: [number, number, number], mx: [number, number, number], holes: HoleRow[] = []): Board =>
      ({ ...createBoard({ name, posture: 'flat', length: mx[0] - mn[0], thickness: mx[1] - mn[1], width: mx[2] - mn[2], position: mn }), holes });
    const bore = (id: string, from: 'min' | 'max', station: number): HoleRow =>
      ({ id, face: 'thickness', from, diameter: D, depth: 0.5, along: 'length', alongFrom: 'min', station, count: 1, pitch: 0, acrossFrom: 'min', inset: 1 });
    const doc = flatOf(leg('Leg 1', 0, 0), leg('Leg 2', 28, 0), leg('Leg 3', 0, 18), leg('Leg 4', 28, 18), flat('Top', [0, 29, 0], [30, 30, 20]),
      flat('Cleat', [10, 28.25, 5], [20, 29, 7], [bore('c1', 'min', 2), bore('c2', 'min', 8)]),
      flat('Block', [10, 25.25, 5], [20, 28.25, 7], [bore('k1', 'max', 2), bore('k2', 'max', 8)]));
    expect(dowelJoints(doc).map((j) => [j.a, j.b])).toEqual([[5, 6]]);
    expect(who(doc)).toEqual([]);
  });

  it('a partner off the floor that is held WITHOUT the part still holds it: a rail dowelled between two posts on a base', () => {
    const plinth = createBoard({ name: 'Plinth', posture: 'flat', length: 16, thickness: 1, width: 4, position: [-2.5, 0, -1] });
    const lift = (b: Board): Board => ({ ...b, position: [b.position[0], 1, b.position[2]] });
    const doc = flatOf(plinth, lift(postA()), lift(postB()), { ...railOf(RAIL_ROWS), position: [0, 9, 0] });
    expect(dowelJoints(doc)).toHaveLength(2);
    expect(checks(doc)).toEqual([]);
  });
});

// ---- The recogniser's own conditions ---------------------------------------------------------------------------------

describe('isDowelPair', () => {
  it('reads the mouth on the cut plane: stock-face mouths far apart, cut-face mouths meeting', () => {
    // The rail's stock end runs 0.5" INTO Post A's box; a steep end miter (0.5" at the bore's centre) puts the cut plane, and
    // so the entering mouth, exactly on A's face. The stock-face mouth is 0.5" inside A: only `cutMouthT` makes the pair.
    const r0 = createBoard({ name: 'Rail', posture: 'flat', length: 10.5, width: 1.5, thickness: 0.75, position: [-0.5, 8, 0] });
    const rail: Board = { ...r0, holes: [railBore('r1', 'min', 0.375, { depth: 1.5 })],
      angleCuts: [{ id: 'm0', ...miterCut({ end: 'min', across: 'thickness', longSide: 'max', ratio: 1 / 0.75 }, r0) }] };
    const doc = flatOf(postA(), rail);
    const w = doc.boards[1]!;
    const e = cutEntry(w, holeInstances(w, w.holes[0]!)[0]!);
    expect(e?.run).toBeCloseTo(0.5, 12);
    expect(boreEnds(w, w.holes[0]!)[0][0]).toBeCloseTo(-0.5, 12);
    expect(isDowelPair(doc.boards[0]!, doc.boards[0]!.holes[0]!, w, w.holes[0]!)).toBe(true);
  });

  it('two bores along one line pointing the same way are not a pair', () => {
    // A twin of Post A in the same place: each bore's twin is coaxial with it and its mouth is on it, but both bits run −X.
    const a = postA();
    const twin = { ...post('Twin', -1.5, [postBore('t1', 'max', 0.375), postBore('t2', 'max', 1.125)]), id: 'twin' };
    const doc = flatOf(a, twin);
    expect(isDowelPair(doc.boards[0]!, doc.boards[0]!.holes[0]!, doc.boards[1]!, doc.boards[1]!.holes[0]!)).toBe(false);
    expect(dowelJoints(doc)).toEqual([]);
  });

  it('the same part is never its own pair', () => {
    // A 0.02"-thick plate bored blind from both faces on one line: facing, coaxial, mouths 0.02 apart — but one part.
    const bore = (id: string, from: 'min' | 'max'): HoleRow =>
      ({ id, face: 'thickness', from, diameter: D, depth: 0.005, along: 'length', alongFrom: 'min', station: 1, count: 1, pitch: 0, acrossFrom: 'min', inset: 1 });
    const plate: Board = { ...createBoard({ name: 'Plate', posture: 'flat', length: 2, width: 2, thickness: 0.02 }), holes: [bore('p1', 'min'), bore('p2', 'max')] };
    expect(isDowelPair(plate, plate.holes[0]!, plate, plate.holes[1]!)).toBe(false);
    expect(isDowelPair(plate, plate.holes[0]!, { ...plate, id: 'other' }, plate.holes[1]!)).toBe(true); // what it guards
  });

  it('a row of two holes takes no part', () => {
    const doc = flatOf(postA({ count: 2, pitch: 1 }), postB(), railOf(RAIL_ROWS));
    expect(dowelJoints(doc).map((j) => [j.a, j.b])).toEqual([[1, 2]]);
  });

  it('each row in at most one pair: the first match in world order', () => {
    // Two copies of Post B in the same place: the rail's max-end rows pair with the first; the second finds them taken.
    const doc = flatOf(postA(), postB(), { ...postB(), id: 'b-again', name: 'Post B again' }, railOf(RAIL_ROWS));
    expect(dowelJoints(doc).map((j) => [j.a, j.b])).toEqual([[0, 3], [1, 3]]);
  });

  it('a row claimed by an earlier part pair is not claimed again (the rail first in world order)', () => {
    const doc = flatOf(railOf(RAIL_ROWS), postA(), postB(), { ...postB(), id: 'b-again', name: 'Post B again' });
    expect(dowelJoints(doc).map((j) => [j.a, j.b])).toEqual([[0, 1], [0, 2]]);
  });
});

describe('a recognised cam pair\'s bolt bore is no dowel (as no tenon seat, inv 58)', () => {
  // The cam part (30 x 11.25 x 0.75, flat, at the origin): two single bolt bores into its −X end, each with its cam. A block
  // against that end carries two blind 8 mm bores facing them, mouth on mouth.
  const bolts: HoleRow[] = [
    { ...BOLT, id: 'bolt1', count: 1, pitch: 0 },
    { ...BOLT, id: 'bolt2', count: 1, pitch: 0, station: BOLT.station + BOLT.pitch },
  ];
  const cams: HoleRow[] = [
    { ...CAM, id: 'cam1', count: 1, pitch: 0 },
    { ...CAM, id: 'cam2', count: 1, pitch: 0, station: CAM.station + CAM.pitch },
  ];
  const block = (): Board => ({
    ...createBoard({ id: 'blk', name: 'Block', posture: 'flat', length: 2, width: 11.25, thickness: 0.75, position: [-2, 0, 0] }),
    holes: bolts.map((r, k) => ({ ...r, id: `k${k}`, from: 'max' as const, depth: 0.5 })),
  });
  it('with its cams the bolts take no part; without them the same bores are a joint', () => {
    const paired = camPart({ holes: [...cams, ...bolts] });
    expect([...camRowIds(paired)].sort()).toEqual(['bolt1', 'bolt2', 'cam1', 'cam2']);
    expect(dowelJoints(flatOf(paired, block()))).toEqual([]);
    const alone = camPart({ holes: bolts.map((r) => ({ ...r })) });
    expect(dowelJoints(flatOf(alone, block()))).toEqual([{ a: 0, b: 1, pairs: [{ rowA: 'bolt1', rowB: 'k0' }, { rowA: 'bolt2', rowB: 'k1' }] }]);
  });
});
