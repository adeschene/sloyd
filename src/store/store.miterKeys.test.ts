import { beforeEach, describe, expect, it } from 'vitest';
import { useStore } from './store';
import { createBoard, createDocument, worldParts } from '../document/document';
import { sharedOf } from '../document/links';
import { mirrorDim } from '../document/frames';
import { mirrorMiterKeys, withMiterKeys } from '../document/miterKeys';
import { miterCut } from '../document/angleCuts';
import type { BandType, Board, HoleRow, MiterKey, ShapedBoard, SloydDocument } from '../document/document';
import { keyPrism } from '../document/miterKeys';
import { miterKeyFaults } from '../document/miterKeyFaults';
import { keyFaultSentence, splineKeysInTheWay } from '../document/keyText';
import { boxPlainStock } from '../document/boxJointText';
import { dovetailPlainStock } from '../document/dovetailText';
import { splinePlan } from '../document/splines';
import { frameParts, FRAME } from '../document/splineFixtures';
import type { V3 } from '../document/angleCuts';

/** Keyed miters Task 2 (spec §3 "Links", inv 45): `miterKeys` is SHARED, never in a shape-mate's patch (fu 505/672's list),
 *  and copied with fresh ids by Duplicate (inv 33). */
const s = () => useStore.getState();
const lo: MiterKey = { id: 'k1', end: 'min', line: 'thickness', from: 'min', at: 0.25, kerf: 0.125, depth: 0.375 };
const hi: MiterKey = { ...lo, id: 'k2', end: 'max', from: 'max', at: 0.125 };
/** A frame rail mitered at both ends (each miter slopes along width; the corner's edge runs along thickness). */
const side = (over: Partial<Board> = {}): Board => {
  const b = createBoard({ id: 'a', name: 'Side', length: 20, width: 2.5, thickness: 0.75, ...over });
  return { ...b, angleCuts: [
    { id: 'm1', ...miterCut({ end: 'min', across: 'width', longSide: 'min', ratio: 1 }, b) },
    { id: 'm2', ...miterCut({ end: 'max', across: 'width', longSide: 'min', ratio: 1 }, b) },
  ] };
};
const setup = (doc: SloydDocument) => {
  useStore.setState({ doc, selectedIds: [], past: [], future: [], tool: 'select', grabbed: null, tapeAnchor: null, tapeHover: null, explode: 0, gesturing: false, gestureSnapshotTaken: false });
};

beforeEach(() => setup({ ...createDocument('T'), boards: [withMiterKeys(side(), [lo, hi])] }));

describe('miterKeys through the store', () => {
  it('Duplicate: the copy\'s kerf ids are fresh, its values equal, no object shared; a key-free copy has no key', () => {
    s().duplicateBoards(['a']);
    const [src, copy] = s().doc.boards as Board[];
    expect(copy!.miterKeys!.map(({ id: _id, ...rest }) => rest)).toEqual(src!.miterKeys!.map(({ id: _id, ...rest }) => rest));
    const ids = copy!.miterKeys!.map((x) => x.id);
    expect(ids.some((id) => id === 'k1' || id === 'k2')).toBe(false);
    expect(new Set(ids).size).toBe(2);
    expect(copy!.miterKeys).not.toBe(src!.miterKeys);
    expect(copy!.miterKeys![0]).not.toBe(src!.miterKeys![0]);
    setup({ ...createDocument('T'), boards: [side()] });
    s().duplicateBoards(['a']);
    expect(s().doc.boards.map((b) => 'miterKeys' in b)).toEqual([false, false]);
  });

  it('linkBoards: stored ONCE on the Shape, a copy per user', () => {
    setup({ ...createDocument('T'), boards: [withMiterKeys(side(), [lo, hi]), side({ id: 'b', name: 'Side 2', position: [0, 0, 10] })] });
    s().linkBoards(['a', 'b']);
    const doc = s().doc;
    expect(doc.shapes).toHaveLength(1);
    expect(doc.shapes[0]!.miterKeys).toEqual([lo, hi]);
    expect(doc.boards.map((b) => 'miterKeys' in b)).toEqual([false, false]);
    const users = worldParts(doc);
    expect(users.map((u) => u.miterKeys)).toEqual([[lo, hi], [lo, hi]]);
    expect(users[0]!.miterKeys![0]).not.toBe(users[1]!.miterKeys![0]);
  });
});

