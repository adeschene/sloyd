import { describe, expect, it } from 'vitest';
import { createBoard, createDocument, flatDocument, worldParts, type AngleCut, type Board, type MiterKey } from './document';
import { boxParts, frameParts, BOX, FRAME } from './splineFixtures';
import { chamferCut, compoundCut, defaultChamfer, endCutOf, endMiterOf, keptHalfSpace, miterCut, miterLongSide } from './angleCuts';
import { miterSlotsOf, slotMiter } from './miterSlots';
import { miterSlotFaults } from './miterSlotFaults';
import { keyVolume, miterKeysOf } from './miterKeys';
import { miterKeyFaults } from './miterKeyFaults';
import { kerfPieces, kerfWood } from './keySolids';
import { keyJoints } from './keyedMiters';
import { biscuitJoints, splineJoints } from './splines';
import { dowelJoints } from './dowelJoints';
import { holeFaults } from './holeFaults';
import { boardHoles } from './holes';
import { KEEP } from './miterAgain';
import { useStore } from '../store/store';

/** A mitered corner chamfered through Angles (fu 1207 (a)): the chamfer is a second cut on the end, and the miter is still there. */
const s = () => useStore.getState();
const set = (boards: Board[]) => useStore.setState({ doc: { ...createDocument('c'), boards }, selectedIds: [], past: [], future: [], explode: 0, gesturing: false, gestureSnapshotTaken: false });
const part = (id: string) => worldParts(s().doc).find((b) => b.id === id)!;
/** Both ends' outside corner edges, chamfered `leg` each way. */
const corners = (b: Board, leg: number) => (['min', 'max'] as const).map((end) => {
  const m = slotMiter(b, end)!;
  return chamferCut({ face: 'length', from: end, along: m.along, alongFrom: miterLongSide(m, b), legFace: leg, legAlong: leg }, b);
});
const chamfer = (ids: readonly string[], leg: number) => ids.map((id) => s().addAngleCuts(id, corners(part(id), leg))).find((r) => r !== null) ?? null;
const faults = () => worldParts(s().doc).flatMap((b) => [
  ...miterSlotsOf(b).flatMap((x) => miterSlotFaults(b, x)), ...miterKeysOf(b).flatMap((x) => miterKeyFaults(b, x)), ...b.holes.flatMap((r) => holeFaults(b, r)),
]);
const JOINTS = {
  key: { cut: (ids: string[]) => s().keyMiters(ids, { count: null, kerf: null, depth: null, material: null }), found: () => keyJoints(flatDocument(s().doc)).length },
  spline: { cut: (ids: string[]) => s().splineMiters(ids, { count: 1, kerf: null, depth: null, stops: [null, null], through: false, material: null }), found: () => splineJoints(flatDocument(s().doc)).length },
  biscuit: { cut: (ids: string[]) => s().biscuitMiters(ids, { size: null, count: null }), found: () => biscuitJoints(flatDocument(s().doc)).length },
  dowel: { cut: (ids: string[]) => s().dowelMiters(ids, { count: null, diameter: null, depth: null }), found: () => dowelJoints(flatDocument(s().doc)).length },
};

