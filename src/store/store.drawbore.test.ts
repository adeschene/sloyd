import { beforeEach, describe, expect, it } from 'vitest';
import { useStore } from './store';
import type { Board, Mortise, RectTenon, Shape, SloydDocument, StoredBoard } from '../document/types';
import { createBoard, flatDocument, migrateDocument, snapPointsFor, type FlatDocument } from '../document/document';
import { SHARED_KEYS } from '../document/links';
import { worldParts, mirroredAt, sideAt } from '../document/tree';
import { drawbore, mortiseJoints, type MortiseJoint } from '../document/mortiseJoints';
import { partGeometry } from '../document/bodies';
import type { Hole } from '../document/holes';
import { acrossOf } from '../document/holes';
import { mirrorDim } from '../document/frames';
import { toWorld } from '../document/snapPoints';
import { applyApronPlan, linkedTableDocument, pairNamed } from '../document/apronTenonsFixture';
import { placedTwiceTableDocument } from '../document/apronLooseFixture';
import { apronPlan, defaultTenon, defaultTenonLength, defaultTenonOffset, defaultTop } from '../document/aprons';
import { mortiseFaults, mortisePinFaults, mortisePinAxis, mortisesOf } from '../document/mortises';
import { boreHull, hullsMeet } from '../document/hulls';
import { defaultPinOffset } from '../document/drawbore';
import { defaultPinPlace, pinMouthCover } from '../document/pinPlace';
import { defaultDrawborePlace, type DrawboreSpec } from '../document/drawborePlan';
import { worldBox } from '../document/designCheck';
import type { Region } from '../document/types';
import { rectTenonsOf, tenonOffset, tenonPinFaults } from '../document/rectTenons';
import { DRAWBORE_NOT_SEATED, DRAWBORE_TWO_PLACES, drawboreRefused, mortisePinFaultText, tenonPinFaultText } from '../document/rectTenonText';

// Drawbore pins (spec 2026-12-13-sloyd-drawbore-pins-design.md, fu 711), Task 3: the store's `setDrawbore` (D6) and the carry (D8).

const s = () => useStore.getState();
const setup = (doc: SloydDocument) => {
  useStore.setState({ doc, selectedIds: [], openPath: null, hiddenIds: [], past: [], future: [], tool: 'select', grabbed: null, tapeAnchor: null, tapeHover: null, tapeAxis: null, explode: 0, gesturing: false, gestureSnapshotTaken: false });
};

/** Add apron at the defaults between the parts named `a` and `b` (or the world ids `ids`), as drawborePins.test.ts does. */
const addApron = (d: SloydDocument, a: string, b: string, ids = pairNamed(d, a, b)) => {
  const base = { joint: 'tenons' as const, top: defaultTop(d, ids), width: 3, thickness: 0.75, tenon: defaultTenon(0.75, d.units) };
  const offset = defaultTenonOffset(d, ids, base);
  const p = apronPlan(d, ids, { ...base, offset, tenonLength: defaultTenonLength(d, ids, { ...base, offset }) });
  if (typeof p === 'string') throw new Error(p);
  return applyApronPlan(d, p);
};

/** The plain (unlinked) table with a front apron (Front left – Front right): 2 seated joints, 5/8" tenons in 11/16" mortises. */
const frontTable = () => addApron(linkedTableDocument(false), 'Front left', 'Front right');

const flat = () => flatDocument(s().doc);
const halves = (f: FlatDocument, j: MortiseJoint) => {
  const a = f.boards[j.tenonPart]!, b = f.boards[j.mortisePart]!;
  return { a, b, t: rectTenonsOf(a).find((x) => x.id === j.tenon)!, m: mortisesOf(b).find((x) => x.id === j.mortise)! };
};
const stateOf = (f: FlatDocument, j: MortiseJoint) => { const { a, t, b, m } = halves(f, j); return drawbore(a, t, b, m); };
/** The first seated joint whose mortised part is named `leg` (its world name, or the end of its display path). */
const jointAt = (f: FlatDocument, leg: string) => mortiseJoints(f).find((j) => f.boards[j.mortisePart]!.name === leg)!;

const SPEC = { diameter: 1 / 4, at: 5 / 16, draw: 1 / 16, from: 'min' as const, offset: 0 };

beforeEach(() => setup(frontTable()));

describe('setDrawbore (spec D6)', () => {
  it('writes BOTH parts in ONE undo entry: the tenon at − draw, the mortise at and from; undo restores', () => {
    const before = s().doc;
    const j = jointAt(flat(), 'Front left');
    const { a, t } = halves(flat(), j);
    expect(s().setDrawbore(a.id, t.id, SPEC)).toBeNull();
    expect(s().past).toHaveLength(1);
    const h = halves(flat(), j);
    expect([h.t.pinDiameter, h.t.pinAt]).toEqual([1 / 4, 1 / 4]);
    expect([h.m.pinDiameter, h.m.pinAt, h.m.pinFrom]).toEqual([1 / 4, 5 / 16, 'min']);
    expect(stateOf(flat(), j)).toEqual({ state: 'drawbored', draw: 1 / 16 });
    // The other end's joint (another tenon, another mortise, no shared storage) is untouched.
    expect(stateOf(flat(), jointAt(flat(), 'Front right'))).toBeNull();
    s().undo();
    expect(s().doc).toBe(before);
  });

  it('a refusal writes nothing (the same document, no entry): a pin fault the write would ADD, naming the part', () => {
    const j = jointAt(flat(), 'Front left');
    const { a, t } = halves(flat(), j);
    const before = s().doc;
    // A draw so large the tenon's bore cuts its shoulder (`at − draw − r ≤ 0`); the mortise's bore alone would be clean.
    expect(s().setDrawbore(a.id, t.id, { ...SPEC, draw: 1 / 4 })).toBe(drawboreRefused('Apron', tenonPinFaultText('leaves-tenon')));
    expect(s().doc).toBe(before);
    expect(s().past).toHaveLength(0);
    // A pin as wide as the tenon: every pinned feature faults; the first part in world order (the leg) is named.
    expect(s().setDrawbore(a.id, t.id, { ...SPEC, diameter: t.width })).toBe(drawboreRefused('Front left', mortisePinFaultText('leaves-mortise')));
    expect(s().doc).toBe(before);
    expect(s().past).toHaveLength(0);
  });

  it('a fault the part ALREADY has is not refused again (only an added one is)', () => {
    const j = jointAt(flat(), 'Front left');
    const { a, t } = halves(flat(), j);
    // Hand-written faulted pin on the tenon (a later edit caused it): re-sending the same numbers is a no-op, and a change that
    // keeps the same fault is written.
    const faulted = { ...SPEC, at: 3 / 16 };
    const doc = s().doc;
    const pinnedT = (b: Board) => (b.id === a.id ? { ...b, rectTenons: rectTenonsOf(b).map((x) => (x.id === t.id ? { ...x, pinDiameter: 1 / 4, pinAt: 1 / 8 } : x)) } : b);
    setup({ ...doc, boards: (doc.boards as Board[]).map(pinnedT) });
    expect(tenonPinFaults(halves(flat(), j).a, halves(flat(), j).t)).toEqual(['leaves-tenon']);
    expect(s().setDrawbore(a.id, t.id, faulted)).toBeNull();
    expect(halves(flat(), j).m.pinAt).toBe(3 / 16);
  });

  it('null clears both groups (keys gone, not undefined); one entry', () => {
    const j = jointAt(flat(), 'Front left');
    const { a, t } = halves(flat(), j);
    expect(s().setDrawbore(a.id, t.id, SPEC)).toBeNull();
    expect(s().setDrawbore(a.id, t.id, null)).toBeNull();
    expect(s().past).toHaveLength(2);
    const h = halves(flat(), j);
    expect(['pinDiameter', 'pinAt'].some((k) => k in h.t)).toBe(false);
    expect(['pinDiameter', 'pinAt', 'pinFrom'].some((k) => k in h.m)).toBe(false);
    expect(stateOf(flat(), j)).toBeNull();
  });

  it('a no-op pushes nothing: the same values again, and a clear of an unpinned joint', () => {
    const j = jointAt(flat(), 'Front left');
    const { a, t } = halves(flat(), j);
    const doc0 = s().doc;
    expect(s().setDrawbore(a.id, t.id, null)).toBeNull();
    expect(s().doc).toBe(doc0);
    expect(s().past).toHaveLength(0);
    expect(s().setDrawbore(a.id, t.id, SPEC)).toBeNull();
    const doc1 = s().doc;
    expect(s().setDrawbore(a.id, t.id, { ...SPEC })).toBeNull();
    expect(s().doc).toBe(doc1);
    expect(s().past).toHaveLength(1);
  });

  it('exploded, gesturing, a stale id: null and nothing; an unseated tenon: the refusal', () => {
    const j = jointAt(flat(), 'Front left');
    const { a, t } = halves(flat(), j);
    const doc0 = s().doc;
    useStore.setState({ explode: 0.5 });
    expect(s().setDrawbore(a.id, t.id, SPEC)).toBeNull();
    expect(s().doc).toBe(doc0);
    useStore.setState({ explode: 0, gesturing: true });
    expect(s().setDrawbore(a.id, t.id, SPEC)).toBeNull();
    expect(s().doc).toBe(doc0);
    useStore.setState({ gesturing: false });
    expect(s().setDrawbore('gone', t.id, SPEC)).toBeNull();
    expect(s().setDrawbore(a.id, 'gone', SPEC)).toBeNull();
    // Unseat the joint: the leg moved 1" along X.
    const legId = halves(flat(), j).b.id;
    setup({ ...doc0, boards: (doc0.boards as Board[]).map((b) => (b.id === legId ? { ...b, position: [b.position[0] - 1, b.position[1], b.position[2]] as Board['position'] } : b)) });
    expect(s().setDrawbore(a.id, t.id, SPEC)).toBe(DRAWBORE_NOT_SEATED);
    expect(s().past).toHaveLength(0);
  });

  it('held points are re-judged (inv 24): a point on the bore goes when the pin is cleared', () => {
    const j = jointAt(flat(), 'Front left');
    const { a, t, b } = halves(flat(), j);
    const before = snapPointsFor(b);
    expect(s().setDrawbore(a.id, t.id, SPEC)).toBeNull();
    const leg = worldParts(s().doc).find((x) => x.id === b.id)!;
    const fresh = snapPointsFor(leg).find((p) => !before.some((q) => q.at.every((v, i) => v === p.at[i])));
    expect(fresh).toBeDefined();
    useStore.setState({ tapeAnchor: fresh! });
    expect(s().setDrawbore(a.id, t.id, null)).toBeNull();
    expect(s().tapeAnchor).toBeNull();
  });
});

