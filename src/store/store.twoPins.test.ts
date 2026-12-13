import { beforeEach, describe, expect, it } from 'vitest';
import { useStore } from './store';
import type { Board, Shape, SloydDocument, StoredBoard } from '../document/types';
import { SHARED_KEYS } from '../document/links';
import { createBoard, createDocument, flatDocument, migrateDocument, type FlatDocument } from '../document/document';
import { drawbore, mortiseJoints, type MortiseJoint } from '../document/mortiseJoints';
import { partGeometry } from '../document/bodies';
import type { Hole } from '../document/holes';
import { toWorld } from '../document/snapPoints';
import { applyApronPlan, linkedTableDocument, pairNamed } from '../document/apronTenonsFixture';
import { apronPlan, defaultTenon, defaultTenonLength, defaultTenonOffset, defaultTop } from '../document/aprons';
import { mortisePinFaults, mortisePinHoles, mortisesOf } from '../document/mortises';
import { boreHull, hullsMeet } from '../document/hulls';
import { defaultPairOffset, defaultPinOffset, defaultPinSpacing } from '../document/drawbore';
import { pinMouthCover } from '../document/pinPlace';
import { defaultDrawborePlace } from '../document/drawborePlan';
import { worldBox, worldSolids } from '../document/designCheck';
import { linkByRole } from '../document/roleLinks';
import { worldParts } from '../document/tree';
import { rectTenonsOf, tenonOffset, tenonPinFaults } from '../document/rectTenons';
import { drawboreRefused, mortisePinFaultText, tenonPinFaultText } from '../document/rectTenonText';
import { IMPERIAL, type Units } from '../units/length';
import { snapToGrid } from '../document/geometry';

// Two drawbore pins per tenon (spec 2026-12-13-sloyd-two-pins-design.md, fu 1063) through the store: the plan and every carrier
// (T6), the defaults and the corner measurement (T7). Fixtures as store.drawbore.test.ts' (a test file is never imported).

const s = () => useStore.getState();
const setup = (doc: SloydDocument) => {
  useStore.setState({ doc, selectedIds: [], openPath: null, hiddenIds: [], past: [], future: [], tool: 'select', grabbed: null, tapeAnchor: null, tapeHover: null, tapeAxis: null, explode: 0, gesturing: false, gestureSnapshotTaken: false });
};
const addApron = (d: SloydDocument, a: string, b: string, width = 3, thickness = 0.75) => {
  const ids = pairNamed(d, a, b);
  const base = { joint: 'tenons' as const, top: defaultTop(d, ids), width, thickness, tenon: defaultTenon(thickness, d.units) };
  const offset = defaultTenonOffset(d, ids, base);
  const p = apronPlan(d, ids, { ...base, offset, tenonLength: defaultTenonLength(d, ids, { ...base, offset }) });
  if (typeof p === 'string') throw new Error(p);
  return applyApronPlan(d, p);
};
const storeApron = (a: string, b: string) => {
  const d = s().doc;
  const ids = pairNamed(d, a, b);
  const base = { joint: 'tenons' as const, top: defaultTop(d, ids), width: 3, thickness: 0.75, tenon: defaultTenon(0.75, d.units) };
  const offset = defaultTenonOffset(d, ids, base);
  return s().addApron(ids, { ...base, offset, tenonLength: defaultTenonLength(d, ids, { ...base, offset }) });
};
const flat = () => flatDocument(s().doc);
const halves = (f: FlatDocument, j: MortiseJoint) => {
  const a = f.boards[j.tenonPart]!, b = f.boards[j.mortisePart]!;
  return { a, b, t: rectTenonsOf(a).find((x) => x.id === j.tenon)!, m: mortisesOf(b).find((x) => x.id === j.mortise)! };
};
const stateOf = (f: FlatDocument, j: MortiseJoint) => { const { a, t, b, m } = halves(f, j); return drawbore(a, t, b, m); };
const jointAt = (f: FlatDocument, leg: string) => mortiseJoints(f).find((j) => f.boards[j.mortisePart]!.name === leg)!;
const jointOf = (f: FlatDocument, apron: string, leg: string) =>
  mortiseJoints(f).find((j) => f.boards[j.tenonPart]!.name === apron && f.boards[j.mortisePart]!.name === leg)!;
const features = (f: FlatDocument) => f.boards.map((b) => ({ id: b.id, rectTenons: rectTenonsOf(b), mortises: mortisesOf(b) }));

const SPEC = { diameter: 1 / 4, at: 5 / 16, draw: 1 / 16, from: 'min' as const, offset: 0 };
const PAIR = { ...SPEC, spacing: 1 };

