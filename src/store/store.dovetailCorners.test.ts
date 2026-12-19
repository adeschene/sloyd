import { beforeEach, describe, expect, it } from 'vitest';
import { useStore } from './store';
import { createBoard, createDocument, migrateDocument, snapPointsFor, worldParts } from '../document/document';
import type { BandType, Board, Cut, Dovetail, HoleRow, SloydDocument } from '../document/document';
import { applyDovetails, dovetailPlan } from '../document/dovetails';
import { dovetailMoveClear, dovetailRemoveFirst, dovetailThreeWay, DOVETAIL_LAP_PARSE, DOVETAIL_LIP_PARSE, DOVETAIL_NO_CORNER, DOVETAIL_SLOPE_RANGE } from '../document/dovetailText';
import { boxOnDovetailEnd } from '../document/boxJointText';
import { defaultMiter } from '../document/angleCuts';
import { archCurve } from '../document/curves';
import { defaultProfile, profileOf } from '../document/profiles';
import { BUILT_IN_BAND } from '../document/bandModel';
import { clearedSquareStoolDocument, squareStoolDocument, stoolDocument } from '../document/stoolFixture';

/**
 * Dovetails Task 5: the store actions (`dovetailCorners`, `removeDovetail`) and the other features' refusals on a
 * dovetailed part (spec §3.6): each decided before `edit()`, the sentence returned, the document untouched, no entry.
 */
const s = () => useStore.getState();
const setup = (doc: SloydDocument) => {
  useStore.setState({ doc, selectedIds: [], openPath: null, hiddenIds: [], past: [], future: [], tool: 'select', grabbed: null, tapeAnchor: null, tapeHover: null, tapeAxis: null, explode: 0, gesturing: false, gestureSnapshotTaken: false });
};

/** Task 4's drawer (copied): Front/Back 3/4" on edge between the sides, 1/2", running the full depth; 6" tall. */
function drawer(): SloydDocument {
  const h = 6, tS = 0.5, tFB = 0.75, iw = 12, id = 16;
  const fb = (i: string, name: string, z: number) => createBoard({ id: i, name, posture: 'on-edge', rotation: 0, length: iw, width: h, thickness: tFB, position: [tS, 0, z] });
  const side = (i: string, name: string, x: number) => createBoard({ id: i, name, posture: 'on-edge', rotation: 90, length: id + 2 * tFB, width: h, thickness: tS, position: [x, 0, 0] });
  return { ...createDocument('Drawer'), boards: [fb('f', 'Front', 0), fb('b', 'Back', id + tFB), side('l', 'Side left', 0), side('r', 'Side right', iw + tS)] };
}
const IDS = ['f', 'b', 'l', 'r'];
const SOLID_EDGING: BandType = { id: 'bt-solid', name: 'Maple edging', kind: 'solid', thickness: 0.25, lengthAllowance: 0.5, material: 'maple', widthAllowance: 0.0625 };
/** The drawer dovetailed by the planner (not by the store under test). Side left: 17.5" long, tails 3/4" deep at both
 *  ends, so its zones are length [0, 3/4] and [16 3/4, 17 1/2]. */
function dovetailed(): SloydDocument {
  const doc = drawer();
  const plan = dovetailPlan(doc, IDS, { slope: 8, count: null, swap: false });
  if (typeof plan === 'string') throw new Error(plan);
  return applyDovetails(doc, plan);
}
const part = (id: string) => worldParts(s().doc).find((b) => b.id === id)!;
/** A refusal: the sentence, the document the SAME object, no undo entry. */
function expectRefused(run: () => unknown, sentence: string) {
  const before = s().doc;
  const json = JSON.stringify(before);
  expect(run()).toBe(sentence);
  expect(s().doc).toBe(before);
  expect(JSON.stringify(s().doc)).toBe(json);
  expect(s().past.length).toBe(0);
}
/** As expectRefused, after earlier accepted edits in the same test (the undo stack is not empty). */
function expectRefusedAfter(run: () => unknown, sentence: string) {
  const before = s().doc;
  const n = s().past.length;
  expect(run()).toBe(sentence);
  expect(s().doc).toBe(before);
  expect(s().past.length).toBe(n);
}
const dado = (offset: number, over: Partial<Cut> = {}): Cut => ({
  id: 'c1', face: 'thickness', from: 'max', across: 'width', offset, width: 0.5, depth: 0.25, stopMin: 0, stopMax: 0, ...over,
});
const row = (station: number, over: Partial<HoleRow> = {}): Omit<HoleRow, 'id'> => ({
  face: 'thickness', from: 'max', diameter: 0.25, depth: 0.25, along: 'length', alongFrom: 'min', station, count: 1, pitch: 1,
  acrossFrom: 'min', inset: 3, ...over,
});