/** Point `p` (board-local) of `b` in the world. */
const W = (b: Board, p: readonly number[]) => toWorld(b, { length: p[0]!, width: p[1]!, thickness: p[2]! });
const sub = (p: readonly number[], q: readonly number[]) => [p[0]! - q[0]!, p[1]! - q[1]!, p[2]! - q[2]!];
const dotp = (p: readonly number[], q: readonly number[]) => p[0]! * q[0]! + p[1]! * q[1]! + p[2]! * q[2]!;
const unitv = (p: readonly number[]) => { const l = Math.hypot(p[0]!, p[1]!, p[2]!); return p.map((x) => x / l); };
const axisOf = (b: Board, h: Hole) => ({ p: W(b, h.centre), d: unitv(sub(W(b, [h.centre[0] + h.bit[0], h.centre[1] + h.bit[1], h.centre[2] + h.bit[2]]), W(b, h.centre))) });

/** The two DRAWN bores of seated joint `j` (`partGeometry(...).holes`) are parallel and coaxial but for `draw` along the tenon's
 *  axis toward its shoulder (drawborePins.test.ts' `expectDrawn`, copied: a test file is never imported). */
function expectDrawn(f: FlatDocument, j: MortiseJoint, draw: number) {
  const { a, t, b, m } = halves(f, j);
  const th = partGeometry(a).holes.find((h) => h.row === `pin:${t.id}`);
  const mh = partGeometry(b).holes.find((h) => h.row === `pin:${m.id}`);
  expect(th).toBeDefined();
  expect(mh).toBeDefined();
  const T = axisOf(a, th!), M = axisOf(b, mh!);
  expect(Math.abs(Math.abs(dotp(T.d, M.d)) - 1)).toBeLessThan(1e-12);
  const v = sub(T.p, M.p);
  const along = dotp(v, M.d);
  const off = [v[0]! - along * M.d[0]!, v[1]! - along * M.d[1]!, v[2]! - along * M.d[2]!];
  const out = unitv(sub(W(a, [t.end === 'max' ? 1 : 0, 0, 0]), W(a, [t.end === 'max' ? 0 : 1, 0, 0])));
  for (let i = 0; i < 3; i += 1) expect(off[i]!).toBeCloseTo(-draw * out[i]!, 9);
}

/** Each seated joint's id in `f`, by its two halves' world ids and feature ids. */
const jointKey = (f: FlatDocument, j: MortiseJoint) => `${f.boards[j.tenonPart]!.id}#${j.tenon}>${f.boards[j.mortisePart]!.id}#${j.mortise}`;

describe('the closure (spec D6): every joint sharing a stored tenon or mortise', () => {
  it('the LINKED table (one Shape): pinning the front apron\'s left joint pins the back apron\'s joint in the same stored mortise; none is half', () => {
    let d = linkedTableDocument(true);
    expect(d.shapes).toHaveLength(1);
    d = addApron(d, 'Front left', 'Front right');
    d = addApron(d, 'Back left', 'Back right');
    d = addApron(d, 'Front left', 'Back left');
    setup(d);
    const f0 = flat();
    const target = mortiseJoints(f0).find((j) => f0.boards[j.tenonPart]!.name === 'Apron' && f0.boards[j.mortisePart]!.name === 'Front left')!;
    const { a, t, m } = halves(f0, target);
    // The fixture: the back apron's joint at Back left is seated in the SAME stored mortise (the Shape's).
    const mate = mortiseJoints(f0).find((j) => f0.boards[j.tenonPart]!.name === 'Apron (1)' && j.mortise === m.id);
    expect(mate).toBeDefined();
    expect(s().setDrawbore(a.id, t.id, SPEC)).toBeNull();
    expect(s().past).toHaveLength(1);
    const f = flat();
    const states = new Map(mortiseJoints(f).map((j) => [jointKey(f, j), stateOf(f, j)]));
    expect([...states.values()].some((x) => x?.state === 'half')).toBe(false);
    const pinned = mortiseJoints(f).filter((j) => states.get(jointKey(f, j)) !== null);
    expect(new Set(pinned.map((j) => jointKey(f, j)))).toEqual(new Set([jointKey(f0, target), jointKey(f0, mate!)]));
    for (const j of pinned) {
      expect(stateOf(f, j)).toEqual({ state: 'drawbored', draw: 1 / 16 });
      expectDrawn(f, j, 1 / 16);
    }
    // Cleared on the whole closure, from the OTHER member.
    const o = halves(f, mortiseJoints(f).find((j) => jointKey(f, j) === jointKey(f0, mate!))!);
    expect(s().setDrawbore(o.a.id, o.t.id, null)).toBeNull();
    const g = flat();
    expect(mortiseJoints(g).every((j) => stateOf(g, j) === null)).toBe(true);
  });

  it('a definition placed plain and MIRRORED, its legs one Shape: the mirror runs across the pin\'s own dimension; both copies drawbored', () => {
    const d0 = placedTwiceTableDocument(0, true, true);
    const id = (n: string) => worldParts(d0).find((b) => b.name === n && b.id.startsWith('i1/'))!.id;
    setup(addApron(d0, '', '', [id('Front left'), id('Back left')]));
    const f0 = flat();
    expect(mortiseJoints(f0)).toHaveLength(4);
    const target = mortiseJoints(f0).find((j) => f0.boards[j.mortisePart]!.id === id('Front left'))!;
    const { a, t } = halves(f0, target);
    expect(s().setDrawbore(a.id, t.id, SPEC)).toBeNull();
    const f = flat();
    const js = mortiseJoints(f);
    // The closure: the target's mortise is the Shape's, so the mirrored copy's Front left joint (the same stored tenon too) joins.
    const pinned = js.filter((j) => stateOf(f, j) !== null);
    expect(pinned).toHaveLength(2);
    expect(js.some((j) => stateOf(f, j)?.state === 'half')).toBe(false);
    const mirrored = pinned.find((j) => f.boards[j.mortisePart]!.id.startsWith('i2/'))!;
    const { b: leg, m } = halves(f, mirrored);
    expect(mirroredAt(s().doc, leg.id)).toBe(true);
    expect(acrossOf(m)).toBe(mirrorDim(leg));
    for (const j of pinned) {
      expect(stateOf(f, j)).toEqual({ state: 'drawbored', draw: 1 / 16 });
      expectDrawn(f, j, 1 / 16);
    }
    // The side was lowered through the mirror: the mirrored copy sees the other side's name.
    expect(m.pinFrom).toBe('max');
    expect(halves(f, target).m.pinFrom).toBe('min');
  });

  it('a hand-made Shape user stored MIRRORED (turned 180°): one stored mortise seats both ends of a side apron; across = the mirror dimension', () => {
    const d = linkedTableDocument(true);
    const boards = (d.boards as Board[]).map((b) => (b.name === 'Back left' ? { ...b, rotation: 180 as const, mirrored: true as const } : b));
    setup(addApron({ ...d, boards }, 'Front left', 'Back left'));
    const f0 = flat();
    const js0 = mortiseJoints(f0);
    expect(js0).toHaveLength(2);
    // The fixture: ONE stored mortise serves both legs (the mirrored, turned user sees it on its facing side).
    expect(new Set(js0.map((j) => j.mortise)).size).toBe(1);
    const bl = js0.find((j) => f0.boards[j.mortisePart]!.name === 'Back left')!;
    expect(sideAt(s().doc, f0.boards[bl.mortisePart]!.id)).toBe(true);
    expect(acrossOf(halves(f0, bl).m)).toBe(mirrorDim(halves(f0, bl).b));
    const fl = js0.find((j) => j !== bl)!;
    const { a, t } = halves(f0, fl);
    expect(s().setDrawbore(a.id, t.id, { ...SPEC, from: 'max' })).toBeNull();
    const f = flat();
    for (const j of mortiseJoints(f)) {
      expect(stateOf(f, j)).toEqual({ state: 'drawbored', draw: 1 / 16 });
      expectDrawn(f, j, 1 / 16);
    }
    // The target's side as picked; the mirrored user's is the other name for the same stored side.
    expect(halves(f, mortiseJoints(f).find((j) => j.tenon === fl.tenon)!).m.pinFrom).toBe('max');
    expect(halves(f, mortiseJoints(f).find((j) => j.tenon === bl.tenon)!).m.pinFrom).toBe('min');
  });
});