const W = (b: Board, p: readonly number[]) => toWorld(b, { length: p[0]!, width: p[1]!, thickness: p[2]! });
const sub = (p: readonly number[], q: readonly number[]) => [p[0]! - q[0]!, p[1]! - q[1]!, p[2]! - q[2]!];
const dotp = (p: readonly number[], q: readonly number[]) => p[0]! * q[0]! + p[1]! * q[1]! + p[2]! * q[2]!;
const unitv = (p: readonly number[]) => { const l = Math.hypot(p[0]!, p[1]!, p[2]!); return p.map((x) => x / l); };
const axisOf = (b: Board, h: Hole) => ({ p: W(b, h.centre), d: unitv(sub(W(b, [h.centre[0] + h.bit[0], h.centre[1] + h.bit[1], h.centre[2] + h.bit[2]]), W(b, h.centre))) });
/** A seated joint's DRAWN bores, a pair on each half, line up as SETS: each tenon bore on exactly one mortise bore, but for `draw`. */
function expectPairDrawn(f: FlatDocument, j: MortiseJoint, draw: number) {
  const { a, t, b, m } = halves(f, j);
  const ths = partGeometry(a).holes.filter((h) => h.row === `pin:${t.id}`);
  const mhs = partGeometry(b).holes.filter((h) => h.row === `pin:${m.id}`);
  expect([ths.length, mhs.length]).toEqual([2, 2]);
  const out = unitv(sub(W(a, [t.end === 'max' ? 1 : 0, 0, 0]), W(a, [t.end === 'max' ? 0 : 1, 0, 0])));
  const used = new Set<number>();
  for (const th of ths) {
    const T = axisOf(a, th);
    const on = mhs.filter((mh) => {
      const M = axisOf(b, mh);
      const v = sub(T.p, M.p);
      const along = dotp(v, M.d);
      return Math.hypot(...[0, 1, 2].map((i) => v[i]! - along * M.d[i]! + draw * out[i]!)) < 1e-9 && Math.abs(Math.abs(dotp(T.d, M.d)) - 1) < 1e-12;
    });
    expect(on).toHaveLength(1);
    used.add(on[0]!.index);
  }
  expect(used.size).toBe(2);
}

beforeEach(() => setup(addApron(linkedTableDocument(false), 'Front left', 'Front right')));

describe('T6: setDrawbore with a spacing', () => {
  it('writes pinSpacing on BOTH halves in ONE entry; drawbored; two bores each, lined up; re-pinned as one pin drops it; null clears it', () => {
    const before = s().doc;
    const j = jointAt(flat(), 'Front left');
    const { a, t } = halves(flat(), j);
    expect(s().setDrawbore(a.id, t.id, PAIR)).toBeNull();
    expect(s().past).toHaveLength(1);
    const h = halves(flat(), j);
    expect([h.t.pinSpacing, h.m.pinSpacing]).toEqual([1, 1]);
    // Written LAST on both (the loader's order: a reload is a fixed point).
    expect(Object.keys(h.t).at(-1)).toBe('pinSpacing');
    expect(Object.keys(h.m).at(-1)).toBe('pinSpacing');
    expect(stateOf(flat(), j)).toEqual({ state: 'drawbored', draw: 1 / 16 });
    expectPairDrawn(flat(), j, 1 / 16);
    // One pin again: no stale spacing on either half.
    expect(s().setDrawbore(a.id, t.id, SPEC)).toBeNull();
    const one = halves(flat(), j);
    expect('pinSpacing' in one.t || 'pinSpacing' in one.m).toBe(false);
    expect(stateOf(flat(), j)).toEqual({ state: 'drawbored', draw: 1 / 16 });
    expect(s().setDrawbore(a.id, t.id, PAIR)).toBeNull();
    expect(s().setDrawbore(a.id, t.id, null)).toBeNull();
    const none = halves(flat(), j);
    expect('pinSpacing' in none.t || 'pinSpacing' in none.m || 'pinDiameter' in none.m).toBe(false);
    s().undo(); s().undo(); s().undo(); s().undo();
    expect(s().doc).toBe(before);
  });

  it('a crowded spacing is refused with its words (the first part judged, the leg), nothing written', () => {
    const j = jointAt(flat(), 'Front left');
    const { a, t } = halves(flat(), j);
    const before = s().doc;
    expect(s().setDrawbore(a.id, t.id, { ...SPEC, spacing: 0.25 })).toBe(drawboreRefused('Front left', mortisePinFaultText('crowded', true)));
    expect(tenonPinFaultText('crowded', true)).toBe('The two pins are too close together — set them farther apart.');
    expect(s().doc).toBe(before);
    expect(s().past).toHaveLength(0);
    // Exactly d + 1/16 is accepted.
    expect(s().setDrawbore(a.id, t.id, { ...SPEC, spacing: 5 / 16 })).toBeNull();
  });

  it('the LINKED table: one closure, every member\'s both halves carry the spacing, every member drawbored and lined up', () => {
    let d = linkedTableDocument(true);
    d = addApron(d, 'Front left', 'Front right');
    d = addApron(d, 'Back left', 'Back right');
    setup(d);
    const f0 = flat();
    const { a, t } = halves(f0, jointOf(f0, 'Apron', 'Front left'));
    expect(s().setDrawbore(a.id, t.id, PAIR)).toBeNull();
    const f = flat();
    const pinned = mortiseJoints(f).filter((j) => stateOf(f, j) !== null);
    expect(pinned.length).toBeGreaterThanOrEqual(2);
    for (const j of pinned) {
      const h = halves(f, j);
      expect([h.t.pinSpacing, h.m.pinSpacing]).toEqual([1, 1]);
      expect(stateOf(f, j)).toEqual({ state: 'drawbored', draw: 1 / 16 });
      expectPairDrawn(f, j, 1 / 16);
    }
  });
});

