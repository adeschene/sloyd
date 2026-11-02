import { beforeEach, describe, expect, it } from 'vitest';
import { useStore } from './store';
import { createBoard, createDocument } from '../document/document';
import type { BandType, Board, CurveCut, Cut, HoleRow, ProfileCut, SloydDocument } from '../document/types';
import { worldParts } from '../document/tree';
import { fingerLayout, fingerSets, notchCuts } from '../document/boxJoints';
import { cornerJointed } from '../document/leanKeep';
import { boxMoveClear, boxRemoveFirst, boxThreeWay } from '../document/boxJointText';
import { BUILT_IN_BAND } from '../document/bandModel';
import { archCurve } from '../document/curves';
import { chamferCut, miterCut } from '../document/angleCuts';
import { stopped } from '../document/sweepFixtures';
import { clearedSquareStoolDocument, stoolDocument } from '../document/stoolFixture';

/**
 * Joints on featured parts, Task 5: a BOX-JOINTED end gets the add/edit protection a dovetailed one has (a latent gap: a cut,
 * hole, angle cut, curve, profile or band landing in a finger zone was taken). Every refusal is decided before `edit()`.
 */
const s = () => useStore.getState();
const setup = (doc: SloydDocument) => {
  useStore.setState({ doc, selectedIds: [], openPath: null, hiddenIds: [], past: [], future: [], tool: 'select', grabbed: null, tapeAnchor: null, tapeHover: null, tapeAxis: null, explode: 0, gesturing: false, gestureSnapshotTaken: false });
};
const part = (id: string) => worldParts(s().doc).find((b) => b.id === id)!;
function expectRefused(run: () => string | null, sentence: string) {
  const before = s().doc;
  const n = s().past.length;
  expect(run()).toBe(sentence);
  expect(s().doc).toBe(before);
  expect(s().past.length).toBe(n);
}
const succeeds = (run: () => string | null) => {
  const n = s().past.length;
  expect(run()).toBeNull();
  expect(s().past.length).toBe(n + 1);
};

const SOLID: BandType = { id: 'bt-solid', name: 'Maple edging', kind: 'solid', thickness: 0.25, lengthAllowance: 0.5, material: 'maple', widthAllowance: 0.0625 };

/** The drawer, box-jointed through the store: Side is 17 long, 4 wide, 1/2 thick, fingers 1/2 deep at BOTH length ends. */
function drawerParts(): Board[] {
  const t = 0.5, h = 4, iw = 12, id = 16;
  const fb = (i: string, name: string, z: number) => createBoard({ id: i, name, posture: 'on-edge', rotation: 0, length: iw, width: h, thickness: t, position: [t, 0, z] });
  const side = (i: string, name: string, x: number) => createBoard({ id: i, name, posture: 'on-edge', rotation: 90, length: id + 2 * t, width: h, thickness: t, position: [x, 0, 0] });
  return [fb('f', 'Front', 0), fb('b', 'Back', id + t), side('l', 'Side', 0), side('r', 'Side right', iw + t)];
}
const drawer = () => { setup({ ...createDocument('D'), boards: drawerParts(), bandTypes: [BUILT_IN_BAND, SOLID] }); s().boxJointCorners(['f', 'b', 'l', 'r'], 0.5, false); useStore.setState({ past: [], future: [] }); };

/** A 20" part with fingers at its length MIN end only (zone length [0, 1/2]); the far end is free. */
function oneEnded(extra: Partial<Board> = {}): Board {
  const l = fingerLayout(4, 0.5)!;
  const cuts = notchCuts(l, false, 'max', 'length', 'min', 'width', 0.5, ['n1', 'n2', 'n3', 'n4']);
  return createBoard({ id: 'h', name: 'Half', posture: 'on-edge', length: 20, width: 4, thickness: 0.5, cuts, ...extra });
}