/** The plain table with front and back aprons, the two aprons made ONE Shape (the back a mirrored user turned 180°, so its
 *  tenons sit toward its own outside); the legs unlinked, so each joint's mortise is its own leg's. */
const linkedAprons = () => {
  let d = addApron(addApron(linkedTableDocument(false), 'Front left', 'Front right'), 'Back left', 'Back right');
  const front = d.boards.find((b) => b.name === 'Apron') as Board;
  const back = d.boards.find((b) => b.name === 'Apron (1)') as Board;
  const shape = { id: 'S', ...Object.fromEntries([...SHARED_KEYS].filter((k) => k in front).map((k) => [k, (front as unknown as Record<string, unknown>)[k]])) };
  const user = (b: Board, over: object) => ({ id: b.id, name: b.name, position: b.position, rotation: b.rotation, shape: 'S', ...over }) as unknown as StoredBoard;
  d = migrateDocument({ ...d, shapes: [shape as unknown as Shape],
    boards: d.boards.map((b) => (b === front ? user(front, {}) : b === back ? user(back, { rotation: 180, mirrored: true }) : b)) });
  return d;
};

describe('the closure through a shared TENON (spec D6): linked aprons between unlinked legs', () => {
  /** The shared-tenon closure with both side aprons: every leg is a corner. */
  const withSides = () => addApron(addApron(linkedAprons(), 'Front left', 'Back left'), 'Front right', 'Back right');
  /** The panel's from-None flow on the front apron's joint in Front left: the offset, then the closure-wide side and depth. */
  const defaults = (diameter: number) => {
    const f = flat();
    const { a, t, b, m } = halves(f, jointOf(f, 'Apron', 'Front left'));
    const pin = { ...SPEC, diameter };
    const offset = defaultPinOffset(b, m, pin);
    return { a, t, pin: { ...pin, offset }, place: defaultDrawborePlace(s().doc, a.id, t.id, { ...pin, offset }, f.units) };
  };

  it('S6 on the whole closure: the stopped depth is the LARGEST any member needs (Back left\'s 1-5/16", not the target\'s 1-1/16"); it pins', () => {
    setup(withSides());
    // The members are different mortises: Front left's front mortise is 3/4 from its max (outer) face to the far wall (needs
    // 1-1/16); Back left's, on the same stored tenon, has its walls at 1/2 and 3/4 from min, so from max it needs 1 + 1/4 + 1/16.
    // The target alone (defaultPinPlace) would say 1-1/16, which the store refuses on Back left (stops-short).
    const { a, t, pin, place } = defaults(1 / 4);
    expect(place).toEqual({ from: 'max', depth: 1.3125 });
    const f0 = flat();
    const tgt = halves(f0, jointOf(f0, 'Apron', 'Front left'));
    expect(defaultPinPlace(f0.boards, tgt.b, tgt.m, pin, f0.units, a.id)).toEqual({ from: 'max', depth: 1.0625 });
    expect(s().setDrawbore(a.id, t.id, { ...pin, depth: 1.0625, from: 'max' })).toBe(drawboreRefused('Back left', mortisePinFaultText('stops-short')));
    expect(s().setDrawbore(a.id, t.id, { ...pin, ...place })).toBeNull();
    const f = flat();
    const pinned = mortiseJoints(f).filter((j) => stateOf(f, j) !== null);
    expect(pinned.map((j) => f.boards[j.mortisePart]!.name).sort()).toEqual(['Back left', 'Front left']);
    for (const j of pinned) {
      expect(stateOf(f, j)).toEqual({ state: 'drawbored', draw: 1 / 16 });
      const { b, m } = halves(f, j);
      expect([m.pinFrom, m.pinDepth]).toEqual(['max', 1.3125]);
      expect(mortisePinFaults(b, m)).toEqual([]);
    }
  });

  it('S6 on the whole closure: the side is one whose entry is clear on EVERY member, not just the target\'s (min first)', () => {
    // No side aprons: the target (Front left) is clear both ways, so alone it takes min. A block over Back left's min-face mouth (the
    // member on the same stored tenon) covers that member's entry from min; max is clear on both, so the closure takes max.
    const d = linkedAprons();
    setup(d);
    const f0 = flat();
    const mate = halves(f0, jointOf(f0, 'Apron (1)', 'Back left'));
    const h = mortisePinAxis(mate.b, { ...mate.m, pinDiameter: 1 / 4, pinAt: 5 / 16, pinFrom: 'min' })!;
    const ax = ['length', 'width', 'thickness'].indexOf(h.axis);
    const region = Object.fromEntries((['length', 'width', 'thickness'] as const).map((dim, i) =>
      [dim, i === ax ? [-0.75, 0] : [h.centre[i]! - 0.5, h.centre[i]! + 0.5]])) as unknown as Region;
    const box = worldBox(mate.b, region);
    const block = createBoard({ id: 'blk', name: 'Block', position: [box.min[0]!, box.min[1]!, box.min[2]!],
      length: box.max[0]! - box.min[0]!, thickness: box.max[1]! - box.min[1]!, width: box.max[2]! - box.min[2]! });
    setup({ ...d, boards: [...d.boards, block] });
    const f = flat();
    const { a, t, b, m } = halves(f, jointOf(f, 'Apron', 'Front left'));
    expect(defaultPinPlace(f.boards, b, m, { ...SPEC, offset: 0 }, f.units, a.id)).toEqual({ from: 'min' });
    // From max the block is under Back left's FAR mouth, so it stops, at Back left's depth (far wall 1 from max: 1-5/16); it pins.
    const place = defaultDrawborePlace(s().doc, a.id, t.id, { ...SPEC, offset: 0 }, f.units);
    expect(place).toEqual({ from: 'max', depth: 1.3125 });
    expect(s().setDrawbore(a.id, t.id, { ...SPEC, ...place })).toBeNull();
  });

  it('S6 on the whole closure: a member too thin to stop in (its depth would break out) falls back to right through; it pins', () => {
    setup(withSides());
    // A 7/16" pin: the target needs 3/4 + 7/16 + 1/16 = 1-1/4, Back left 1 + 7/16 + 1/16 = 1-1/2, past its 1-7/16 skin limit.
    const { a, t, pin, place } = defaults(7 / 16);
    expect(place).toEqual({ from: 'max' });
    expect(s().setDrawbore(a.id, t.id, { ...pin, ...place })).toBeNull();
    const f = flat();
    for (const j of mortiseJoints(f).filter((x) => stateOf(f, x) !== null)) {
      expect(stateOf(f, j)).toEqual({ state: 'drawbored', draw: 1 / 16 });
      expect('pinDepth' in halves(f, j).m).toBe(false);
    }
  });

  it('pinning one joint pins the other apron\'s joint on the SAME stored tenon, each in its own leg\'s mortise; none is half', () => {
    setup(linkedAprons());
    const f0 = flat();
    expect(mortiseJoints(f0)).toHaveLength(4);
    const target = jointAt(f0, 'Front left');
    const mate = mortiseJoints(f0).find((j) => jointKey(f0, j) !== jointKey(f0, target) && j.tenon === target.tenon)!;
    // The fixture: the mate is the back apron's, in Back left's own mortise (another storage).
    expect(f0.boards[mate.tenonPart]!.name).toBe('Apron (1)');
    expect(f0.boards[mate.mortisePart]!.name).toBe('Back left');
    const { a, t } = halves(f0, target);
    expect(s().setDrawbore(a.id, t.id, { ...SPEC, from: 'max' })).toBeNull();
    expect(s().past).toHaveLength(1);
    const f = flat();
    const key = (j: MortiseJoint) => jointKey(f0, j);
    for (const j of mortiseJoints(f)) {
      const k = jointKey(f, j);
      if (k === key(target) || k === key(mate)) {
        expect(stateOf(f, j)).toEqual({ state: 'drawbored', draw: 1 / 16 });
        expectDrawn(f, j, 1 / 16);
        // Claude's call: a member's mortise of ANOTHER storage takes the same side NAME on its own world part.
        expect(halves(f, j).m.pinFrom).toBe('max');
      } else {
        expect(stateOf(f, j)).toBeNull();
      }
    }
  });
  it('D11: with an offset, the shared tenon is decided once and the OTHER member\'s mortise back-projected onto it: both drawbored', () => {
    setup(linkedAprons());
    const f0 = flat();
    const target = jointAt(f0, 'Front left');
    const mate = mortiseJoints(f0).find((j) => jointKey(f0, j) !== jointKey(f0, target) && j.tenon === target.tenon)!;
    const { a, t } = halves(f0, target);
    expect(s().setDrawbore(a.id, t.id, { ...SPEC, offset: 0.5 })).toBeNull();
    const f = flat();
    const at = (j: MortiseJoint) => halves(f, mortiseJoints(f).find((x) => jointKey(f, x) === jointKey(f0, j))!);
    expect(at(target).m.pinOffset).toBe(0.5);
    // The mate's mortise is another leg's: its offset is whatever puts its bore on the shared tenon's (here the other sense).
    expect(Math.abs(at(mate).m.pinOffset!)).toBeCloseTo(0.5, 12);
    for (const j of [target, mate]) {
      const x = mortiseJoints(f).find((y) => jointKey(f, y) === jointKey(f0, j))!;
      expect(stateOf(f, x)).toEqual({ state: 'drawbored', draw: 1 / 16 });
      expectDrawn(f, x, 1 / 16);
    }
  });
  it('D11: the mate\'s mortise stored the other way along (the same box): back-projected to the OTHER sign, both drawbored', () => {
    // Back left's mortise rewritten from its other end (alongFrom flipped, station = extent − station): `spec.offset` taken in ITS
    // frame would run the wrong way; back-projected onto the shared tenon's bore it lines up.
    const d = linkedAprons();
    const flipped = { ...d, boards: (d.boards as Board[]).map((b) => (b.name !== 'Back left' ? b : { ...b,
      mortises: b.mortises!.map((m) => ({ ...m, alongFrom: m.alongFrom === 'min' ? 'max' as const : 'min' as const, station: b[m.along] - m.station })) })) };
    setup(flipped);
    const f0 = flat();
    expect(mortiseJoints(f0)).toHaveLength(4);
    const target = jointAt(f0, 'Front left');
    const mate = mortiseJoints(f0).find((j) => jointKey(f0, j) !== jointKey(f0, target) && j.tenon === target.tenon)!;
    const { a, t } = halves(f0, target);
    expect(s().setDrawbore(a.id, t.id, { ...SPEC, offset: 0.5 })).toBeNull();
    const f = flat();
    const at = (j: MortiseJoint) => mortiseJoints(f).find((x) => jointKey(f, x) === jointKey(f0, j))!;
    expect(halves(f, at(target)).m.pinOffset).toBe(0.5);
    expect(halves(f, at(mate)).m.pinOffset).toBeCloseTo(-0.5, 12);
    for (const j of [target, mate]) {
      expect(stateOf(f, at(j))).toEqual({ state: 'drawbored', draw: 1 / 16 });
      expectDrawn(f, at(j), 1 / 16);
    }
  });
});