describe('T6: every carrier keeps the spacing', () => {
  const pinPair = () => {
    const j = jointAt(flat(), 'Front left');
    const { a, t } = halves(flat(), j);
    expect(s().setDrawbore(a.id, t.id, PAIR)).toBeNull();
    return j;
  };

  it('a tenon edit (updateRectTenon, keepPin) and a mortise edit (updateMortise) keep it', () => {
    const j = pinPair();
    const { a, t, b, m } = halves(flat(), j);
    const input = { length: t.length + 1 / 8, width: t.width, thickness: t.thickness,
      widthOffset: tenonOffset(t.width, t.widthFrom, t.widthInset, a.width), thicknessOffset: tenonOffset(t.thickness, t.thicknessFrom, t.thicknessInset, a.thickness) };
    expect(s().updateRectTenon(a.id, t.id, input)).toBeNull();
    expect(rectTenonsOf(worldParts(s().doc).find((x) => x.id === a.id)!).find((x) => x.id === t.id)!.pinSpacing).toBe(1);
    expect(s().updateMortise(b.id, m.id, { station: m.station, inset: m.inset, long: m.long, short: m.short, depth: (m.depth ?? 0) + 1 / 16 })).toBeNull();
    expect(mortisesOf(worldParts(s().doc).find((x) => x.id === b.id)!).find((x) => x.id === m.id)!.pinSpacing).toBe(1);
  });

  it('Fit again on a moved apron (keepMortisePin): the re-planned mortise keeps the pair, the joint stays drawbored', () => {
    const j = pinPair();
    const { a, b, m } = halves(flat(), j);
    expect(s().updateBoard(a.id, { position: [a.position[0], a.position[1] - 1, a.position[2]] })).toBeUndefined();
    expect(s().fitApron(a.id)).toBeNull();
    const f = flat();
    const now = mortisesOf(f.boards.find((x) => x.id === b.id)!).find((x) => x.id === m.id)!;
    expect(now.station).not.toBe(m.station);
    expect(now.pinSpacing).toBe(1);
    const again = jointAt(f, 'Front left');
    expect(stateOf(f, again)).toEqual({ state: 'drawbored', draw: 1 / 16 });
  });

  it('fu 1062\'s carry: Add apron onto a leg Shape whose mortise holds a PAIR: the new joint takes the pair, drawbored, one entry', () => {
    setup(addApron(linkedTableDocument(true), 'Front left', 'Front right'));
    const f0 = flat();
    const { a, t } = halves(f0, jointAt(f0, 'Front left'));
    expect(s().setDrawbore(a.id, t.id, { ...PAIR, offset: 0.25 })).toBeNull();
    useStore.setState({ past: [] });
    expect(storeApron('Back left', 'Back right')).toBeNull();
    expect(s().past).toHaveLength(1);
    const f = flat();
    const back = jointOf(f, 'Apron (1)', 'Back left');
    expect(stateOf(f, back)).toEqual({ state: 'drawbored', draw: 1 / 16 });
    expect(halves(f, back).t.pinSpacing).toBe(1);
    expectPairDrawn(f, back, 1 / 16);
  });

  it('keepsEveryPin compares the spacing: a closure member whose tenon lost its pair (as loaded) is never re-written by a carry', () => {
    // Linked legs, Back left and Back right MIRRORED users turned 180°: one stored mortise seats both ends of each side apron.
    const d = linkedTableDocument(true);
    const boards = (d.boards as Board[]).map((b) => (b.name === 'Back left' || b.name === 'Back right' ? { ...b, rotation: 180 as const, mirrored: true as const } : b));
    setup(addApron({ ...d, boards }, 'Front left', 'Back left'));
    const f0 = flat();
    const [j1, j2] = mortiseJoints(f0);
    expect(j1!.mortise).toBe(j2!.mortise);
    const { a, t } = halves(f0, j1!);
    expect(s().setDrawbore(a.id, t.id, PAIR)).toBeNull();
    // As loaded: the side apron's OTHER tenon without its spacing (one pin): that joint reads misaligned, the first drawbored.
    const other = halves(flat(), j2!).t;
    const doc = s().doc;
    setup({ ...doc, boards: (doc.boards as Board[]).map((b) => (b.id !== a.id ? b
      : { ...b, rectTenons: rectTenonsOf(b).map((x) => { if (x.id !== other.id) return x; const { pinSpacing: _s, ...rest } = x; return rest; }) })) });
    const f1 = flat();
    expect(mortiseJoints(f1).map((j) => stateOf(f1, j))).toEqual([{ state: 'drawbored', draw: 1 / 16 }, { state: 'misaligned' }]);
    const pinned = features(f1);
    // The right side apron reuses that stored mortise at both its ends: two NEW half joints on the closure; a carry would give the
    // other tenon a spacing, so nothing is carried.
    expect(storeApron('Front right', 'Back right')).toBeNull();
    const f = flat();
    const fresh = mortiseJoints(f).filter((j) => f.boards[j.tenonPart]!.id !== a.id);
    expect(fresh).toHaveLength(2);
    for (const j of fresh) expect(stateOf(f, j)).toEqual({ state: 'half' });
    expect(features(f).filter((x) => pinned.some((p) => p.id === x.id))).toEqual(pinned);
  });
});