describe('dovetailCorners (dovetails spec §4, §6)', () => {
  beforeEach(() => setup(drawer()));

  it('the drawer: ONE undo entry; undo restores the before exactly', () => {
    const before = s().doc;
    expect(s().dovetailCorners(IDS, 8, null, false)).toBeNull();
    expect(s().past.length).toBe(1);
    expect(worldParts(s().doc).every((b) => (b.dovetails ?? []).length === 2)).toBe(true);
    s().undo();
    expect(s().doc).toEqual(before);
    expect(s().past.length).toBe(0);
  });

  it('a refusal returns the planner sentence and pushes nothing', () => {
    expectRefused(() => s().dovetailCorners(['f', 'b'], 8, null, false), DOVETAIL_NO_CORNER);
    expectRefused(() => s().dovetailCorners(IDS, 3, null, false), DOVETAIL_SLOPE_RANGE);
  });

  it('exploded or gesturing: null and nothing done; a stale id: null and nothing done', () => {
    const before = s().doc;
    useStore.setState({ explode: 0.5 });
    expect(s().dovetailCorners(IDS, 8, null, false)).toBeNull();
    useStore.setState({ explode: 0, gesturing: true });
    expect(s().dovetailCorners(IDS, 8, null, false)).toBeNull();
    useStore.setState({ gesturing: false });
    expect(s().dovetailCorners([...IDS, 'gone'], 8, null, false)).toBeNull();
    expect(s().doc).toBe(before);
    expect(s().past.length).toBe(0);
  });

  it('a held tape point the joint swallows is dropped (inv 24: judgeHeld runs after the edit)', () => {
    const front = part('f');
    // A point of the Front that the finished joint no longer offers, found on a trial copy (box joints' store test).
    const plan = dovetailPlan(s().doc, IDS, { slope: 8, count: null, swap: false });
    if (typeof plan === 'string') throw new Error(plan);
    const after = worldParts(applyDovetails(s().doc, plan)).find((b) => b.id === 'f')!;
    const afterPoints = snapPointsFor(after);
    const gone = snapPointsFor(front).find((q) => !afterPoints.some((r) => r.kind === q.kind && r.at.every((v, i) => Math.abs(v - q.at[i]!) <= 1e-9)));
    expect(gone).toBeDefined();
    useStore.setState({ tapeAnchor: gone! });
    expect(s().dovetailCorners(IDS, 8, null, false)).toBeNull();
    expect(s().tapeAnchor).toBeNull();
  });
});

describe('dovetailCorners, half-blind (half-blind spec §4)', () => {
  beforeEach(() => setup(drawer()));
  const snap = () => JSON.stringify(worldParts(s().doc).map((b) => ({ id: b.id, position: b.position, length: b.length, width: b.width, thickness: b.thickness, dovetails: b.dovetails })));

  it('is ONE undo entry; Undo restores every part exactly, Redo re-applies it', () => {
    const before = snap();
    expect(s().dovetailCorners(IDS, 8, null, false, 'half-blind', 0.25)).toBeNull();
    expect(s().past.length).toBe(1);
    expect(part('f').dovetails!.every((d) => d.lap === 0.25)).toBe(true);
    const after = snap();
    expect(after).not.toBe(before);
    s().undo();
    expect(snap()).toBe(before);
    expect(JSON.stringify(worldParts(s().doc).map((b) => b.dovetails))).toBe(JSON.stringify(worldParts(drawer()).map((b) => b.dovetails)));
    s().redo();
    expect(snap()).toBe(after);
  });

  it('refuses a lap that is not more than 0 with the parse sentence, and while exploded', () => {
    expectRefused(() => s().dovetailCorners(IDS, 8, null, false, 'half-blind', 0), DOVETAIL_LAP_PARSE);
    s().setExplode(1);
    const before = s().doc;
    expect(s().dovetailCorners(IDS, 8, null, false, 'half-blind', 0.25)).toBeNull();
    expect(s().doc).toBe(before);
    s().setExplode(0);
  });
});