describe('the carry (spec D8): an edit keeps the pin', () => {
  const pin = () => {
    const j = jointAt(flat(), 'Front left');
    const { a, t } = halves(flat(), j);
    expect(s().setDrawbore(a.id, t.id, SPEC)).toBeNull();
    return j;
  };
  const tenonPin = (t: RectTenon) => [t.pinDiameter, t.pinAt];
  const mortisePin = (m: Mortise) => [m.pinDiameter, m.pinAt, m.pinFrom];

  it('a pinned tenon\'s length edit (the store\'s updateRectTenon) keeps its pin keys', () => {
    const j = pin();
    const { a, t } = halves(flat(), j);
    // Its own stored offsets (an edit re-places only what changed).
    const input = { length: t.length + 1 / 8, width: t.width, thickness: t.thickness,
      widthOffset: tenonOffset(t.width, t.widthFrom, t.widthInset, a.width), thicknessOffset: tenonOffset(t.thickness, t.thicknessFrom, t.thicknessInset, a.thickness) };
    expect(s().updateRectTenon(a.id, t.id, input)).toBeNull();
    const after = rectTenonsOf(worldParts(s().doc).find((x) => x.id === a.id)!).find((x) => x.id === t.id)!;
    expect(after.length).toBe(t.length + 1 / 8);
    expect(tenonPin(after)).toEqual([1 / 4, 1 / 4]);
  });

  it('a pinned mortise\'s depth edit (updateMortise) keeps its pin keys; a pin the edit faults is KEPT and noted', () => {
    const j = pin();
    const { b, m } = halves(flat(), j);
    expect(s().updateMortise(b.id, m.id, { station: m.station, inset: m.inset, long: m.long, short: m.short, depth: (m.depth ?? 0) + 1 / 16 })).toBeNull();
    let now = mortisesOf(worldParts(s().doc).find((x) => x.id === b.id)!).find((x) => x.id === m.id)!;
    expect(now.depth).toBe((m.depth ?? 0) + 1 / 16);
    expect(mortisePin(now)).toEqual([1 / 4, 5 / 16, 'min']);
    // Shallow enough that the bore reaches the bottom: the edit is NOT refused for the pin; the pin stays, faulted.
    expect(s().updateMortise(b.id, m.id, { station: m.station, inset: m.inset, long: m.long, short: m.short, depth: 7 / 16 })).toBeNull();
    now = mortisesOf(worldParts(s().doc).find((x) => x.id === b.id)!).find((x) => x.id === m.id)!;
    expect(now.depth).toBe(7 / 16);
    expect(mortisePin(now)).toEqual([1 / 4, 5 / 16, 'min']);
    expect(mortisePinFaults(worldParts(s().doc).find((x) => x.id === b.id)!, now)).toEqual(['leaves-mortise']);
  });

  it('Fit again (fitApron) on a moved apron keeps both pins: the re-planned mortise carries the old one\'s keys', () => {
    const j = pin();
    const { a, b, m } = halves(flat(), j);
    // The apron lowered 1" by hand: its mortises no longer seat it, so Fit again re-plans them (moved in place, ids kept).
    expect(s().updateBoard(a.id, { position: [a.position[0], a.position[1] - 1, a.position[2]] })).toBeUndefined();
    expect(mortiseJoints(flat()).some((x) => flat().boards[x.mortisePart]!.name === 'Front left')).toBe(false);
    expect(s().fitApron(a.id)).toBeNull();
    const f = flat();
    const now = mortisesOf(f.boards.find((x) => x.id === b.id)!).find((x) => x.id === m.id)!;
    // It moved (the plan re-placed it) and kept its pin.
    expect(now.station).not.toBe(m.station);
    expect(mortisePin(now)).toEqual([1 / 4, 5 / 16, 'min']);
    const again = jointAt(f, 'Front left');
    expect(stateOf(f, again)).toEqual({ state: 'drawbored', draw: 1 / 16 });
    expect(tenonPin(halves(f, again).t)).toEqual([1 / 4, 1 / 4]);
  });
});

// ---- D11: the corner leg, the offsets ----

/** The table with all four tenon aprons at the panel defaults (Add apron's own numbers). */
const fourAprons = (linked: boolean) => {
  let d = linkedTableDocument(linked);
  d = addApron(d, 'Front left', 'Front right');
  d = addApron(d, 'Back left', 'Back right');
  d = addApron(d, 'Front left', 'Back left');
  return addApron(d, 'Front right', 'Back right');
};
/** The seated joint of apron `apron` (world name) in leg `leg`. */
const jointOf = (f: FlatDocument, apron: string, leg: string) =>
  mortiseJoints(f).find((j) => f.boards[j.tenonPart]!.name === apron && f.boards[j.mortisePart]!.name === leg)!;
/** Every pair of pin bores on one part whose bounding prisms meet (the corner check, by the same machinery the decider uses). */
const crossingPins = (b: Board) => {
  const hs = mortisesOf(b).map((m) => mortisePinAxis(b, m)).filter((h): h is Hole => h !== null);
  const out: string[] = [];
  for (let i = 0; i < hs.length; i += 1) for (let k = i + 1; k < hs.length; k += 1) if (hullsMeet(boreHull(hs[i]!), boreHull(hs[k]!))) out.push(`${hs[i]!.row}×${hs[k]!.row}`);
  return out;
};
const LEGS = ['Front left', 'Front right', 'Back left', 'Back right'];

