import { beforeEach, describe, expect, it } from 'vitest';
import { useStore } from './store';
import { createBoard, createDocument, worldParts } from '../document/document';
import { sharedOf } from '../document/links';
import { mirrorDim } from '../document/frames';
import { mirrorMiterSlots, slotPrism, withMiterSlots } from '../document/miterSlots';
import { miterSlotFaults } from '../document/miterSlotFaults';
import { slotFaultSentence } from '../document/splineText';
import { miterCut, type V3 } from '../document/angleCuts';
import { boxPlainStock } from '../document/boxJointText';
import { dovetailPlainStock } from '../document/dovetailText';
import type { BandType, Board, HoleRow, MiterSlot, Mortise, ProfileCut, ShapedBoard, SloydDocument } from '../document/document';
import { archCurve } from '../document/curves';

/** Splined miters Task 2 (spec §3 "Links", inv 45): `miterSlots` is SHARED, never in a shape-mate's patch (fu 505/672), and
 *  copied with fresh ids by Duplicate (inv 33). */
const s = () => useStore.getState();
const lo: MiterSlot = { id: 'k1', end: 'min', stationFrom: 'min', station: 0.5, long: 2, insetFrom: 'min', inset: 0.25, short: 0.125, depth: 0.25 };
const hi: MiterSlot = { ...lo, id: 'k2', end: 'max', stationFrom: 'max', station: 1 };
const side = (over: Partial<Board> = {}) => createBoard({ id: 'a', name: 'Side', length: 20, width: 6, thickness: 0.75, ...over });
const setup = (doc: SloydDocument) => {
  useStore.setState({ doc, selectedIds: [], past: [], future: [], tool: 'select', grabbed: null, tapeAnchor: null, tapeHover: null, explode: 0, gesturing: false, gestureSnapshotTaken: false });
};

beforeEach(() => setup({ ...createDocument('T'), boards: [withMiterSlots(side(), [lo, hi])] }));

describe('miterSlots through the store', () => {
  it('Duplicate: the copy\'s slot ids are fresh, its values equal, no object shared; a slot-free copy has no key', () => {
    s().duplicateBoards(['a']);
    const [src, copy] = s().doc.boards as Board[];
    expect(copy!.miterSlots!.map(({ id: _id, ...rest }) => rest)).toEqual(src!.miterSlots!.map(({ id: _id, ...rest }) => rest));
    const ids = copy!.miterSlots!.map((x) => x.id);
    expect(ids.some((id) => id === 'k1' || id === 'k2')).toBe(false);
    expect(new Set(ids).size).toBe(2);
    expect(copy!.miterSlots).not.toBe(src!.miterSlots);
    expect(copy!.miterSlots![0]).not.toBe(src!.miterSlots![0]);
    setup({ ...createDocument('T'), boards: [side()] });
    s().duplicateBoards(['a']);
    expect(s().doc.boards.map((b) => 'miterSlots' in b)).toEqual([false, false]);
  });

  it('linkBoards: stored ONCE on the Shape, a copy per user', () => {
    setup({ ...createDocument('T'), boards: [withMiterSlots(side(), [lo, hi]), side({ id: 'b', name: 'Side 2', position: [0, 0, 10] })] });
    s().linkBoards(['a', 'b']);
    const doc = s().doc;
    expect(doc.shapes).toHaveLength(1);
    expect(doc.shapes[0]!.miterSlots).toEqual([lo, hi]);
    expect(doc.boards.map((b) => 'miterSlots' in b)).toEqual([false, false]);
    const users = worldParts(doc);
    expect(users.map((u) => u.miterSlots)).toEqual([[lo, hi], [lo, hi]]);
    expect(users[0]!.miterSlots![0]).not.toBe(users[1]!.miterSlots![0]);
  });
});