describe('miter joints on a corner chamfered through Angles (fu 1207 (a))', () => {
  for (const [name, j] of Object.entries(JOINTS)) for (const leg of [0.125, 0.375]) {
    it(`${name}, ${leg}" chamfers on a box: before the joint or after it, four sound corners`, () => {
      set(boxParts(0.75));
      expect(chamfer(BOX, leg)).toBeNull();
      expect(j.cut([...BOX])).toMatchObject({ corners: 4 });
      expect([faults(), j.found()]).toEqual([[], 4]);
      set(boxParts(0.75));
      expect(j.cut([...BOX])).toMatchObject({ corners: 4 });
      expect(chamfer(BOX, leg)).toBeNull();
      expect([faults(), j.found()]).toEqual([[], 4]);
    });
  }
  it('a frame too, its corner edge the other way up', () => {
    for (const j of [JOINTS.key, JOINTS.spline, JOINTS.dowel]) {
      set(frameParts());
      expect(chamfer(FRAME, 0.25)).toBeNull();
      expect(j.cut([...FRAME])).toMatchObject({ corners: 4 });
      expect([faults(), j.found()]).toEqual([[], 4]);
    }
  });
  it('edited from its row: moved onto a keyed corner, deepened, and past the kerf\'s bottom kept and noted, as every angle edit is', () => {
    set(boxParts(0.75));
    s().keyMiters([...BOX], { count: null, kerf: null, depth: 0.25, material: null });
    expect(s().addAngleCuts('f', [defaultChamfer(part('f'))])).toBeNull();
    const id = part('f').angleCuts.find((c) => c.kind === 'chamfer')!.id;
    const to = (leg: number) => s().updateAngleCut('f', id, corners(part('f'), leg)[0]!);
    expect(to(0.125)).toBeNull();
    expect(to(0.3)).toBeNull();
    expect(faults()).toEqual([]);
    expect(keyJoints(flatDocument(s().doc))).toHaveLength(4);
    expect(to(0.36)).toBeNull(); // splined miters spec §9: an edit keeps the kerf, and its fault is noted on the row
    expect(new Set(faults())).toEqual(new Set(['off-face', 'breaks-out']));
    expect(keyJoints(flatDocument(s().doc))).toHaveLength(3);
  });
  it('a through spline across a chamfered box, keys beside a spline, and Key again', () => {
    set(boxParts(0.75));
    expect(chamfer(BOX, 0.25)).toBeNull();
    expect(s().splineMiters([...BOX], { count: 1, kerf: null, depth: null, stops: [null, null], through: true, material: null })).toMatchObject({ corners: 4 });
    expect([faults(), JOINTS.spline.found()]).toEqual([[], 4]);
    set(boxParts(0.75));
    chamfer(BOX, 0.125);
    s().splineMiters([...BOX], { count: 1, kerf: null, depth: 0.25, stops: [null, null], through: false, material: null });
    expect(JOINTS.key.cut([...BOX])).toMatchObject({ corners: 4 });
    expect([faults(), JOINTS.spline.found(), JOINTS.key.found()]).toEqual([[], 4, 4]);
    set(boxParts(0.75));
    JOINTS.key.cut([...BOX]);
    chamfer(BOX, 0.25);
    expect(s().keyMitersAgain([...BOX], { count: 3, kerf: null, depth: null, material: KEEP })).toMatchObject({ corners: 4, perCorner: 3 });
    expect([faults(), JOINTS.key.found()]).toEqual([[], 4]);
  });
  it('dowels keep their wall from the chamfer: laid out on a deeply chamfered corner, every bore stands an eighth clear of it', () => {
    set(boxParts(0.75));
    expect(chamfer(BOX, 0.7)).toBeNull();
    expect(JOINTS.dowel.cut([...BOX])).toMatchObject({ corners: 4 });
    for (const id of BOX) {
      const b = part(id);
      expect(boardHoles(b)).toHaveLength(4);
      for (const h of boardHoles(b)) {
        const c = b.angleCuts.find((x) => x.kind === 'chamfer' && x.from === (h.dir === 1 ? 'min' : 'max'))!;
        const q = keptHalfSpace(b, c)!;
        const dot = (v: readonly number[]) => q.n[0] * v[0]! + q.n[1] * v[1]! + q.n[2] * v[2]!;
        expect(dot(h.bit)).toBeCloseTo(0, 9); // the bore runs along the chamfer, so one distance is its wall
        expect(dot(h.centre) + q.d - h.radius).toBeGreaterThan(0.125 - 1e-9);
      }
    }
  });
  it('a chamfer cut into dowels is kept and noted on their holes, as any cut into a hole is', () => {
    set(boxParts(0.75));
    JOINTS.dowel.cut([...BOX]);
    expect(chamfer(BOX, 0.7)).toBeNull();
    expect(faults()).toEqual([]);
    set(boxParts(0.75));
    JOINTS.dowel.cut([...BOX]);
    expect(chamfer(BOX, 1)).toBeNull();
    expect(faults()).toHaveLength(16);
    expect(faults().every((f) => (f as { kind: string }).kind === 'off-flat')).toBe(true);
    expect(JOINTS.dowel.found()).toBe(4); // the joint does not vanish unsaid
  });
  it('a chamfer that reaches the joint is still refused', () => {
    set(boxParts(0.75));
    s().keyMiters([...BOX], { count: null, kerf: null, depth: 0.25, material: null });
    expect(chamfer(BOX, 0.3)).toBeNull(); // the kerf's bottom crosses the outside face 0.354" in
    expect(faults()).toEqual([]);
    set(boxParts(0.75));
    s().keyMiters([...BOX], { count: null, kerf: null, depth: 0.25, material: null });
    expect(chamfer(BOX, 0.36)).toMatch(/key/);
    set(boxParts(0.75));
    s().splineMiters([...BOX], { count: 1, kerf: null, depth: null, stops: [null, null], through: false, material: null });
    expect(chamfer(BOX, 0.74)).toMatch(/spline/);
  });
});