describe.each([true, false])('the corner leg (D11), linked %s: the second pin at the same height', (linked) => {
  beforeEach(() => setup(fourAprons(linked)));

  it('the probe: both pins centred (written past the store), the two bores cross in the corner leg and each pin reports meets', () => {
    // Before D11, `mortisePinFaults` judged other mortises' PIECES and stored holes only, so this state was reachable through the
    // store: each pin centred on its mortise's long span, both at one height, perpendicular, so the axes intersect.
    const f0 = flat();
    const legId = f0.boards.find((b) => b.name === 'Front left')!.id;
    const pinBoth = (doc: SloydDocument) => {
      const pin = (m: Mortise): Mortise => ({ ...m, pinDiameter: 1 / 4, pinAt: 5 / 16, pinFrom: 'min' });
      const fj = jointOf(f0, 'Apron', 'Front left'), sj = jointOf(f0, 'Apron (2)', 'Front left');
      return { ...doc, ...(linked
        ? { shapes: doc.shapes!.map((sh) => ({ ...sh, mortises: sh.mortises!.map((m) => (m.id === fj.mortise || m.id === sj.mortise ? pin(m) : m)) })) }
        : { boards: (doc.boards as Board[]).map((b) => (b.id !== legId ? b : { ...b, mortises: b.mortises!.map(pin) })) }) } as SloydDocument;
    };
    const f = flatDocument(pinBoth(s().doc));
    const leg = f.boards.find((b) => b.id === legId)!;
    expect(mortisesOf(leg).filter((m) => m.pinDiameter !== undefined)).toHaveLength(2);
    expect(crossingPins(leg)).toHaveLength(1);
    for (const m of mortisesOf(leg).filter((x) => x.pinDiameter !== undefined)) {
      expect(mortiseFaults(leg, m)).toEqual([]);
      expect(mortisePinFaults(leg, m)).toEqual(['meets']);
    }
  });

  it('the store refuses the second pin forced centred (offset 0), naming the corner leg; nothing written', () => {
    const f0 = flat();
    const front = halves(f0, jointOf(f0, 'Apron', 'Front left'));
    expect(s().setDrawbore(front.a.id, front.t.id, SPEC)).toBeNull();
    const f1 = flat();
    const side = halves(f1, jointOf(f1, 'Apron (2)', 'Front left'));
    const before = s().doc;
    expect(s().setDrawbore(side.a.id, side.t.id, SPEC)).toBe(drawboreRefused('Front left', mortisePinFaultText('meets')));
    expect(s().doc).toBe(before);
    expect(s().past).toHaveLength(1);
  });

  it('the panel\'s default staggers it (+long/4 along the mortise): both joints drawbored, no two pins cross on any leg', () => {
    const f0 = flat();
    const front = halves(f0, jointOf(f0, 'Apron', 'Front left'));
    // The front pin first: nothing to clear, so centred.
    expect(defaultPinOffset(front.b, front.m, SPEC)).toBe(0);
    expect(s().setDrawbore(front.a.id, front.t.id, SPEC)).toBeNull();
    const f1 = flat();
    const side = halves(f1, jointOf(f1, 'Apron (2)', 'Front left'));
    const offset = defaultPinOffset(side.b, side.m, SPEC);
    expect(offset).toBe(side.m.long / 4);
    expect(offset).toBe(9 / 16);
    expect(s().setDrawbore(side.a.id, side.t.id, { ...SPEC, offset })).toBeNull();
    const f = flat();
    for (const name of LEGS) expect(crossingPins(f.boards.find((b) => b.name === name)!), name).toEqual([]);
    const pinned = mortiseJoints(f).filter((j) => stateOf(f, j) !== null);
    // Linked: each closure is two joints (one Shape mortise each); unlinked: one joint each.
    expect(pinned).toHaveLength(linked ? 4 : 2);
    for (const j of pinned) {
      expect(stateOf(f, j)).toEqual({ state: 'drawbored', draw: 1 / 16 });
      expectDrawn(f, j, 1 / 16);
      const { a, t, b, m } = halves(f, j);
      expect(tenonPinFaults(a, t)).toEqual([]);
      expect(mortisePinFaults(b, m)).toEqual([]);
    }
    // The side mortise stores the offset; its tenon the computed match (−9/16: the apron's widthFrom is min, its width runs up,
    // and the leg mortise's alongFrom is max, so +9/16 along it runs down).
    const s1 = halves(f, jointOf(f, 'Apron (2)', 'Front left'));
    expect(s1.m.pinOffset).toBe(9 / 16);
    expect(s1.t.pinOffset).toBeCloseTo(-9 / 16, 12);
    // The front joint is untouched: centred, no offset key on either half.
    const f2 = halves(f, jointOf(f, 'Apron', 'Front left'));
    expect('pinOffset' in f2.m || 'pinOffset' in f2.t).toBe(false);
  });
});

describe('the offsets through the store (D11)', () => {
  it('a non-zero offset: the mortise stores it, the tenon a computed match; re-pinned at 0 drops BOTH keys; null clears them', () => {
    const j = jointAt(flat(), 'Front left');
    const { a, t } = halves(flat(), j);
    expect(s().setDrawbore(a.id, t.id, { ...SPEC, offset: 0.5 })).toBeNull();
    let h = halves(flat(), j);
    expect(h.m.pinOffset).toBe(0.5);
    expect(typeof h.t.pinOffset).toBe('number');
    expect(Math.abs(h.t.pinOffset!)).toBeCloseTo(0.5, 12);
    expect(stateOf(flat(), j)).toEqual({ state: 'drawbored', draw: 1 / 16 });
    expectDrawn(flat(), j, 1 / 16);
    // The same values again: a no-op.
    const doc1 = s().doc;
    expect(s().setDrawbore(a.id, t.id, { ...SPEC, offset: 0.5 })).toBeNull();
    expect(s().doc).toBe(doc1);
    expect(s().setDrawbore(a.id, t.id, SPEC)).toBeNull();
    h = halves(flat(), j);
    expect('pinOffset' in h.m || 'pinOffset' in h.t).toBe(false);
    expect(stateOf(flat(), j)).toEqual({ state: 'drawbored', draw: 1 / 16 });
    expect(s().setDrawbore(a.id, t.id, { ...SPEC, offset: -0.25 })).toBeNull();
    expect(s().setDrawbore(a.id, t.id, null)).toBeNull();
    h = halves(flat(), j);
    expect(['pinDiameter', 'pinAt', 'pinOffset'].some((k) => k in h.t)).toBe(false);
    expect(['pinDiameter', 'pinAt', 'pinFrom', 'pinOffset'].some((k) => k in h.m)).toBe(false);
    // The saved document reloads whole (a stray offset would drop the entry).
    const again = migrateDocument(JSON.parse(JSON.stringify(s().doc)));
    expect(mortiseJoints(flatDocument(again))).toHaveLength(2);
  });

  it('an offset past the flat run is refused with its words (off-centre), nothing written', () => {
    const j = jointAt(flat(), 'Front left');
    const { a, t, b, m } = halves(flat(), j);
    const before = s().doc;
    expect(s().setDrawbore(a.id, t.id, { ...SPEC, offset: m.long / 2 })).toBe(drawboreRefused(b.name, mortisePinFaultText('off-centre')));
    expect(s().doc).toBe(before);
  });

  it('the LINKED table and a MIRRORED user: one stored offset, both copies drawbored and coaxial', () => {
    const d0 = placedTwiceTableDocument(0, true, true);
    const id = (n: string) => worldParts(d0).find((b) => b.name === n && b.id.startsWith('i1/'))!.id;
    setup(addApron(d0, '', '', [id('Front left'), id('Back left')]));
    const f0 = flat();
    const target = mortiseJoints(f0).find((j) => f0.boards[j.mortisePart]!.id === id('Front left'))!;
    const { a, t } = halves(f0, target);
    expect(s().setDrawbore(a.id, t.id, { ...SPEC, offset: 0.375 })).toBeNull();
    const f = flat();
    const pinned = mortiseJoints(f).filter((j) => stateOf(f, j) !== null);
    expect(pinned).toHaveLength(2);
    expect(pinned.some((j) => mirroredAt(s().doc, f.boards[j.mortisePart]!.id))).toBe(true);
    for (const j of pinned) {
      expect(stateOf(f, j)).toEqual({ state: 'drawbored', draw: 1 / 16 });
      expectDrawn(f, j, 1 / 16);
      expect(halves(f, j).m.pinOffset).toBe(0.375);
    }
  });

  it('Fit again keeps a non-zero offset on the refit mortise (and the joint stays drawbored)', () => {
    const j = jointAt(flat(), 'Front left');
    const { a, t, b, m } = halves(flat(), j);
    expect(s().setDrawbore(a.id, t.id, { ...SPEC, offset: 0.5 })).toBeNull();
    const tOff = halves(flat(), j).t.pinOffset;
    expect(s().updateBoard(a.id, { position: [a.position[0], a.position[1] - 1, a.position[2]] })).toBeUndefined();
    expect(s().fitApron(a.id)).toBeNull();
    const f = flat();
    const now = mortisesOf(f.boards.find((x) => x.id === b.id)!).find((x) => x.id === m.id)!;
    expect(now.station).not.toBe(m.station);
    expect(now.pinOffset).toBe(0.5);
    const again = jointAt(f, 'Front left');
    expect(halves(f, again).t.pinOffset).toBe(tOff);
    expect(stateOf(f, again)).toEqual({ state: 'drawbored', draw: 1 / 16 });
  });

  it.each([['off centre', { offset: 0.5 }], ['a staggered pair', { spacing: 0.75, stagger: 0.125 }]])(
    'Fit again past the leg\'s middle, where the mortise is measured from the other end: %s, still drawbored (fu 1186)', (_, pin) => {
      const j = jointAt(flat(), 'Front left');
      const { a, t, b, m } = halves(flat(), j);
      expect(s().setDrawbore(a.id, t.id, { ...SPEC, ...pin })).toBeNull();
      const drawn = stateOf(flat(), jointAt(flat(), 'Front left'));
      expect(drawn?.state).toBe('drawbored');
      expect(s().updateBoard(a.id, { position: [a.position[0], 4, a.position[2]] })).toBeUndefined();
      expect(s().fitApron(a.id)).toBeNull();
      const f = flat();
      const now = mortisesOf(f.boards.find((x) => x.id === b.id)!).find((x) => x.id === m.id)!;
      expect(now.alongFrom).not.toBe(m.alongFrom);
      expect(stateOf(f, jointAt(f, 'Front left'))).toEqual(drawn);
    });

  it('a pinned tenon\'s edit keeps its offset (updateRectTenon)', () => {
    const j = jointAt(flat(), 'Front left');
    const { a, t } = halves(flat(), j);
    expect(s().setDrawbore(a.id, t.id, { ...SPEC, offset: 0.5 })).toBeNull();
    const t1 = halves(flat(), j).t;
    const input = { length: t1.length + 1 / 8, width: t1.width, thickness: t1.thickness,
      widthOffset: tenonOffset(t1.width, t1.widthFrom, t1.widthInset, a.width), thicknessOffset: tenonOffset(t1.thickness, t1.thicknessFrom, t1.thicknessInset, a.thickness) };
    expect(s().updateRectTenon(a.id, t.id, input)).toBeNull();
    const after = rectTenonsOf(worldParts(s().doc).find((x) => x.id === a.id)!).find((x) => x.id === t.id)!;
    expect(after.pinOffset).toBe(t1.pinOffset);
  });
});