describe('dovetailCorners, lipped (lipped fronts spec §4)', () => {
  beforeEach(() => setup(drawer()));
  const snap = () => JSON.stringify(worldParts(s().doc).map((b) => ({ id: b.id, position: b.position, length: b.length, width: b.width, thickness: b.thickness, dovetails: b.dovetails })));

  it('is ONE undo entry; Undo restores every part exactly, Redo re-applies it', () => {
    const before = snap();
    expect(s().dovetailCorners(IDS, 8, null, false, 'lipped', null, 0.25)).toBeNull();
    expect(s().past.length).toBe(1);
    expect(part('f').dovetails!.every((d) => d.lip === 0.25)).toBe(true);
    const after = snap();
    expect(after).not.toBe(before);
    s().undo();
    expect(snap()).toBe(before);
    s().redo();
    expect(snap()).toBe(after);
  });

  it('a TYPED lip and All round are stored: lip 0.5 on every entry, lipEdges both on the pins (a dropped argument fails)', () => {
    expect(s().dovetailCorners(IDS, 8, null, false, 'lipped', null, 0.5, 'all')).toBeNull();
    for (const id of IDS) expect(part(id).dovetails!.every((d) => d.lip === 0.5)).toBe(true);
    for (const id of ['f', 'b']) expect(part(id).dovetails!.map((d) => d.lipEdges)).toEqual(['both', 'both']);
    for (const id of ['l', 'r']) expect(part(id).dovetails!.every((d) => !('lipEdges' in d))).toBe(true);
  });

  it('refuses a lip that is not more than 0 with the parse sentence, and does nothing while exploded', () => {
    expectRefused(() => s().dovetailCorners(IDS, 8, null, false, 'lipped', null, 0), DOVETAIL_LIP_PARSE);
    s().setExplode(1);
    const before = s().doc;
    expect(s().dovetailCorners(IDS, 8, null, false, 'lipped', null, 0.25)).toBeNull();
    expect(s().doc).toBe(before);
    s().setExplode(0);
  });
});

describe('removeDovetail (as removeTenon; fu 504: the JOINT, both ends)', () => {
  beforeEach(() => setup(dovetailed()));

  it('takes that end AND its partner\'s, one entry, one undo; the last ones leave no dovetails key (never [])', () => {
    const [a, b] = part('l').dovetails!;
    const before = s().doc;
    const fBefore = part('f').dovetails!.length + part('b').dovetails!.length;
    s().removeDovetail('l', a!.id);
    expect(part('l').dovetails).toEqual([b]);
    expect(s().past.length).toBe(1);
    // Exactly one of the Front's or the Back's ends went with it: the partner of `a`.
    expect(part('f').dovetails!.length + part('b').dovetails!.length).toBe(fBefore - 1);
    expect(part('r').dovetails).toHaveLength(2);   // the other side is not reached
    s().removeDovetail('l', b!.id);
    expect('dovetails' in part('l')).toBe(false);
    expect('dovetails' in (s().doc.boards.find((x) => x.id === 'l') as Board)).toBe(false);
    expect(part('f').dovetails!.length + part('b').dovetails!.length).toBe(fBefore - 2);
    expect(s().past.length).toBe(2);
    s().undo(); s().undo();
    expect(s().doc).toEqual(before);
  });

  it('a stale id, exploded or gesturing: nothing done', () => {
    const before = s().doc;
    s().removeDovetail('l', 'nope');
    s().removeDovetail('gone', 'nope');
    useStore.setState({ explode: 0.5 });
    s().removeDovetail('l', part('l').dovetails![0]!.id);
    useStore.setState({ explode: 0, gesturing: true });
    s().removeDovetail('l', part('l').dovetails![0]!.id);
    expect(s().doc).toBe(before);
    expect(s().past.length).toBe(0);
  });
});