describe('miterKeys across a mirrored link: never in a shape-mate\'s patch (fu 505/672)', () => {
  const mirroredDoc = (): SloydDocument => ({
    ...createDocument('Mirrored'),
    shapes: [{ id: 's1', ...sharedOf(withMiterKeys(side(), [lo, hi])) }],
    boards: [
      { id: 'a', name: 'Left', position: [0, 0, 0], rotation: 0, shape: 's1' } satisfies ShapedBoard,
      { id: 'b', name: 'Right', position: [40, 0, 0], rotation: 0, shape: 's1', mirrored: true } satisfies ShapedBoard,
    ],
  });
  const shape = () => s().doc.shapes[0]!;
  const occ = (id: string) => worldParts(s().doc).find((b) => b.id === id)!;

  it('updateBoard with a kerfs patch on the MIRRORED user does not throw; the Shape gets it lowered, every user agrees', () => {
    s().replaceDocument(mirroredDoc());
    const edited = occ('b').miterKeys!.map((x) => (x.id === 'k1' ? { ...x, depth: 0.5 } : x));
    expect(() => s().updateBoard('b', { miterKeys: edited })).not.toThrow();
    expect(shape().miterKeys).toEqual([{ ...lo, depth: 0.5 }, hi]);
    expect(occ('b').miterKeys).toEqual(edited);
    expect(occ('a').miterKeys).toEqual(shape().miterKeys);
  });

  it('updateBoard with a kerfs patch on the unmirrored user: the mirrored mate reads it flipped', () => {
    s().replaceDocument(mirroredDoc());
    const edited = occ('a').miterKeys!.map((x) => (x.id === 'k2' ? { ...x, depth: 0.5 } : x));
    expect(() => s().updateBoard('a', { miterKeys: edited })).not.toThrow();
    expect(shape().miterKeys).toEqual(edited);
    expect(occ('b').miterKeys).toEqual(mirrorMiterKeys(edited, mirrorDim(occ('b'))));
  });

  it('a removal through updateBoard writes no key on the Shape or any user', () => {
    s().replaceDocument(mirroredDoc());
    s().updateBoard('b', { miterKeys: [] });
    expect('miterKeys' in shape()).toBe(false);
    expect(worldParts(s().doc).every((p) => !('miterKeys' in p))).toBe(true);
  });
});

/*
 * Keyed miters Task 4 (spec §4, §9, C12, C15 there): an authoring action that ADDS a fault to a kerf is refused before edit()
 * with `keyFaultSentence` (every action SM-R4 guards for slots, through the one `slotRefusal`); a resize is not (the fault is
 * KEPT); a keyed part takes no box joint or dovetail; Spline the miters refuses a keyed end.
 */