describe('D11: a closure that cannot line up (DRAWBORE_TWO_PLACES)', () => {
  /** Linked legs (one Shape) AND linked aprons (one Shape, the back a mirrored user turned 180°): the front apron's joint at Front
   *  left and the back apron's at Back left share BOTH their tenon and their mortise. Raised `dy`, the front apron still seats
   *  (its centre line within TOUCH) but its tenon no longer sits where the back one does on the shared mortise. */
  const cycle = (dy: number) => {
    let d = addApron(addApron(linkedTableDocument(true), 'Front left', 'Front right'), 'Back left', 'Back right');
    const front = d.boards.find((b) => b.name === 'Apron') as Board;
    const back = d.boards.find((b) => b.name === 'Apron (1)') as Board;
    const shape = { id: 'S', ...Object.fromEntries([...SHARED_KEYS].filter((k) => k in front).map((k) => [k, (front as unknown as Record<string, unknown>)[k]])) };
    const user = (b: Board, over: object) => ({ id: b.id, name: b.name, position: b.position, rotation: b.rotation, shape: 'S', ...over }) as unknown as StoredBoard;
    d = migrateDocument({ ...d, shapes: [...(d.shapes ?? []), shape as unknown as Shape],
      boards: d.boards.map((b) => (b === front ? user(front, { position: [front.position[0], front.position[1] + dy, front.position[2]] })
        : b === back ? user(back, { rotation: 180, mirrored: true }) : b)) });
    return d;
  };

  it('placed alike, both members drawbored with one stored offset each', () => {
    setup(cycle(0));
    const f0 = flat();
    const j = jointAt(f0, 'Front left');
    const { a, t } = halves(f0, j);
    expect(s().setDrawbore(a.id, t.id, { ...SPEC, offset: 0.5 })).toBeNull();
    const f = flat();
    const pinned = mortiseJoints(f).filter((x) => stateOf(f, x) !== null);
    expect(pinned).toHaveLength(2);
    for (const x of pinned) expect(stateOf(f, x)).toEqual({ state: 'drawbored', draw: 1 / 16 });
  });

  it('the front apron raised 1/64": refused, naming the tenon part that cannot line up; nothing written', () => {
    setup(cycle(1 / 64));
    const f0 = flat();
    const j = jointAt(f0, 'Front left');
    const { a, t } = halves(f0, j);
    const before = s().doc;
    expect(s().setDrawbore(a.id, t.id, { ...SPEC, offset: 0.5 })).toBe(drawboreRefused('Apron (1)', DRAWBORE_TWO_PLACES));
    expect(s().setDrawbore(a.id, t.id, SPEC)).toBe(drawboreRefused('Apron (1)', DRAWBORE_TWO_PLACES));
    expect(s().doc).toBe(before);
  });
});

// ---- The carry onto a NEW joint (fu 1062: `carryDrawbore`, run inside the planner's ONE edit) ----

/** Add apron through the STORE at the panel defaults (the test-local `addApron`'s numbers), between the parts named `a` and `b`. */
const storeApron = (a: string, b: string) => {
  const d = s().doc;
  const ids = pairNamed(d, a, b);
  const base = { joint: 'tenons' as const, top: defaultTop(d, ids), width: 3, thickness: 0.75, tenon: defaultTenon(0.75, d.units) };
  const offset = defaultTenonOffset(d, ids, base);
  return s().addApron(ids, { ...base, offset, tenonLength: defaultTenonLength(d, ids, { ...base, offset }) });
};
/** The joint of `f` whose key (`jointKey`) is `k`. */
const byKey = (f: FlatDocument, k: string) => mortiseJoints(f).find((j) => jointKey(f, j) === k);
/** Every world part's tenons and mortises in `f`, by part id (to see that nothing else changed). */
const features = (f: FlatDocument) => f.boards.map((b) => ({ id: b.id, rectTenons: rectTenonsOf(b), mortises: mortisesOf(b) }));

describe('Add apron onto a leg whose Shape mortise is already pinned (fu 1062: the new joint takes the pin)', () => {
  /** The linked table (one leg Shape) with the front apron, its Front left joint pinned at a 1/2" offset. */
  const pinnedFront = () => {
    setup(addApron(linkedTableDocument(true), 'Front left', 'Front right'));
    const f0 = flat();
    const { a, t } = halves(f0, jointAt(f0, 'Front left'));
    expect(s().setDrawbore(a.id, t.id, { ...SPEC, offset: 0.5 })).toBeNull();
    useStore.setState({ past: [] });
    return { a, t };
  };

  it('the cut-tenon plan reuses the pinned mortise (no twin appended, no refusal); the new joint reads DRAWBORED, one undo entry', () => {
    pinnedFront();
    const before = flat().boards.find((b) => b.name === 'Back left')!;
    const doc0 = s().doc;
    const front0 = jointKey(flat(), jointAt(flat(), 'Front left'));
    const frontHalves0 = halves(flat(), byKey(flat(), front0)!);
    expect(storeApron('Back left', 'Back right')).toBeNull();
    expect(s().past).toHaveLength(1);
    const f = flat();
    const leg = f.boards.find((b) => b.name === 'Back left')!;
    expect(mortisesOf(leg).map((m) => m.id)).toEqual(mortisesOf(before).map((m) => m.id));
    const back = jointOf(f, 'Apron (1)', 'Back left');
    const pinned = mortisesOf(before).find((m) => m.pinDiameter !== undefined)!;
    expect(back.mortise).toBe(pinned.id);
    expect(stateOf(f, back)).toEqual({ state: 'drawbored', draw: 1 / 16 });
    expectDrawn(f, back, 1 / 16);
    const h = halves(f, back);
    expect([h.t.pinDiameter, h.t.pinAt]).toEqual([1 / 4, 1 / 4]);
    // The shared mortise and the source joint are untouched.
    expect(h.m).toEqual(pinned);
    expect(halves(f, byKey(f, front0)!)).toEqual(frontHalves0);
    // Undo removes the apron and its pin together.
    s().undo();
    expect(s().doc).toBe(doc0);
  });

  it('a HALF source copies nothing: the front apron\'s tenon pin stripped, the new back joint stays half', () => {
    const { a, t } = pinnedFront();
    const d = s().doc;
    setup({ ...d, boards: (d.boards as Board[]).map((b) => (b.id !== a.id ? b
      : { ...b, rectTenons: rectTenonsOf(b).map((x) => { if (x.id !== t.id) return x; const { pinDiameter: _d, pinAt: _a, pinOffset: _o, ...rest } = x; return rest; }) })) });
    expect(stateOf(flat(), jointAt(flat(), 'Front left'))).toEqual({ state: 'half' });
    expect(storeApron('Back left', 'Back right')).toBeNull();
    const f = flat();
    const back = jointOf(f, 'Apron (1)', 'Back left');
    expect(stateOf(f, back)).toEqual({ state: 'half' });
    expect(halves(f, back).t.pinDiameter).toBeUndefined();
  });

  it('a PRE-EXISTING half joint stays half: only a joint the action creates takes the pin', () => {
    pinnedFront();
    // The back apron added past the store (the document-level plan): its joint reads half, as before fu 1062.
    setup(addApron(s().doc, 'Back left', 'Back right'));
    const back0 = jointKey(flat(), jointOf(flat(), 'Apron (1)', 'Back left'));
    expect(stateOf(flat(), byKey(flat(), back0)!)).toEqual({ state: 'half' });
    // A further apron through the store (the right side): new joints, none on the pinned closure; the old half one is left alone.
    expect(storeApron('Front right', 'Back right')).toBeNull();
    const f = flat();
    expect(stateOf(f, byKey(f, back0)!)).toEqual({ state: 'half' });
    expect(halves(f, byKey(f, back0)!).t.pinDiameter).toBeUndefined();
  });
});