describe('a dovetailed part refuses another feature\'s ADD (spec §3.6): lean and tenon `<part> has dovetails — remove them first.`; the four joint-clear kinds `…keep other features clear of the joint.`', () => {
  beforeEach(() => setup(dovetailed()));
  const NO = dovetailRemoveFirst('Side left');
  // Joints on featured parts (Task 4): the four kinds are judged by `notClear` now; each refusal below is the zone sentence,
  // and a feature clear of the zones is added (featuredJoints.store.test.ts).
  const CLEAR = dovetailMoveClear('Side left');

  it('addAngleCuts (a default miter reaches the end)', () => expectRefused(() => s().addAngleCuts('l', [defaultMiter(part('l'))]), CLEAR));
  it('addCurves (a notch in the zone)', () => expectRefused(() => s().addCurves('l', [archCurve({ through: 'thickness', along: 'length', side: 'min', from: 'min', start: 0.2, span: 6, rise: 1 })]), CLEAR));
  it('addProfiles (a roundover all round)', () => expectRefused(() => s().addProfiles('l', [profileOf(defaultProfile(part('l'), 'roundover'))!]), CLEAR));
  it('setBands (adding solid edging on the long edge); clearing is never refused', () => {
    // Iron-on tape is 0 thick and never judged (controller ruling); solid edging has wood.
    setup({ ...dovetailed(), bandTypes: [BUILT_IN_BAND, SOLID_EDGING] });
    expectRefused(() => s().setBands(['l'], [{ across: 'width', from: 'max' }], SOLID_EDGING.id), CLEAR);
    expect(s().setBands(['l'], [{ across: 'width', from: 'max' }], null)).toBeNull();
  });
  it('setLean (a lean); Clear is never refused', () => {
    expectRefused(() => s().setLean(['l'], { rake: 5 }), NO);
    expect(s().setLean(['l'], null)).toBeNull();
  });
  it('addTenon', () => expectRefused(() => s().addTenon('l', 'max', 0.25, 0.5), NO));
  it('boxJointCorners: the dovetailed end refuses (mixed corner joints R1, fu 503)', () =>
    expectRefused(() => s().boxJointCorners(IDS, 0.5, false), boxOnDovetailEnd('Front', 'length', 'min')));
});