describe('keepsEveryPin on the MORTISE side: a closure with two stored mortises (fu 1063 T6)', () => {
  /** Three users of ONE apron Shape (front, back mirrored, and a middle one) between UNLINKED legs: the shared min-end tenon seats
   *  in Front left's and Back left's own stored mortises (two distinct stored mortises in one closure). The middle apron's legs are
   *  copies of the front legs moved back, without mortises, so its joints are NEW when Mortise to fit cuts them. */
  const threeUsers = () => {
    let d = addApron(addApron(linkedTableDocument(false), 'Front left', 'Front right'), 'Back left', 'Back right');
    const front = d.boards.find((b) => b.name === 'Apron') as Board;
    const back = d.boards.find((b) => b.name === 'Apron (1)') as Board;
    const shape = { id: 'S', ...Object.fromEntries([...SHARED_KEYS].filter((k) => k in front).map((k) => [k, (front as unknown as Record<string, unknown>)[k]])) };
    const user = (b: Board, over: object) => ({ id: b.id, name: b.name, position: b.position, rotation: b.rotation, shape: 'S', ...over }) as unknown as StoredBoard;
    const dz = (back.position[2] - front.position[2]) / 2;
    const shift = (p: readonly number[]) => [p[0]!, p[1]!, p[2]! + dz] as [number, number, number];
    const legCopy = (name: string, as: string) => {
      const leg = d.boards.find((b) => b.name === name) as Board;
      const { mortises: _m, ...rest } = leg;
      return { ...rest, id: `mid-${as}`, name: as, position: shift(leg.position) } as Board;
    };
    d = migrateDocument({ ...d, shapes: [shape as unknown as Shape],
      boards: [...d.boards.map((b) => (b === front ? user(front, {}) : b === back ? user(back, { rotation: 180, mirrored: true }) : b)),
        legCopy('Front left', 'Mid left'), legCopy('Front right', 'Mid right'),
        user(front, { id: 'mid-apron', name: 'Apron (2)', position: shift(front.position) })] });
    return d;
  };

  it('the other stored mortise lost its spacing (as loaded): Mortise to fit\'s new joint takes no pin, every stored pin unchanged', () => {
    setup(threeUsers());
    const f0 = flat();
    const front = halves(f0, jointOf(f0, 'Apron', 'Front left'));
    expect(jointOf(f0, 'Apron (2)', 'Mid left')).toBeUndefined();
    expect(s().setDrawbore(front.a.id, front.t.id, PAIR)).toBeNull();
    // The closure's other member: the back apron's joint through the SAME shared tenon, in its OWN stored mortise.
    const f1 = flat();
    const others = mortiseJoints(f1).filter((j) => j.tenon === front.t.id && f1.boards[j.mortisePart]!.id !== front.b.id);
    expect(others).toHaveLength(1);
    const other = halves(f1, others[0]!);
    expect(other.m.id === front.m.id && other.b.id === front.b.id).toBe(false);
    expect(front.m.pinSpacing).toBeUndefined();
    expect([halves(f1, jointOf(f1, 'Apron', 'Front left')).m.pinSpacing, other.m.pinSpacing]).toEqual([1, 1]);
    // As loaded: that other mortise without its spacing (one pin): its joint misaligned, the front one still drawbored.
    const doc = s().doc;
    setup({ ...doc, boards: (doc.boards as Board[]).map((b) => (b.id !== other.b.id ? b
      : { ...b, mortises: mortisesOf(b).map((x) => { if (x.id !== other.m.id) return x; const { pinSpacing: _s, ...rest } = x; return rest; }) })) });
    const f2 = flat();
    expect(stateOf(f2, jointOf(f2, 'Apron', 'Front left'))).toEqual({ state: 'drawbored', draw: 1 / 16 });
    expect(stateOf(f2, others[0]!)).toEqual({ state: 'misaligned' });
    const pinned = features(f2);
    // The middle apron (the third user) gets its min-end mortise cut: a NEW half joint on the shared tenon's closure. A carry would
    // write the spacing back onto the other stored mortise, so nothing is carried.
    const mid = f2.boards.find((b) => b.name === 'Apron (2)')!;
    const midT = rectTenonsOf(mid).find((t) => t.id === front.t.id)!;
    expect(s().mortiseToFit(mid.id, midT.id)).toBeNull();
    const f = flat();
    const fresh = jointOf(f, 'Apron (2)', 'Mid left');
    expect(fresh).toBeDefined();
    expect(stateOf(f, fresh)).toEqual({ state: 'half' });
    // Every feature that existed before is unchanged (Mid left's new mortise aside); the other mortise still has no spacing.
    const before = new Set(pinned.flatMap((x) => x.mortises.map((m) => m.id)));
    const kept = features(f).filter((x) => pinned.some((p) => p.id === x.id)).map((x) => ({ ...x, mortises: x.mortises.filter((m) => before.has(m.id)) }));
    expect(kept).toEqual(pinned);
    expect(halves(f, others[0]!).m.pinSpacing).toBeUndefined();
  });
});