describe('a closure whose stored pins already disagree (fu 1062: `keepsEveryPin`)', () => {
  it('a new joint on it takes no pin: the carry would re-write the other member\'s tenon, so nothing is carried', () => {
    // Linked legs, Back left and Back right MIRRORED users turned 180°: one stored mortise seats both ends of each side apron.
    const d = linkedTableDocument(true);
    const boards = (d.boards as Board[]).map((b) => (b.name === 'Back left' || b.name === 'Back right' ? { ...b, rotation: 180 as const, mirrored: true as const } : b));
    setup(addApron({ ...d, boards }, 'Front left', 'Back left'));
    const f0 = flat();
    const [j1, j2] = mortiseJoints(f0);
    expect(j1!.mortise).toBe(j2!.mortise);
    const { a, t } = halves(f0, j1!);
    expect(s().setDrawbore(a.id, t.id, SPEC)).toBeNull();
    // As loaded (the loader keeps it): the side apron's other tenon bored 1/16 nearer its shoulder, a 1/8" draw. Both drawbored.
    const other = halves(flat(), j2!).t;
    const doc = s().doc;
    setup({ ...doc, boards: (doc.boards as Board[]).map((b) => (b.id !== a.id ? b
      : { ...b, rectTenons: rectTenonsOf(b).map((x) => (x.id === other.id ? { ...x, pinAt: 3 / 16 } : x)) })) });
    const f1 = flat();
    expect(mortiseJoints(f1).map((j) => stateOf(f1, j))).toEqual([{ state: 'drawbored', draw: 1 / 16 }, { state: 'drawbored', draw: 1 / 8 }]);
    const pinned = features(f1);
    // The right side apron through the store reuses that stored mortise at both its ends: two NEW half joints on the closure.
    expect(storeApron('Front right', 'Back right')).toBeNull();
    const f = flat();
    const fresh = mortiseJoints(f).filter((j) => f.boards[j.tenonPart]!.id !== a.id);
    expect(fresh).toHaveLength(2);
    for (const j of fresh) {
      expect(j.mortise).toBe(j1!.mortise);
      expect(stateOf(f, j)).toEqual({ state: 'half' });
    }
    // Every pin already stored is as it was (the 1/8" draw included).
    expect(features(f).filter((x) => pinned.some((p) => p.id === x.id))).toEqual(pinned);
  });
});

describe('Mortise to fit on a pinned SHARED tenon (fu 1062): linked aprons, unlinked legs, the mate a MIRRORED user', () => {
  /** `doc`, Back left's mortise (the back apron's seat) removed through the store; the back apron's id and its seated tenon's id. */
  const unseatBack = (doc: SloydDocument) => {
    setup(doc);
    const f0 = flat();
    const mate = halves(f0, jointOf(f0, 'Apron (1)', 'Back left'));
    s().removeMortise(mate.b.id, mate.m.id);
    expect(jointOf(flat(), 'Apron (1)', 'Back left')).toBeUndefined();
    useStore.setState({ past: [] });
    return { apron: mate.a.id, tenon: mate.t.id, leg: mate.b.id };
  };
  const pinFront = (spec: DrawboreSpec) => {
    const f0 = flat();
    const { a, t } = halves(f0, jointOf(f0, 'Apron', 'Front left'));
    expect(s().setDrawbore(a.id, t.id, spec)).toBeNull();
    useStore.setState({ past: [] });
  };

  it('the new mortise takes the closure\'s pin (back-projected onto the shared tenon), drawbored, one undo entry', () => {
    const { apron, tenon } = unseatBack(linkedAprons());
    pinFront({ ...SPEC, offset: 0.5, from: 'max' });
    const f1 = flat();
    const front = halves(f1, jointOf(f1, 'Apron', 'Front left'));
    const doc0 = s().doc;
    expect(s().mortiseToFit(apron, tenon)).toBeNull();
    expect(s().past).toHaveLength(1);
    const f = flat();
    const back = jointOf(f, 'Apron (1)', 'Back left');
    expect(stateOf(f, back)).toEqual({ state: 'drawbored', draw: 1 / 16 });
    expectDrawn(f, back, 1 / 16);
    const h = halves(f, back);
    expect([h.m.pinDiameter, h.m.pinAt, h.m.pinFrom]).toEqual([1 / 4, 5 / 16, 'max']);
    expect(Math.abs(h.m.pinOffset!)).toBeCloseTo(0.5, 12);
    expect(halves(f, jointOf(f, 'Apron', 'Front left'))).toEqual(front);
    s().undo();
    expect(s().doc).toBe(doc0);
  });

  it('the SOURCE a mirrored user: the back apron\'s joint pinned, Front left\'s mortise re-made by Mortise to fit takes its pin', () => {
    setup(linkedAprons());
    const f0 = flat();
    const front = halves(f0, jointOf(f0, 'Apron', 'Front left'));
    s().removeMortise(front.b.id, front.m.id);
    const f1 = flat();
    const mate = halves(f1, jointOf(f1, 'Apron (1)', 'Back left'));
    expect(s().setDrawbore(mate.a.id, mate.t.id, { ...SPEC, offset: 0.5 })).toBeNull();
    const source = halves(flat(), jointOf(flat(), 'Apron (1)', 'Back left'));
    useStore.setState({ past: [] });
    expect(s().mortiseToFit(front.a.id, front.t.id)).toBeNull();
    expect(s().past).toHaveLength(1);
    const f = flat();
    const again = jointOf(f, 'Apron', 'Front left');
    expect(stateOf(f, again)).toEqual({ state: 'drawbored', draw: 1 / 16 });
    expectDrawn(f, again, 1 / 16);
    const h = halves(f, again);
    expect([h.m.pinDiameter, h.m.pinAt, h.m.pinFrom]).toEqual([1 / 4, 5 / 16, 'min']);
    expect(Math.abs(h.m.pinOffset!)).toBeCloseTo(0.5, 12);
    expect(halves(f, jointOf(f, 'Apron (1)', 'Back left'))).toEqual(source);
  });

  it('Fit again on a moved apron: its re-seated joint (unseated before the refit) takes the shared tenon\'s pin', () => {
    setup(linkedAprons());
    const f0 = flat();
    const front = halves(f0, jointOf(f0, 'Apron', 'Front left'));
    // The front apron lowered 1" by hand: unseated at both legs; then the back apron's joint pinned (the shared tenon with it).
    expect(s().updateBoard(front.a.id, { position: [front.a.position[0], front.a.position[1] - 1, front.a.position[2]] })).toBeUndefined();
    expect(jointOf(flat(), 'Apron', 'Front left')).toBeUndefined();
    const f1 = flat();
    const mate = halves(f1, jointOf(f1, 'Apron (1)', 'Back left'));
    expect(s().setDrawbore(mate.a.id, mate.t.id, { ...SPEC, offset: 0.5 })).toBeNull();
    const source = halves(flat(), jointOf(flat(), 'Apron (1)', 'Back left'));
    useStore.setState({ past: [] });
    expect(s().fitApron(front.a.id)).toBeNull();
    expect(s().past).toHaveLength(1);
    const f = flat();
    const again = jointOf(f, 'Apron', 'Front left');
    expect(again).toBeDefined();
    expect(stateOf(f, again)).toEqual({ state: 'drawbored', draw: 1 / 16 });
    expectDrawn(f, again, 1 / 16);
    expect(halves(f, jointOf(f, 'Apron (1)', 'Back left'))).toEqual(source);
  });

  it('a copy that would fault in the new member is not written: the action succeeds, the joint stays half, nothing else changed', () => {
    // Both side aprons (every leg a corner): a pin stopped at 1-1/16 from max suits Front left alone; Back left's re-made mortise
    // needs 1-5/16 (the closure-wide case above), so the copy would stop short there.
    const { apron, tenon, leg } = unseatBack(addApron(addApron(linkedAprons(), 'Front left', 'Back left'), 'Front right', 'Back right'));
    pinFront({ ...SPEC, from: 'max', depth: 1.0625 });
    const f0 = flat();
    expect(s().mortiseToFit(apron, tenon)).toBeNull();
    expect(s().past).toHaveLength(1);
    const f = flat();
    const back = jointOf(f, 'Apron (1)', 'Back left');
    expect(stateOf(f, back)).toEqual({ state: 'half' });
    const h = halves(f, back);
    expect(h.m.pinDiameter).toBeUndefined();
    // Nothing but the new mortise: every part's features as before, Back left's but for the one added.
    const now = features(f).map((x) => (x.id === leg ? { ...x, mortises: x.mortises.filter((m) => m.id !== h.m.id) } : x));
    expect(now).toEqual(features(f0));
  });
});

// ---- The stopped pin (stopped pin spec S6, S7; fu 1058) ----

/** The front joint in Front left, stopped from min: far wall 1 (the walls at 3/4 and 1), so the bound is 1-1/4 and the skin 1-7/16. */
const STOP = { ...SPEC, depth: 1.25 };
const covers = (f: FlatDocument) => mortiseJoints(f).map((j) => {
  const { a, b, m } = halves(f, j);
  return m.pinDiameter === undefined ? null : pinMouthCover(f.boards, b, m, a.id);
}).filter((c) => c !== null && (c.entry !== null || c.exit !== null));