describe('a cut or hole reaching a dovetailed end refuses (spec §3.6): `<part> has dovetails at that end — keep cuts and holes clear of the joint.`', () => {
  const CLEAR = dovetailMoveClear('Side left');

  it('addCut: the default dado (a quarter of the way along) lands in a short part\'s zone', () => {
    const tails: Dovetail = { id: 'd1', dim: 'length', end: 'min', role: 'tails', count: 1, slope: 8, pin: 0.25, depth: 0.75 };
    setup({ ...createDocument('T'), boards: [createBoard({ id: 's', name: 'Short', length: 2, width: 4, thickness: 0.5, dovetails: [tails] })] });
    expectRefused(() => s().addCut('s'), dovetailMoveClear('Short'));
    // The same default on a long dovetailed part is clear of its zones, and added.
    setup(dovetailed());
    expect(s().addCut('l')).toBeNull();
    expect(part('l').cuts).toHaveLength(1);
  });

  it('updateCut: an edit moving a dado into the zone refuses; one staying clear is taken', () => {
    const doc = dovetailed();
    setup({ ...doc, boards: doc.boards.map((b) => (b.id === 'l' ? { ...b, cuts: [dado(8)] } : b)) });
    expectRefused(() => s().updateCut('l', 'c1', { offset: 0.5 }), CLEAR);
    expectRefused(() => s().updateCut('l', 'c1', { offset: 16.5 }), CLEAR);
    expect(s().updateCut('l', 'c1', { offset: 16.25 })).toBeNull();   // [16.25, 16.75]: ends at the zone face
    expect(part('l').cuts[0]!.offset).toBe(16.25);
  });

  /** The drawer with Side left's bottom groove (along its length, end to end) carried through by the planner. */
  const grooved = () => {
    const groove = dado(0.5, { across: 'length', width: 0.25, depth: 0.25 });
    const doc0 = drawer();
    const doc1 = { ...doc0, boards: doc0.boards.map((b) => (b.id === 'l' ? { ...b, cuts: [groove] } : b)) };
    const plan = dovetailPlan(doc1, IDS, { slope: 8, count: null, swap: false });
    if (typeof plan === 'string') throw new Error(plan);
    setup(applyDovetails(doc1, plan));
    expect(part('l').cuts).toHaveLength(1);
  };

  // Fix round 1 (controller ruling): flipped from "any edit of it refuses" — a groove running straight THROUGH the end is
  // exempt (spec §3.6; the corner planner's ONE predicate, `cutRunsThrough`).
  it('updateCut: a depth edit of the carried groove is taken', () => {
    grooved();
    expect(s().updateCut('l', 'c1', { depth: 0.3 })).toBeNull();
    expect(part('l').cuts[0]!.depth).toBe(0.3);
    expect(s().past.length).toBe(1);
  });

  it('updateCut: an edit that stops the groove short inside the zone refuses', () => {
    grooved();
    expectRefused(() => s().updateCut('l', 'c1', { stopMin: 0.5 }), CLEAR);
    expectRefused(() => s().updateCut('l', 'c1', { stopMax: 0.25 }), CLEAR);
  });

  it('updateCut: a new through groove is accepted; a cut across the dovetail\'s run is not exempt', () => {
    const doc = dovetailed();
    setup({ ...doc, boards: doc.boards.map((b) => (b.id === 'l' ? { ...b, cuts: [dado(8)] } : b)) });
    expect(s().updateCut('l', 'c1', { across: 'length', offset: 0.5, width: 0.25 })).toBeNull();
    expect(part('l').cuts[0]!.across).toBe('length');
    // A dado across the width at the very end (a rabbet) meets the zone and does not run along the length: refused.
    expectRefusedAfter(() => s().updateCut('l', 'c1', { across: 'width', offset: 0, width: 0.5 }), CLEAR);
  });

  it('addHoleRows: a row whose hole touches the zone refuses; one clear of it is added', () => {
    setup(dovetailed());
    expectRefused(() => s().addHoleRows('l', [row(8), row(0.8)]), CLEAR);   // 0.8 - 0.125 = 0.675 < 3/4
    expect(s().addHoleRows('l', [row(8), row(1)])).toBeNull();
    expect(part('l').holes).toHaveLength(2);
  });

  it('updateHoleRow: an edit moving a row into the zone refuses', () => {
    setup(dovetailed());
    expect(s().addHoleRows('l', [row(8)])).toBeNull();
    const id = part('l').holes[0]!.id;
    useStore.setState({ past: [] });
    expectRefused(() => s().updateHoleRow('l', id, row(17)), CLEAR);
    expect(s().updateHoleRow('l', id, row(9))).toBeNull();
  });

  it('addStretcher: a socket in a dovetailed leg\'s zone refuses', () => {
    const doc0 = squareStoolDocument();
    // Every leg (one Shape) dovetailed at its bottom, 10" deep: the rung's sockets at 6" sit in the zone.
    const tall: Dovetail = { id: 'dl', dim: 'length', end: 'min', role: 'tails', count: 1, slope: 8, pin: 0.25, depth: 10 };
    setup(migrateDocument({ ...doc0, shapes: doc0.shapes.map((sh) => ({ ...sh, dovetails: [tall] })) }));
    const leg = (n: string) => worldParts(s().doc).find((b) => b.name === n)!;
    expect(leg('Front right').dovetails).toHaveLength(1);
    const before = s().doc;
    const r = s().addStretcher([leg('Front right').id, leg('Front left').id], 6, 1, 5 / 8);
    expect([dovetailMoveClear('Front right'), dovetailMoveClear('Front left')]).toContain(r);
    expect(s().doc).toBe(before);
    expect(s().past.length).toBe(0);
  });

  // fu 509: the three-way refusal read only the corners in the SELECTION, so a second action could dovetail a part's other
  // dimension (the drawer, then Side left's bottom edge to a board under it), leaving overlaps the checks reported. A part's
  // STORED dovetails on another dimension refuse the same way; a re-plan on the same dimension is untouched.
  it('a part already dovetailed on its length ends refuses a corner on its width end (three-way); nothing is written', () => {
    const floor = createBoard({ id: 'F', name: 'Floor', posture: 'flat', rotation: 0, length: 6, width: 17.5, thickness: 0.5, position: [0, -0.5, 0] });
    const doc = dovetailed();
    setup({ ...doc, boards: [...doc.boards, floor] });
    expect(part('l').dovetails!.map((d) => d.dim)).toEqual(['length', 'length']);
    expectRefused(() => s().dovetailCorners(['l', 'F'], 8, null, false), dovetailThreeWay('Side left'));
    // The same corner on a plain side is planned (the corner is real), and the drawer itself re-plans.
    setup({ ...drawer(), boards: [...drawer().boards, floor] });
    expect(s().dovetailCorners(['l', 'F'], 8, null, false)).toBeNull();
    setup(dovetailed());
    expect(s().dovetailCorners(IDS, 8, null, false)).toBeNull();
  });

  // fu 508: Fit the stretcher again re-bores in place; a socket the re-fit MOVES into a dovetailed leg's zone refuses as an
  // add does. The rung added on the upright stool bores at 6.82 (clear of a 6.3" zone); lowered 1", the re-fit would bore at 5.82.
  it('fitStretcher: a re-fit moving a socket into a dovetailed leg\'s zone refuses; one leaving it clear is taken', () => {
    const doc0 = clearedSquareStoolDocument();
    setup(doc0);
    const leg = (n: string) => worldParts(s().doc).find((b) => b.name === n)!;
    expect(s().addStretcher([leg('Front right').id, leg('Front left').id], 6, 1, 5 / 8)).toBeNull();
    const deep: Dovetail = { id: 'dl', dim: 'length', end: 'min', role: 'tails', count: 1, slope: 8, pin: 0.25, depth: 6.3 };
    const lowered = (by: number) => {
      const d = s().doc;
      return migrateDocument({
        ...d,
        shapes: d.shapes.map((sh) => ({ ...sh, dovetails: [deep] })),
        boards: d.boards.map((b) => (b.name.startsWith('Stretcher') ? { ...b, position: [b.position[0], b.position[1] - by, b.position[2]] as [number, number, number] } : b)),
      });
    };
    const base = s().doc;
    setup(lowered(1));
    const rung = () => worldParts(s().doc).find((b) => b.name.startsWith('Stretcher'))!;
    expect(leg('Front right').dovetails).toHaveLength(1);
    const before = s().doc;
    expect([dovetailMoveClear('Front right'), dovetailMoveClear('Front left')]).toContain(s().fitStretcher(rung().id));
    expect(s().doc).toBe(before);
    expect(s().past.length).toBe(0);
    // Lowered only 1/8": the sockets land at 6.70, still clear of the zone, and the re-fit is taken.
    setup(base);
    setup(lowered(0.125));
    expect(s().fitStretcher(rung().id)).toBeNull();
    expect(s().past.length).toBe(1);
  });

  it('boreLegSockets: a socket in the dovetailed seat\'s zone refuses', () => {
    const doc0 = stoolDocument();
    const tails: Dovetail = { id: 'ds', dim: 'length', end: 'min', role: 'tails', count: 1, slope: 8, pin: 0.25, depth: 7.5 };
    setup({ ...doc0, boards: doc0.boards.map((b) => (b.name === 'Seat' ? { ...b, dovetails: [tails] } : b)) });
    const seat = worldParts(s().doc).find((b) => b.name === 'Seat')!;
    expectRefused(() => s().boreLegSockets(seat.id, 1), dovetailMoveClear('Seat'));
  });

  it('boreLegSockets with Tenon the legs: fitting a round tenon to a dovetailed leg refuses with the add sentence', () => {
    const doc0 = stoolDocument();
    const tails: Dovetail = { id: 'dl', dim: 'length', end: 'min', role: 'tails', count: 1, slope: 8, pin: 0.25, depth: 1 };
    setup(migrateDocument({ ...doc0, shapes: doc0.shapes.map((sh) => ({ ...sh, dovetails: [tails] })) }));
    const seat = worldParts(s().doc).find((b) => b.name === 'Seat')!;
    const legNames = worldParts(s().doc).filter((b) => b.name !== 'Seat').map((b) => b.name);
    const before = s().doc;
    const r = s().boreLegSockets(seat.id, 1, true);
    expect(legNames.map(dovetailRemoveFirst)).toContain(r);
    expect(s().doc).toBe(before);
    expect(s().past.length).toBe(0);
    // Off (no leg touched), the seat's sockets are bored as ever: the legs' dovetails are not in the way.
    expect(s().boreLegSockets(seat.id, 1)).toBeNull();
    expect(s().past.length).toBe(1);
  });
});