describe('T6: a mouth is covered when EITHER bore\'s is (pinMouthCover)', () => {
  it('a block over the + bore\'s exit only covers the pair\'s exit; over neither, nothing', () => {
    const m = { id: 'm', face: 'width', from: 'min', along: 'length', alongFrom: 'min', station: 10, acrossFrom: 'min', inset: 0.75, long: 2, short: 0.25,
      depth: 1, pinDiameter: 0.25, pinAt: 0.5, pinFrom: 'min', pinSpacing: 1 } as const;
    const leg = createBoard({ id: 'leg', name: 'Leg', length: 20, width: 1.5, thickness: 1.5, mortises: [m] });
    const [h0, h1] = mortisePinHoles(leg, m);
    expect([h0!.centre[0], h1!.centre[0]]).toEqual([9.5, 10.5]);
    // A block on the thickness-max face over length 10.3..10.7 (the + bore only), placed by the leg's own world mapping.
    const box = worldBox(leg, { length: [10.3, 10.7], width: [0, 1.5], thickness: [1.5, 2] });
    const block = createBoard({ id: 'blk', name: 'Block', length: 0.4, width: 1.5, thickness: 0.5, position: box.min as [number, number, number] });
    const got = worldSolids(block)[0]!;
    for (let i = 0; i < 3; i += 1) { expect(got.min[i]).toBeCloseTo(box.min[i]!, 12); expect(got.max[i]).toBeCloseTo(box.max[i]!, 12); }
    expect(pinMouthCover([leg, block], leg, m)).toEqual({ entry: null, exit: 'blk' });
    // The same block over one pin's centre line (length 10): neither bore of the pair is under it.
    const box2 = worldBox(leg, { length: [9.8, 10.2], width: [0, 1.5], thickness: [1.5, 2] });
    const block2 = { ...block, position: box2.min as [number, number, number] };
    expect(pinMouthCover([leg, block2], leg, m)).toEqual({ entry: null, exit: null });
    const { pinSpacing: _s, ...one } = m;
    expect(pinMouthCover([leg, block2], leg, one)).toEqual({ entry: null, exit: 'blk' });
  });
});

// ---- T7: the defaults, and the corner measurement ----