describe('the probe: a stray rabbet across a fingered end, as HEAD left it', () => {
  // RECORDED ON HEAD (e2f64bdf, before any change of this task), the drawer's Side box-jointed:
  //   fingerSets = [length min depth 0.5 (4 cuts), length max depth 0.5 (4 cuts)], 8 cuts, cornerJointed true.
  //   addCut -> null (default dado at offset 4.25, clear); updateCut to face 'thickness' from 'max' across 'width' offset 0 width 1
  //   depth 0.2 (a rabbet across the fingered end, 0.2 deep of the 0.5 thickness) -> null, ACCEPTED. After: still the same two
  //   sets, 9 cuts, cornerJointed true. GREEN on HEAD: the rabbet did not break recognition (it does not span the thickness), so
  //   nothing noticed it. Editing one of the set's OWN cuts (depth 0.5 -> 0.4) -> null, ACCEPTED, and it DID break recognition
  //   (the length-min set is gone). That outcome is kept for the set's own cuts (below); the stray rabbet is now refused.
  beforeEach(drawer);

  it('the stray rabbet is refused with the box-joint sentence, and nothing is pushed', () => {
    expect(s().addCut('l')).toBeNull();
    const added = part('l').cuts.find((c) => !fingerSets(part('l')).some((x) => x.cutIds.includes(c.id)))!;
    useStore.setState({ past: [] });
    expectRefused(() => s().updateCut('l', added.id, { face: 'thickness', from: 'max', across: 'width', offset: 0, width: 1, depth: 0.2 }), boxMoveClear('Side'));
    expect(fingerSets(part('l'))).toHaveLength(2);
    expect(cornerJointed(part('l'))).toBe(true);
  });

  it('a through groove along the run is allowed (cutRunsThrough)', () => {
    expect(s().addCut('l')).toBeNull();
    const added = part('l').cuts.find((c) => !fingerSets(part('l')).some((x) => x.cutIds.includes(c.id)))!;
    succeeds(() => s().updateCut('l', added.id, { face: 'thickness', from: 'max', across: 'length', offset: 1, width: 0.5, depth: 0.2 }));
  });

  it('an edit of one of the set\'s OWN cuts behaves exactly as on HEAD: taken (even though it breaks recognition)', () => {
    const own = fingerSets(part('l'))[0]!.cutIds[0]!;
    succeeds(() => s().updateCut('l', own, { depth: 0.4 }));
    expect(fingerSets(part('l'))).toHaveLength(1);
  });
});

describe('holes, curves, profiles, angle cuts and bands on a box-jointed end', () => {
  const row = (station: number): Omit<HoleRow, 'id'> => ({
    face: 'thickness', from: 'max', diameter: 0.25, depth: 0.25, along: 'length', alongFrom: 'min', station, count: 1, pitch: 1, acrossFrom: 'min', inset: 2,
  });
  const arch = (start: number) => archCurve({ through: 'thickness', along: 'length', side: 'min', from: 'min', start, span: 6, rise: 1 });
  const inner = (lo: number, hi: number): ProfileCut => ({ ...stopped('p1', { across: 'width', from: 'max' }, lo, hi), face: 'min', size: 0.1 });
  const edit = (p: ProfileCut) => { const { id: _id, ...rest } = p; void _id; return rest; };

  beforeEach(() => setup({ ...createDocument('D'), boards: [oneEnded()], bandTypes: [BUILT_IN_BAND, SOLID] }));

  it('the fixture is a recognised box joint', () => {
    expect(fingerSets(part('h'))).toHaveLength(1);
  });

  it('a hole row in the zone refuses; one clear of it is taken; an edit INTO the zone refuses', () => {
    expectRefused(() => s().addHoleRows('h', [row(0.25)]), boxMoveClear('Half'));
    succeeds(() => s().addHoleRows('h', [row(8)]));
    const id = part('h').holes[0]!.id;
    expectRefused(() => s().updateHoleRow('h', id, row(0.25)), boxMoveClear('Half'));
  });

  it('a curve in the zone refuses; a clear one is taken', () => {
    expectRefused(() => s().addCurves('h', [{ id: 'c1', ...arch(0.1) } as CurveCut]), boxMoveClear('Half'));
    succeeds(() => s().addCurves('h', [{ id: 'c1', ...arch(8) } as CurveCut]));
    expectRefused(() => s().updateCurve('h', part('h').curves[0]!.id, arch(0.1)), boxMoveClear('Half'));
  });

  it('a profile reaching the zone refuses; a clear one is taken', () => {
    expectRefused(() => s().addProfiles('h', [inner(0.2, 10)]), boxMoveClear('Half'));
    succeeds(() => s().addProfiles('h', [inner(2, 10)]));
    expectRefused(() => s().updateProfile('h', part('h').profiles[0]!.id, edit(inner(0.2, 10))), boxMoveClear('Half'));
  });

  it('an angle cut in the zone refuses; one at the free end is taken', () => {
    const chamfer = chamferCut({ face: 'width', from: 'max', along: 'thickness', alongFrom: 'max', legFace: 0.125, legAlong: 0.125 }, part('h'));
    expectRefused(() => s().addAngleCuts('h', [chamfer]), boxMoveClear('Half'));
    const far = miterCut({ end: 'max', across: 'width', longSide: 'max', ratio: 1 }, part('h'));
    succeeds(() => s().addAngleCuts('h', [far]));
  });

  it('solid edging along the fingered edge refuses; at the free end it is taken; tape is never judged', () => {
    expectRefused(() => s().setBands(['h'], [{ across: 'width', from: 'max' }], SOLID.id), boxMoveClear('Half'));
    succeeds(() => s().setBands(['h'], [{ across: 'length', from: 'max' }], SOLID.id));
    succeeds(() => s().setBands(['h'], [{ across: 'width', from: 'min' }], BUILT_IN_BAND.id));
  });

  it('a cut in the zone refuses on a part with ONE fingered end; the same cut at the free end is taken', () => {
    const rabbet = (offset: number): Cut => ({ id: 'x1', face: 'thickness', from: 'max', across: 'width', offset, width: 1, depth: 0.2, stopMin: 0, stopMax: 0 });
    expect(s().addCut('h')).toBeNull();
    const id = part('h').cuts.find((c) => !fingerSets(part('h')).some((x) => x.cutIds.includes(c.id)))!.id;
    const { id: _id, ...rest } = rabbet(0);
    void _id;
    expectRefused(() => s().updateCut('h', id, rest), boxMoveClear('Half'));
    succeeds(() => s().updateCut('h', id, { ...rest, offset: 19 }));
  });

  it('a lean and a round tenon: "remove the box joints first"', () => {
    expectRefused(() => s().setLean(['h'], { rake: 5 }), boxRemoveFirst('Half'));
    expectRefused(() => s().addTenon('h', 'max', 0.25, 0.5), boxRemoveFirst('Half'));
    expect(s().setLean(['h'], null)).toBeNull();
  });
});