describe('setDrawbore with a depth (S7)', () => {
  it('writes pinDepth on the mortise only (its own depth untouched), drawbored, the bore blind; one entry; undo restores', () => {
    const before = s().doc;
    const j = jointAt(flat(), 'Front left');
    const { a, t, m: m0 } = halves(flat(), j);
    expect(s().setDrawbore(a.id, t.id, STOP)).toBeNull();
    expect(s().past).toHaveLength(1);
    const h = halves(flat(), j);
    expect([h.m.pinDiameter, h.m.pinAt, h.m.pinFrom, h.m.pinDepth]).toEqual([1 / 4, 5 / 16, 'min', 1.25]);
    expect(h.m.depth).toBe(m0.depth);
    expect('pinDepth' in h.t).toBe(false);
    expect(stateOf(flat(), j)).toEqual({ state: 'drawbored', draw: 1 / 16 });
    const bore = partGeometry(h.b).holes.find((x) => x.row === `pin:${h.m.id}`)!;
    expect([bore.through, bore.depth]).toEqual([false, 1.25]);
    s().undo();
    expect(s().doc).toBe(before);
  });

  it('an ADDED stops-short or breaks-out refuses with its words, naming the part; nothing written', () => {
    const { a, t } = halves(flat(), jointAt(flat(), 'Front left'));
    const before = s().doc;
    expect(s().setDrawbore(a.id, t.id, { ...SPEC, depth: 1.25 - 1 / 64 })).toBe(drawboreRefused('Front left', mortisePinFaultText('stops-short')));
    expect(s().setDrawbore(a.id, t.id, { ...SPEC, depth: 1.4375 + 1 / 64 })).toBe(drawboreRefused('Front left', mortisePinFaultText('breaks-out')));
    expect(s().doc).toBe(before);
    expect(s().past).toHaveLength(0);
    // The bounds themselves are clean.
    expect(s().setDrawbore(a.id, t.id, { ...SPEC, depth: 1.4375 })).toBeNull();
    expect(s().setDrawbore(a.id, t.id, STOP)).toBeNull();
  });

  it('back to through drops the key; null clears it with the group (no orphan pinDepth, which the loader would drop the mortise for)', () => {
    const j = jointAt(flat(), 'Front left');
    const { a, t } = halves(flat(), j);
    expect(s().setDrawbore(a.id, t.id, STOP)).toBeNull();
    expect(s().setDrawbore(a.id, t.id, SPEC)).toBeNull();
    expect('pinDepth' in halves(flat(), j).m).toBe(false);
    expect(s().setDrawbore(a.id, t.id, STOP)).toBeNull();
    expect(s().setDrawbore(a.id, t.id, null)).toBeNull();
    const m = halves(flat(), j).m;
    expect(['pinDiameter', 'pinAt', 'pinFrom', 'pinOffset', 'pinDepth'].filter((k) => k in m)).toEqual([]);
    // The same depth again is a no-op.
    expect(s().setDrawbore(a.id, t.id, STOP)).toBeNull();
    const n = s().past.length;
    expect(s().setDrawbore(a.id, t.id, STOP)).toBeNull();
    expect(s().past).toHaveLength(n);
  });

  it('the closure writes the depth to EVERY member (the linked table, a mirrored user): each from its own pinFrom face', () => {
    const d0 = placedTwiceTableDocument(0, true, true);
    const id = (n: string) => worldParts(d0).find((b) => b.name === n && b.id.startsWith('i1/'))!.id;
    setup(addApron(d0, '', '', [id('Front left'), id('Back left')]));
    const f0 = flat();
    const target = mortiseJoints(f0).find((j) => f0.boards[j.mortisePart]!.id === id('Front left'))!;
    const { a, t } = halves(f0, target);
    // The side mortise: centred, walls at 5/8 and 7/8, bound 1-1/8 from either side.
    expect(s().setDrawbore(a.id, t.id, { ...SPEC, depth: 1 })).toBe(drawboreRefused('Legs › Front left', mortisePinFaultText('stops-short')));
    expect(s().setDrawbore(a.id, t.id, { ...SPEC, depth: 1.125 })).toBeNull();
    const f = flat();
    const pinned = mortiseJoints(f).filter((j) => stateOf(f, j) !== null);
    expect(pinned).toHaveLength(2);
    expect(pinned.map((j) => [halves(f, j).m.pinFrom, halves(f, j).m.pinDepth]).sort()).toEqual([['max', 1.125], ['min', 1.125]]);
    for (const j of pinned) {
      expect(stateOf(f, j)).toEqual({ state: 'drawbored', draw: 1 / 16 });
      const { b, m } = halves(f, j);
      expect(mortisePinFaults(b, m)).toEqual([]);
      expect(partGeometry(b).holes.find((h) => h.row === `pin:${m.id}`)!.through).toBe(false);
    }
  });

  it('a pinned tenon\'s length edit and Fit again keep the depth', () => {
    const j = jointAt(flat(), 'Front left');
    const { a, t } = halves(flat(), j);
    expect(s().setDrawbore(a.id, t.id, STOP)).toBeNull();
    const input = { length: t.length + 1 / 16, width: t.width, thickness: t.thickness,
      widthOffset: tenonOffset(t.width, t.widthFrom, t.widthInset, a.width), thicknessOffset: tenonOffset(t.thickness, t.thicknessFrom, t.thicknessInset, a.thickness) };
    expect(s().updateRectTenon(a.id, t.id, input)).toBeNull();
    expect(halves(flat(), jointAt(flat(), 'Front left')).m.pinDepth).toBe(1.25);
    const { b, m } = halves(flat(), jointAt(flat(), 'Front left'));
    const a2 = flat().boards.find((x) => x.id === a.id)!;
    expect(s().updateBoard(a.id, { position: [a2.position[0], a2.position[1] - 1, a2.position[2]] })).toBeUndefined();
    expect(s().fitApron(a.id)).toBeNull();
    const f = flat();
    const now = mortisesOf(f.boards.find((x) => x.id === b.id)!).find((x) => x.id === m.id)!;
    expect(now.station).not.toBe(m.station);
    expect([now.pinFrom, now.pinDepth]).toEqual(['min', 1.25]);
    expect(stateOf(f, jointAt(f, 'Front left'))).toEqual({ state: 'drawbored', draw: 1 / 16 });
  });
});

describe.each([true, false])('the corner at the panel defaults (S6), linked %s: stopped from the outer faces, no cover note', (linked) => {
  beforeEach(() => setup(fourAprons(linked)));

  /** The panel's from-None flow: the offset (D11), then the side and depth (S6), then the store. */
  const pinAtDefaults = (apron: string, legName: string) => {
    const f = flat();
    const { a, t, b, m } = halves(f, jointOf(f, apron, legName));
    const offset = defaultPinOffset(b, m, SPEC);
    const place = defaultDrawborePlace(s().doc, a.id, t.id, { ...SPEC, offset }, f.units);
    expect(place).toEqual(defaultPinPlace(f.boards, b, m, { ...SPEC, offset }, f.units, a.id));
    expect(s().setDrawbore(a.id, t.id, { ...SPEC, offset, from: place.from, ...(place.depth !== undefined ? { depth: place.depth } : {}) })).toBeNull();
    return place;
  };

  it('through, the front pin\'s far end is under the side apron; at the defaults both corner pins are stopped and nothing is covered', () => {
    // The probe: the front pin through from the outer face (max) shows the cover note.
    const f0 = flat();
    const front = halves(f0, jointOf(f0, 'Apron', 'Front left'));
    expect(s().setDrawbore(front.a.id, front.t.id, { ...SPEC, from: 'max' })).toBeNull();
    expect(covers(flat()).length).toBeGreaterThan(0);
    expect(pinMouthCover(flat().boards, front.b, halves(flat(), jointOf(flat(), 'Apron', 'Front left')).m, front.a.id))
      .toEqual({ entry: null, exit: flat().boards.find((x) => x.name === 'Apron (2)')!.id });
    expect(s().setDrawbore(front.a.id, front.t.id, null)).toBeNull();
    // The defaults. Unlinked, each leg's mortises sit toward its outer faces (far wall 3/4 from the outer face: 1-1/16); linked, the
    // Shape's union is centred (far wall 7/8: 1-3/16).
    const depth = linked ? 1.1875 : 1.0625;
    expect(pinAtDefaults('Apron', 'Front left')).toEqual({ from: 'max', depth });
    expect(pinAtDefaults('Apron (2)', 'Front left')).toEqual({ from: 'min', depth });
    const f = flat();
    const id = (n: string) => f.boards.find((x) => x.name === n)!.id;
    // Unlinked: no mouth covered. LINKED (a finding, not hidden): the four legs are one Shape, unturned, so the front apron's mortise
    // in Front left is the SAME stored mortise as the back apron's in Back left (both on the legs' +x face), and the side apron's in
    // Front left the same as the right side apron's in Front right. The one stored side that is the target's OUTER face is the other
    // leg's INNER face (the legs sit at opposite ends of the across axis): its stopped pin enters under the other apron, and the note
    // says so. No side name clears both (the other covers the target's entry); a side per user would need a pin per user, which one
    // stored mortise cannot hold.
    expect(covers(f)).toEqual(linked ? [{ entry: id('Apron (2)'), exit: null }, { entry: id('Apron'), exit: null }] : []);
    const coveredAt = mortiseJoints(f).filter((j) => { const { a, b, m } = halves(f, j); return m.pinDiameter !== undefined && pinMouthCover(f.boards, b, m, a.id).entry !== null; })
      .map((j) => `${f.boards[j.tenonPart]!.name}→${f.boards[j.mortisePart]!.name}`);
    expect(coveredAt).toEqual(linked ? ['Apron (1)→Back left', 'Apron (3)→Front right'] : []);
    for (const name of LEGS) expect(crossingPins(f.boards.find((b) => b.name === name)!), name).toEqual([]);
    const pinned = mortiseJoints(f).filter((j) => stateOf(f, j) !== null);
    expect(pinned).toHaveLength(linked ? 4 : 2);
    for (const j of pinned) {
      expect(stateOf(f, j)).toEqual({ state: 'drawbored', draw: 1 / 16 });
      const { b, m } = halves(f, j);
      expect(m.pinDepth).toBe(depth);
      expect(mortisePinFaults(b, m)).toEqual([]);
    }
  });
});