describe('a cut in a lipped front\'s rabbet region refuses with the zone sentence (lipped fronts spec §3.4)', () => {
  /** The drawer lipped by the planner (not by the store under test). The front's pins (and their lip) are read off the part. */
  const lippedDrawer = (): SloydDocument => {
    const doc = drawer();
    const plan = dovetailPlan(doc, IDS, { slope: 8, count: null, swap: false, joint: 'lipped', lap: null });
    if (typeof plan === 'string') throw new Error(plan);
    const out = applyDovetails(doc, plan);
    const front = out.boards.find((b) => b.id === 'f')!;
    return { ...out, boards: out.boards.map((b) => (b === front ? { ...b, cuts: [dado(5, { width: 0.1 })] } : b)) };
  };
  it('updateCut: a dado past the joint\'s depth but inside depth + lip refuses; one past the whole run is taken', () => {
    setup(lippedDrawer());
    const pins = part('f').dovetails!.find((d) => d.end === 'min')!;
    expect(pins.lip).toBeGreaterThan(0);
    const mid = pins.depth + pins.lip! / 2;
    expect(mid).toBeGreaterThan(pins.depth);
    expectRefused(() => s().updateCut('f', 'c1', { offset: mid - 0.05 }), dovetailMoveClear('Front'));
    expect(s().updateCut('f', 'c1', { offset: pins.depth + pins.lip! + 0.01 })).toBeNull();
    expect(part('f').cuts[0]!.offset).toBe(pins.depth + pins.lip! + 0.01);
  });
});