describe('a box-jointed part on its other dimension (fu 509)', () => {
  // The three-way refusal read only the selection's corners; a part's STORED finger sets on another dimension refuse too.
  it('a side box-jointed at its length ends refuses a corner on its width end; nothing is written; a re-plan still runs', () => {
    const floor = createBoard({ id: 'F', name: 'Floor', posture: 'flat', rotation: 0, length: 6, width: 17, thickness: 0.5, position: [0, -0.5, 0] });
    drawer();
    setup({ ...s().doc, boards: [...s().doc.boards, floor] });
    expect(fingerSets(part('l')).map((x) => x.dim)).toEqual(['length', 'length']);
    expectRefused(() => s().boxJointCorners(['l', 'F'], 0.5, false), boxThreeWay('Side'));
    expect(s().boxJointCorners(['f', 'b', 'l', 'r'], 0.5, false)).toBeNull();
    setup({ ...createDocument('D'), boards: [...drawerParts(), floor] });
    expect(s().boxJointCorners(['l', 'F'], 0.5, false)).toBeNull();
  });
});

describe('Fit the stretcher again on box-jointed legs (fu 664)', () => {
  // A SIDE rung on the upright stool, its legs widened to 4": each socket bores along the leg's thickness at mid-width, wholly
  // inside the middle end FINGER (4/5" wide) of a set 6.3" deep at each leg's bottom (a hand-edited state: an add there
  // refuses). Lowered 1", the re-fit's sockets would land in that zone; lowered 1/8", they stay clear. (On the stool's own
  // 1.5" legs every finger is narrower than the 5/8" socket, and a front rung's socket runs along the width across the
  // notches, so the socket planner refuses first and the zone check is never reached.)
  it('fitStretcher: a re-fit moving a socket into a finger zone refuses; one leaving it clear is taken', () => {
    const stool = clearedSquareStoolDocument();
    setup({ ...stool, shapes: stool.shapes.map((sh) => ({ ...sh, width: 4 })) });
    const leg = (n: string) => worldParts(s().doc).find((b) => b.name === n)!;
    expect(s().addStretcher([leg('Front right').id, leg('Back right').id], 6, 0.75, 5 / 8)).toBeNull();
    const base = s().doc;
    const J = leg('Front right').width;
    const fingered = (by: number) => ({
      ...base,
      shapes: base.shapes.map((sh) => ({ ...sh, cuts: notchCuts(fingerLayout(J, J / 5)!, true, 'max', 'length', 'min', 'width', 6.3, ['n1', 'n2', 'n3', 'n4', 'n5']) })),
      boards: base.boards.map((b) => (b.name.startsWith('Stretcher') ? { ...b, position: [b.position[0], b.position[1] - by, b.position[2]] as [number, number, number] } : b)),
    });
    const rung = () => worldParts(s().doc).find((b) => b.name.startsWith('Stretcher'))!;
    setup(fingered(1));
    expect(fingerSets(leg('Front right'))).toHaveLength(1);
    const r = s().fitStretcher(rung().id);
    expect([boxMoveClear('Front right'), boxMoveClear('Back right')]).toContain(r);
    expect(s().past.length).toBe(0);
    setup(fingered(0.125));
    expect(s().fitStretcher(rung().id)).toBeNull();
    expect(s().past.length).toBe(1);
  });
});

describe('the leg-socket planner on a box-jointed seat', () => {
  it('boreLegSockets: a socket in the seat\'s finger zone refuses', () => {
    const doc0 = stoolDocument();
    const l = fingerLayout(14, 2.8)!;
    const cuts = notchCuts(l, true, 'max', 'length', 'min', 'width', 13.5, ['s1', 's2', 's3', 's4']);
    setup({ ...doc0, boards: doc0.boards.map((b) => (b.name === 'Seat' ? { ...b, cuts } : b)) });
    const seat = worldParts(s().doc).find((b) => b.name === 'Seat')!;
    expect(fingerSets(seat)).toHaveLength(1);
    // Fingers (not notches) sit under every leg, so the socket planner passes and only the zone check can refuse.
    expectRefused(() => s().boreLegSockets(seat.id, 1), boxMoveClear('Seat'));
  });
});