describe('miterSlots across a mirrored link: never in a shape-mate\'s patch (fu 505/672)', () => {
  const mirroredDoc = (): SloydDocument => ({
    ...createDocument('Mirrored'),
    shapes: [{ id: 's1', ...sharedOf(withMiterSlots(side(), [lo, hi])) }],
    boards: [
      { id: 'a', name: 'Left', position: [0, 0, 0], rotation: 0, shape: 's1' } satisfies ShapedBoard,
      { id: 'b', name: 'Right', position: [40, 0, 0], rotation: 0, shape: 's1', mirrored: true } satisfies ShapedBoard,
    ],
  });
  const shape = () => s().doc.shapes[0]!;
  const occ = (id: string) => worldParts(s().doc).find((b) => b.id === id)!;

  it('updateBoard with a slots patch on the MIRRORED user does not throw; the Shape gets it lowered, every user agrees', () => {
    s().replaceDocument(mirroredDoc());
    const edited = occ('b').miterSlots!.map((x) => (x.id === 'k1' ? { ...x, depth: 0.375 } : x));
    expect(() => s().updateBoard('b', { miterSlots: edited })).not.toThrow();
    expect(shape().miterSlots).toEqual([{ ...lo, depth: 0.375 }, hi]);
    expect(occ('b').miterSlots).toEqual(edited);
    expect(occ('a').miterSlots).toEqual(shape().miterSlots);
  });

  it('updateBoard with a slots patch on the unmirrored user: the mirrored mate reads it flipped', () => {
    s().replaceDocument(mirroredDoc());
    const edited = occ('a').miterSlots!.map((x) => (x.id === 'k2' ? { ...x, depth: 0.375 } : x));
    expect(() => s().updateBoard('a', { miterSlots: edited })).not.toThrow();
    expect(shape().miterSlots).toEqual(edited);
    expect(occ('b').miterSlots).toEqual(mirrorMiterSlots(edited, mirrorDim(occ('b'))));
  });

  it('a removal through updateBoard writes no key on the Shape or any user', () => {
    s().replaceDocument(mirroredDoc());
    s().updateBoard('b', { miterSlots: [] });
    expect('miterSlots' in shape()).toBe(false);
    expect(worldParts(s().doc).every((p) => !('miterSlots' in p))).toBe(true);
  });
});

/*
 * Splined miters Task 4 (spec §4, C15): an authoring action that ADDS a fault to a slot is refused before edit() with
 * `slotFaultSentence`; a resize is not (the fault is KEPT); a slotted part takes no box joint or dovetail.
 */