describe('dovetailCorners on an uneven drawer (fu 485; uneven corners spec §3, Review Focus 3)', () => {
  /** The drawer with the Front 1" taller above the sides (7" on edge from y 0; the sides stay 6"). */
  const unevenDrawer = (): SloydDocument => {
    const d = drawer();
    return { ...d, boards: (d.boards as Board[]).map((b) => (b.id === 'f' ? { ...b, width: 7 } : b)) };
  };
  const snap = () => JSON.stringify(worldParts(s().doc).map((b) => ({ id: b.id, position: b.position, length: b.length, width: b.width, thickness: b.thickness, cuts: b.cuts, dovetails: b.dovetails })));
  beforeEach(() => setup(unevenDrawer()));

  it('is ONE undo entry carrying the Front\'s margin; Undo restores every part exactly, Redo re-applies it', () => {
    const before = snap();
    const docBefore = s().doc;
    expect(s().dovetailCorners(IDS, 8, null, false)).toBeNull();
    expect(s().past.length).toBe(1);
    expect(part('f').dovetails!.every((d) => d.plainMax === 1 && !('plainMin' in d))).toBe(true);
    for (const id of ['l', 'r', 'b']) expect(part(id).dovetails!.every((d) => !('plainMin' in d) && !('plainMax' in d))).toBe(true);
    const after = snap();
    const docAfter = s().doc;
    expect(after).not.toBe(before);
    s().undo();
    expect(snap()).toBe(before);
    expect(s().doc).toEqual(docBefore);
    s().redo();
    expect(snap()).toBe(after);
    expect(s().doc).toEqual(docAfter);
  });

  it('refused while exploded and while gesturing: null, the document untouched, no entry', () => {
    const before = s().doc;
    useStore.setState({ explode: 0.5 });
    expect(s().dovetailCorners(IDS, 8, null, false)).toBeNull();
    useStore.setState({ explode: 0, gesturing: true });
    expect(s().dovetailCorners(IDS, 8, null, false)).toBeNull();
    expect(s().doc).toBe(before);
    expect(s().past.length).toBe(0);
  });

  it('half-blind on the uneven drawer: one entry, Undo and Redo exact', () => {
    const before = snap();
    expect(s().dovetailCorners(IDS, 8, null, false, 'half-blind', 0.25)).toBeNull();
    expect(s().past.length).toBe(1);
    expect(part('f').dovetails!.every((d) => d.lap === 0.25 && d.plainMax === 1)).toBe(true);
    const after = snap();
    s().undo();
    expect(snap()).toBe(before);
    s().redo();
    expect(snap()).toBe(after);
  });

  it('Duplicate and Group keep the margins (fresh ids on the copy)', () => {
    expect(s().dovetailCorners(IDS, 8, null, false)).toBeNull();
    const margins = (id: string) => part(id).dovetails!.map(({ id: _i, ...rest }) => rest);
    const want = margins('f');
    s().duplicateBoards(['f']);
    const copy = worldParts(s().doc).find((b) => b.name !== 'Front' && b.id !== 'b' && b.id !== 'l' && b.id !== 'r' && b.id !== 'f')!;
    expect(copy.dovetails!.map(({ id: _i, ...rest }) => rest)).toEqual(want);
    expect(copy.dovetails!.some((d) => (part('f').dovetails ?? []).some((o) => o.id === d.id))).toBe(false);
    useStore.setState({ selectedIds: IDS });
    s().groupSelected();
    const grouped = worldParts(s().doc).find((b) => b.name.endsWith('Front'))!;
    expect(grouped.dovetails!.map(({ id: _i, ...rest }) => rest)).toEqual(want);
    expect(grouped.width).toBe(7);
  });
});