describe('the kerf guards on other edits (spec §4)', () => {
  const KERF: MiterKey = { id: 'k1', end: 'max', line: 'thickness', from: 'min', at: 0.3125, kerf: 0.125, depth: 0.5 };
  const plain = (): Board => {
    const b = createBoard({ id: 'a', name: 'Rail', length: 20, width: 2.5, thickness: 0.75 });
    return { ...b, angleCuts: [{ id: 'm', ...miterCut({ end: 'max', across: 'width', longSide: 'min', ratio: 1 }, b) }] };
  };
  const keyed = (): Board => withMiterKeys(plain(), [KERF]);
  const SOLID: BandType = { id: 'bt-solid', name: 'Maple edging', kind: 'solid', thickness: 1.25, lengthAllowance: 0.5, material: 'maple', widthAllowance: 0.0625 };
  beforeEach(() => setup({ ...createDocument('T'), bandTypes: [SOLID], boards: [keyed()] }));
  const centre = (): V3 => {
    const p = keyPrism(keyed(), KERF)!;
    const all = [...p.near, ...p.far];
    return [0, 1, 2].map((i) => all.reduce((a, q) => a + q[i]!, 0) / all.length) as V3;
  };
  const refused = (run: () => string | null | undefined, sentence: string) => {
    const before = s().doc;
    expect(run()).toBe(sentence);
    expect(s().doc).toBe(before);
    expect(s().past.length).toBe(0);
  };
  const MEETS = keyFaultSentence('Rail', 'meets');

  it('the fixture kerf is fault-free', () => {
    expect(miterKeyFaults(keyed(), KERF, [SOLID])).toEqual([]);
  });

  it('addHoleRows: a bore into the kerf is refused with the kerf sentence (the same row on the key-free part is taken)', () => {
    const [cx, cy] = centre();
    const row: Omit<HoleRow, 'id'> = { face: 'thickness', from: 'max', diameter: 0.1, depth: 'through', along: 'length', alongFrom: 'min', station: cx, count: 1, pitch: 0, acrossFrom: 'min', inset: cy };
    refused(() => s().addHoleRows('a', [row]), MEETS);
    expect(s().addHoleRows('a', [{ ...row, station: 5 }])).toBeNull();
    expect(s().past.length).toBe(1);
    setup({ ...createDocument('T'), bandTypes: [SOLID], boards: [plain()] });
    expect(s().addHoleRows('a', [row])).toBeNull();
  });

  it('setBands: edging on the kerf\'s own end is refused; a thin strip on the far edge is not', () => {
    refused(() => s().setBands(['a'], [{ across: 'length', from: 'max' }], SOLID.id), MEETS);
    expect(s().setBands(['a'], [{ across: 'width', from: 'max' }], SOLID.id)).toBeNull();
  });

  it('addTenon: a round tenon on the keyed end is refused', () => {
    refused(() => s().addTenon('a', 'max', 0.5, 3), MEETS);
  });

  it('a resize that faults a kerf is NOT refused: the fault is kept', () => {
    expect(s().updateBoards(['a'], { thickness: 0.375 })).toBeUndefined();
    const after = worldParts(s().doc).find((b) => b.id === 'a')!;
    expect(after.thickness).toBe(0.375);
    expect(after.miterKeys).toEqual([KERF]);
    expect(miterKeyFaults(after, after.miterKeys![0]!, [SOLID])).toContain('off-face');
  });

  it('Spline the miters works round a kerf (fu 802) and refuses one that leaves no run; the key-free frame plans', () => {
    const AUTO = { count: 1, kerf: null, depth: null, stops: [null, null] as [null, null], through: false, material: null };
    const parts = frameParts();
    const L = parts.find((b) => b.id === 'L')!;
    const kerf: MiterKey = { id: 'k', end: 'max', line: 'thickness', from: 'min', at: 0.25, kerf: 0.125, depth: 0.25 };
    const keyedDoc = (k: MiterKey) => ({ ...createDocument('Frame'), boards: parts.map((b) => (b.id === 'L' ? withMiterKeys(L, [k]) : b)) });
    expect(typeof splinePlan(keyedDoc(kerf), FRAME, AUTO)).not.toBe('string');
    expect(splinePlan(keyedDoc({ ...kerf, depth: 1.75 }), FRAME, AUTO)).toBe(splineKeysInTheWay('Left', 'max'));
    expect(splineKeysInTheWay('Left', 'max')).toBe('The key kerfs in the miter at Left\'s length max end leave no room for the spline — remove the keys, spline the miter, then key it again.');
    expect(typeof splinePlan({ ...createDocument('Frame'), boards: parts }, FRAME, AUTO)).not.toBe('string');
  });
});

describe('C15 there: a keyed part takes no box joint or dovetail', () => {
  /** The dovetail tests' drawer: Front/Back on edge between the sides. Side left carries a kerf (judged by presence only). */
  function drawer(keyedSide: boolean): SloydDocument {
    const h = 6, tS = 0.5, tFB = 0.75, iw = 12, id = 16;
    const fb = (i: string, name: string, z: number) => createBoard({ id: i, name, posture: 'on-edge', rotation: 0, length: iw, width: h, thickness: tFB, position: [tS, 0, z] });
    const side = (i: string, name: string, x: number) => createBoard({ id: i, name, posture: 'on-edge', rotation: 90, length: id + 2 * tFB, width: h, thickness: tS, position: [x, 0, 0] });
    const left = side('l', 'Side left', 0);
    return { ...createDocument('Drawer'), boards: [fb('f', 'Front', 0), fb('b', 'Back', id + tFB), keyedSide ? withMiterKeys(left, [lo]) : left, side('r', 'Side right', iw + tS)] };
  }
  const IDS = ['f', 'b', 'l', 'r'];
  const refused = (run: () => string | null, sentence: string) => {
    const before = s().doc;
    expect(run()).toBe(sentence);
    expect(s().doc).toBe(before);
    expect(s().past.length).toBe(0);
  };
  it('boxJointCorners: refused with the plain-stock sentence naming the keys; the key-free drawer joins', () => {
    setup(drawer(true));
    refused(() => s().boxJointCorners(IDS, 0.5, false), boxPlainStock('Side left', 'miter keys'));
    expect(boxPlainStock('Side left', 'miter keys')).toBe('Side left has miter keys — box joints work on plain stock for now.');
    setup(drawer(false));
    expect(s().boxJointCorners(IDS, 0.5, false)).toBeNull();
  });
  it('dovetailCorners: likewise', () => {
    setup(drawer(true));
    refused(() => s().dovetailCorners(IDS, 8, null, false), dovetailPlainStock('Side left', 'miter keys'));
    expect(dovetailPlainStock('Side left', 'miter keys')).toBe('Side left has miter keys — dovetails work on plain stock for now.');
    setup(drawer(false));
    expect(s().dovetailCorners(IDS, 8, null, false)).toBeNull();
  });
});