describe('the slot guards on other edits (spec §4)', () => {
  const FRAME_SLOT: MiterSlot = { id: 'k1', end: 'max', stationFrom: 'max', station: 1, long: 0.5, insetFrom: 'min', inset: 0.3125, short: 0.125, depth: 0.25 };
  const framePart = (): Board => {
    const b = createBoard({ id: 'a', name: 'Rail', length: 20, width: 2.5, thickness: 0.75 });
    return withMiterSlots({ ...b, angleCuts: [{ id: 'm', ...miterCut({ end: 'max', across: 'width', longSide: 'min', ratio: 1 }, b) }] }, [FRAME_SLOT]);
  };
  const SOLID: BandType = { id: 'bt-solid', name: 'Maple edging', kind: 'solid', thickness: 1.25, lengthAllowance: 0.5, material: 'maple', widthAllowance: 0.0625 };
  beforeEach(() => setup({ ...createDocument('T'), bandTypes: [SOLID], boards: [framePart()] }));
  const centre = (): V3 => {
    const p = slotPrism(framePart(), FRAME_SLOT)!;
    const all = [...p.mouth, ...p.floor];
    return [0, 1, 2].map((i) => all.reduce((a, q) => a + q[i]!, 0) / all.length) as V3;
  };
  const refused = (run: () => string | null | undefined, sentence: string) => {
    const before = s().doc;
    expect(run()).toBe(sentence);
    expect(s().doc).toBe(before);
    expect(s().past.length).toBe(0);
  };
  const MEETS = slotFaultSentence('Rail', 'meets');

  it('the fixture slot is fault-free', () => {
    expect(miterSlotFaults(framePart(), FRAME_SLOT, [SOLID])).toEqual([]);
  });

  it('addHoleRows: a bore into the slot is refused with the slot sentence; one clear of it is not', () => {
    const [cx, cy] = centre();
    const row: Omit<HoleRow, 'id'> = { face: 'thickness', from: 'max', diameter: 0.25, depth: 'through', along: 'length', alongFrom: 'min', station: cx, count: 1, pitch: 0, acrossFrom: 'min', inset: cy };
    refused(() => s().addHoleRows('a', [row]), MEETS);
    expect(s().addHoleRows('a', [{ ...row, station: 5 }])).toBeNull();
    expect(s().past.length).toBe(1);
  });

  it('updateHoleRow: moving a clear bore into the slot is refused', () => {
    const [cx, cy] = centre();
    const row: HoleRow = { id: 'h', face: 'thickness', from: 'max', diameter: 0.25, depth: 'through', along: 'length', alongFrom: 'min', station: 5, count: 1, pitch: 0, acrossFrom: 'min', inset: cy };
    setup({ ...createDocument('T'), bandTypes: [SOLID], boards: [{ ...framePart(), holes: [row] }] });
    const { id: _id, ...next } = row;
    refused(() => s().updateHoleRow('a', 'h', { ...next, station: cx }), MEETS);
  });

  it('updateCut: moving a dado into the slot is refused (addCut places its dado a quarter along, clear of it)', () => {
    expect(s().addCut('a')).toBeNull();
    const cut = worldParts(s().doc).find((b) => b.id === 'a')!.cuts[0]!;
    const n = s().past.length;
    const before = s().doc;
    expect(s().updateCut('a', cut.id, { offset: centre()[0] - 0.25 })).toBe(MEETS);
    expect(s().doc).toBe(before);
    expect(s().past.length).toBe(n);
  });

  it('setBands: a thick solid edging reaching the slot is refused; a thin tape is not', () => {
    refused(() => s().setBands(['a'], [{ across: 'width', from: 'max' }], SOLID.id), MEETS);
    expect(s().setBands(['a'], [{ across: 'width', from: 'min' }], SOLID.id)).toBeNull();
  });

  it('addMortise: a mortise into the slot is refused', () => {
    const [cx, cy] = centre();
    refused(() => s().addMortise('a', { face: 'thickness', from: 'max', along: 'length', alongFrom: 'min', station: cx - 0.25, acrossFrom: 'min', inset: cy - 0.1, long: 0.5, short: 0.2, depth: 0.6 }), MEETS);
  });

  it('addRectTenon: a tenon on the slotted end (its zone takes the slot) is refused, the check agreeing', () => {
    const t = { length: 1, width: 1, thickness: 0.25, widthOffset: 0, thicknessOffset: 0 };
    const sentence = s().addRectTenonCheck('a', 'max', t);
    expect(sentence).not.toBeNull();
    refused(() => s().addRectTenon('a', 'max', t), sentence!);
  });

  it('addCut: the default dado (a quarter along) into a slot on a wide part\'s min-end miter is refused', () => {
    const b0 = createBoard({ id: 'c', name: 'Wide', length: 20, width: 8, thickness: 0.75 });
    const wide = { ...b0, angleCuts: [{ id: 'm', ...miterCut({ end: 'min', across: 'width', longSide: 'min', ratio: 1 }, b0) }] };
    // The first station whose prism's box overlaps the dado's run (length [5, 5.75]) and is fault-free.
    const slot = [...Array(40).keys()].map((i): MiterSlot => ({ id: 'k', end: 'min', stationFrom: 'min', station: 0.25 * (i + 1), long: 0.5, insetFrom: 'max', inset: 0.0625, short: 0.125, depth: 0.25 }))
      .find((k) => { const p = slotPrism(wide, k)!; const ls = [...p.mouth, ...p.floor].map((q) => q[0]); return Math.max(...ls) > 5.1 && Math.min(...ls) < 5.65 && miterSlotFaults(wide, k).length === 0; })!;
    expect(slot).toBeDefined();
    setup({ ...createDocument('T'), boards: [withMiterSlots(wide, [slot])] });
    refused(() => s().addCut('c'), slotFaultSentence('Wide', 'meets'));
  });

  it('addAngleCuts: a chamfer over the slot\'s mouth is refused (off-face)', () => {
    const chamfer = { kind: 'chamfer' as const, face: 'thickness' as const, from: 'max' as const, along: 'length' as const, alongFrom: 'max' as const, points: [[0, 0.7], [3, 0]] as [[number, number], [number, number]] };
    refused(() => s().addAngleCuts('a', [chamfer]), slotFaultSentence('Rail', 'off-face'));
  });

  it('updateAngleCut: turning the face\'s miter into a bevel is refused (no-miter)', () => {
    const { id: _id, ...m } = framePart().angleCuts[0]!;
    refused(() => s().updateAngleCut('a', 'm', { ...m, kind: 'bevel' }), slotFaultSentence('Rail', 'no-miter'));
  });

  it('addTenon: a round tenon on the slotted end is refused', () => {
    refused(() => s().addTenon('a', 'max', 0.5, 3), MEETS);
  });

  it('updateMortise: moving a clear mortise into the slot is refused', () => {
    const [cx, cy] = centre();
    const m: Mortise = { id: 'mo', face: 'thickness', from: 'max', along: 'length', alongFrom: 'min', station: 5, acrossFrom: 'min', inset: cy - 0.1, long: 0.5, short: 0.2, depth: 0.6 };
    setup({ ...createDocument('T'), bandTypes: [SOLID], boards: [{ ...framePart(), mortises: [m] }] });
    refused(() => s().updateMortise('a', 'mo', { station: cx - 0.25, inset: m.inset, long: m.long, short: m.short, depth: m.depth }), MEETS);
  });

  it('addCurves / updateCurve: an arch on the long edge whose waste takes the slot is refused', () => {
    const box = (() => { const p = slotPrism(framePart(), FRAME_SLOT)!; return [...p.mouth, ...p.floor].map((q) => q[0]); })();
    const arch = (start: number) => archCurve({ through: 'thickness', along: 'length', side: 'max', from: 'min', start, span: 4, rise: 1.2 });
    const mid = (Math.min(...box) + Math.max(...box)) / 2;
    refused(() => s().addCurves('a', [arch(mid - 2)]), MEETS);
    setup({ ...createDocument('T'), bandTypes: [SOLID], boards: [{ ...framePart(), curves: [{ id: 'cv', ...arch(3) }] }] });
    refused(() => s().updateCurve('a', 'cv', arch(mid - 2)), MEETS);
  });

  it('addProfiles / updateProfile: a cove on the long edge reaching a slot near it is refused', () => {
    const near: MiterSlot = { ...FRAME_SLOT, station: 2.6, inset: 0.0625 };
    const part = withMiterSlots(framePart(), [near]);
    expect(miterSlotFaults(part, near)).toEqual([]);
    const ls = (() => { const p = slotPrism(part, near)!; return [...p.mouth, ...p.floor].map((q) => q[0]); })();
    const side = { across: 'width' as const, from: 'min' as const };
    const cove = (from: number, to: number): Omit<ProfileCut, 'id'> => ({ face: 'min', kind: 'cove', size: 0.5, fillet: 0, facing: 'face', run: { start: { side, from: 'min', at: from }, end: { side, from: 'min', at: to } } });
    setup({ ...createDocument('T'), boards: [part] });
    refused(() => s().addProfiles('a', [cove(Math.min(...ls) - 1, Math.max(...ls) - 0.05)]), MEETS);
    setup({ ...createDocument('T'), boards: [{ ...part, profiles: [{ id: 'pf', ...cove(2, 6) }] }] });
    refused(() => s().updateProfile('a', 'pf', cove(Math.min(...ls) - 1, Math.max(...ls) - 0.05)), MEETS);
  });

  it('a resize that faults a slot is NOT refused: the fault is kept and listed', () => {
    expect(s().updateBoards(['a'], { thickness: 0.375 })).toBeUndefined();
    const after = worldParts(s().doc).find((b) => b.id === 'a')!;
    expect(after.thickness).toBe(0.375);
    expect(after.miterSlots).toEqual([FRAME_SLOT]);
    expect(miterSlotFaults(after, after.miterSlots![0]!, [SOLID])).toContain('off-face');
  });
});