const METRIC: Units = { display: 'metric-mm', precision: 16 };
const mm = (x: number) => x / 25.4;

/** A table with four legs `leg` square (1-3/4" or 45 mm) and all four tenon aprons `w` × `th` at Add apron's own numbers. */
const cornerTable = (units: Units, linked: boolean, w: number, th: number, legW: number) => {
  const leg = (name: string, x: number, z: number) => createBoard({ name, posture: 'upright', length: 28, width: legW, thickness: legW, position: [x, 0, z] });
  let d: SloydDocument = migrateDocument({ ...createDocument('Table'), units,
    boards: [leg('Front left', -15, 7.5), leg('Front right', 13.5, 7.5), leg('Back left', -15, -9), leg('Back right', 13.5, -9)] });
  if (linked) d = linkByRole(d, new Map(d.boards.map((b) => [b.id, 'leg'])));
  for (const [a, b] of [['Front left', 'Front right'], ['Back left', 'Back right'], ['Front left', 'Back left'], ['Front right', 'Back right']] as const) d = addApron(d, a, b, w, th);
  return d;
};
/** The panel's flow on apron `apron`'s joint in Front left: pin from None (D7, S6: diameter `dia`, at = min(L/2, 1/2" | 12 mm), the
 *  default draw, `defaultPinOffset`, `defaultDrawborePlace`), then Pins → Two (T7: `defaultPinSpacing`, then `defaultPinOffset` with
 *  it, the stored side and depth kept). Returns the pair's numbers and the store's answers. */
const pinPairAtDefaults = (apron: string, dia: number) => {
  const units = flat().units;
  const metric = units.display === 'metric-mm';
  const draw = metric ? mm(1.5) : 1 / 16;
  let f = flat();
  let { a, t, b, m } = halves(f, jointOf(f, apron, 'Front left'));
  const at = Math.min(t.length / 2, metric ? mm(12) : 0.5);
  const off = defaultPinOffset(b, m, { diameter: dia, at, from: 'min' });
  const place = defaultDrawborePlace(s().doc, a.id, t.id, { diameter: dia, at, draw, offset: off }, units);
  const one = s().setDrawbore(a.id, t.id, { diameter: dia, at, draw, from: place.from, offset: off, ...(place.depth !== undefined ? { depth: place.depth } : {}) });
  f = flat();
  ({ a, t, b, m } = halves(f, jointOf(f, apron, 'Front left')));
  const spacing = defaultPinSpacing(m, units);
  const offset = defaultPairOffset(b, m, { diameter: dia, at, from: m.pinFrom!, spacing }, units);
  const two = s().setDrawbore(a.id, t.id, { diameter: dia, at, draw, from: m.pinFrom!, offset, spacing, ...(m.pinDepth !== undefined ? { depth: m.pinDepth } : {}) });
  // k: the candidate taken (two pins spec T7: k · flat/16 on the grid, k = 0, +1, −1, …), null for none.
  const k = [0, 1, -1, 2, -2, 3, -3, 4, -4].find((x) => snapToGrid(x * m.long / 16, units) + 0 === offset) ?? null;
  return { one, two, long: m.long, spacing, offset, k };
};
/** No two pin bores of different mortises on any leg meet (a pair's siblings are `crowded`'s, never counted here). */
const crossing = (f: FlatDocument) => f.boards.filter((b) => b.name !== undefined && mortisesOf(b).length > 0).flatMap((b) => {
  const ms = mortisesOf(b).filter((m) => m.pinDiameter !== undefined);
  const out: string[] = [];
  for (let i = 0; i < ms.length; i += 1) for (let k = i + 1; k < ms.length; k += 1) {
    if (mortisePinHoles(b, ms[i]!).some((p) => mortisePinHoles(b, ms[k]!).some((q) => hullsMeet(boreHull(p), boreHull(q))))) out.push(`${b.name}:${ms[i]!.id}×${ms[k]!.id}`);
  }
  return out;
});

