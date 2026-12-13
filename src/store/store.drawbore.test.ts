import { beforeEach, describe, expect, it } from 'vitest';
import { useStore } from './store';
import type { Board, Mortise, RectTenon, Shape, SloydDocument, StoredBoard } from '../document/types';
import { flatDocument, migrateDocument, snapPointsFor, type FlatDocument } from '../document/document';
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
import { mortisePinFaults, mortisesOf } from '../document/mortises';
import { rectTenonsOf, tenonOffset, tenonPinFaults } from '../document/rectTenons';
import { DRAWBORE_NOT_SEATED, drawboreRefused, mortisePinFaultText, tenonPinFaultText } from '../document/rectTenonText';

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

const SPEC = { diameter: 1 / 4, at: 5 / 16, draw: 1 / 16, from: 'min' as const };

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

describe('the closure through a shared TENON (spec D6): linked aprons between unlinked legs', () => {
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