describe('C15: a slotted part takes no box joint or dovetail (an end move would leave its slots behind, as mortises)', () => {
  /** The dovetail tests' drawer: Front/Back on edge between the sides. Side left carries a slot (judged by presence only). */
  function drawer(slotted: boolean): SloydDocument {
    const h = 6, tS = 0.5, tFB = 0.75, iw = 12, id = 16;
    const fb = (i: string, name: string, z: number) => createBoard({ id: i, name, posture: 'on-edge', rotation: 0, length: iw, width: h, thickness: tFB, position: [tS, 0, z] });
    const side = (i: string, name: string, x: number) => createBoard({ id: i, name, posture: 'on-edge', rotation: 90, length: id + 2 * tFB, width: h, thickness: tS, position: [x, 0, 0] });
    const left = side('l', 'Side left', 0);
    return { ...createDocument('Drawer'), boards: [fb('f', 'Front', 0), fb('b', 'Back', id + tFB), slotted ? withMiterSlots(left, [lo]) : left, side('r', 'Side right', iw + tS)] };
  }
  const IDS = ['f', 'b', 'l', 'r'];
  const refused = (run: () => string | null, sentence: string) => {
    const before = s().doc;
    expect(run()).toBe(sentence);
    expect(s().doc).toBe(before);
    expect(s().past.length).toBe(0);
  };
  it('boxJointCorners: refused with the plain-stock sentence naming the slots; the slot-free drawer joins', () => {
    setup(drawer(true));
    refused(() => s().boxJointCorners(IDS, 0.5, false), boxPlainStock('Side left', 'miter slots'));
    expect(boxPlainStock('Side left', 'miter slots')).toBe('Side left has spline slots — box joints work on plain stock for now.');
    setup(drawer(false));
    expect(s().boxJointCorners(IDS, 0.5, false)).toBeNull();
  });
  it('dovetailCorners: likewise', () => {
    setup(drawer(true));
    refused(() => s().dovetailCorners(IDS, 8, null, false), dovetailPlainStock('Side left', 'miter slots'));
    expect(dovetailPlainStock('Side left', 'miter slots')).toBe('Side left has spline slots — dovetails work on plain stock for now.');
    setup(drawer(false));
    expect(s().dovetailCorners(IDS, 8, null, false)).toBeNull();
  });
});