describe('endMiterOf', () => {
  const b = createBoard({ id: 'p', length: 12, width: 4, thickness: 0.75 });
  const id = (c: Omit<AngleCut, 'id'>, k: string): AngleCut => ({ ...c, id: k });
  const m = id(miterCut({ end: 'min', across: 'thickness', longSide: 'min', ratio: 1 }, b), 'm');
  const c = id(chamferCut({ face: 'length', from: 'min', along: 'thickness', alongFrom: 'min', legFace: 0.125, legAlong: 0.125 }, b), 'c');
  it('is the miter with chamfers beside it, in either order; a tenon end reads endCutOf, still "other"', () => {
    expect(endMiterOf({ ...b, angleCuts: [m, c] }, 'min')).toBe(m);
    expect(endMiterOf({ ...b, angleCuts: [c, m] }, 'min')).toBe(m);
    expect(endCutOf({ ...b, angleCuts: [m, c] }, 'min')).toBe('other');
    expect(endMiterOf({ ...b, angleCuts: [m, c] }, 'max')).toBeNull();
  });
  it('is null for a chamfer alone, two miters, or any other cut on the end', () => {
    const other = id(miterCut({ end: 'min', across: 'width', longSide: 'min', ratio: 0.5 }, b), 'n');
    expect(endMiterOf({ ...b, angleCuts: [c] }, 'min')).toBeNull();
    expect(endMiterOf({ ...b, angleCuts: [m, other] }, 'min')).toBeNull();
    expect(endMiterOf({ ...b, angleCuts: [m, { ...c, kind: 'bevel' }] }, 'min')).toBeNull();
  });
  it('a compound miter is found, and stays unusable for a slot', () => {
    const k = id(compoundCut({ end: 'min', across: 'width', longSide: 'min', ratio: 0.5, tilt: 0.25, tiltLong: 'min', setIn: 0 }, b), 'k');
    expect(endMiterOf({ ...b, angleCuts: [k, c] }, 'min')).toBe(k);
    expect(slotMiter({ ...b, angleCuts: [k, c] }, 'min')).toBeNull();
  });
  it('a chamfer may take anything above the bottom of a kerf: each end of the bottom is asked', () => {
    const KEY: MiterKey = { id: 'k', end: 'min', line: 'width', from: 'min', at: 1, kerf: 0.125, depth: 0.375 };
    // The bottom runs from 0.530" along the outside face to 0.265" in both ways on the miter.
    const f = (legFace: number, legAlong: number) =>
      miterKeyFaults({ ...b, angleCuts: [m, id(chamferCut({ face: 'length', from: 'min', along: 'thickness', alongFrom: 'min', legFace, legAlong }, b), 'c')] }, KEY);
    expect(f(0.5, 0.5)).toEqual([]);
    expect(f(0.6, 0.3)).toEqual(['breaks-out']); // its end on the outside face
    expect(f(0.5, 0.7)).toEqual(['off-face', 'breaks-out']); // its end on the miter
  });
  it('what the chamfer leaves of a key is exact: the triangle less the corner it takes', () => {
    const KEY: MiterKey = { id: 'k', end: 'min', line: 'width', from: 'min', at: 1, kerf: 0.125, depth: 0.375 };
    const p = { ...b, angleCuts: [m, c], miterKeys: [KEY] };
    expect(miterKeyFaults(p, KEY)).toEqual([]);
    expect(kerfWood(p, KEY)).toBeCloseTo((KEY.depth ** 2 / 2 - 0.125 ** 2 / 4) * KEY.kerf, 9);
    expect(kerfPieces(p, KEY).reduce((a, x) => a + x.volume, 0)).toBeCloseTo(kerfWood(p, KEY), 12);
    expect(kerfWood({ ...p, angleCuts: [m] }, KEY)).toBe(keyVolume(p, KEY));
  });
});