describe('T7: the defaults', () => {
  it('defaultPinSpacing is half the flat run on the grid: 1/16" or 1 mm; a round-ended mortise\'s flat is long − short', () => {
    const m = { id: 'm', face: 'width', from: 'min', along: 'length', alongFrom: 'min', station: 10, acrossFrom: 'min', inset: 0.75, long: 2.25, short: 0.25, depth: 1 } as const;
    expect(defaultPinSpacing(m, IMPERIAL)).toBe(1.125);
    expect(defaultPinSpacing({ ...m, long: 2.2 }, IMPERIAL)).toBe(1.125);   // 1.1 → 1-1/8 (17.6 sixteenths → 18)
    expect(defaultPinSpacing({ ...m, ends: 'round' }, IMPERIAL)).toBe(1);
    expect(defaultPinSpacing({ ...m, long: mm(82) }, METRIC)).toBe(mm(41));
    expect(defaultPinSpacing({ ...m, long: mm(83) }, METRIC)).toBe(mm(42));   // 41.5 rounds up
  });

  it('defaultPinOffset for a pair: the first wholly clean of k·flat/16, k = 0, +1, −1, +2, …; none clean keeps 0', () => {
    const base = { id: 'm', face: 'width', from: 'min', along: 'length', alongFrom: 'min', station: 10, acrossFrom: 'min', inset: 0.75, long: 2, short: 0.25, depth: 1 } as const;
    const leg = createBoard({ name: 'Leg', length: 20, width: 1.5, thickness: 1.5, mortises: [base] });
    const spec = { diameter: 0.25, at: 0.5, from: 'min' as const };
    expect(defaultPairOffset(leg, base, { ...spec, spacing: 1 }, IMPERIAL)).toBe(0);
    // A hole on the centred pair's − bore (length 9.5): k = +1 (1/8) still meets it? 9.625 − 9.5 = 1/8 < r + the hole's r: yes;
    // k = −1 moves the − bore to 9.375: meets too; k = +2 (1/4): 9.75, clear.
    const hole = { id: 'h', face: 'width', from: 'max', diameter: 0.0625, depth: 1.5, along: 'length', alongFrom: 'min', station: 9.5, count: 1, pitch: 0, acrossFrom: 'min', inset: 0.5 } as const;
    const holed = { ...leg, holes: [hole] };
    const pair = { ...base, pinDiameter: 0.25, pinAt: 0.5, pinFrom: 'min' as const, pinSpacing: 1 };
    expect(mortisePinFaults({ ...holed, mortises: [pair] }, pair)).toEqual(['meets']);
    expect(defaultPairOffset(holed, base, { ...spec, spacing: 1 }, IMPERIAL)).toBe(0.25);
    // Too wide whatever the offset: none clean keeps 0.
    expect(defaultPairOffset(leg, base, { ...spec, spacing: 1.8 }, IMPERIAL)).toBe(0);
    // One pin is unchanged (centred unless it MEETS something).
    expect(defaultPinOffset(holed, base, spec)).toBe(0);
  });

  describe.each([false, true])('the corner measurement (linked %s): two pairs in one leg at the panel\'s defaults', (linked) => {
    it('a 4" × 1" apron, 1-3/4" legs, 3/8" pins: the first pair centred; the second at k = +2 (13/32" on the grid: 7/16"), clean; both drawbored, nothing crosses', () => {
      setup(cornerTable(IMPERIAL, linked, 4, 1, 1.75));
      const first = pinPairAtDefaults('Apron', 3 / 8);
      expect(first).toEqual({ one: null, two: null, long: 3.25, spacing: 1.625, offset: 0, k: 0 });
      const second = pinPairAtDefaults('Apron (2)', 3 / 8);
      expect(second).toEqual({ one: null, two: null, long: 3.25, spacing: 1.625, offset: 7 / 16, k: 2 });
      const f = flat();
      expect(crossing(f)).toEqual([]);
      const pinned = mortiseJoints(f).filter((j) => stateOf(f, j) !== null);
      expect(pinned).toHaveLength(linked ? 4 : 2);
      for (const j of pinned) {
        expect(stateOf(f, j)).toEqual({ state: 'drawbored', draw: 1 / 16 });
        const { a, t, b, m } = halves(f, j);
        expect([tenonPinFaults(a, t), mortisePinFaults(b, m)]).toEqual([[], []]);
        expectPairDrawn(f, j, 1 / 16);
      }
    });

    it('metric: a 100 × 20 mm apron, 45 mm legs, 10 mm pins: spacing 41 mm; the second pair at k = +3 (15.375 on the grid: 15 mm; k = +2, 10 mm, TOUCHES the first pair), clean', () => {
      setup(cornerTable(METRIC, linked, mm(100), mm(20), mm(45)));
      const first = pinPairAtDefaults('Apron', mm(10));
      expect([first.one, first.two, first.long * 25.4, first.spacing * 25.4, first.k]).toEqual([null, null, 82, 41, 0]);
      const second = pinPairAtDefaults('Apron (2)', mm(10));
      expect([second.one, second.two, second.k]).toEqual([null, null, 3]);
      expect(second.offset).toBe(mm(15));
      const f = flat();
      expect(crossing(f)).toEqual([]);
      const pinned = mortiseJoints(f).filter((j) => stateOf(f, j) !== null);
      expect(pinned).toHaveLength(linked ? 4 : 2);
      for (const j of pinned) expect(stateOf(f, j)).toEqual({ state: 'drawbored', draw: mm(1.5) });
    });
  });

  it('fu 1065 (unlinked): a 3" × 3/4" apron with 3/8" pins: a CENTRED first pair would leave the other mortise no room for a pair ' +
    '(k = 0, ±1, ±2 meet it; ±3, ±4 run off the flat), so the first pair leans one sixteenth of the flat (k = −1: −9/64, −1/8" on the ' +
    'grid) and the second defaults to k = +2 (5/16"), clean; nothing crosses', () => {
    setup(cornerTable(IMPERIAL, false, 3, 0.75, 1.5));
    expect(pinPairAtDefaults('Apron', 3 / 8)).toMatchObject({ one: null, two: null, long: 2.25, spacing: 1.125, k: -1, offset: -1 / 8 });
    const second = pinPairAtDefaults('Apron (2)', 3 / 8);
    expect([second.one, second.two, second.k, second.offset]).toEqual([null, null, 2, 5 / 16]);
    const f = flat();
    expect(crossing(f)).toEqual([]);
    for (const apron of ['Apron', 'Apron (2)']) {
      const j = jointOf(f, apron, 'Front left');
      expect(stateOf(f, j)).toEqual({ state: 'drawbored', draw: 1 / 16 });
      const { a, t, b, m } = halves(f, j);
      expect([tenonPinFaults(a, t), mortisePinFaults(b, m)]).toEqual([[], []]);
    }
    // The second joint's ONE-pin default from None beside the leaned pair (fu 1065's further edge): centred, clean.
    setup(cornerTable(IMPERIAL, false, 3, 0.75, 1.5));
    pinPairAtDefaults('Apron', 3 / 8);
    const g = flat();
    const { b, m } = halves(g, jointOf(g, 'Apron (2)', 'Front left'));
    expect(defaultPinOffset(b, m, { diameter: 3 / 8, at: 0.375, from: 'min' })).toBe(0);
    // With the panel's SUGGESTED pin for this tenon (1/4"), a centred first pair leaves room: no lean; the second at k = +2.
    setup(cornerTable(IMPERIAL, false, 3, 0.75, 1.5));
    expect(pinPairAtDefaults('Apron', 1 / 4)).toMatchObject({ one: null, two: null, k: 0 });
    expect(pinPairAtDefaults('Apron (2)', 1 / 4)).toMatchObject({ one: null, two: null, k: 2 });
  });

  it('fu 1065: the room is left only for an UNPINNED mortise of the same part that could take a pair at all', () => {
    setup(cornerTable(IMPERIAL, false, 3, 0.75, 1.5));
    const f = flat();
    const { b, m } = halves(f, jointOf(f, 'Apron', 'Front left'));
    const other = mortisesOf(b).find((x) => x.id !== m.id)!;
    const spec = { diameter: 3 / 8, at: 0.375, from: 'min' as const, spacing: 1.125 };
    expect(defaultPairOffset(b, m, spec, IMPERIAL)).toBe(-1 / 8);
    // A neighbour too short for any pair of these pins (its flat 3/4"): ignored, centred.
    const short = { ...b, mortises: mortisesOf(b).map((x) => (x.id === other.id ? { ...x, long: 0.75 } : x)) };
    expect(defaultPairOffset(short, m, spec, IMPERIAL)).toBe(0);
    // Beside the real neighbour, a THIRD mortise far down the leg that can take no pair (3/4" long: its default spacing is crowded):
    // ignored, so the first pair still leans for the real one (counted, no candidate would leave both room: centred).
    const third = { ...other, id: 'third', station: other.station + 10, long: 0.75 };
    const three = { ...b, mortises: [...mortisesOf(b), third] };
    expect(defaultPairOffset(three, m, spec, IMPERIAL)).toBe(-1 / 8);
    // A neighbour already pinned (one centred pin) is judged as stored (its bore is `meets`'), never given room: the centred pair
    // clears its bore (9/16" apart), so it stays centred, though re-laying that neighbour as a pair would want the lean.
    const pinned = { ...b, mortises: mortisesOf(b).map((x) => (x.id === other.id ? { ...x, pinDiameter: 3 / 8, pinAt: 0.375, pinFrom: 'min' as const } : x)) };
    expect(mortisePinFaults(pinned, mortisesOf(pinned).find((x) => x.id === other.id)!)).toEqual([]);
    expect(defaultPairOffset(pinned, m, spec, IMPERIAL)).toBe(0);
  });
});
